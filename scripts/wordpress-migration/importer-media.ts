import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  assertSafeMediaRelativePath,
  buildLegacyBlogPublicPath,
  buildSafeBlogStorageKey,
  FORBIDDEN_MEDIA_BASENAMES,
  normalizePosixRelativePath,
} from "../../src/server/media/blogMediaKey";
import { sanitizeStorageKey, type StorageProvider } from "../../src/server/media/provider";
import { ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS } from "./importer-config";
import type { ImporterWpRawPost } from "./importer-source";
import { isSerializedPhp, safeParsePhpSerialized, type WpRawPostMeta } from "./inventory-core";
import {
  EXPECTED_SAFE_MEDIA_MIME_MAP,
  HIGH_RISK_SCRIPT_EXTENSIONS,
} from "./media-inventory-core";

export {
  assertSafeMediaRelativePath,
  buildLegacyBlogPublicPath,
  buildSafeBlogStorageKey,
  FORBIDDEN_MEDIA_BASENAMES,
};

export type MediaResolutionSource = "installation_a" | "installation_b_allowlisted" | "missing";

export const SUPPORTS_O_NOFOLLOW =
  typeof fs.constants.O_NOFOLLOW === "number" && fs.constants.O_NOFOLLOW !== 0;

export interface ContainedSourceFileResult {
  status: "ok" | "missing";
  canonicalRoot?: string;
  resolvedPath?: string;
  canonicalPath?: string;
  sizeBytes?: number;
  mtimeMs?: number;
  dev?: number;
  ino?: number;
}

export interface ResolvedMediaVariant {
  kind: "primary" | "original_image" | "derivative";
  sizeKey?: string;
  fileName: string;
  relativePath: string;
  storageKey: string;
  publicPath: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  expectedSizeBytes: number | null;
  actualSizeBytes: number | null;
  sha256: string | null;
  sourceDisk: MediaResolutionSource;
  sourceBaseDir?: string | null;
  resolvedDiskPath: string | null;
  copyStatus: "PENDING" | "COPIED" | "VERIFIED" | "MISSING_SOURCE" | "FAILED";
  issue?: string;
}

export interface ResolvedBlogMediaPlan {
  wpAttachmentId: number;
  wpParentPostId: number | null;
  wpGuid: string | null;
  fileName: string;
  originalRelativePath: string | null;
  originalUrl: string | null;
  storageKey: string | null;
  publicPath: string | null;
  mimeType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  sha256: string | null;
  altText: string | null;
  caption: string | null;
  description: string | null;
  wpAttachmentMetaRaw: string | null;
  uploadedAt: Date | null;
  copyStatus: "PENDING" | "COPIED" | "VERIFIED" | "MISSING_SOURCE" | "FAILED";
  sourceDisk: MediaResolutionSource;
  sourceBaseDir?: string | null;
  primaryDiskPath: string | null;
  isScaledPrimary: boolean;
  originalImageVariant: ResolvedMediaVariant | null;
  derivativeVariants: ResolvedMediaVariant[];
  warnings: string[];
  securityErrors: string[];
}

export interface MediaResolutionSummary {
  totalAttachments: number;
  resolvedInstallationA: number;
  recoveredInstallationB: number;
  missingAttachments: number;
  securityBlocked: number;
  scaledPrimaryCount: number;
  originalImageCount: number;
  derivativeExpectedCount: number;
  derivativeResolvedCount: number;
  derivativeMissingCount: number;
  totalPrimaryBytes: number;
  totalResolvedBytes: number;
  missingAttachmentIds: number[];
  recoveredInstallationBPaths: string[];
  uploadsADirExists: boolean;
  uploadsBDirExists: boolean;
  plans: ResolvedBlogMediaPlan[];
}

export interface MediaCopyItemResult {
  wpAttachmentId: number;
  relativePath: string;
  storageKey: string;
  status: "COPIED" | "VERIFIED" | "MISSING_SOURCE" | "FAILED";
  sha256: string | null;
  sizeBytes: number | null;
  reason?: string;
}

export interface MediaCopyBatchResult {
  attemptedFiles: number;
  copiedFiles: number;
  verifiedExistingFiles: number;
  missingSourceFiles: number;
  failedFiles: number;
  items: MediaCopyItemResult[];
}

const ALLOWLISTED_B_SET = new Set<string>(ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS);

function getLowerExtension(filePath: string): string {
  const base = path.posix.basename(filePath);
  const idx = base.lastIndexOf(".");
  if (idx <= 0 || idx === base.length - 1) return "";
  return base.slice(idx + 1).toLowerCase();
}

export function extractRelativePathFromGuid(guid: string | null | undefined): string | null {
  if (!guid) return null;
  const marker = "/wp-content/uploads/";
  const idx = guid.toLowerCase().indexOf(marker);
  if (idx === -1) return null;
  const after = guid.slice(idx + marker.length).split("?")[0].split("#")[0];
  const normalized = normalizePosixRelativePath(after);
  return normalized || null;
}

function validateStrictSourceRelativePath(relativePath: string): string[] {
  if (!relativePath || typeof relativePath !== "string") {
    throw new Error("Source media relative path is empty.");
  }
  if (/[\x00-\x1f\x7f]/.test(relativePath)) {
    throw new Error(`Unsafe source media path rejected (control character/null byte): "${relativePath}"`);
  }
  if (relativePath.includes("\\")) {
    throw new Error(`Unsafe source media path rejected (backslash separator): "${relativePath}"`);
  }
  if (relativePath.startsWith("/")) {
    throw new Error(`Unsafe source media path rejected (absolute leading slash): "${relativePath}"`);
  }
  if (/^[a-zA-Z]:/.test(relativePath)) {
    throw new Error(`Unsafe source media path rejected (drive letter): "${relativePath}"`);
  }
  if (relativePath.includes("://")) {
    throw new Error(`Unsafe source media path rejected (protocol marker): "${relativePath}"`);
  }

  const segments = relativePath.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new Error(`Unsafe source media path rejected (traversal/empty/dot segment): "${relativePath}"`);
  }

  assertSafeMediaRelativePath(relativePath);
  return segments;
}

/**
 * Resolves a WordPress source upload relative path safely under `baseDir`,
 * verifying every directory and file component with `lstatSync` (rejecting
 * symlinks, junctions/reparse points, and non-regular files) and asserting
 * canonical `realpathSync` containment inside `baseDir`.
 */
export function resolveContainedSourceFile(
  baseDir: string,
  relativePath: string
): ContainedSourceFileResult {
  if (!baseDir || typeof baseDir !== "string" || !baseDir.trim()) {
    throw new Error("Source media base directory must be a non-empty absolute path.");
  }
  if (!path.isAbsolute(baseDir)) {
    throw new Error(`Source media base directory must be an absolute path: "${baseDir}"`);
  }

  const segments = validateStrictSourceRelativePath(relativePath);
  const absBase = path.resolve(baseDir);

  let rootLst: fs.Stats;
  try {
    rootLst = fs.lstatSync(absBase);
  } catch (err: any) {
    if (err?.code === "ENOENT" || err?.code === "ENOTDIR") {
      return { status: "missing" };
    }
    throw err;
  }

  if (rootLst.isSymbolicLink() || !rootLst.isDirectory()) {
    throw new Error(
      `Source media root cannot be a symbolic link, reparse point, or non-directory: "${absBase}"`
    );
  }

  const canonicalRoot = fs.realpathSync(absBase);
  let current = absBase;
  let leafStat: fs.Stats | null = null;

  for (let i = 0; i < segments.length; i += 1) {
    current = path.join(current, segments[i]);
    let lst: fs.Stats;
    try {
      lst = fs.lstatSync(current);
    } catch (err: any) {
      if (err?.code === "ENOENT" || err?.code === "ENOTDIR") {
        return { status: "missing" };
      }
      throw err;
    }

    if (lst.isSymbolicLink()) {
      throw new Error(
        `Symbolic link or reparse point detected inside source media path: "${relativePath}"`
      );
    }

    const isLeaf = i === segments.length - 1;
    if (!isLeaf) {
      if (!lst.isDirectory()) {
        throw new Error(
          `Expected directory component in source media path "${relativePath}", found non-directory.`
        );
      }
    } else {
      if (!lst.isFile()) {
        throw new Error(
          `Source media target "${relativePath}" is not a regular file.`
        );
      }
      leafStat = lst;
    }
  }

  const canonicalTarget = fs.realpathSync(current);
  const relBack = path.relative(canonicalRoot, canonicalTarget);
  if (!relBack || relBack.startsWith("..") || path.isAbsolute(relBack)) {
    throw new Error(
      `Canonical source path containment escape detected for "${relativePath}"`
    );
  }

  return {
    status: "ok",
    canonicalRoot,
    resolvedPath: current,
    canonicalPath: canonicalTarget,
    sizeBytes: leafStat!.size,
    mtimeMs: leafStat!.mtimeMs,
    dev: leafStat!.dev,
    ino: leafStat!.ino,
  };
}

function readBytesFromValidatedDescriptor(
  targetPath: string,
  expectedMeta?: { expectedSizeBytes?: number | null; expectedIno?: number; expectedDev?: number }
): { bytes: Buffer; sizeBytes: number; sha256: string } {
  const lst = fs.lstatSync(targetPath);
  if (lst.isSymbolicLink() || !lst.isFile()) {
    throw new Error(`Refusing non-regular or symlinked source media path: "${targetPath}"`);
  }

  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
  const fd = fs.openSync(targetPath, flags);
  try {
    const fdStat = fs.fstatSync(fd);
    if (!fdStat.isFile()) {
      throw new Error(`Opened source media file descriptor is not a regular file.`);
    }
    if (
      expectedMeta?.expectedSizeBytes !== undefined &&
      expectedMeta.expectedSizeBytes !== null &&
      fdStat.size !== expectedMeta.expectedSizeBytes
    ) {
      throw new Error(
        `Source file size changed unexpectedly (expected ${expectedMeta.expectedSizeBytes}, actual ${fdStat.size}).`
      );
    }
    if (
      expectedMeta?.expectedIno !== undefined &&
      expectedMeta.expectedIno > 0 &&
      fdStat.ino > 0 &&
      fdStat.ino !== expectedMeta.expectedIno
    ) {
      throw new Error("Source file identity (inode) changed between validation and open.");
    }

    const buf = Buffer.allocUnsafe(fdStat.size);
    let offset = 0;
    while (offset < fdStat.size) {
      const n = fs.readSync(fd, buf, offset, fdStat.size - offset, offset);
      if (n === 0) break;
      offset += n;
    }
    if (offset !== fdStat.size) {
      throw new Error(
        `Incomplete read from source file descriptor (expected ${fdStat.size}, read ${offset}).`
      );
    }

    const sha256 = createHash("sha256").update(buf).digest("hex");
    return { bytes: buf, sizeBytes: buf.byteLength, sha256 };
  } finally {
    fs.closeSync(fd);
  }
}

function parsePositiveInt(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
    return Math.trunc(val);
  }
  if (typeof val === "string" && /^\d+$/.test(val.trim())) {
    return Number.parseInt(val.trim(), 10);
  }
  return null;
}

function parseWpDateNullable(raw: string | Date | null | undefined): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (raw.startsWith("0000-00-00")) return null;
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function containsSerializedPhpObject(input: string): boolean {
  return /(?:^|[{;])(?:O|C):\d+:"[^"]+":\d+:\{/.test(input);
}

function resolveSingleVariantFile(options: {
  relativePath: string;
  uploadsADir: string;
  uploadsADirExists: boolean;
  uploadsBDir: string;
  uploadsBDirExists: boolean;
  allowInstallationB: boolean;
}): {
  sourceDisk: MediaResolutionSource;
  sourceBaseDir: string | null;
  resolvedDiskPath: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  securityError?: string;
} {
  try {
    validateStrictSourceRelativePath(options.relativePath);
  } catch (err) {
    return {
      sourceDisk: "missing",
      sourceBaseDir: null,
      resolvedDiskPath: null,
      sizeBytes: null,
      sha256: null,
      securityError: err instanceof Error ? err.message : String(err),
    };
  }

  try {
    if (options.uploadsADirExists) {
      const resA = resolveContainedSourceFile(options.uploadsADir, options.relativePath);
      if (resA.status === "ok" && resA.canonicalPath) {
        const digest = readBytesFromValidatedDescriptor(resA.canonicalPath, {
          expectedSizeBytes: resA.sizeBytes,
          expectedIno: resA.ino,
        });
        return {
          sourceDisk: "installation_a",
          sourceBaseDir: path.resolve(options.uploadsADir),
          resolvedDiskPath: resA.canonicalPath,
          sizeBytes: digest.sizeBytes,
          sha256: digest.sha256,
        };
      }
    }

    if (options.allowInstallationB && options.uploadsBDirExists) {
      const resB = resolveContainedSourceFile(options.uploadsBDir, options.relativePath);
      if (resB.status === "ok" && resB.canonicalPath) {
        const digest = readBytesFromValidatedDescriptor(resB.canonicalPath, {
          expectedSizeBytes: resB.sizeBytes,
          expectedIno: resB.ino,
        });
        return {
          sourceDisk: "installation_b_allowlisted",
          sourceBaseDir: path.resolve(options.uploadsBDir),
          resolvedDiskPath: resB.canonicalPath,
          sizeBytes: digest.sizeBytes,
          sha256: digest.sha256,
        };
      }
    }
  } catch (err) {
    return {
      sourceDisk: "missing",
      sourceBaseDir: null,
      resolvedDiskPath: null,
      sizeBytes: null,
      sha256: null,
      securityError: err instanceof Error ? err.message : String(err),
    };
  }

  return {
    sourceDisk: "missing",
    sourceBaseDir: null,
    resolvedDiskPath: null,
    sizeBytes: null,
    sha256: null,
  };
}

function validateMimeCompatibility(relativePath: string, wpMimeType: string): string | null {
  const ext = getLowerExtension(relativePath);
  if (!ext) return null;
  if (HIGH_RISK_SCRIPT_EXTENSIONS.has(ext)) {
    return `Forbidden high-risk extension ".${ext}" on "${relativePath}"`;
  }
  const expectedMime = EXPECTED_SAFE_MEDIA_MIME_MAP[ext];
  if (expectedMime && wpMimeType && wpMimeType.toLowerCase() !== expectedMime) {
    return `MIME mismatch on "${relativePath}": DB="${wpMimeType}", expected=${expectedMime}`;
  }
  return null;
}

export function resolveBlogMediaPlans(params: {
  attachments: ImporterWpRawPost[];
  postmeta: WpRawPostMeta[];
  uploadsADir: string;
  uploadsBDir: string;
}): MediaResolutionSummary {
  const pathPresentIncludingSymlink = (targetDir: string) => {
    if (!targetDir) return false;
    try {
      fs.lstatSync(targetDir);
      return true;
    } catch {
      return false;
    }
  };
  const uploadsADirExists = pathPresentIncludingSymlink(params.uploadsADir);
  const uploadsBDirExists = pathPresentIncludingSymlink(params.uploadsBDir);

  const metaByAttachment = new Map<number, Map<string, string>>();
  for (const row of params.postmeta) {
    if (!row.meta_key) continue;
    let map = metaByAttachment.get(row.post_id);
    if (!map) {
      map = new Map<string, string>();
      metaByAttachment.set(row.post_id, map);
    }
    if (!map.has(row.meta_key)) {
      map.set(row.meta_key, row.meta_value ?? "");
    }
  }

  const plans: ResolvedBlogMediaPlan[] = [];
  let resolvedInstallationA = 0;
  let recoveredInstallationB = 0;
  let missingAttachments = 0;
  let securityBlocked = 0;
  let scaledPrimaryCount = 0;
  let originalImageCount = 0;
  let derivativeExpectedCount = 0;
  let derivativeResolvedCount = 0;
  let derivativeMissingCount = 0;
  let totalPrimaryBytes = 0;
  let totalResolvedBytes = 0;
  const missingAttachmentIds: number[] = [];
  const recoveredInstallationBPaths: string[] = [];

  for (const att of params.attachments) {
    const meta = metaByAttachment.get(att.ID) ?? new Map<string, string>();
    const rawAttachedFile = meta.get("_wp_attached_file")?.trim() || null;
    const rawMetadata = meta.get("_wp_attachment_metadata") ?? null;
    const altText = meta.get("_wp_attachment_image_alt")?.trim() || null;

    const warnings: string[] = [];
    const securityErrors: string[] = [];

    let parsedMeta: Record<string, unknown> | null = null;
    if (rawMetadata && isSerializedPhp(rawMetadata)) {
      if (containsSerializedPhpObject(rawMetadata)) {
        securityErrors.push(`Attachment #${att.ID} metadata contains rejected PHP object payload.`);
      } else {
        const decoded = safeParsePhpSerialized(rawMetadata);
        if (decoded && typeof decoded === "object" && !Array.isArray(decoded)) {
          parsedMeta = decoded as Record<string, unknown>;
        } else {
          warnings.push(`Attachment #${att.ID} metadata parse warning: unexpected or incomplete serialized structure.`);
        }
      }
    }

    const metaFile = typeof parsedMeta?.file === "string" ? parsedMeta.file : null;
    const guidRel = extractRelativePathFromGuid(att.guid);
    const chosenRelativeRaw = rawAttachedFile || metaFile || guidRel;
    const originalRelativePath = chosenRelativeRaw
      ? normalizePosixRelativePath(chosenRelativeRaw)
      : null;

    const fileName = originalRelativePath
      ? path.posix.basename(originalRelativePath)
      : att.post_title || `attachment-${att.ID}`;

    const mimeType = att.post_mime_type?.trim() || "application/octet-stream";
    const metaWidth = parsePositiveInt(parsedMeta?.width);
    const metaHeight = parsePositiveInt(parsedMeta?.height);
    const metaFilesize = parsePositiveInt(parsedMeta?.filesize);
    const uploadedAt = parseWpDateNullable(att.post_date_gmt) ?? parseWpDateNullable(att.post_date);
    const wpParentPostId = att.post_parent > 0 ? att.post_parent : null;

    if (!originalRelativePath) {
      missingAttachments++;
      missingAttachmentIds.push(att.ID);
      warnings.push(`Attachment #${att.ID} has no _wp_attached_file, metadata.file, or guid upload path.`);
      plans.push({
        wpAttachmentId: att.ID,
        wpParentPostId,
        wpGuid: att.guid || null,
        fileName,
        originalRelativePath: null,
        originalUrl: att.guid || null,
        storageKey: null,
        publicPath: null,
        mimeType,
        sizeBytes: metaFilesize,
        width: metaWidth,
        height: metaHeight,
        sha256: null,
        altText,
        caption: att.post_excerpt?.trim() || null,
        description: att.post_content?.trim() || null,
        wpAttachmentMetaRaw: rawMetadata,
        uploadedAt,
        copyStatus: "MISSING_SOURCE",
        sourceDisk: "missing",
        primaryDiskPath: null,
        isScaledPrimary: false,
        originalImageVariant: null,
        derivativeVariants: [],
        warnings,
        securityErrors,
      });
      continue;
    }

    const mimeCheckWarning = validateMimeCompatibility(originalRelativePath, mimeType);
    if (mimeCheckWarning) {
      if (mimeCheckWarning.includes("Forbidden high-risk extension")) {
        securityErrors.push(mimeCheckWarning);
      } else {
        warnings.push(mimeCheckWarning);
      }
    }

    let storageKey: string | null = null;
    try {
      storageKey = buildSafeBlogStorageKey(originalRelativePath);
    } catch (err) {
      securityErrors.push(err instanceof Error ? err.message : String(err));
    }

    const allowlistedForB = ALLOWLISTED_B_SET.has(originalRelativePath);
    const primaryDiskRes =
      securityErrors.length > 0
        ? {
            sourceDisk: "missing" as MediaResolutionSource,
            sourceBaseDir: null,
            resolvedDiskPath: null,
            sizeBytes: null,
            sha256: null,
            securityError: securityErrors[0],
          }
        : resolveSingleVariantFile({
            relativePath: originalRelativePath,
            uploadsADir: params.uploadsADir,
            uploadsADirExists,
            uploadsBDir: params.uploadsBDir,
            uploadsBDirExists,
            allowInstallationB: allowlistedForB,
          });

    if (primaryDiskRes.securityError && !securityErrors.includes(primaryDiskRes.securityError)) {
      securityErrors.push(primaryDiskRes.securityError);
    }

    const isScaledPrimary =
      /-scaled\.[a-zA-Z0-9]+$/i.test(originalRelativePath) ||
      typeof parsedMeta?.original_image === "string";
    if (isScaledPrimary) {
      scaledPrimaryCount++;
    }

    const dirPosix = path.posix.dirname(originalRelativePath);
    const joinSameDir = (childName: string) =>
      dirPosix === "." ? normalizePosixRelativePath(childName) : `${dirPosix}/${normalizePosixRelativePath(childName)}`;

    let originalImageVariant: ResolvedMediaVariant | null = null;
    if (typeof parsedMeta?.original_image === "string" && parsedMeta.original_image.trim()) {
      const origBase = parsedMeta.original_image.trim();
      const origRel = joinSameDir(origBase);
      originalImageCount++;
      try {
        const origKey = buildSafeBlogStorageKey(origRel);
        const origRes = resolveSingleVariantFile({
          relativePath: origRel,
          uploadsADir: params.uploadsADir,
          uploadsADirExists,
          uploadsBDir: params.uploadsBDir,
          uploadsBDirExists,
          allowInstallationB: allowlistedForB,
        });
        if (origRes.securityError && !securityErrors.includes(origRes.securityError)) {
          securityErrors.push(origRes.securityError);
        }
        originalImageVariant = {
          kind: "original_image",
          fileName: path.posix.basename(origRel),
          relativePath: origRel,
          storageKey: origKey,
          publicPath: buildLegacyBlogPublicPath(origRel),
          mimeType,
          width: null,
          height: null,
          expectedSizeBytes: null,
          actualSizeBytes: origRes.sizeBytes,
          sha256: origRes.sha256,
          sourceDisk: origRes.sourceDisk,
          sourceBaseDir: origRes.sourceBaseDir,
          resolvedDiskPath: origRes.resolvedDiskPath,
          copyStatus: origRes.securityError
            ? "FAILED"
            : origRes.resolvedDiskPath
            ? "PENDING"
            : "MISSING_SOURCE",
          issue:
            origRes.securityError ??
            (origRes.resolvedDiskPath ? undefined : `original_image missing on staging disk: ${origRel}`),
        };
        if (origRes.sizeBytes) {
          totalResolvedBytes += origRes.sizeBytes;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        securityErrors.push(msg);
      }
    }

    const derivativeVariants: ResolvedMediaVariant[] = [];
    const sizesObj = parsedMeta?.sizes;
    if (sizesObj && typeof sizesObj === "object" && !Array.isArray(sizesObj)) {
      for (const [sizeKey, rawEntry] of Object.entries(sizesObj as Record<string, unknown>)) {
        if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) continue;
        const entry = rawEntry as Record<string, unknown>;
        if (typeof entry.file !== "string" || !entry.file.trim()) continue;
        // Guard against traversal in metadata sizes.file (must be filename within same year/month dir)
        const childBase = path.posix.basename(entry.file.trim());
        const derivRel = joinSameDir(childBase);
        derivativeExpectedCount++;

        let derivKey: string;
        try {
          if (entry.file.includes("/") || entry.file.includes("\\") || entry.file.includes("..")) {
            throw new Error(`Unsafe derivative filename rejected for attachment #${att.ID}: "${entry.file}"`);
          }
          derivKey = buildSafeBlogStorageKey(derivRel);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          securityErrors.push(msg);
          derivativeMissingCount++;
          continue;
        }

        const derivRes = resolveSingleVariantFile({
          relativePath: derivRel,
          uploadsADir: params.uploadsADir,
          uploadsADirExists,
          uploadsBDir: params.uploadsBDir,
          uploadsBDirExists,
          allowInstallationB: allowlistedForB,
        });

        if (derivRes.securityError && !securityErrors.includes(derivRes.securityError)) {
          securityErrors.push(derivRes.securityError);
        }

        const expectedSize = parsePositiveInt(entry.filesize);
        if (derivRes.resolvedDiskPath) {
          derivativeResolvedCount++;
          if (derivRes.sizeBytes) totalResolvedBytes += derivRes.sizeBytes;
        } else {
          derivativeMissingCount++;
        }

        derivativeVariants.push({
          kind: "derivative",
          sizeKey,
          fileName: childBase,
          relativePath: derivRel,
          storageKey: derivKey,
          publicPath: buildLegacyBlogPublicPath(derivRel),
          mimeType: typeof entry["mime-type"] === "string" ? entry["mime-type"] : mimeType,
          width: parsePositiveInt(entry.width),
          height: parsePositiveInt(entry.height),
          expectedSizeBytes: expectedSize,
          actualSizeBytes: derivRes.sizeBytes,
          sha256: derivRes.sha256,
          sourceDisk: derivRes.sourceDisk,
          sourceBaseDir: derivRes.sourceBaseDir,
          resolvedDiskPath: derivRes.resolvedDiskPath,
          copyStatus: derivRes.securityError
            ? "FAILED"
            : derivRes.resolvedDiskPath
            ? "PENDING"
            : "MISSING_SOURCE",
          issue:
            derivRes.securityError ??
            (derivRes.resolvedDiskPath ? undefined : `Derivative (${sizeKey}) missing on disk: ${derivRel}`),
        });
      }
    }

    let copyStatus: ResolvedBlogMediaPlan["copyStatus"] = "PENDING";
    if (securityErrors.length > 0) {
      copyStatus = "FAILED";
      securityBlocked++;
    } else if (!primaryDiskRes.resolvedDiskPath) {
      copyStatus = "MISSING_SOURCE";
      missingAttachments++;
      missingAttachmentIds.push(att.ID);
      warnings.push(
        `Attachment #${att.ID} primary file missing on Disk A${
          allowlistedForB ? " and allowlisted Disk B" : ""
        }: ${originalRelativePath}`
      );
    } else if (primaryDiskRes.sourceDisk === "installation_a") {
      resolvedInstallationA++;
    } else if (primaryDiskRes.sourceDisk === "installation_b_allowlisted") {
      recoveredInstallationB++;
      recoveredInstallationBPaths.push(originalRelativePath);
    }

    if (primaryDiskRes.sizeBytes !== null) {
      totalPrimaryBytes += primaryDiskRes.sizeBytes;
      totalResolvedBytes += primaryDiskRes.sizeBytes;
    }

    plans.push({
      wpAttachmentId: att.ID,
      wpParentPostId,
      wpGuid: att.guid || null,
      fileName,
      originalRelativePath,
      originalUrl: att.guid || null,
      storageKey,
      publicPath: buildLegacyBlogPublicPath(originalRelativePath),
      mimeType,
      sizeBytes: primaryDiskRes.sizeBytes ?? metaFilesize,
      width: metaWidth,
      height: metaHeight,
      sha256: primaryDiskRes.sha256,
      altText,
      caption: att.post_excerpt?.trim() || null,
      description: att.post_content?.trim() || null,
      wpAttachmentMetaRaw: rawMetadata,
      uploadedAt,
      copyStatus,
      sourceDisk: primaryDiskRes.sourceDisk,
      sourceBaseDir: primaryDiskRes.sourceBaseDir,
      primaryDiskPath: primaryDiskRes.resolvedDiskPath,
      isScaledPrimary,
      originalImageVariant,
      derivativeVariants,
      warnings,
      securityErrors,
    });
  }

  return {
    totalAttachments: params.attachments.length,
    resolvedInstallationA,
    recoveredInstallationB,
    missingAttachments,
    securityBlocked,
    scaledPrimaryCount,
    originalImageCount,
    derivativeExpectedCount,
    derivativeResolvedCount,
    derivativeMissingCount,
    totalPrimaryBytes,
    totalResolvedBytes,
    missingAttachmentIds,
    recoveredInstallationBPaths,
    uploadsADirExists,
    uploadsBDirExists,
    plans,
  };
}

export class BlogMediaCopier {
  private providerPromise: Promise<StorageProvider> | null = null;
  private readonly customProvider?: StorageProvider;

  constructor(provider?: StorageProvider) {
    this.customProvider = provider;
  }

  private async getProvider(): Promise<StorageProvider> {
    if (this.customProvider) return this.customProvider;
    if (!this.providerPromise) {
      this.providerPromise = import("../../src/server/media/provider").then((m) =>
        m.getStorageProvider()
      );
    }
    return this.providerPromise;
  }

  private async copySingleFile(
    params: {
      wpAttachmentId: number;
      relativePath: string;
      storageKey: string;
      sourceBaseDir?: string | null;
      sourceDiskPath: string | null;
      expectedSha256: string | null;
      expectedSizeBytes: number | null;
      mimeType: string;
    },
    seenInBatch?: Map<string, { wpAttachmentId: number; sha256: string; sizeBytes: number }>
  ): Promise<MediaCopyItemResult> {
    assertSafeMediaRelativePath(params.relativePath);
    const safeKey = sanitizeStorageKey(params.storageKey);

    if (!params.sourceDiskPath) {
      return {
        wpAttachmentId: params.wpAttachmentId,
        relativePath: params.relativePath,
        storageKey: safeKey,
        status: "MISSING_SOURCE",
        sha256: null,
        sizeBytes: null,
        reason: "Resolved staging source file not found on disk.",
      };
    }

    let bytes: Buffer;
    let sourceSha: string;
    try {
      let validatedTargetPath: string;
      let expectedIno: number | undefined;
      if (params.sourceBaseDir) {
        const rechecked = resolveContainedSourceFile(params.sourceBaseDir, params.relativePath);
        if (rechecked.status !== "ok" || !rechecked.canonicalPath) {
          return {
            wpAttachmentId: params.wpAttachmentId,
            relativePath: params.relativePath,
            storageKey: safeKey,
            status: "MISSING_SOURCE",
            sha256: null,
            sizeBytes: null,
            reason: "Resolved staging source file not found on disk.",
          };
        }
        if (path.resolve(rechecked.canonicalPath) !== path.resolve(params.sourceDiskPath)) {
          return {
            wpAttachmentId: params.wpAttachmentId,
            relativePath: params.relativePath,
            storageKey: safeKey,
            status: "FAILED",
            sha256: null,
            sizeBytes: null,
            reason: "Source canonical path changed between resolution and copy; refusing read.",
          };
        }
        validatedTargetPath = rechecked.canonicalPath;
        expectedIno = rechecked.ino;
      } else {
        const absTarget = path.resolve(params.sourceDiskPath);
        const parentDir = path.dirname(absTarget);
        const parentLst = fs.lstatSync(parentDir);
        if (parentLst.isSymbolicLink() || !parentLst.isDirectory()) {
          throw new Error(`Refusing symlinked or non-directory parent for "${absTarget}".`);
        }
        const leafLst = fs.lstatSync(absTarget);
        if (leafLst.isSymbolicLink() || !leafLst.isFile()) {
          throw new Error(`Refusing symlinked or non-regular source file "${absTarget}".`);
        }
        const canonicalParent = fs.realpathSync(parentDir);
        const canonicalLeaf = fs.realpathSync(absTarget);
        const relBack = path.relative(canonicalParent, canonicalLeaf);
        if (!relBack || relBack.startsWith("..") || path.isAbsolute(relBack)) {
          throw new Error(`Source file "${absTarget}" escaped canonical parent directory.`);
        }
        validatedTargetPath = canonicalLeaf;
        expectedIno = leafLst.ino;
      }

      const readRes = readBytesFromValidatedDescriptor(validatedTargetPath, {
        expectedSizeBytes: params.expectedSizeBytes,
        expectedIno,
      });
      bytes = readRes.bytes;
      sourceSha = readRes.sha256;
    } catch (err: any) {
      if (err?.code === "ENOENT" || err?.code === "ENOTDIR") {
        return {
          wpAttachmentId: params.wpAttachmentId,
          relativePath: params.relativePath,
          storageKey: safeKey,
          status: "MISSING_SOURCE",
          sha256: null,
          sizeBytes: null,
          reason: "Resolved staging source file not found on disk.",
        };
      }
      return {
        wpAttachmentId: params.wpAttachmentId,
        relativePath: params.relativePath,
        storageKey: safeKey,
        status: "FAILED",
        sha256: null,
        sizeBytes: null,
        reason: err instanceof Error ? err.message : String(err),
      };
    }

    if (params.expectedSha256 && sourceSha !== params.expectedSha256) {
      return {
        wpAttachmentId: params.wpAttachmentId,
        relativePath: params.relativePath,
        storageKey: safeKey,
        status: "FAILED",
        sha256: sourceSha,
        sizeBytes: bytes.byteLength,
        reason: "Source file changed between resolution and copy (SHA-256 mismatch).",
      };
    }

    const provider = await this.getProvider();

    // Intra-batch deduplication & fail-closed conflict guard for shared storageKeys
    const prior = seenInBatch?.get(safeKey);
    if (prior) {
      if (prior.sha256 !== sourceSha || prior.sizeBytes !== bytes.byteLength) {
        return {
          wpAttachmentId: params.wpAttachmentId,
          relativePath: params.relativePath,
          storageKey: safeKey,
          status: "FAILED",
          sha256: sourceSha,
          sizeBytes: bytes.byteLength,
          reason: `Storage key "${safeKey}" conflicts within batch against attachment #${prior.wpAttachmentId} (different SHA-256/size); refusing silent overwrite.`,
        };
      }
      const verified = await provider.verifyIntegrity(safeKey, bytes.byteLength, sourceSha);
      if (verified.valid) {
        return {
          wpAttachmentId: params.wpAttachmentId,
          relativePath: params.relativePath,
          storageKey: safeKey,
          status: "VERIFIED",
          sha256: sourceSha,
          sizeBytes: bytes.byteLength,
        };
      }
    }

    const alreadyExists = await provider.exists(safeKey);
    if (alreadyExists) {
      const existingIntegrity = await provider.verifyIntegrity(safeKey, bytes.byteLength, sourceSha);
      if (existingIntegrity.valid) {
        seenInBatch?.set(safeKey, {
          wpAttachmentId: params.wpAttachmentId,
          sha256: sourceSha,
          sizeBytes: bytes.byteLength,
        });
        return {
          wpAttachmentId: params.wpAttachmentId,
          relativePath: params.relativePath,
          storageKey: safeKey,
          status: "VERIFIED",
          sha256: sourceSha,
          sizeBytes: bytes.byteLength,
        };
      }
      // Also check direct sha256 if verifyIntegrity only read stat without hash
      const existingBytes = await provider.read(safeKey);
      const existingSha = createHash("sha256").update(existingBytes).digest("hex");
      if (existingSha === sourceSha && existingBytes.byteLength === bytes.byteLength) {
        seenInBatch?.set(safeKey, {
          wpAttachmentId: params.wpAttachmentId,
          sha256: sourceSha,
          sizeBytes: bytes.byteLength,
        });
        return {
          wpAttachmentId: params.wpAttachmentId,
          relativePath: params.relativePath,
          storageKey: safeKey,
          status: "VERIFIED",
          sha256: sourceSha,
          sizeBytes: bytes.byteLength,
        };
      }
      return {
        wpAttachmentId: params.wpAttachmentId,
        relativePath: params.relativePath,
        storageKey: safeKey,
        status: "FAILED",
        sha256: existingSha,
        sizeBytes: existingBytes.byteLength,
        reason: `Destination already exists at "${safeKey}" with different content/SHA-256; refusing silent overwrite.`,
      };
    }

    const saved = await provider.save(safeKey, bytes, params.mimeType);
    if (saved.sha256 !== sourceSha || saved.sizeBytes !== bytes.byteLength) {
      return {
        wpAttachmentId: params.wpAttachmentId,
        relativePath: params.relativePath,
        storageKey: safeKey,
        status: "FAILED",
        sha256: saved.sha256,
        sizeBytes: saved.sizeBytes,
        reason: "Post-write storage verification failed (SHA-256/size mismatch).",
      };
    }

    seenInBatch?.set(safeKey, {
      wpAttachmentId: params.wpAttachmentId,
      sha256: saved.sha256,
      sizeBytes: saved.sizeBytes,
    });

    return {
      wpAttachmentId: params.wpAttachmentId,
      relativePath: params.relativePath,
      storageKey: safeKey,
      status: "COPIED",
      sha256: saved.sha256,
      sizeBytes: saved.sizeBytes,
    };
  }

  async copyPlans(
    plans: ResolvedBlogMediaPlan[],
    options: { copyVariants?: boolean } = {}
  ): Promise<MediaCopyBatchResult> {
    const items: MediaCopyItemResult[] = [];
    const seenInBatch = new Map<string, { wpAttachmentId: number; sha256: string; sizeBytes: number }>();
    let attemptedFiles = 0;
    let copiedFiles = 0;
    let verifiedExistingFiles = 0;
    let missingSourceFiles = 0;
    let failedFiles = 0;

    const record = (item: MediaCopyItemResult) => {
      attemptedFiles++;
      items.push(item);
      if (item.status === "COPIED") copiedFiles++;
      else if (item.status === "VERIFIED") verifiedExistingFiles++;
      else if (item.status === "MISSING_SOURCE") missingSourceFiles++;
      else failedFiles++;
    };

    for (const plan of plans) {
      if (plan.securityErrors.length > 0 || !plan.originalRelativePath || !plan.storageKey) {
        record({
          wpAttachmentId: plan.wpAttachmentId,
          relativePath: plan.originalRelativePath ?? "(none)",
          storageKey: plan.storageKey ?? "(invalid)",
          status: plan.securityErrors.length > 0 ? "FAILED" : "MISSING_SOURCE",
          sha256: null,
          sizeBytes: null,
          reason: plan.securityErrors[0] ?? plan.warnings[0] ?? "Unresolvable media attachment.",
        });
        continue;
      }

      const primaryResult = await this.copySingleFile(
        {
          wpAttachmentId: plan.wpAttachmentId,
          relativePath: plan.originalRelativePath,
          storageKey: plan.storageKey,
          sourceBaseDir: plan.sourceBaseDir,
          sourceDiskPath: plan.primaryDiskPath,
          expectedSha256: plan.sha256,
          expectedSizeBytes: plan.sizeBytes,
          mimeType: plan.mimeType,
        },
        seenInBatch
      );
      plan.copyStatus = primaryResult.status;
      record(primaryResult);

      if (options.copyVariants !== false) {
        if (plan.originalImageVariant) {
          const origResult = await this.copySingleFile(
            {
              wpAttachmentId: plan.wpAttachmentId,
              relativePath: plan.originalImageVariant.relativePath,
              storageKey: plan.originalImageVariant.storageKey,
              sourceBaseDir: plan.originalImageVariant.sourceBaseDir,
              sourceDiskPath: plan.originalImageVariant.resolvedDiskPath,
              expectedSha256: plan.originalImageVariant.sha256,
              expectedSizeBytes: plan.originalImageVariant.actualSizeBytes,
              mimeType: plan.originalImageVariant.mimeType,
            },
            seenInBatch
          );
          plan.originalImageVariant.copyStatus = origResult.status;
          record(origResult);
        }

        for (const deriv of plan.derivativeVariants) {
          const derivResult = await this.copySingleFile(
            {
              wpAttachmentId: plan.wpAttachmentId,
              relativePath: deriv.relativePath,
              storageKey: deriv.storageKey,
              sourceBaseDir: deriv.sourceBaseDir,
              sourceDiskPath: deriv.resolvedDiskPath,
              expectedSha256: deriv.sha256,
              expectedSizeBytes: deriv.actualSizeBytes,
              mimeType: deriv.mimeType,
            },
            seenInBatch
          );
          deriv.copyStatus = derivResult.status;
          record(derivResult);
        }
      }
    }

    return {
      attemptedFiles,
      copiedFiles,
      verifiedExistingFiles,
      missingSourceFiles,
      failedFiles,
      items,
    };
  }
}
