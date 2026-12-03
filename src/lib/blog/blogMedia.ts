import type { BlogMediaCopyStatus } from "@prisma/client";
import { decodeBlogHtmlEntities } from "@/lib/security/blogHtmlSanitizer";
import { BLOG_UPLOADS_PUBLIC_PREFIX } from "@/server/media/blogMediaResolver";

export interface BlogMediaDerivativeSize {
  sizeKey?: string;
  fileName?: string;
  relativePath?: string;
  storageKey?: string | null;
  publicPath?: string | null;
  mimeType?: string;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  copyStatus?: BlogMediaCopyStatus | string;
}

export interface BlogMediaDerivativeEnvelope {
  isScaledPrimary?: boolean;
  sizes?: BlogMediaDerivativeSize[];
}

export interface BlogMediaLike {
  id?: string;
  fileName?: string | null;
  publicPath: string | null;
  storageKey?: string | null;
  copyStatus: BlogMediaCopyStatus;
  altText?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
  derivatives?: unknown;
}

export interface SelectedBlogMediaImage {
  src: string;
  alt: string;
  caption: string | null;
  width: number | null;
  height: number | null;
}

const SERVABLE_STATUSES = new Set<string>(["COPIED", "VERIFIED"]);

export function isServableBlogMediaStatus(status: string | null | undefined): boolean {
  return Boolean(status && SERVABLE_STATUSES.has(status));
}

export function isValidBlogCompatibilityMediaPath(publicPath: string | null | undefined): boolean {
  if (!publicPath || typeof publicPath !== "string") return false;
  const trimmed = publicPath.trim();
  if (!trimmed.startsWith(BLOG_UPLOADS_PUBLIC_PREFIX)) return false;
  if (
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0") ||
    /[\x00-\x1f\x7f]/.test(trimmed) ||
    trimmed.includes("://")
  ) {
    return false;
  }
  const rel = trimmed.slice(BLOG_UPLOADS_PUBLIC_PREFIX.length);
  return Boolean(rel && !rel.startsWith("/"));
}

function parseDerivativeSizes(rawDerivatives: unknown): BlogMediaDerivativeSize[] {
  if (!rawDerivatives || typeof rawDerivatives !== "object" || Array.isArray(rawDerivatives)) {
    return [];
  }
  const obj = rawDerivatives as Record<string, unknown>;
  if (!Array.isArray(obj.sizes)) return [];

  const valid: BlogMediaDerivativeSize[] = [];
  for (const item of obj.sizes) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    const publicPath = typeof entry.publicPath === "string" ? entry.publicPath : null;
    const copyStatus = typeof entry.copyStatus === "string" ? entry.copyStatus : undefined;
    if (!isServableBlogMediaStatus(copyStatus)) continue;
    if (!isValidBlogCompatibilityMediaPath(publicPath)) continue;

    const width = typeof entry.width === "number" && Number.isFinite(entry.width) && entry.width > 0
      ? Math.trunc(entry.width)
      : null;
    const height = typeof entry.height === "number" && Number.isFinite(entry.height) && entry.height > 0
      ? Math.trunc(entry.height)
      : null;

    valid.push({
      sizeKey: typeof entry.sizeKey === "string" ? entry.sizeKey : undefined,
      publicPath,
      width,
      height,
      copyStatus,
    });
  }

  return valid;
}

function positiveDimOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.trunc(value)
    : null;
}

/**
 * Selects a verified, non-`MISSING_SOURCE` image path under `/blog/wp-content/uploads/...`
 * using either a responsive derivative (for cards) or the verified primary asset (for article heroes / OG).
 * Never serves `MISSING_SOURCE` rows or `derivatives.originalImage`.
 */
export function selectBlogMediaImage(
  media: BlogMediaLike | null | undefined,
  options: {
    role: "card" | "hero" | "og";
    fallbackAlt: string;
    cardMinWidth?: number;
  }
): SelectedBlogMediaImage | null {
  if (!media || !isServableBlogMediaStatus(media.copyStatus)) {
    return null;
  }

  const alt = decodeBlogHtmlEntities(media.altText?.trim() || options.fallbackAlt);
  const trimmedCaption = media.caption?.trim();
  const caption = trimmedCaption ? decodeBlogHtmlEntities(trimmedCaption) : null;
  const primarySrc =
    media.publicPath && isValidBlogCompatibilityMediaPath(media.publicPath)
      ? media.publicPath.trim()
      : null;

  const verifiedSizes = parseDerivativeSizes(media.derivatives);
  const sizedWithWidth = verifiedSizes
    .filter((s): s is BlogMediaDerivativeSize & { width: number } => s.width !== null)
    .sort((a, b) => a.width - b.width);

  if (options.role === "card") {
    const targetMinWidth = options.cardMinWidth ?? 480;
    const preferredRange = sizedWithWidth.find(
      (s) => s.width >= targetMinWidth && s.width <= 1024
    );
    const chosen =
      preferredRange ??
      sizedWithWidth.find((s) => s.width >= targetMinWidth) ??
      sizedWithWidth[sizedWithWidth.length - 1];

    if (chosen?.publicPath) {
      return {
        src: chosen.publicPath,
        alt,
        caption,
        width: positiveDimOrNull(chosen.width),
        height: positiveDimOrNull(chosen.height),
      };
    }

    if (primarySrc) {
      return {
        src: primarySrc,
        alt,
        caption,
        width: positiveDimOrNull(media.width),
        height: positiveDimOrNull(media.height),
      };
    }

    return null;
  }

  // Article hero and Open Graph previews prefer the verified primary image
  if (primarySrc) {
    return {
      src: primarySrc,
      alt,
      caption,
      width: positiveDimOrNull(media.width),
      height: positiveDimOrNull(media.height),
    };
  }

  const largestDerivative = sizedWithWidth[sizedWithWidth.length - 1] ?? verifiedSizes[0];
  if (largestDerivative?.publicPath) {
    return {
      src: largestDerivative.publicPath,
      alt,
      caption,
      width: positiveDimOrNull(largestDerivative.width),
      height: positiveDimOrNull(largestDerivative.height),
    };
  }

  return null;
}
