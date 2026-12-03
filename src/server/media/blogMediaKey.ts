import { createHash } from "node:crypto";
import path from "node:path";
import { sanitizeStorageKey } from "./provider";

export const FORBIDDEN_MEDIA_BASENAMES = new Set<string>([
  "terbyf3s2dvl.php",
  ".htaccess",
  ".user.ini",
  "wp-config.php",
]);

export const HIGH_RISK_BLOG_MEDIA_EXTENSIONS = new Set<string>([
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

export function normalizePosixRelativePath(input: string): string {
  return input
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/");
}

function getLowerExtension(filePath: string): string {
  const base = path.posix.basename(filePath);
  const idx = base.lastIndexOf(".");
  if (idx <= 0 || idx === base.length - 1) return "";
  return base.slice(idx + 1).toLowerCase();
}

export function assertSafeMediaRelativePath(relativePath: string): void {
  const normalized = normalizePosixRelativePath(relativePath);
  if (!normalized) {
    throw new Error("Media relative path is empty.");
  }
  if (normalized.includes("..") || normalized.includes("://") || normalized.includes("\0")) {
    throw new Error(`Unsafe media path rejected (traversal/protocol): "${relativePath}"`);
  }
  if (/^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Unsafe media path rejected (drive letter): "${relativePath}"`);
  }

  const lowerBase = path.posix.basename(normalized).toLowerCase();
  if (FORBIDDEN_MEDIA_BASENAMES.has(lowerBase)) {
    throw new Error(`Forbidden high-risk media filename rejected: "${normalized}"`);
  }

  const ext = getLowerExtension(normalized);
  if (ext && HIGH_RISK_BLOG_MEDIA_EXTENSIONS.has(ext)) {
    throw new Error(`High-risk script/config extension ".${ext}" rejected: "${normalized}"`);
  }
}

export function buildSafeBlogStorageKey(relativePath: string): string {
  assertSafeMediaRelativePath(relativePath);
  const normalized = normalizePosixRelativePath(relativePath);
  const candidate = `blog-uploads/${normalized}`;
  try {
    return sanitizeStorageKey(candidate);
  } catch {
    // Preserve directory structure while replacing characters disallowed by sanitizeStorageKey
    // and appending a deterministic 8-char suffix to avoid collisions.
    const shortHash = createHash("sha256").update(normalized).digest("hex").slice(0, 8);
    const segments = normalized.split("/").map((seg, index, arr) => {
      const cleaned = seg.replace(/[^a-zA-Z0-9_\-.]/g, "-");
      if (index === arr.length - 1) {
        const dot = cleaned.lastIndexOf(".");
        if (dot > 0) {
          return `${cleaned.slice(0, dot)}-${shortHash}${cleaned.slice(dot)}`;
        }
        return `${cleaned}-${shortHash}`;
      }
      return cleaned || "_";
    });
    return sanitizeStorageKey(`blog-uploads/${segments.join("/")}`);
  }
}

export function buildLegacyBlogPublicPath(relativePath: string): string {
  const normalized = normalizePosixRelativePath(relativePath);
  return `/blog/wp-content/uploads/${normalized}`;
}
