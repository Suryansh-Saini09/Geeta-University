if (typeof window !== "undefined") {
  throw new Error("This module can only be executed on the server.");
}

import { createHash } from "node:crypto";
import path from "node:path";
import {
  type AdminRole,
  AuditAction,
  BlogMediaCopyStatus,
  BlogPostStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import { hasPermission } from "@/server/auth/permissions";
import { prisma } from "@/server/db/client";
import {
  checkUploadEnvironment,
  detectFormat,
  MAX_IMAGE_BYTES,
  sanitizeBaseFilename,
} from "@/server/media/cmsUploadService";
import { optimizeImageBuffer } from "@/server/media/imageOptimizer";
import { MediaStorageService } from "@/server/media/storage";
import {
  buildLegacyBlogPublicPath,
  buildSafeBlogStorageKey,
} from "@/server/media/blogMediaKey";
import { selectBlogMediaImage } from "@/lib/blog/blogMedia";
import {
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
} from "@/lib/blog/blogContent";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import { isMissingBlogSchemaError } from "@/server/services/adminBlogs";
import { sanitizeAuditPayload } from "@/server/services/auditLogs";
import {
  blogMediaMetadataUpdateSchema,
  type BlogMediaMetadataUpdateInput,
} from "@/validations/blog";

export interface BlogMediaUploadResult {
  success: boolean;
  media?: {
    id: string;
    fileName: string;
    publicPath: string;
    storageKey: string;
    mimeType: string;
    sizeBytes: number | null;
    width: number | null;
    height: number | null;
    altText: string | null;
    caption: string | null;
  };
  warning?: string;
  error?: string;
}

export interface BlogMediaBrowserItem {
  source: "blog" | "cms";
  id: string;
  blogMediaId: string | null;
  mediaAssetId: string | null;
  fileName: string;
  publicUrl: string;
  altText: string | null;
  caption: string | null;
  description?: string | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  copyStatus?: BlogMediaCopyStatus;
  wpAttachmentId?: number | null;
  featuredPostCount?: number;
}

export interface BlogMediaBrowserResult {
  success: boolean;
  schemaReady: boolean;
  items: BlogMediaBrowserItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  error?: string;
}

function getYearMonthSegments(date = new Date()): { year: string; month: string } {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return { year, month };
}

/**
 * Validates, optimizes (WebP via Sharp), stores under `blog-uploads/cms/YYYY/MM/...`,
 * and records both `BlogMedia` (VERIFIED) and `MediaAsset` + `AuditLog`.
 */
export async function uploadBlogImageAsset(
  bytes: Buffer,
  originalFilename: string,
  options: {
    purpose?: "featured" | "content";
    altText?: string | null;
    caption?: string | null;
    userId: string;
  }
): Promise<BlogMediaUploadResult> {
  const envCheck = checkUploadEnvironment();
  if (!envCheck.canUpload) {
    return {
      success: false,
      error:
        envCheck.reason ||
        "Uploads are disabled in the current runtime environment.",
    };
  }

  let format;
  try {
    format = detectFormat(bytes);
  } catch (err: unknown) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Image validation failed.",
    };
  }

  if (!format || !format.isImage) {
    return {
      success: false,
      error:
        "Unsupported image type. Please upload a valid JPEG, PNG, WebP, GIF, or sanitized SVG image.",
    };
  }

  if (bytes.length > MAX_IMAGE_BYTES) {
    return {
      success: false,
      error: `Image exceeds the maximum permitted ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB limit.`,
    };
  }

  let finalBytes = bytes;
  let finalWidth: number | null = null;
  let finalHeight: number | null = null;
  let finalExtension = format.extension;
  let finalMimeType = format.mimeType;

  try {
    const optResult = await optimizeImageBuffer(bytes, {
      contentArea: "blog",
      section: options.purpose === "featured" ? "featured" : "content",
      profile: options.purpose === "featured" ? "banner" : "content",
    });
    finalBytes = optResult.buffer;
    finalWidth = optResult.width || null;
    finalHeight = optResult.height || null;
    finalExtension = optResult.extension;
    finalMimeType = optResult.mimeType;
  } catch (err: unknown) {
    serverLogger.error("Blog image optimization failed", err, {
      module: "blogAdminMedia",
      action: "optimizeImage",
      filename: originalFilename,
    });
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Image validation or optimization failed.",
    };
  }

  const { year, month } = getYearMonthSegments();
  const baseName = sanitizeBaseFilename(originalFilename);
  const shortHash = createHash("sha256")
    .update(finalBytes)
    .digest("hex")
    .slice(0, 8);
  const sha256 = createHash("sha256").update(finalBytes).digest("hex");

  let candidateFileName = `${baseName}-${shortHash}.${finalExtension}`;
  let relativePath = `cms/${year}/${month}/${candidateFileName}`;
  let storageKey = buildSafeBlogStorageKey(relativePath);
  let publicPath = buildLegacyBlogPublicPath(relativePath);

  let suffix = 1;
  while (await MediaStorageService.exists(storageKey)) {
    candidateFileName = `${baseName}-${shortHash}-${suffix}.${finalExtension}`;
    relativePath = `cms/${year}/${month}/${candidateFileName}`;
    storageKey = buildSafeBlogStorageKey(relativePath);
    publicPath = buildLegacyBlogPublicPath(relativePath);
    suffix += 1;
  }

  try {
    await MediaStorageService.upload(storageKey, finalBytes, finalMimeType);
    const exists = await MediaStorageService.exists(storageKey);
    if (!exists) {
      throw new Error("Persistent storage verification failed after upload.");
    }
  } catch (err: unknown) {
    serverLogger.error("Failed to store uploaded blog image", err, {
      module: "blogAdminMedia",
      action: "uploadStorage",
      storageKey,
    });
    return {
      success: false,
      error:
        err instanceof Error
          ? `Storage error: ${err.message}`
          : "Failed to store uploaded image.",
    };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const mediaAsset = await tx.mediaAsset.create({
        data: {
          fileName: candidateFileName,
          storageKey,
          url: publicPath,
          mimeType: finalMimeType,
          sizeBytes: finalBytes.length,
          width: finalWidth,
          height: finalHeight,
          altText: options.altText?.trim() || null,
          caption: options.caption?.trim() || null,
          createdById: options.userId,
        },
      });

      const blogMedia = await tx.blogMedia.create({
        data: {
          fileName: candidateFileName,
          originalRelativePath: relativePath,
          storageKey,
          publicPath,
          mimeType: finalMimeType,
          sizeBytes: finalBytes.length,
          width: finalWidth,
          height: finalHeight,
          sha256,
          altText: options.altText?.trim() || null,
          caption: options.caption?.trim() || null,
          copyStatus: BlogMediaCopyStatus.VERIFIED,
          mediaAssetId: mediaAsset.id,
          uploadedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: options.userId,
          action: AuditAction.CREATE,
          entityType: "BlogMedia",
          entityId: blogMedia.id,
          after: {
            fileName: blogMedia.fileName,
            storageKey: blogMedia.storageKey,
            publicPath: blogMedia.publicPath,
            sizeBytes: blogMedia.sizeBytes,
          },
        },
      });

      return blogMedia;
    });

    return {
      success: true,
      media: {
        id: created.id,
        fileName: created.fileName,
        publicPath: created.publicPath ?? publicPath,
        storageKey: created.storageKey ?? storageKey,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
        width: created.width,
        height: created.height,
        altText: created.altText,
        caption: created.caption,
      },
    };
  } catch (dbErr: unknown) {
    await MediaStorageService.delete(storageKey).catch(() => {});
    serverLogger.error("Database record failed for BlogMedia upload", dbErr, {
      module: "blogAdminMedia",
      action: "createBlogMediaRecord",
      storageKey,
    });
    if (isMissingBlogSchemaError(dbErr)) {
      return {
        success: false,
        error:
          "Blog media tables are not deployed in this database environment yet.",
      };
    }
    return {
      success: false,
      error: "Failed to save uploaded image metadata in database.",
    };
  }
}

/**
 * Promotes an existing University `MediaAsset` image into a verified `BlogMedia` record
 * under `blog-uploads/cms/...` so it can serve as a `BlogPost.featuredMediaId` without
 * mutating the public `/blog/wp-content/uploads/[...path]` contract or schema.
 */
export async function promoteMediaAssetToBlogMedia(
  mediaAssetId: string,
  userId: string
): Promise<BlogMediaUploadResult> {
  try {
    const existingLink = await prisma.blogMedia.findFirst({
      where: {
        mediaAssetId,
        copyStatus: {
          in: [BlogMediaCopyStatus.VERIFIED, BlogMediaCopyStatus.COPIED],
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existingLink && existingLink.publicPath) {
      return {
        success: true,
        media: {
          id: existingLink.id,
          fileName: existingLink.fileName,
          publicPath: existingLink.publicPath,
          storageKey: existingLink.storageKey ?? "",
          mimeType: existingLink.mimeType,
          sizeBytes: existingLink.sizeBytes,
          width: existingLink.width,
          height: existingLink.height,
          altText: existingLink.altText,
          caption: existingLink.caption,
        },
      };
    }

    const asset = await prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
    });
    if (!asset || !asset.mimeType.startsWith("image/")) {
      return {
        success: false,
        error: "Selected media asset was not found or is not an image.",
      };
    }

    let bytes: Buffer;
    try {
      bytes = await MediaStorageService.read(asset.storageKey);
    } catch {
      return {
        success: false,
        error:
          "Selected image bytes could not be read from persistent storage. Try uploading the image directly.",
      };
    }

    const { year, month } = getYearMonthSegments();
    const baseName = sanitizeBaseFilename(asset.fileName);
    const ext =
      path.extname(asset.fileName).replace(/^\./, "").toLowerCase() || "webp";
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const shortHash = sha256.slice(0, 8);

    let candidateFileName = `${baseName}-${shortHash}.${ext}`;
    let relativePath = `cms/${year}/${month}/${candidateFileName}`;
    let storageKey = buildSafeBlogStorageKey(relativePath);
    let publicPath = buildLegacyBlogPublicPath(relativePath);

    let suffix = 1;
    while (await MediaStorageService.exists(storageKey)) {
      candidateFileName = `${baseName}-${shortHash}-${suffix}.${ext}`;
      relativePath = `cms/${year}/${month}/${candidateFileName}`;
      storageKey = buildSafeBlogStorageKey(relativePath);
      publicPath = buildLegacyBlogPublicPath(relativePath);
      suffix += 1;
    }

    await MediaStorageService.upload(storageKey, bytes, asset.mimeType);

    const created = await prisma.$transaction(async (tx) => {
      const blogMedia = await tx.blogMedia.create({
        data: {
          fileName: candidateFileName,
          originalRelativePath: relativePath,
          storageKey,
          publicPath,
          mimeType: asset.mimeType,
          sizeBytes: bytes.length,
          width: asset.width,
          height: asset.height,
          sha256,
          altText: asset.altText,
          caption: asset.caption,
          copyStatus: BlogMediaCopyStatus.VERIFIED,
          mediaAssetId: asset.id,
          uploadedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: AuditAction.CREATE,
          entityType: "BlogMedia",
          entityId: blogMedia.id,
          after: {
            linkedFromMediaAssetId: asset.id,
            storageKey,
            publicPath,
          },
        },
      });

      return blogMedia;
    });

    return {
      success: true,
      media: {
        id: created.id,
        fileName: created.fileName,
        publicPath: created.publicPath ?? publicPath,
        storageKey: created.storageKey ?? storageKey,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
        width: created.width,
        height: created.height,
        altText: created.altText,
        caption: created.caption,
      },
    };
  } catch (error: unknown) {
    serverLogger.error("Failed to link MediaAsset to BlogMedia", error, {
      module: "blogAdminMedia",
      action: "promoteMediaAsset",
      mediaAssetId,
    });
    return {
      success: false,
      error: "Could not link selected media asset for blog use.",
    };
  }
}

/**
 * Lists paginated verified `BlogMedia` (migrated WP media + new blog uploads)
 * or University `MediaAsset` images for the CMS media picker.
 */
export type BlogMediaLibraryFilter =
  | "all"
  | "cms"
  | "legacy"
  | "missing";

export async function browseBlogMediaLibrary(params: {
  source?: "blog" | "cms";
  query?: string;
  filter?: BlogMediaLibraryFilter;
  page?: number;
  pageSize?: number;
}): Promise<BlogMediaBrowserResult> {
  const source = params.source === "cms" ? "cms" : "blog";
  const query = params.query?.trim().slice(0, 120) ?? "";
  const filter = params.filter ?? "all";
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(Math.max(6, params.pageSize ?? 18), 36);

  try {
    if (source === "cms") {
      const where = {
        mimeType: { startsWith: "image/" },
        ...(query
          ? {
              OR: [
                { fileName: { contains: query } },
                { altText: { contains: query } },
                { url: { contains: query } },
              ],
            }
          : {}),
      };

      const [totalCount, rows] = await Promise.all([
        prisma.mediaAsset.count({ where }),
        prisma.mediaAsset.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            fileName: true,
            url: true,
            altText: true,
            caption: true,
            width: true,
            height: true,
            sizeBytes: true,
          },
        }),
      ]);

      return {
        success: true,
        schemaReady: true,
        items: rows.map((r) => ({
          source: "cms",
          id: r.id,
          blogMediaId: null,
          mediaAssetId: r.id,
          fileName: r.fileName,
          publicUrl: r.url,
          altText: r.altText,
          caption: r.caption,
          width: r.width,
          height: r.height,
          sizeBytes: r.sizeBytes,
        })),
        totalCount,
        page,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      };
    }

    const where = {
      copyStatus:
        filter === "missing"
          ? BlogMediaCopyStatus.MISSING_SOURCE
          : {
              in: [BlogMediaCopyStatus.VERIFIED, BlogMediaCopyStatus.COPIED],
            },
      publicPath: { startsWith: "/blog/wp-content/uploads/" },
      mimeType: { startsWith: "image/" },
      ...(filter === "cms"
        ? {
            originalRelativePath: { startsWith: "cms/" },
            wpAttachmentId: null,
          }
        : filter === "legacy"
        ? { wpAttachmentId: { not: null } }
        : {}),
      ...(query
        ? {
            OR: [
              { fileName: { contains: query } },
              { altText: { contains: query } },
              { publicPath: { contains: query } },
            ],
          }
        : {}),
    };

    const [totalCount, rows] = await Promise.all([
      prisma.blogMedia.count({ where }),
      prisma.blogMedia.findMany({
        where,
        orderBy: [{ uploadedAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          mediaAssetId: true,
          wpAttachmentId: true,
          fileName: true,
          publicPath: true,
          storageKey: true,
          copyStatus: true,
          altText: true,
          caption: true,
          description: true,
          width: true,
          height: true,
          sizeBytes: true,
          derivatives: true,
          _count: {
            select: {
              featuredInPosts: true,
            },
          },
        },
      }),
    ]);

    const items: BlogMediaBrowserItem[] = [];
    for (const row of rows) {
      const selected = selectBlogMediaImage(row, {
        role: "hero",
        fallbackAlt: row.fileName,
      });
      if (!selected) continue;
      items.push({
        source: "blog",
        id: row.id,
        blogMediaId: row.id,
        mediaAssetId: row.mediaAssetId,
        fileName: row.fileName,
        publicUrl: selected.src,
        altText: row.altText ? decodeBlogHtmlEntities(row.altText) : null,
        caption: row.caption ? decodeBlogHtmlEntities(row.caption) : null,
        description: decodeOptionalBlogText(row.description),
        width: selected.width,
        height: selected.height,
        sizeBytes: row.sizeBytes,
        copyStatus: row.copyStatus,
        wpAttachmentId: row.wpAttachmentId,
        featuredPostCount: row._count.featuredInPosts,
      });
    }

    return {
      success: true,
      schemaReady: true,
      items,
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  } catch (err: unknown) {
    if (isMissingBlogSchemaError(err)) {
      return {
        success: false,
        schemaReady: false,
        items: [],
        totalCount: 0,
        page: 1,
        totalPages: 1,
        error: "Blog media table is not yet deployed in this database.",
      };
    }
    serverLogger.error("Failed to browse blog media library", err, {
      module: "blogAdminMedia",
      action: "browseBlogMedia",
    });
    return {
      success: false,
      schemaReady: true,
      items: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      error: "Unable to load media assets.",
    };
  }
}

export interface AdminBlogMediaManagerItem {
  id: string;
  fileName: string;
  publicPath: string | null;
  previewUrl: string | null;
  originalRelativePath: string | null;
  storageKey: string | null;
  mimeType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  altText: string | null;
  caption: string | null;
  description: string | null;
  copyStatus: BlogMediaCopyStatus;
  wpAttachmentId: number | null;
  mediaAssetId: string | null;
  featuredPostCount: number;
  usedAsHeroCount: number;
  uploadedAt: Date | null;
  createdAt: Date;
}

export interface AdminBlogMediaOverviewResult {
  schemaReady: boolean;
  stats: {
    totalCount: number;
    readyCount: number;
    cmsUploadsCount: number;
    legacyCount: number;
    missingCount: number;
  };
  items: AdminBlogMediaManagerItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  errorMessage?: string;
}

export interface BlogMediaUsageInspectionResult {
  found: boolean;
  isProtectedWpMedia: boolean;
  featuredInPosts: Array<{
    id: string;
    title: string;
    slug: string;
    status: BlogPostStatus;
  }>;
  inlineContentPosts: Array<{
    id: string;
    title: string;
    slug: string;
    status: BlogPostStatus;
  }>;
  usedAsHeroSettings: boolean;
  totalUsageCount: number;
}

export interface BlogMediaMutationResult {
  success: boolean;
  message?: string;
  error?: string;
  affectedSlugs?: string[];
}

export async function getAdminBlogMediaOverview(params: {
  query?: string;
  filter?: BlogMediaLibraryFilter;
  page?: number;
  pageSize?: number;
}): Promise<AdminBlogMediaOverviewResult> {
  const query = params.query?.trim().slice(0, 120) ?? "";
  const filter = params.filter ?? "all";
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(Math.max(12, params.pageSize ?? 24), 48);

  const emptyStats = {
    totalCount: 0,
    readyCount: 0,
    cmsUploadsCount: 0,
    legacyCount: 0,
    missingCount: 0,
  };

  try {
    const where = {
      ...(filter === "cms"
        ? {
            originalRelativePath: { startsWith: "cms/" },
            wpAttachmentId: null,
          }
        : filter === "legacy"
        ? { wpAttachmentId: { not: null } }
        : filter === "missing"
        ? { copyStatus: BlogMediaCopyStatus.MISSING_SOURCE }
        : {}),
      ...(query
        ? {
            OR: [
              { fileName: { contains: query } },
              { altText: { contains: query } },
              { caption: { contains: query } },
              { publicPath: { contains: query } },
              { originalRelativePath: { contains: query } },
            ],
          }
        : {}),
    };

    const [
      allCount,
      readyCount,
      cmsUploadsCount,
      legacyCount,
      missingCount,
      filteredCount,
      rows,
    ] = await Promise.all([
      prisma.blogMedia.count(),
      prisma.blogMedia.count({
        where: {
          copyStatus: {
            in: [BlogMediaCopyStatus.VERIFIED, BlogMediaCopyStatus.COPIED],
          },
        },
      }),
      prisma.blogMedia.count({
        where: {
          originalRelativePath: { startsWith: "cms/" },
          wpAttachmentId: null,
        },
      }),
      prisma.blogMedia.count({
        where: { wpAttachmentId: { not: null } },
      }),
      prisma.blogMedia.count({
        where: { copyStatus: BlogMediaCopyStatus.MISSING_SOURCE },
      }),
      prisma.blogMedia.count({ where }),
      prisma.blogMedia.findMany({
        where,
        orderBy: [{ uploadedAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          fileName: true,
          publicPath: true,
          originalRelativePath: true,
          storageKey: true,
          mimeType: true,
          sizeBytes: true,
          width: true,
          height: true,
          altText: true,
          caption: true,
          description: true,
          copyStatus: true,
          wpAttachmentId: true,
          mediaAssetId: true,
          derivatives: true,
          uploadedAt: true,
          createdAt: true,
          _count: {
            select: {
              featuredInPosts: true,
              settingsAsHero: true,
            },
          },
        },
      }),
    ]);

    const items: AdminBlogMediaManagerItem[] = rows.map((row) => {
      const selected = selectBlogMediaImage(row, {
        role: "card",
        fallbackAlt: row.fileName,
      });
      return {
        id: row.id,
        fileName: row.fileName,
        publicPath: row.publicPath,
        previewUrl: selected?.src ?? null,
        originalRelativePath: row.originalRelativePath,
        storageKey: row.storageKey,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        width: row.width,
        height: row.height,
        altText: decodeOptionalBlogText(row.altText),
        caption: decodeOptionalBlogText(row.caption),
        description: decodeOptionalBlogText(row.description),
        copyStatus: row.copyStatus,
        wpAttachmentId: row.wpAttachmentId,
        mediaAssetId: row.mediaAssetId,
        featuredPostCount: row._count.featuredInPosts,
        usedAsHeroCount: row._count.settingsAsHero,
        uploadedAt: row.uploadedAt,
        createdAt: row.createdAt,
      };
    });

    return {
      schemaReady: true,
      stats: {
        totalCount: allCount,
        readyCount,
        cmsUploadsCount,
        legacyCount,
        missingCount,
      },
      items,
      totalCount: filteredCount,
      page,
      totalPages: Math.max(1, Math.ceil(filteredCount / pageSize)),
    };
  } catch (error: unknown) {
    if (isMissingBlogSchemaError(error)) {
      return {
        schemaReady: false,
        stats: emptyStats,
        items: [],
        totalCount: 0,
        page: 1,
        totalPages: 1,
      };
    }
    serverLogger.error("Failed to load blog media overview", error, {
      module: "blogAdminMedia",
      action: "getOverview",
    });
    return {
      schemaReady: true,
      stats: emptyStats,
      items: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      errorMessage: "Unable to load blog media library.",
    };
  }
}

export async function inspectBlogMediaUsage(
  id: string,
  db: Pick<PrismaClient, "blogMedia" | "blogPost" | "blogSettings"> = prisma
): Promise<BlogMediaUsageInspectionResult> {
  const media = await db.blogMedia.findUnique({
    where: { id },
    select: {
      id: true,
      wpAttachmentId: true,
      publicPath: true,
      originalRelativePath: true,
    },
  });

  if (!media) {
    return {
      found: false,
      isProtectedWpMedia: false,
      featuredInPosts: [],
      inlineContentPosts: [],
      usedAsHeroSettings: false,
      totalUsageCount: 0,
    };
  }

  const contentSearchNeedles = Array.from(
    new Set(
      [
        media.publicPath,
        media.originalRelativePath
          ? `/blog/wp-content/uploads/${media.originalRelativePath}`
          : null,
      ].filter((v): v is string => Boolean(v && v.length > 0))
    )
  );

  const [featuredInPosts, heroCount, inlineContentPosts] = await Promise.all([
    db.blogPost.findMany({
      where: { featuredMediaId: media.id },
      select: { id: true, title: true, slug: true, status: true },
      take: 25,
    }),
    db.blogSettings.count({
      where: { heroMediaId: media.id },
    }),
    contentSearchNeedles.length > 0
      ? db.blogPost.findMany({
          where: {
            OR: contentSearchNeedles.map((needle) => ({
              contentHtml: { contains: needle },
            })),
          },
          select: { id: true, title: true, slug: true, status: true },
          take: 25,
        })
      : Promise.resolve([]),
  ]);

  const usedAsHeroSettings = heroCount > 0;
  const totalUsageCount =
    featuredInPosts.length +
    inlineContentPosts.length +
    (usedAsHeroSettings ? 1 : 0);

  return {
    found: true,
    isProtectedWpMedia: media.wpAttachmentId !== null,
    featuredInPosts: featuredInPosts.map((p) => ({
      ...p,
      title: decodeBlogHtmlEntities(p.title),
    })),
    inlineContentPosts: inlineContentPosts.map((p) => ({
      ...p,
      title: decodeBlogHtmlEntities(p.title),
    })),
    usedAsHeroSettings,
    totalUsageCount,
  };
}

export async function executeUpdateBlogMediaMetadata(
  db: Pick<PrismaClient, "$transaction">,
  user: { id: string; role: AdminRole },
  rawInput: BlogMediaMetadataUpdateInput
): Promise<BlogMediaMutationResult> {
  try {
    if (!hasPermission(user.role, "manageContent")) {
      return {
        success: false,
        error: "Forbidden: missing content management permission.",
      };
    }

    const parsed = blogMediaMetadataUpdateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid media metadata.",
      };
    }

    const input = parsed.data;

    return await db.$transaction(async (tx) => {
      const existing = await tx.blogMedia.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          fileName: true,
          altText: true,
          caption: true,
          description: true,
          mediaAssetId: true,
          wpAttachmentId: true,
        },
      });

      if (!existing) {
        return {
          success: false,
          error: "Selected blog media record was not found.",
        };
      }

      const updated = await tx.blogMedia.update({
        where: { id: existing.id },
        data: {
          altText: input.altText,
          caption: input.caption,
          description: input.description,
        },
      });

      const affectedPosts = await tx.blogPost.findMany({
        where: {
          featuredMediaId: existing.id,
          postType: "post",
          status: BlogPostStatus.PUBLISHED,
        },
        select: { slug: true },
        take: 100,
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.UPDATE,
          entityType: "BlogMedia",
          entityId: existing.id,
          before: sanitizeAuditPayload({
            altText: existing.altText,
            caption: existing.caption,
            description: existing.description,
          }) as Prisma.InputJsonValue,
          after: sanitizeAuditPayload({
            altText: updated.altText,
            caption: updated.caption,
            description: updated.description,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        message: `Metadata saved for "${existing.fileName}".`,
        affectedSlugs: affectedPosts.map((p) => p.slug),
      };
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not update media metadata."),
    };
  }
}

export async function executeDeleteBlogMedia(
  db: Pick<PrismaClient, "$transaction">,
  user: { id: string; role: AdminRole },
  id: string,
  deleteStorageFile: (storageKey: string) => Promise<void> = (key) =>
    MediaStorageService.delete(key)
): Promise<BlogMediaMutationResult> {
  try {
    if (!hasPermission(user.role, "deleteContent")) {
      return {
        success: false,
        error: "Forbidden: deleting media requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    let storageKeyToRemove: string | null = null;
    let fileName = "";

    const txResult = await db.$transaction(async (tx) => {
      const media = await tx.blogMedia.findUnique({
        where: { id },
        select: {
          id: true,
          fileName: true,
          storageKey: true,
          publicPath: true,
          originalRelativePath: true,
          wpAttachmentId: true,
          mediaAssetId: true,
        },
      });

      if (!media) {
        return {
          success: false as const,
          error: "Selected blog media record was not found.",
        };
      }

      if (media.wpAttachmentId !== null) {
        return {
          success: false as const,
          error:
            "Migrated WordPress media records are protected to preserve historical post assets.",
        };
      }

      const contentSearchNeedles = Array.from(
        new Set(
          [
            media.publicPath,
            media.originalRelativePath
              ? `/blog/wp-content/uploads/${media.originalRelativePath}`
              : null,
          ].filter((v): v is string => Boolean(v && v.length > 0))
        )
      );

      const [featuredCount, heroCount, inlineCount] = await Promise.all([
        tx.blogPost.count({ where: { featuredMediaId: media.id } }),
        tx.blogSettings.count({ where: { heroMediaId: media.id } }),
        contentSearchNeedles.length > 0
          ? tx.blogPost.count({
              where: {
                OR: contentSearchNeedles.map((needle) => ({
                  contentHtml: { contains: needle },
                })),
              },
            })
          : Promise.resolve(0),
      ]);

      const totalRefs = featuredCount + heroCount + inlineCount;
      if (totalRefs > 0) {
        return {
          success: false as const,
          error: `This file is in use (${totalRefs} blog reference(s)). Remove it from posts/settings before deleting.`,
        };
      }

      const [siblingBlogMediaCount, otherMediaAssetCount] = media.storageKey
        ? await Promise.all([
            tx.blogMedia.count({
              where: {
                storageKey: media.storageKey,
                id: { not: media.id },
              },
            }),
            tx.mediaAsset.count({
              where: {
                storageKey: media.storageKey,
                ...(media.mediaAssetId
                  ? { id: { not: media.mediaAssetId } }
                  : {}),
              },
            }),
          ])
        : [0, 0];

      let canRemoveLinkedAssetAndFile =
        otherMediaAssetCount === 0 &&
        siblingBlogMediaCount === 0 &&
        Boolean(media.storageKey?.startsWith("blog-uploads/cms/"));

      if (canRemoveLinkedAssetAndFile && media.mediaAssetId) {
        const linkedAsset = await tx.mediaAsset.findUnique({
          where: { id: media.mediaAssetId },
          select: {
            storageKey: true,
            _count: {
              select: {
                departmentsAsHero: true,
                programsAsHero: true,
                facultyPortraits: true,
                heroBanners: true,
                galleryImages: true,
                downloads: true,
                blogMediaAssets: true,
              },
            },
          },
        });

        if (linkedAsset) {
          const externalRefs =
            linkedAsset._count.departmentsAsHero +
            linkedAsset._count.programsAsHero +
            linkedAsset._count.facultyPortraits +
            linkedAsset._count.heroBanners +
            linkedAsset._count.galleryImages +
            linkedAsset._count.downloads;

          if (
            externalRefs > 0 ||
            linkedAsset.storageKey !== media.storageKey
          ) {
            canRemoveLinkedAssetAndFile = false;
          }
        }
      }

      await tx.blogMedia.delete({ where: { id: media.id } });

      if (canRemoveLinkedAssetAndFile && media.mediaAssetId) {
        await tx.mediaAsset
          .delete({ where: { id: media.mediaAssetId } })
          .catch(() => {});
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.DELETE,
          entityType: "BlogMedia",
          entityId: media.id,
          before: sanitizeAuditPayload({
            fileName: media.fileName,
            publicPath: media.publicPath,
            storageKey: media.storageKey,
          }) as Prisma.InputJsonValue,
        },
      });

      if (canRemoveLinkedAssetAndFile && media.storageKey) {
        storageKeyToRemove = media.storageKey;
      }
      fileName = media.fileName;

      return { success: true as const };
    });

    if (!txResult.success) {
      return txResult;
    }

    if (storageKeyToRemove) {
      await deleteStorageFile(storageKeyToRemove).catch((err) => {
        serverLogger.warn("Could not delete orphaned CMS blog media file", err, {
          module: "blogAdminMedia",
          action: "deleteStorageFile",
          storageKey: storageKeyToRemove,
        });
      });
    }

    return {
      success: true,
      message: `Deleted unused CMS blog image "${fileName}".`,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog media asset."),
    };
  }
}
