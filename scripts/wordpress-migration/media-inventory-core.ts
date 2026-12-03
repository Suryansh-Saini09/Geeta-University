import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { WordPressSourceInventoryReport } from "./inventory-core";

export const EXPECTED_SAFE_MEDIA_MIME_MAP: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  pdf: "application/pdf",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  txt: "text/plain",
};

export const HIGH_RISK_SCRIPT_EXTENSIONS = new Set([
  "php",
  "phtml",
  "php3",
  "php4",
  "php5",
  "php7",
  "php8",
  "phar",
  "pl",
  "py",
  "rb",
  "sh",
  "bash",
  "cgi",
  "exe",
  "bat",
  "cmd",
  "dll",
  "so",
  "htaccess",
]);

export interface MediaInventoryFileEntry {
  relativePath: string;
  fileName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  modifiedAt: string;
  isSupportedMediaType: boolean;
  isHighRiskExtension: boolean;
  isDerivativeFilename: boolean;
  dbMatchStatus:
    | "matched_primary"
    | "matched_original"
    | "matched_derivative"
    | "unreferenced_orphan"
    | "db_inventory_not_provided";
}

export interface WordPressMediaInventoryReport {
  generatedAt: string;
  uploadsRoot: string;
  summary: {
    totalDirectories: number;
    totalFiles: number;
    totalBytes: number;
    symlinksSkipped: number;
    duplicateHashGroupsCount: number;
    duplicateExtraFilesCount: number;
    unexpectedFileTypesCount: number;
    highRiskExtensionFilesCount: number;
    matchedDbAttachmentsCount: number;
    orphanedFilesCount: number;
    missingDbAttachmentsOnDiskCount: number;
  };
  byExtension: Record<string, { count: number; totalBytes: number }>;
  byTopLevelDirectory: Record<string, { count: number; totalBytes: number }>;
  duplicateHashes: Array<{ sha256: string; sizeBytes: number; relativePaths: string[] }>;
  unexpectedFiles: Array<{
    relativePath: string;
    extension: string;
    sizeBytes: number;
    sha256: string;
    isHighRiskExtension: boolean;
  }>;
  symlinkPaths: string[];
  orphanedFiles: string[];
  missingDbAttachmentsOnDisk: Array<{
    wpAttachmentId: number;
    relativePath: string;
    mimeType: string;
  }>;
  files: MediaInventoryFileEntry[];
}

function getExtension(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower === ".htaccess") return "htaccess";
  const ext = path.extname(lower).replace(/^\./, "");
  return ext;
}

function isWordPressDerivativeFilename(fileName: string): boolean {
  return /-\d+x\d+(?:-c)?\.[a-z0-9]+$/i.test(fileName) || /-scaled\.[a-z0-9]+$/i.test(fileName);
}

async function computeFileSha256(filePath: string): Promise<string> {
  return await new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", (err) => reject(err));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

export async function scanWordPressUploadsDirectory(options: {
  uploadsDir: string;
  dbInventory?: WordPressSourceInventoryReport | null;
}): Promise<WordPressMediaInventoryReport> {
  const uploadsRoot = path.resolve(options.uploadsDir);
  let rootStat: fs.Stats;
  try {
    rootStat = await fsp.lstat(uploadsRoot);
  } catch {
    throw new Error(`Uploads directory does not exist or is not accessible: ${uploadsRoot}`);
  }

  if (rootStat.isSymbolicLink()) {
    throw new Error(`Refusing to scan symlinked uploads root: ${uploadsRoot}`);
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`Uploads path is not a directory: ${uploadsRoot}`);
  }

  // Build expected attachment lookup maps from DB inventory if supplied
  const primaryDbPaths = new Set<string>();
  const metadataOriginalPaths = new Set<string>();
  const metadataDerivativePaths = new Set<string>();
  const derivativeDbPaths = new Set<string>();
  const dbAttachmentEntries: Array<{ wpAttachmentId: number; relativePath: string; mimeType: string }> = [];

  if (options.dbInventory) {
    for (const att of options.dbInventory.attachments.items) {
      if (!att.relativePath) continue;
      const cleanRel = att.relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
      const norm = cleanRel.toLowerCase();
      const baseDir = norm.includes("/") ? norm.slice(0, norm.lastIndexOf("/") + 1) : "";
      primaryDbPaths.add(norm);
      dbAttachmentEntries.push({
        wpAttachmentId: att.wpAttachmentId,
        relativePath: cleanRel,
        mimeType: att.mimeType,
      });

      // Exact metadata-backed unscaled original (WordPress big_image_size_threshold `-scaled` uploads)
      if (att.originalImageFileName && att.originalImageFileName.trim()) {
        const origBase = path.posix.basename(att.originalImageFileName.replace(/\\/g, "/").trim()).toLowerCase();
        if (origBase) {
          metadataOriginalPaths.add(`${baseDir}${origBase}`);
        }
      } else {
        // Backward-compatible exact check for legacy DB inventory JSONs lacking `originalImageFileName`:
        // Only infer an unscaled sibling when _wp_attached_file literally ends with `-scaled.<ext>`
        // AND the attachment's originalUrl (guid) or metadata confirms it came from that exact unscaled filename.
        const fileNameLower = norm.slice(baseDir.length);
        const scaledMatch = /^(.*)-scaled(\.[a-z0-9]+)$/i.exec(fileNameLower);
        if (scaledMatch) {
          const unscaledName = `${scaledMatch[1]}${scaledMatch[2]}`;
          const unscaledRel = `${baseDir}${unscaledName}`;
          const guidLower = (att.originalUrl || "").toLowerCase();
          if (guidLower.endsWith(`/${unscaledName}`) || (att.derivativeKeys && att.derivativeKeys.length > 0)) {
            metadataOriginalPaths.add(unscaledRel);
          }
        }
      }

      // Exact metadata-backed derivative filenames from `_wp_attachment_metadata.sizes`
      if (Array.isArray(att.derivativeFiles)) {
        for (const derivFile of att.derivativeFiles) {
          const cleanDeriv = path.posix.basename(String(derivFile || "").replace(/\\/g, "/").trim()).toLowerCase();
          if (cleanDeriv) {
            metadataDerivativePaths.add(`${baseDir}${cleanDeriv}`);
          }
        }
      }
    }
  }

  let totalDirectories = 0;
  let totalBytes = 0;
  const symlinkPaths: string[] = [];
  const files: MediaInventoryFileEntry[] = [];
  const byExtension: Record<string, { count: number; totalBytes: number }> = {};
  const byTopLevelDirectory: Record<string, { count: number; totalBytes: number }> = {};
  const hashGroups = new Map<string, { sizeBytes: number; paths: string[] }>();
  const unexpectedFiles: WordPressMediaInventoryReport["unexpectedFiles"] = [];
  const orphanedFiles: string[] = [];
  const actualLowerPaths = new Set<string>();

  async function walk(currentDir: string): Promise<void> {
    const entries = await fsp.readdir(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPosix = path.relative(uploadsRoot, fullPath).split(path.sep).join("/");

      if (entry.isSymbolicLink()) {
        symlinkPaths.push(relPosix);
        continue;
      }

      if (entry.isDirectory()) {
        totalDirectories++;
        await walk(fullPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const st = await fsp.stat(fullPath);
      // Never execute or evaluate script files; only compute SHA-256 over raw bytes
      const sha256 = await computeFileSha256(fullPath);
      const ext = getExtension(entry.name);
      const knownMime = EXPECTED_SAFE_MEDIA_MIME_MAP[ext];
      const isSupportedMediaType = Boolean(knownMime);
      const isHighRiskExtension = HIGH_RISK_SCRIPT_EXTENSIONS.has(ext);
      const mimeType = knownMime || "application/octet-stream";
      const isDerivativeFilename = isWordPressDerivativeFilename(entry.name);

      totalBytes += st.size;
      const extKey = ext || "(no-extension)";
      byExtension[extKey] = byExtension[extKey] || { count: 0, totalBytes: 0 };
      byExtension[extKey].count++;
      byExtension[extKey].totalBytes += st.size;

      const topDir = relPosix.includes("/") ? relPosix.split("/")[0] : "(root)";
      byTopLevelDirectory[topDir] = byTopLevelDirectory[topDir] || { count: 0, totalBytes: 0 };
      byTopLevelDirectory[topDir].count++;
      byTopLevelDirectory[topDir].totalBytes += st.size;

      const existingHash = hashGroups.get(sha256) || { sizeBytes: st.size, paths: [] };
      existingHash.paths.push(relPosix);
      hashGroups.set(sha256, existingHash);

      if (!isSupportedMediaType || isHighRiskExtension) {
        unexpectedFiles.push({
          relativePath: relPosix,
          extension: extKey,
          sizeBytes: st.size,
          sha256,
          isHighRiskExtension,
        });
      }

      const lowerRel = relPosix.toLowerCase();
      actualLowerPaths.add(lowerRel);

      let dbMatchStatus: MediaInventoryFileEntry["dbMatchStatus"] = "db_inventory_not_provided";
      if (options.dbInventory) {
        if (primaryDbPaths.has(lowerRel)) {
          dbMatchStatus = "matched_primary";
        } else if (metadataOriginalPaths.has(lowerRel)) {
          dbMatchStatus = "matched_original";
        } else if (metadataDerivativePaths.has(lowerRel)) {
          derivativeDbPaths.add(lowerRel);
          dbMatchStatus = "matched_derivative";
        } else if (isDerivativeFilename) {
          // Strip ONLY a single trailing WP size suffix (-WxH or -WxH-c), preserving `-scaled` if present.
          // Accepts match ONLY if the resulting exact path is a known DB primary OR a known `-scaled` unscaled original.
          const baseDir = lowerRel.includes("/") ? lowerRel.slice(0, lowerRel.lastIndexOf("/") + 1) : "";
          const lowerFile = entry.name.toLowerCase();
          const withoutSize = lowerFile.replace(/-\d+x\d+(?:-c)?(\.[a-z0-9]+)$/, "$1");
          const candidateTarget = `${baseDir}${withoutSize}`;

          if (primaryDbPaths.has(candidateTarget) || metadataOriginalPaths.has(candidateTarget)) {
            derivativeDbPaths.add(lowerRel);
            dbMatchStatus = "matched_derivative";
          } else {
            dbMatchStatus = "unreferenced_orphan";
            orphanedFiles.push(relPosix);
          }
        } else {
          dbMatchStatus = "unreferenced_orphan";
          orphanedFiles.push(relPosix);
        }
      }

      files.push({
        relativePath: relPosix,
        fileName: entry.name,
        extension: extKey,
        mimeType,
        sizeBytes: st.size,
        sha256,
        modifiedAt: st.mtime.toISOString(),
        isSupportedMediaType,
        isHighRiskExtension,
        isDerivativeFilename,
        dbMatchStatus,
      });
    }
  }

  await walk(uploadsRoot);

  const duplicateHashes = Array.from(hashGroups.entries())
    .filter(([, group]) => group.paths.length > 1)
    .map(([sha256, group]) => ({
      sha256,
      sizeBytes: group.sizeBytes,
      relativePaths: group.paths,
    }));

  const duplicateExtraFilesCount = duplicateHashes.reduce(
    (sum, g) => sum + (g.relativePaths.length - 1),
    0
  );

  const missingDbAttachmentsOnDisk = options.dbInventory
    ? dbAttachmentEntries.filter((att) => !actualLowerPaths.has(att.relativePath.toLowerCase()))
    : [];

  const matchedDbAttachmentsCount = options.dbInventory
    ? dbAttachmentEntries.length - missingDbAttachmentsOnDisk.length
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    uploadsRoot,
    summary: {
      totalDirectories,
      totalFiles: files.length,
      totalBytes,
      symlinksSkipped: symlinkPaths.length,
      duplicateHashGroupsCount: duplicateHashes.length,
      duplicateExtraFilesCount,
      unexpectedFileTypesCount: unexpectedFiles.length,
      highRiskExtensionFilesCount: unexpectedFiles.filter((f) => f.isHighRiskExtension).length,
      matchedDbAttachmentsCount,
      orphanedFilesCount: orphanedFiles.length,
      missingDbAttachmentsOnDiskCount: missingDbAttachmentsOnDisk.length,
    },
    byExtension,
    byTopLevelDirectory,
    duplicateHashes,
    unexpectedFiles,
    symlinkPaths,
    orphanedFiles,
    missingDbAttachmentsOnDisk,
    files,
  };
}

export function renderMediaInventoryCsv(report: WordPressMediaInventoryReport): string {
  const header = [
    "relative_path",
    "file_name",
    "extension",
    "mime_type",
    "size_bytes",
    "sha256",
    "modified_at",
    "is_supported_media_type",
    "is_high_risk_extension",
    "is_derivative_filename",
    "db_match_status",
  ].join(",");

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows = report.files.map((f) =>
    [
      escapeCsv(f.relativePath),
      escapeCsv(f.fileName),
      escapeCsv(f.extension),
      escapeCsv(f.mimeType),
      String(f.sizeBytes),
      f.sha256,
      f.modifiedAt,
      String(f.isSupportedMediaType),
      String(f.isHighRiskExtension),
      String(f.isDerivativeFilename),
      f.dbMatchStatus,
    ].join(",")
  );

  return [header, ...rows].join("\n") + "\n";
}

export function renderMediaInventoryMarkdown(report: WordPressMediaInventoryReport): string {
  const mb = (report.summary.totalBytes / (1024 * 1024)).toFixed(2);
  const lines: string[] = [];
  lines.push(`# WordPress Media Filesystem Inventory Report`);
  lines.push(``);
  lines.push(`- **Generated At:** ${report.generatedAt}`);
  lines.push(`- **Uploads Root Scanned:** \`${report.uploadsRoot}\``);
  lines.push(`- **Total Directories:** ${report.summary.totalDirectories}`);
  lines.push(`- **Total Files:** ${report.summary.totalFiles} (${mb} MB)`);
  lines.push(`- **Symlinks Skipped:** ${report.summary.symlinksSkipped}`);
  lines.push(`- **Duplicate SHA-256 Groups:** ${report.summary.duplicateHashGroupsCount} (${report.summary.duplicateExtraFilesCount} redundant file copies)`);
  lines.push(`- **Unexpected / Unsupported File Types:** ${report.summary.unexpectedFileTypesCount} (High-risk extensions: ${report.summary.highRiskExtensionFilesCount})`);
  lines.push(`- **DB Attachment Cross-Check:** ${report.summary.matchedDbAttachmentsCount} matched, ${report.summary.missingDbAttachmentsOnDiskCount} missing on disk, ${report.summary.orphanedFilesCount} unreferenced/orphaned files on disk`);
  lines.push(``);
  lines.push(`## 1. Breakdown by Top-Level Directory`);
  lines.push(``);
  lines.push(`| Directory | Files | Size (MB) |`);
  lines.push(`| :--- | ---: | ---: |`);
  for (const [dir, stat] of Object.entries(report.byTopLevelDirectory).sort((a, b) => b[1].totalBytes - a[1].totalBytes)) {
    lines.push(`| \`${dir}\` | ${stat.count} | ${(stat.totalBytes / (1024 * 1024)).toFixed(2)} |`);
  }
  lines.push(``);
  lines.push(`## 2. Breakdown by File Extension`);
  lines.push(``);
  lines.push(`| Extension | Files | Size (MB) |`);
  lines.push(`| :--- | ---: | ---: |`);
  for (const [ext, stat] of Object.entries(report.byExtension).sort((a, b) => b[1].count - a[1].count)) {
    lines.push(`| \`${ext}\` | ${stat.count} | ${(stat.totalBytes / (1024 * 1024)).toFixed(2)} |`);
  }
  lines.push(``);
  lines.push(`## 3. Unexpected / High-Risk Files (Flagged Without Execution)`);
  lines.push(``);
  if (report.unexpectedFiles.length === 0) {
    lines.push(`None detected.`);
  } else {
    lines.push(`| Relative Path | Extension | High Risk | Size (Bytes) | SHA-256 |`);
    lines.push(`| :--- | :--- | :---: | ---: | :--- |`);
    for (const u of report.unexpectedFiles.slice(0, 100)) {
      lines.push(`| \`${u.relativePath}\` | \`${u.extension}\` | ${u.isHighRiskExtension ? "YES" : "No"} | ${u.sizeBytes} | \`${u.sha256.slice(0, 16)}...\` |`);
    }
  }
  lines.push(``);
  lines.push(`## 4. Missing DB Attachments & Orphaned Disk Files`);
  lines.push(``);
  lines.push(`- **Missing DB attachments on disk:** ${report.missingDbAttachmentsOnDisk.length}`);
  lines.push(`- **Unreferenced/orphaned files on disk:** ${report.orphanedFiles.length}`);
  lines.push(``);
  return lines.join("\n");
}
