import type { BlogMediaCopyStatus } from "@prisma/client";
import type { NextRequest } from "next/server";
import { serverLogger } from "@/lib/security/logger";
import {
  assertSafeMediaRelativePath,
  buildLegacyBlogPublicPath,
  buildSafeBlogStorageKey,
} from "./blogMediaKey";
import { serveMediaObject } from "./mediaResponse";
import { sanitizeStorageKey, type StorageProvider } from "./provider";

export const BLOG_UPLOADS_PUBLIC_PREFIX = "/blog/wp-content/uploads/";
export const BLOG_UPLOADS_STORAGE_NAMESPACE = "blog-uploads/";

export interface BlogMediaLookupRecord {
  fileName: string;
  mimeType: string;
  sizeBytes: number | null;
  storageKey: string | null;
  publicPath: string | null;
  originalRelativePath: string | null;
  copyStatus: BlogMediaCopyStatus;
}

export type BlogMediaLookupFn = (params: {
  publicPath: string;
  relativePath: string;
  expectedStorageKey: string;
}) => Promise<BlogMediaLookupRecord[]>;

export interface BlogMediaResolverDeps {
  lookupBlogMedia?: BlogMediaLookupFn;
  provider?: StorageProvider;
}

export type BlogMediaValidationResult =
  | {
      ok: true;
      relativePath: string;
      publicPath: string;
      expectedStorageKey: string;
    }
  | {
      ok: false;
      status: 400;
      message: string;
    };

export type BlogMediaResolutionResult =
  | {
      kind: "serve";
      storageKey: string;
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
    }
  | {
      kind: "bad_request";
      status: 400;
      message: string;
    }
  | {
      kind: "not_found";
      status: 404;
    }
  | {
      kind: "error";
      status: 500;
    };

const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;
const ENCODED_FORBIDDEN_SEGMENT_REGEX = /%(?:2f|5c|00)/i;

function badRequest(message = "Invalid media path"): BlogMediaValidationResult {
  return { ok: false, status: 400, message };
}

function validateDecodedSegment(seg: string): string | null {
  if (!seg || seg === "." || seg === ".." || seg.includes("..")) {
    return "Traversal segment rejected.";
  }
  if (
    seg.includes("/") ||
    seg.includes("\\") ||
    seg.includes("\0") ||
    CONTROL_CHAR_REGEX.test(seg) ||
    seg.includes(":") ||
    seg.includes("%")
  ) {
    return "Disallowed character or double-encoding detected in segment.";
  }
  return null;
}

function extractRawWireSegments(requestUrl?: string): { ok: true; segments: string[] | null } | { ok: false } {
  if (!requestUrl) return { ok: true, segments: null };
  let pathname: string;
  try {
    pathname = new URL(requestUrl).pathname;
  } catch {
    return { ok: false };
  }

  if (!pathname.startsWith(BLOG_UPLOADS_PUBLIC_PREFIX)) {
    return { ok: true, segments: null };
  }

  const tail = pathname.slice(BLOG_UPLOADS_PUBLIC_PREFIX.length);
  if (!tail) return { ok: false };

  const wireSegments = tail.split("/");
  for (const wireSeg of wireSegments) {
    if (!wireSeg || CONTROL_CHAR_REGEX.test(wireSeg) || wireSeg.includes("\\")) {
      return { ok: false };
    }
    if (ENCODED_FORBIDDEN_SEGMENT_REGEX.test(wireSeg)) {
      return { ok: false };
    }
    if (wireSeg.includes("%")) {
      try {
        decodeURIComponent(wireSeg);
      } catch {
        return { ok: false };
      }
    }
  }

  return { ok: true, segments: wireSegments };
}

/**
 * Validates catch-all route parameters against traversal, double encoding,
 * malformed URI sequences, protocol markers, drive paths, and dangerous extensions.
 *
 * Next.js 16 `getRouteMatcher` decodes each route param segment once before invoking
 * the handler, whereas direct unit tests may pass percent-encoded strings. Comparing
 * against the raw request pathname ensures each segment is decoded at most once.
 */
export function validateBlogMediaSegments(
  segments: string[] | undefined | null,
  requestUrl?: string
): BlogMediaValidationResult {
  if (!Array.isArray(segments) || segments.length === 0) {
    return badRequest("Missing media path.");
  }

  const wireInfo = extractRawWireSegments(requestUrl);
  if (!wireInfo.ok) {
    return badRequest("Malformed or unsafe URL path.");
  }

  const wireSegments = wireInfo.segments;
  if (wireSegments && wireSegments.length !== segments.length) {
    return badRequest("Path segment mismatch or disallowed encoded separator.");
  }

  const decodedSegments: string[] = [];

  for (let i = 0; i < segments.length; i += 1) {
    const rawParam = segments[i];
    if (typeof rawParam !== "string" || !rawParam) {
      return badRequest("Empty media path segment.");
    }
    if (rawParam.includes("\0") || CONTROL_CHAR_REGEX.test(rawParam) || rawParam.includes("\\")) {
      return badRequest("Unsafe control or separator character in path.");
    }
    if (ENCODED_FORBIDDEN_SEGMENT_REGEX.test(rawParam)) {
      return badRequest("Encoded path separator or null byte rejected.");
    }

    const wireSeg = wireSegments?.[i];
    let decodedSeg: string;

    if (wireSeg !== undefined && wireSeg !== rawParam) {
      // Already decoded once by Next.js router; do not decode a second time.
      decodedSeg = rawParam;
    } else if (rawParam.includes("%")) {
      try {
        decodedSeg = decodeURIComponent(rawParam);
      } catch {
        return badRequest("Malformed URL percent-encoding.");
      }
    } else {
      decodedSeg = rawParam;
    }

    const segmentError = validateDecodedSegment(decodedSeg);
    if (segmentError) {
      return badRequest(segmentError);
    }

    decodedSegments.push(decodedSeg);
  }

  const relativePath = decodedSegments.join("/");

  try {
    assertSafeMediaRelativePath(relativePath);
    const expectedStorageKey = buildSafeBlogStorageKey(relativePath);
    if (!expectedStorageKey.startsWith(BLOG_UPLOADS_STORAGE_NAMESPACE)) {
      return badRequest("Storage key escaped allowed blog-uploads namespace.");
    }
    const publicPath = buildLegacyBlogPublicPath(relativePath);
    return {
      ok: true,
      relativePath,
      publicPath,
      expectedStorageKey,
    };
  } catch {
    return badRequest("Unsafe media path or disallowed file extension.");
  }
}

async function defaultLookupBlogMedia(params: {
  publicPath: string;
  relativePath: string;
  expectedStorageKey: string;
}): Promise<BlogMediaLookupRecord[]> {
  const { prisma } = await import("@/server/db/client");
  return prisma.blogMedia.findMany({
    where: {
      OR: [
        { publicPath: params.publicPath },
        { originalRelativePath: params.relativePath },
        { storageKey: params.expectedStorageKey },
      ],
    },
    select: {
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      publicPath: true,
      originalRelativePath: true,
      copyStatus: true,
    },
    orderBy: [{ wpAttachmentId: "asc" }, { id: "asc" }],
  });
}

function pickAuthoritativeBlogMediaRecord(
  matches: BlogMediaLookupRecord[]
): { kind: "found"; record: BlogMediaLookupRecord } | { kind: "all_missing_source" } | { kind: "none" } {
  if (matches.length === 0) return { kind: "none" };

  const statusPriority: Record<BlogMediaCopyStatus, number> = {
    COPIED: 0,
    VERIFIED: 1,
    PENDING: 2,
    FAILED: 3,
    MISSING_SOURCE: 4,
  };

  const validSorted = matches
    .filter((m) => {
      if (!m.storageKey) return m.copyStatus === "MISSING_SOURCE";
      try {
        const clean = sanitizeStorageKey(m.storageKey);
        return clean.startsWith(BLOG_UPLOADS_STORAGE_NAMESPACE);
      } catch {
        return false;
      }
    })
    .sort((a, b) => statusPriority[a.copyStatus] - statusPriority[b.copyStatus]);

  if (validSorted.length === 0) return { kind: "none" };

  const preferred = validSorted[0];
  if (preferred.copyStatus === "MISSING_SOURCE") {
    return { kind: "all_missing_source" };
  }

  return { kind: "found", record: preferred };
}

/**
 * Resolves a validated legacy `/blog/wp-content/uploads/...` path to an authoritative
 * `blog-uploads/...` storage key using `BlogMedia` records with deterministic duplicate-key
 * preference and direct namespace resolution for unindexed derivative / originalImage siblings.
 */
export async function resolveBlogMediaTarget(
  segments: string[] | undefined | null,
  requestUrl?: string,
  deps?: BlogMediaResolverDeps
): Promise<BlogMediaResolutionResult> {
  const validated = validateBlogMediaSegments(segments, requestUrl);
  if (!validated.ok) {
    return {
      kind: "bad_request",
      status: validated.status,
      message: validated.message,
    };
  }

  const lookupFn = deps?.lookupBlogMedia ?? defaultLookupBlogMedia;

  let matches: BlogMediaLookupRecord[];
  try {
    matches = await lookupFn({
      publicPath: validated.publicPath,
      relativePath: validated.relativePath,
      expectedStorageKey: validated.expectedStorageKey,
    });
  } catch (err) {
    serverLogger.error("BlogMedia lookup failed while resolving legacy upload URL", err, {
      module: "blogMediaResolver",
      action: "lookupBlogMedia",
    });
    return { kind: "error", status: 500 };
  }

  const selected = pickAuthoritativeBlogMediaRecord(matches);

  if (selected.kind === "all_missing_source") {
    return { kind: "not_found", status: 404 };
  }

  if (selected.kind === "found" && selected.record.storageKey) {
    try {
      const verifiedKey = sanitizeStorageKey(selected.record.storageKey);
      if (!verifiedKey.startsWith(BLOG_UPLOADS_STORAGE_NAMESPACE)) {
        return { kind: "bad_request", status: 400, message: "Invalid storage namespace." };
      }
      return {
        kind: "serve",
        storageKey: verifiedKey,
        fileName: selected.record.fileName,
        mimeType: selected.record.mimeType,
        sizeBytes:
          typeof selected.record.sizeBytes === "number" && selected.record.sizeBytes > 0
            ? selected.record.sizeBytes
            : undefined,
      };
    } catch {
      return { kind: "bad_request", status: 400, message: "Invalid stored media key." };
    }
  }

  // No dedicated BlogMedia row (e.g. WordPress thumbnail derivative sizes[] or scaled originalImage)
  return {
    kind: "serve",
    storageKey: validated.expectedStorageKey,
    fileName: validated.relativePath.split("/").pop() || "asset",
  };
}

function opaqueTextResponse(body: string, status: 400 | 404 | 500): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Reusable Next.js App Router GET/HEAD handler for `/blog/wp-content/uploads/[...path]`.
 */
export async function handleBlogMediaRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
  deps?: BlogMediaResolverDeps
): Promise<Response> {
  const { path: segments } = await context.params;
  const resolved = await resolveBlogMediaTarget(segments, request.url, deps);

  if (resolved.kind === "bad_request") {
    return opaqueTextResponse("Bad Request", 400);
  }

  if (resolved.kind === "not_found") {
    return opaqueTextResponse("Not Found", 404);
  }

  if (resolved.kind === "error") {
    return opaqueTextResponse("Internal Media Server Error", 500);
  }

  return await serveMediaObject(request, resolved.storageKey, {
    fileName: resolved.fileName,
    mimeType: resolved.mimeType,
    provider: deps?.provider,
  });
}
