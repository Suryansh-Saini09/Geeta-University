if (typeof window !== "undefined") {
  throw new Error("This module can only be executed on the server.");
}

import { constants as fsConstants, type Stats } from "node:fs";
import { mkdir, unlink, writeFile, stat, rename, lstat, realpath, open, type FileHandle } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { Readable } from "node:stream";
import { env } from "@/lib/env";
import { serverLogger } from "@/lib/security/logger";

export class UnsafeMediaPathError extends Error {
  readonly code = "ELOOP";
  readonly statusCode = 403;

  constructor(message = "Unsafe media path rejected.") {
    super(message);
    this.name = "UnsafeMediaPathError";
  }
}

export type StorageDriverType = "local" | "s3";

export interface StorageMetadata {
  sizeBytes: number;
  mimeType?: string;
  sha256?: string;
  updatedAt?: Date;
}

export interface StreamResult {
  stream: NodeJS.ReadableStream | ReadableStream;
  contentLength: number;
  totalLength: number;
  contentRange?: string;
  mimeType?: string;
  etag?: string;
}

export interface StorageSaveResult {
  key: string;
  url: string;
  sizeBytes: number;
  sha256: string;
}

export interface StorageProvider {
  readonly driver: StorageDriverType;
  save(key: string, bytes: Buffer, mimeType: string): Promise<StorageSaveResult>;
  read(key: string): Promise<Buffer>;
  readStream(key: string, range?: { start: number; end: number }): Promise<StreamResult>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
  getPhysicalPath(key: string): string;
  getMetadata(key: string): Promise<StorageMetadata | null>;
  verifyIntegrity(
    key: string,
    expectedSize?: number,
    expectedSha256?: string
  ): Promise<{ valid: boolean; reason?: string; sizeBytes?: number; sha256?: string }>;
}

/**
 * Validates that a storage key is safe against path traversal.
 * Permits alphanumeric, dashes, underscores, periods, and forward slashes.
 */
export function sanitizeStorageKey(key: string): string {
  if (!key || typeof key !== "string") {
    throw new Error("Storage key must be a non-empty string.");
  }
  if (key.includes("\0")) {
    throw new Error("Invalid storage key: Path traversal or null byte detected.");
  }
  if (key.startsWith("/") || key.startsWith("\\")) {
    throw new Error("Invalid storage key: Path traversal or absolute path detected.");
  }
  const normalized = key.replace(/\\/g, "/");

  // Prevent path traversal and protocol injection
  if (
    normalized.includes("..") ||
    normalized.includes("://") ||
    normalized.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalized)
  ) {
    throw new Error("Invalid storage key: Path traversal or protocol injection detected.");
  }

  // Only permit safe characters: alphanumeric, dashes, underscores, slashes, and periods
  if (!/^[a-zA-Z0-9_\-\.\/]+$/.test(normalized)) {
    throw new Error("Invalid storage key: Contains illegal characters.");
  }

  const segments = normalized.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new Error("Invalid storage key: Path traversal segment detected.");
  }

  return normalized;
}

/**
 * Resolves and validates the active storage root directory dynamically at runtime.
 * Strips surrounding quotes, validates absolute paths, and guards against ephemeral storage in production.
 */
export function resolveStorageRoot(customDir?: string): { rootDir: string; error?: string } {
  if (customDir && customDir.trim()) {
    const sanitized = customDir.trim().replace(/^["']|["']$/g, "").trim();
    return { rootDir: path.resolve(sanitized) };
  }

  // Always read from process.env dynamically at runtime
  let raw = (
    process.env.MEDIA_STORAGE_ROOT ||
    process.env.MEDIA_STORAGE_DIR ||
    env.MEDIA_STORAGE_ROOT ||
    env.MEDIA_STORAGE_DIR ||
    ""
  ).trim();

  // Strip single or double quotes (e.g. from copy-pasting into Hostinger UI)
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    raw = raw.slice(1, -1).trim();
  }

  const isProduction = process.env.NODE_ENV === "production";

  if (!raw) {
    if (isProduction) {
      return {
        rootDir: "",
        error: "CRITICAL: MEDIA_STORAGE_ROOT environment variable is not configured in production. Ephemeral storage is prohibited to prevent data loss.",
      };
    }
    // Safe default for local development only
    return { rootDir: path.resolve(process.cwd(), "storage", "media") };
  }

  const resolved = path.resolve(raw);

  if (isProduction && !path.isAbsolute(raw)) {
    return {
      rootDir: resolved,
      error: `CRITICAL: MEDIA_STORAGE_ROOT must be an absolute path in production (e.g. /home/u232028417/media_storage). Received: "${raw}".`,
    };
  }

  return { rootDir: resolved };
}

/**
 * Local Filesystem Provider
 * Writes to persistent storage directory (outside deployment build dir).
 * Falls back to public repository folder for read compatibility with pre-existing assets.
 */
export class LocalStorageProvider implements StorageProvider {
  readonly driver: StorageDriverType = "local";
  private customDir?: string;

  constructor(customDir?: string) {
    this.customDir = customDir;
  }

  getBaseDir(): string {
    const { rootDir, error } = resolveStorageRoot(this.customDir);
    if (error) {
      throw new Error(error);
    }
    return rootDir;
  }

  private resolvePath(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    const baseDir = this.getBaseDir();
    const fullPath = path.resolve(baseDir, safeKey);
    const relative = path.relative(baseDir, fullPath);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error("Invalid storage key: Path traversal violation.");
    }
    return fullPath;
  }

  /**
   * Walks every relative path component from `rootDir` down to `safeRelKey`,
   * enforcing `lstat()` checks (no symlinks / Windows reparse points) and `realpath()`
   * containment inside canonical `rootDir`.
   */
  private async inspectContainedFile(
    rootDir: string,
    safeRelKey: string
  ): Promise<
    | { status: "missing" }
    | { status: "ok"; baseReal: string; targetPath: string; realTargetPath: string }
  > {
    let baseLst: Stats;
    let baseReal: string;
    try {
      baseLst = await lstat(rootDir);
      if (baseLst.isSymbolicLink() || !baseLst.isDirectory()) {
        throw new UnsafeMediaPathError("Media storage root cannot be a symbolic link or non-directory.");
      }
      baseReal = await realpath(rootDir);
    } catch (err: any) {
      if (err instanceof UnsafeMediaPathError) throw err;
      if (err?.code === "ENOENT" || err?.code === "ENOTDIR") {
        return { status: "missing" };
      }
      throw err;
    }

    const segments = safeRelKey.split("/");
    let current = rootDir;
    for (let i = 0; i < segments.length; i += 1) {
      current = path.join(current, segments[i]);
      let lst: Stats;
      try {
        lst = await lstat(current);
      } catch (err: any) {
        if (err?.code === "ENOENT" || err?.code === "ENOTDIR") {
          return { status: "missing" };
        }
        throw err;
      }

      if (lst.isSymbolicLink()) {
        throw new UnsafeMediaPathError("Symbolic link or reparse point detected inside storage path.");
      }

      const isLeaf = i === segments.length - 1;
      if (!isLeaf && !lst.isDirectory()) {
        return { status: "missing" };
      }
      if (isLeaf && !lst.isFile()) {
        throw new UnsafeMediaPathError("Target storage entry is not a regular file.");
      }
    }

    const realTargetPath = await realpath(current);
    const relBack = path.relative(baseReal, realTargetPath);
    if (!relBack || relBack.startsWith("..") || path.isAbsolute(relBack)) {
      throw new UnsafeMediaPathError("Resolved storage path escaped canonical root containment.");
    }

    return {
      status: "ok",
      baseReal,
      targetPath: current,
      realTargetPath,
    };
  }

  /**
   * Verifies every existing directory component inside `rootDir` prior to writes (`save`) or deletes.
   */
  private async assertExistingParentDirsNoSymlinks(rootDir: string, safeRelKey: string): Promise<void> {
    if (safeRelKey.split("/").length <= 1) return;
    let baseLst: Stats;
    try {
      baseLst = await lstat(rootDir);
      if (baseLst.isSymbolicLink() || !baseLst.isDirectory()) {
        throw new UnsafeMediaPathError("Media storage root cannot be a symbolic link.");
      }
    } catch (err: any) {
      if (err?.code === "ENOENT") return;
      throw err;
    }

    const baseReal = await realpath(rootDir);
    const dirSegments = safeRelKey.split("/").slice(0, -1);
    let current = rootDir;
    for (const seg of dirSegments) {
      current = path.join(current, seg);
      try {
        const lst = await lstat(current);
        if (lst.isSymbolicLink() || !lst.isDirectory()) {
          throw new UnsafeMediaPathError("Unsafe directory or symbolic link in storage hierarchy.");
        }
        const realDir = await realpath(current);
        const relBack = path.relative(baseReal, realDir);
        if (!relBack || relBack.startsWith("..") || path.isAbsolute(relBack)) {
          throw new UnsafeMediaPathError("Directory path escaped canonical storage root.");
        }
      } catch (err: any) {
        if (err?.code === "ENOENT") break;
        throw err;
      }
    }
  }

  /**
   * Legacy `public/` fallback is intentionally disabled for `blog-uploads/` so missing blog
   * assets in MEDIA_STORAGE_ROOT can never fall back into repository `public/` directories.
   */
  private resolveFallbackCandidateKeys(safeKey: string): Array<{ baseDir: string; relKey: string }> {
    if (safeKey.startsWith("blog-uploads/")) {
      return [];
    }
    const publicDir = path.join(process.cwd(), "public");
    const relKeys = [
      safeKey,
      ...(safeKey.startsWith("uploads/") ? [safeKey.replace(/^uploads\//, "")] : [`uploads/${safeKey}`]),
    ];
    return [...new Set(relKeys)].map((relKey) => ({ baseDir: publicDir, relKey }));
  }

  private async openSafeReadHandleForKey(key: string): Promise<{
    handle: FileHandle;
    fdStat: Stats;
    resolvedKeyForMime: string;
  }> {
    const safeKey = sanitizeStorageKey(key);
    const baseDir = this.getBaseDir();

    const tryOpen = async (rootDir: string, relKey: string) => {
      const inspected = await this.inspectContainedFile(rootDir, relKey);
      if (inspected.status === "missing") return null;

      const flags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0);
      let handle: FileHandle;
      try {
        handle = await open(inspected.realTargetPath, flags);
      } catch (err: any) {
        if (err?.code === "ELOOP") {
          throw new UnsafeMediaPathError("Symbolic link refused during file open.");
        }
        if (err?.code === "ENOENT") {
          return null;
        }
        throw err;
      }

      try {
        const fdStat = await handle.stat();
        if (!fdStat.isFile()) {
          throw new UnsafeMediaPathError("Opened storage descriptor is not a regular file.");
        }
        return { handle, fdStat, resolvedKeyForMime: relKey };
      } catch (err) {
        await handle.close().catch(() => {});
        throw err;
      }
    };

    const primary = await tryOpen(baseDir, safeKey);
    if (primary) return primary;

    for (const candidate of this.resolveFallbackCandidateKeys(safeKey)) {
      const fallback = await tryOpen(candidate.baseDir, candidate.relKey);
      if (fallback) return fallback;
    }

    const notFoundErr = new Error(`ENOENT: media storage object not found: ${safeKey}`) as NodeJS.ErrnoException;
    notFoundErr.code = "ENOENT";
    throw notFoundErr;
  }

  getPublicUrl(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    if (env.MEDIA_STORAGE_PUBLIC_URL) {
      return `${env.MEDIA_STORAGE_PUBLIC_URL.replace(/\/+$/, "")}/${safeKey}`;
    }
    // If the key already starts with uploads/, preserve the /uploads/ public route
    if (safeKey.startsWith("uploads/")) {
      return `/${safeKey}`;
    }
    return `/api/media/${safeKey}`;
  }

  async save(key: string, bytes: Buffer, _mimeType: string): Promise<StorageSaveResult> {
    const safeKey = sanitizeStorageKey(key);
    const baseDir = this.getBaseDir();
    const fullPath = this.resolvePath(safeKey);
    await this.assertExistingParentDirsNoSymlinks(baseDir, safeKey);

    try {
      const leafLst = await lstat(fullPath);
      if (leafLst.isSymbolicLink()) {
        throw new UnsafeMediaPathError("Refusing to overwrite symbolic link in media storage.");
      }
    } catch (err: any) {
      if (err?.code !== "ENOENT") throw err;
    }

    const targetDir = path.dirname(fullPath);

    await mkdir(targetDir, { recursive: true });

    // Atomic write via staging file
    const stagingPath = `${fullPath}.tmp.${Date.now()}.${randomUUID().slice(0, 8)}`;
    const sha256 = createHash("sha256").update(bytes).digest("hex");

    try {
      await writeFile(stagingPath, bytes);
      const s = await stat(stagingPath);
      if (s.size !== bytes.length) {
        throw new Error(`Written size mismatch: expected ${bytes.length}, wrote ${s.size}`);
      }
      // Overwrite target atomically
      await rename(stagingPath, fullPath).catch(async () => {
        // Fallback for cross-device renames if temporary file on different volume
        await writeFile(fullPath, bytes, { flag: "w" });
        await unlink(stagingPath).catch(() => {});
      });
    } finally {
      try {
        await unlink(stagingPath);
      } catch {}
    }

    return {
      key: safeKey,
      url: this.getPublicUrl(safeKey),
      sizeBytes: bytes.length,
      sha256,
    };
  }

  async read(key: string): Promise<Buffer> {
    const { handle } = await this.openSafeReadHandleForKey(key);
    try {
      return await handle.readFile();
    } finally {
      await handle.close().catch(() => {});
    }
  }

  async readStream(key: string, range?: { start: number; end: number }): Promise<StreamResult> {
    const { handle, fdStat } = await this.openSafeReadHandleForKey(key);
    const totalLength = fdStat.size;
    const etag = `W/"${totalLength}-${fdStat.mtime.getTime()}"`;

    try {
      if (range) {
        const start = Math.max(0, range.start);
        const end = Math.min(totalLength - 1, range.end);
        const contentLength = Math.max(0, end - start + 1);
        if (totalLength === 0 || end < start) {
          await handle.close().catch(() => {});
          return {
            stream: Readable.from([]),
            contentLength: 0,
            totalLength,
            contentRange: `bytes 0-0/${totalLength}`,
            etag,
          };
        }
        const stream = handle.createReadStream({ start, end, autoClose: true });
        return {
          stream,
          contentLength,
          totalLength,
          contentRange: `bytes ${start}-${end}/${totalLength}`,
          etag,
        };
      }

      if (totalLength === 0) {
        await handle.close().catch(() => {});
        return {
          stream: Readable.from([]),
          contentLength: 0,
          totalLength: 0,
          etag,
        };
      }

      const stream = handle.createReadStream({ start: 0, end: totalLength - 1, autoClose: true });
      return {
        stream,
        contentLength: totalLength,
        totalLength,
        etag,
      };
    } catch (err) {
      await handle.close().catch(() => {});
      throw err;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const { handle } = await this.openSafeReadHandleForKey(key);
      await handle.close().catch(() => {});
      return true;
    } catch (err: any) {
      if (err?.code === "ENOENT") return false;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    const baseDir = this.getBaseDir();
    const inspected = await this.inspectContainedFile(baseDir, safeKey);
    if (inspected.status === "missing") return;
    await unlink(inspected.realTargetPath).catch((err: any) => {
      if (err?.code !== "ENOENT") throw err;
    });
  }

  getPhysicalPath(key: string): string {
    return this.resolvePath(key);
  }

  async getMetadata(key: string): Promise<StorageMetadata | null> {
    const ext = key.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "";
    const mimeMap: Record<string, string> = {
      webp: "image/webp",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      gif: "image/gif",
      svg: "image/svg+xml",
      avif: "image/avif",
      pdf: "application/pdf",
      mp4: "video/mp4",
      webm: "video/webm",
      mp3: "audio/mpeg",
      wav: "audio/wav",
    };

    try {
      const { handle, fdStat, resolvedKeyForMime } = await this.openSafeReadHandleForKey(key);
      try {
        const resolvedExt =
          resolvedKeyForMime.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || ext;
        return {
          sizeBytes: fdStat.size,
          updatedAt: fdStat.mtime,
          mimeType: mimeMap[resolvedExt] || mimeMap[ext] || undefined,
        };
      } finally {
        await handle.close().catch(() => {});
      }
    } catch (err: any) {
      if (err?.code === "ENOENT") return null;
      throw err;
    }
  }

  async verifyIntegrity(
    key: string,
    expectedSize?: number,
    expectedSha256?: string
  ): Promise<{ valid: boolean; reason?: string; sizeBytes?: number; sha256?: string }> {
    try {
      const meta = await this.getMetadata(key);
      if (!meta) {
        return { valid: false, reason: "FILE_MISSING" };
      }
      if (expectedSize !== undefined && meta.sizeBytes !== expectedSize) {
        return {
          valid: false,
          reason: `SIZE_MISMATCH (expected ${expectedSize}, actual ${meta.sizeBytes})`,
          sizeBytes: meta.sizeBytes,
        };
      }
      if (expectedSha256) {
        const bytes = await this.read(key);
        const actualSha = createHash("sha256").update(bytes).digest("hex");
        if (actualSha !== expectedSha256) {
          return {
            valid: false,
            reason: `CHECKSUM_MISMATCH (expected ${expectedSha256}, actual ${actualSha})`,
            sizeBytes: meta.sizeBytes,
            sha256: actualSha,
          };
        }
        return { valid: true, sizeBytes: meta.sizeBytes, sha256: actualSha };
      }
      return { valid: true, sizeBytes: meta.sizeBytes };
    } catch (err: any) {
      return { valid: false, reason: err.message || "VERIFICATION_FAILED" };
    }
  }
}

/**
 * S3-Compatible Object Storage Provider
 * Supports Hostinger Object Storage, AWS S3, Cloudflare R2, MinIO, Wasabi.
 */
export class S3StorageProvider implements StorageProvider {
  readonly driver: StorageDriverType = "s3";
  private bucket: string;
  private s3Client: any;
  private localFallback: LocalStorageProvider;

  constructor() {
    this.bucket = env.MEDIA_STORAGE_BUCKET || "";
    if (!this.bucket) {
      throw new Error("MEDIA_STORAGE_BUCKET environment variable is required for S3 storage driver.");
    }

    const { S3Client } = require("@aws-sdk/client-s3");
    this.s3Client = new S3Client({
      region: env.MEDIA_STORAGE_REGION || "us-east-1",
      endpoint: env.MEDIA_STORAGE_ENDPOINT || undefined,
      forcePathStyle: env.MEDIA_STORAGE_FORCE_PATH_STYLE ?? true,
      credentials:
        env.MEDIA_STORAGE_ACCESS_KEY && env.MEDIA_STORAGE_SECRET_KEY
          ? {
              accessKeyId: env.MEDIA_STORAGE_ACCESS_KEY,
              secretAccessKey: env.MEDIA_STORAGE_SECRET_KEY,
            }
          : undefined,
    });

    this.localFallback = new LocalStorageProvider();
  }

  getPublicUrl(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    if (env.MEDIA_STORAGE_PUBLIC_URL) {
      return `${env.MEDIA_STORAGE_PUBLIC_URL.replace(/\/+$/, "")}/${safeKey}`;
    }
    if (safeKey.startsWith("uploads/")) {
      return `/${safeKey}`;
    }
    return `/api/media/${safeKey}`;
  }

  getPhysicalPath(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    return `s3://${this.bucket}/${safeKey}`;
  }

  async save(key: string, bytes: Buffer, mimeType: string): Promise<StorageSaveResult> {
    const { PutObjectCommand, HeadObjectCommand } = require("@aws-sdk/client-s3");
    const safeKey = sanitizeStorageKey(key);
    const sha256 = createHash("sha256").update(bytes).digest("hex");

    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: bytes,
        ContentType: mimeType,
        Metadata: {
          sha256,
          sizeBytes: String(bytes.length),
        },
      })
    );

    // Verify upload existence and length
    const head = await this.s3Client.send(
      new HeadObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
      })
    );

    if (head.ContentLength !== bytes.length) {
      throw new Error(`S3 byte length mismatch: expected ${bytes.length}, stored ${head.ContentLength}`);
    }

    return {
      key: safeKey,
      url: this.getPublicUrl(safeKey),
      sizeBytes: bytes.length,
      sha256,
    };
  }

  async read(key: string): Promise<Buffer> {
    const { GetObjectCommand } = require("@aws-sdk/client-s3");
    const safeKey = sanitizeStorageKey(key);

    try {
      const response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        })
      );
      const byteArray = await response.Body.transformToByteArray();
      return Buffer.from(byteArray);
    } catch (err: any) {
      // Fallback to local storage for backward compatibility during migration
      if (err.name === "NoSuchKey" || err.$metadata?.httpStatusCode === 404) {
        if (await this.localFallback.exists(safeKey)) {
          return await this.localFallback.read(safeKey);
        }
      }
      throw err;
    }
  }

  async readStream(key: string, range?: { start: number; end: number }): Promise<StreamResult> {
    const { GetObjectCommand, HeadObjectCommand } = require("@aws-sdk/client-s3");
    const safeKey = sanitizeStorageKey(key);

    try {
      let rangeHeader: string | undefined;
      let totalLength = 0;
      let etag = "";

      // Fetch metadata first to get total length and etag
      const head = await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        })
      );
      totalLength = head.ContentLength || 0;
      etag = head.ETag || `W/"${totalLength}"`;

      if (range) {
        const start = Math.max(0, range.start);
        const end = Math.min(totalLength - 1, range.end);
        rangeHeader = `bytes=${start}-${end}`;
      }

      const response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
          Range: rangeHeader,
        })
      );

      const contentLength = response.ContentLength || totalLength;
      return {
        stream: Readable.fromWeb(response.Body.transformToWebStream()),
        contentLength,
        totalLength,
        contentRange: range ? `bytes ${range.start}-${range.end}/${totalLength}` : undefined,
        mimeType: response.ContentType,
        etag,
      };
    } catch (err: any) {
      if (err.name === "NoSuchKey" || err.$metadata?.httpStatusCode === 404) {
        if (await this.localFallback.exists(safeKey)) {
          return await this.localFallback.readStream(safeKey, range);
        }
      }
      throw err;
    }
  }

  async exists(key: string): Promise<boolean> {
    const { HeadObjectCommand } = require("@aws-sdk/client-s3");
    const safeKey = sanitizeStorageKey(key);

    try {
      await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        })
      );
      return true;
    } catch (err: any) {
      if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
        return await this.localFallback.exists(safeKey);
      }
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    const { DeleteObjectCommand } = require("@aws-sdk/client-s3");
    const safeKey = sanitizeStorageKey(key);

    try {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        })
      );
    } catch (err: any) {
      serverLogger.warn("Failed to delete object from S3", err, {
        module: "mediaStorage",
        action: "s3Delete",
        key: safeKey,
      });
    }
  }

  async getMetadata(key: string): Promise<StorageMetadata | null> {
    const { HeadObjectCommand } = require("@aws-sdk/client-s3");
    const safeKey = sanitizeStorageKey(key);

    try {
      const head = await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        })
      );
      return {
        sizeBytes: head.ContentLength || 0,
        mimeType: head.ContentType,
        sha256: head.Metadata?.sha256,
        updatedAt: head.LastModified,
      };
    } catch (err: any) {
      if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
        return await this.localFallback.getMetadata(safeKey);
      }
      throw err;
    }
  }

  async verifyIntegrity(
    key: string,
    expectedSize?: number,
    expectedSha256?: string
  ): Promise<{ valid: boolean; reason?: string; sizeBytes?: number; sha256?: string }> {
    try {
      const meta = await this.getMetadata(key);
      if (!meta) {
        return { valid: false, reason: "FILE_MISSING" };
      }
      if (expectedSize !== undefined && meta.sizeBytes !== expectedSize) {
        return {
          valid: false,
          reason: `SIZE_MISMATCH (expected ${expectedSize}, actual ${meta.sizeBytes})`,
          sizeBytes: meta.sizeBytes,
        };
      }
      if (expectedSha256) {
        if (meta.sha256 && meta.sha256 === expectedSha256) {
          return { valid: true, sizeBytes: meta.sizeBytes, sha256: meta.sha256 };
        }
        const bytes = await this.read(key);
        const actualSha = createHash("sha256").update(bytes).digest("hex");
        if (actualSha !== expectedSha256) {
          return {
            valid: false,
            reason: `CHECKSUM_MISMATCH (expected ${expectedSha256}, actual ${actualSha})`,
            sizeBytes: meta.sizeBytes,
            sha256: actualSha,
          };
        }
        return { valid: true, sizeBytes: meta.sizeBytes, sha256: actualSha };
      }
      return { valid: true, sizeBytes: meta.sizeBytes };
    } catch (err: any) {
      return { valid: false, reason: err.message || "VERIFICATION_FAILED" };
    }
  }
}

let cachedProvider: StorageProvider | null = null;

/**
 * Initializes and returns the active storage provider singleton.
 * Uses S3StorageProvider when MEDIA_STORAGE_DRIVER=s3 and MEDIA_STORAGE_BUCKET is defined.
 * Otherwise uses LocalStorageProvider targeting persistent MEDIA_STORAGE_ROOT / MEDIA_STORAGE_DIR.
 */
export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;

  if (env.MEDIA_STORAGE_DRIVER === "s3" && env.MEDIA_STORAGE_BUCKET) {
    try {
      cachedProvider = new S3StorageProvider();
      return cachedProvider;
    } catch (err) {
      serverLogger.error("Failed to initialize S3StorageProvider, falling back to LocalStorageProvider", err, {
        module: "mediaStorage",
        action: "initS3",
      });
    }
  }

  cachedProvider = new LocalStorageProvider();
  return cachedProvider;
}

/**
 * Resets cached provider singleton (for testing).
 */
export function resetStorageProviderForTesting(provider?: StorageProvider) {
  cachedProvider = provider || null;
}
