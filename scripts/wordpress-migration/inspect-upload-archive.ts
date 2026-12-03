import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

export interface RejectedArchiveEntry {
  index: number;
  entryName: string;
  typeFlag: string;
  reason: string;
}

export interface ArchiveInspectionReport {
  archiveIdentity: string;
  entryCount: number;
  regularFileCount: number;
  directoryCount: number;
  rejectedEntryCount: number;
  rejectedEntries: RejectedArchiveEntry[];
  verdict: "SAFE" | "UNSAFE";
}

const MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024; // 1 GiB safety guard for in-memory buffer inspection
const MAX_LONG_NAME_BYTES = 4096;

function isZeroBlock(block: Buffer): boolean {
  for (let i = 0; i < block.length; i += 1) {
    if (block[i] !== 0) return false;
  }
  return true;
}

function readCString(buf: Buffer, start: number, len: number): string {
  const slice = buf.subarray(start, start + len);
  const nullIdx = slice.indexOf(0);
  const trimmed = nullIdx >= 0 ? slice.subarray(0, nullIdx) : slice;
  return trimmed.toString("utf8");
}

function parseOctalField(buf: Buffer, start: number, len: number): number | null {
  const raw = readCString(buf, start, len).trim();
  if (!raw) return 0;
  if (!/^[0-7]+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 8);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseTarSize(buf: Buffer, start: number, len: number): number | null {
  // Support GNU base-256 unsigned encoding (high bit 0x80 set, next bit 0)
  if ((buf[start] & 0x80) !== 0) {
    if ((buf[start] & 0x40) !== 0) return null; // Negative sizes rejected
    let val = BigInt(buf[start] & 0x3f);
    for (let i = 1; i < len; i += 1) {
      val = (val << BigInt(8)) | BigInt(buf[start + i]);
    }
    if (val > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(val);
  }
  return parseOctalField(buf, start, len);
}

function verifyTarChecksum(header: Buffer): boolean {
  const stored = parseOctalField(header, 148, 8);
  if (stored === null) return false;

  let sum = 0;
  for (let i = 0; i < 512; i += 1) {
    sum += i >= 148 && i < 156 ? 0x20 : header[i];
  }
  return sum === stored;
}

function parsePaxRecords(payload: Buffer): { records: Map<string, string>; error?: string } {
  const records = new Map<string, string>();
  const text = payload.toString("utf8");
  let offset = 0;

  while (offset < payload.length) {
    const spaceIdx = payload.indexOf(0x20, offset);
    if (spaceIdx <= offset) {
      return { records, error: "Malformed PAX extended header length prefix." };
    }
    const lenStr = payload.subarray(offset, spaceIdx).toString("ascii");
    if (!/^\d+$/.test(lenStr)) {
      return { records, error: `Invalid PAX record length "${lenStr}".` };
    }
    const recLen = Number.parseInt(lenStr, 10);
    if (!Number.isSafeInteger(recLen) || recLen < 5 || offset + recLen > payload.length) {
      return { records, error: "Truncated or out-of-bounds PAX extended header record." };
    }
    const recordBuf = payload.subarray(offset, offset + recLen);
    if (recordBuf[recordBuf.length - 1] !== 0x0a) {
      return { records, error: "PAX record missing trailing newline delimiter." };
    }
    const body = recordBuf.subarray(spaceIdx - offset + 1, recordBuf.length - 1).toString("utf8");
    const eqIdx = body.indexOf("=");
    if (eqIdx <= 0) {
      return { records, error: "PAX record missing key=value separator." };
    }
    const key = body.slice(0, eqIdx);
    const value = body.slice(eqIdx + 1);
    records.set(key, value);
    offset += recLen;
  }

  if (text.length === 0 && payload.length > 0) {
    return { records, error: "Empty PAX payload." };
  }
  return { records };
}

export function validateArchiveMemberPath(
  rawPath: string,
  isDirectory: boolean
): { normalized: string | null; reason?: string } {
  if (typeof rawPath !== "string" || rawPath.length === 0) {
    return { normalized: null, reason: "Empty archive member path." };
  }
  if (/[\x00-\x1f\x7f]/.test(rawPath)) {
    return { normalized: null, reason: "Archive path contains null byte or control character." };
  }
  if (rawPath.includes("\\")) {
    return { normalized: null, reason: "Backslash path separator rejected in archive member." };
  }
  if (rawPath.startsWith("/")) {
    return { normalized: null, reason: "Absolute leading slash rejected in archive member." };
  }
  if (/^[a-zA-Z]:/.test(rawPath)) {
    return { normalized: null, reason: "Windows drive-letter prefix rejected in archive member." };
  }
  if (rawPath.includes("://")) {
    return { normalized: null, reason: "Protocol-like marker rejected in archive member." };
  }

  let candidate = rawPath;
  if (isDirectory && candidate.endsWith("/")) {
    candidate = candidate.slice(0, -1);
  }
  if (!candidate) {
    return { normalized: null, reason: "Ambiguous empty or root-slash archive path." };
  }
  if (candidate.endsWith("/")) {
    return { normalized: null, reason: "Regular file archive path ends with trailing slash." };
  }

  const segments = candidate.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    return {
      normalized: null,
      reason: `Ambiguous or traversal segment detected in archive path "${rawPath}".`,
    };
  }

  return { normalized: segments.join("/") };
}

/**
 * Inspects a raw uncompressed TAR buffer completely read-only (never extracts any bytes to disk).
 */
export function inspectTarBuffer(
  tarBuffer: Buffer,
  archiveIdentity: string
): ArchiveInspectionReport {
  const rejectedEntries: RejectedArchiveEntry[] = [];
  const seenExactPaths = new Set<string>();
  const seenCasePaths = new Map<string, string>();

  let entryCount = 0;
  let regularFileCount = 0;
  let directoryCount = 0;

  let offset = 0;
  let pendingPax: Map<string, string> | null = null;
  let pendingGnuLongName: string | null = null;

  const reject = (index: number, entryName: string, typeFlag: string, reason: string) => {
    rejectedEntries.push({
      index,
      entryName: entryName || "(unnamed)",
      typeFlag: typeFlag || "?",
      reason,
    });
  };

  while (offset < tarBuffer.length) {
    if (offset + 512 > tarBuffer.length) {
      reject(entryCount + 1, "(trailing-bytes)", "?", "Truncated TAR header block (< 512 bytes).");
      break;
    }

    const header = tarBuffer.subarray(offset, offset + 512);
    offset += 512;

    if (isZeroBlock(header)) {
      if (pendingPax || pendingGnuLongName !== null) {
        reject(entryCount + 1, "(dangling-metadata)", "?", "Dangling PAX/GNU extended header before EOF.");
      }
      // Consume optional zero blocks cleanly, fail if non-zero garbage appears after EOF marker
      while (offset + 512 <= tarBuffer.length) {
        const nextBlock = tarBuffer.subarray(offset, offset + 512);
        offset += 512;
        if (!isZeroBlock(nextBlock)) {
          reject(entryCount + 1, "(post-eof)", "?", "Unexpected non-zero data after TAR EOF zero block.");
          break;
        }
      }
      if (offset < tarBuffer.length) {
        reject(entryCount + 1, "(trailing-bytes)", "?", "Trailing non-aligned bytes after TAR EOF.");
      }
      break;
    }

    if (!verifyTarChecksum(header)) {
      reject(entryCount + 1, readCString(header, 0, 100), "?", "Malformed TAR header checksum.");
      break;
    }

    const rawName = readCString(header, 0, 100);
    const rawPrefix = readCString(header, 345, 155);
    const baseCombinedName = rawPrefix ? `${rawPrefix}/${rawName}` : rawName;
    const rawLinkName = readCString(header, 157, 100);
    const size = parseTarSize(header, 124, 12);
    const rawTypeByte = header[156];
    const typeFlag = rawTypeByte === 0 ? "0" : String.fromCharCode(rawTypeByte);

    if (size === null) {
      reject(entryCount + 1, baseCombinedName, typeFlag, "Malformed or negative TAR entry size.");
      break;
    }

    const paddedSize = Math.ceil(size / 512) * 512;
    if (offset + paddedSize > tarBuffer.length) {
      reject(
        entryCount + 1,
        baseCombinedName,
        typeFlag,
        `Truncated TAR member payload (declared ${size} bytes).`
      );
      break;
    }

    const payload = tarBuffer.subarray(offset, offset + size);
    offset += paddedSize;

    // Handle PAX extended / global metadata headers
    if (typeFlag === "x" || typeFlag === "g") {
      if (size > MAX_LONG_NAME_BYTES * 4) {
        reject(entryCount + 1, baseCombinedName, typeFlag, "Oversized PAX metadata header rejected.");
        pendingPax = null;
        continue;
      }
      const paxRes = parsePaxRecords(payload);
      if (paxRes.error) {
        reject(entryCount + 1, baseCombinedName, typeFlag, paxRes.error);
        pendingPax = null;
        continue;
      }
      if (typeFlag === "g") {
        if (paxRes.records.has("path") || paxRes.records.has("linkpath")) {
          reject(
            entryCount + 1,
            baseCombinedName,
            typeFlag,
            "PAX global header attempting path/linkpath override is prohibited."
          );
        }
        continue;
      }
      pendingPax = paxRes.records;
      continue;
    }

    // Handle GNU LongName ('L') / LongLink ('K')
    if (typeFlag === "L") {
      if (size === 0 || size > MAX_LONG_NAME_BYTES) {
        reject(entryCount + 1, baseCombinedName, typeFlag, "Invalid or oversized GNU long-name ('L') header.");
        pendingGnuLongName = null;
        continue;
      }
      const nullIdx = payload.indexOf(0);
      const gnuStr = (nullIdx >= 0 ? payload.subarray(0, nullIdx) : payload).toString("utf8");
      if (nullIdx >= 0 && nullIdx < payload.length - 1) {
        reject(entryCount + 1, baseCombinedName, typeFlag, "Embedded NUL byte inside GNU long-name ('L') payload.");
        pendingGnuLongName = null;
        continue;
      }
      pendingGnuLongName = gnuStr;
      continue;
    }

    if (typeFlag === "K") {
      reject(entryCount + 1, baseCombinedName, typeFlag, "GNU long-link ('K') header indicates prohibited link target.");
      continue;
    }

    entryCount += 1;

    const paxPath = pendingPax?.get("path");
    const paxLinkPath = pendingPax?.get("linkpath");
    const gnuPath = pendingGnuLongName;
    pendingPax = null;
    pendingGnuLongName = null;

    const effectivePath = paxPath ?? gnuPath ?? baseCombinedName;

    if (paxLinkPath !== undefined) {
      reject(entryCount, effectivePath, typeFlag, "PAX linkpath override is prohibited.");
      continue;
    }

    if (typeFlag === "2") {
      reject(entryCount, effectivePath, typeFlag, `Symbolic link entry prohibited (target: "${rawLinkName}").`);
      continue;
    }
    if (typeFlag === "1") {
      reject(entryCount, effectivePath, typeFlag, `Hardlink entry prohibited (target: "${rawLinkName}").`);
      continue;
    }
    if (typeFlag !== "0" && typeFlag !== "5") {
      reject(entryCount, effectivePath, typeFlag, `Unsupported or special TAR member type "${typeFlag}" prohibited.`);
      continue;
    }
    if (rawLinkName) {
      reject(entryCount, effectivePath, typeFlag, `Non-link member unexpectedly carried linkname "${rawLinkName}".`);
      continue;
    }

    const isDir = typeFlag === "5";
    if (isDir && size !== 0) {
      reject(entryCount, effectivePath, typeFlag, "Directory archive member has non-zero payload size.");
      continue;
    }

    // Validate base header path as well whenever PAX or GNU override was supplied (disallow sneaky traversal in base header)
    if (paxPath !== undefined && baseCombinedName) {
      const baseCheck = validateArchiveMemberPath(baseCombinedName, isDir);
      if (!baseCheck.normalized && baseCombinedName !== "././@PaxHeader") {
        // PAX standard base headers often use PaxHeaders.X/name, allow only safe synthetic PAX base unless base contains traversal/drive
        if (baseCombinedName.includes("..") || baseCombinedName.includes("\\") || baseCombinedName.startsWith("/") || /^[a-zA-Z]:/.test(baseCombinedName)) {
          reject(entryCount, effectivePath, typeFlag, `Unsafe underlying header path alongside PAX override: "${baseCombinedName}".`);
          continue;
        }
      }
    }

    const pathRes = validateArchiveMemberPath(effectivePath, isDir);
    if (!pathRes.normalized) {
      reject(entryCount, effectivePath, typeFlag, pathRes.reason ?? "Invalid archive member path.");
      continue;
    }

    if (seenExactPaths.has(pathRes.normalized)) {
      reject(
        entryCount,
        effectivePath,
        typeFlag,
        `Duplicate normalized archive member path "${pathRes.normalized}".`
      );
      continue;
    }
    seenExactPaths.add(pathRes.normalized);

    const lowerPath = pathRes.normalized.toLowerCase();
    const priorCase = seenCasePaths.get(lowerPath);
    if (priorCase && priorCase !== pathRes.normalized) {
      reject(
        entryCount,
        effectivePath,
        typeFlag,
        `Case-insensitive path collision on Windows between "${priorCase}" and "${pathRes.normalized}".`
      );
      continue;
    }
    seenCasePaths.set(lowerPath, pathRes.normalized);

    if (isDir) directoryCount += 1;
    else regularFileCount += 1;
  }

  return {
    archiveIdentity: path.basename(archiveIdentity),
    entryCount,
    regularFileCount,
    directoryCount,
    rejectedEntryCount: rejectedEntries.length,
    rejectedEntries,
    verdict: rejectedEntries.length === 0 && entryCount > 0 ? "SAFE" : "UNSAFE",
  };
}

/**
 * Inspects a `.tar` or `.tar.gz`/`.tgz` archive file completely read-only without extracting any files.
 */
export function inspectUploadArchiveFile(archivePath: string): ArchiveInspectionReport {
  const safeName = path.basename(archivePath);
  const st = fs.lstatSync(archivePath);
  if (st.isSymbolicLink() || !st.isFile()) {
    return {
      archiveIdentity: safeName,
      entryCount: 0,
      regularFileCount: 0,
      directoryCount: 0,
      rejectedEntryCount: 1,
      rejectedEntries: [
        {
          index: 0,
          entryName: safeName,
          typeFlag: "?",
          reason: "Archive target path must be a regular file (not a symlink or directory).",
        },
      ],
      verdict: "UNSAFE",
    };
  }
  if (st.size > MAX_ARCHIVE_BYTES) {
    throw new Error(`Archive "${safeName}" exceeds max inspection size (${MAX_ARCHIVE_BYTES} bytes).`);
  }

  const rawBytes = fs.readFileSync(archivePath);
  const isGzip =
    (rawBytes.length >= 2 && rawBytes[0] === 0x1f && rawBytes[1] === 0x8b) ||
    archivePath.toLowerCase().endsWith(".gz") ||
    archivePath.toLowerCase().endsWith(".tgz");

  let tarBuf: Buffer;
  try {
    tarBuf = isGzip ? zlib.gunzipSync(rawBytes) : rawBytes;
  } catch (err) {
    return {
      archiveIdentity: safeName,
      entryCount: 0,
      regularFileCount: 0,
      directoryCount: 0,
      rejectedEntryCount: 1,
      rejectedEntries: [
        {
          index: 0,
          entryName: safeName,
          typeFlag: "?",
          reason: `Corrupt gzip stream: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
      verdict: "UNSAFE",
    };
  }

  return inspectTarBuffer(tarBuf, safeName);
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log("Usage: npx tsx scripts/wordpress-migration/inspect-upload-archive.ts <archive.tar.gz>");
    process.exitCode = args.length === 0 ? 1 : 0;
    return;
  }

  const target = args[0];
  try {
    const report = inspectUploadArchiveFile(target);
    console.log(JSON.stringify(report, null, 2));
    if (report.verdict !== "SAFE") {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(
      `[-] Archive inspection error (${path.basename(target)}): ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exitCode = 1;
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main();
}
