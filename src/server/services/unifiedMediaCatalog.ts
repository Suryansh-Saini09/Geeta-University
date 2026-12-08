if (typeof window !== "undefined") {
  throw new Error("This module can only be executed on the server.");
}

import fs from "node:fs";
import path from "node:path";
import { AuditAction } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { checkMediaAssetUsage } from "@/server/media/cmsUploadService";
import { MediaStorageService } from "@/server/media/storage";
import { optimizeImageBuffer } from "@/server/media/imageOptimizer";
import { detectFormat } from "@/server/media/cmsUploadService";
import { serverLogger } from "@/lib/security/logger";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import {
  getMediaUsageIndex,
  invalidateMediaUsageCache,
  lookupMediaUsage,
} from "@/server/media/mediaUsageService";

export type MediaCategory = "ALL" | "IMAGE" | "PDF" | "VIDEO";
export type MediaSortOption = "newest" | "oldest" | "name_asc" | "name_desc" | "size_desc" | "size_asc";
export type MediaStorageStatus = "AVAILABLE" | "MISSING" | "SIZE_MISMATCH" | "VERIFYING";

export interface UnifiedMediaAsset {
  id: string; // Database cuid or "static:<url>"
  url: string; // Relative canonical public URL: e.g. "/about/campus.webp", "/uploads/all/..."
  fileName: string;
  directory: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  category: "IMAGE" | "PDF" | "VIDEO";
  altText: string | null;
  caption: string | null;
  createdAt: Date;
  updatedAt?: Date;
  source: "db" | "static"; // internal provenance only - NOT displayed as a badge in UI
  usageCount: number;
  isReferenced: boolean;
  canDelete: boolean; // false for repository static files, true only for unreferenced CMS uploads
  storageStatus: MediaStorageStatus;
  storageKey?: string;
}

export interface CatalogQueryFilters {
  query?: string;
  category?: MediaCategory;
  directory?: string;
  usage?: "ALL" | "USED" | "UNUSED";
  sort?: MediaSortOption;
  page?: number;
  pageSize?: number;
}

export interface CatalogQueryResult {
  assets: UnifiedMediaAsset[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  metrics: {
    total: number;
    images: number;
    documents: number;
    videos: number;
    inUse: number;
  };
  directories: string[];
}

// In-memory cache for static manifest
let cachedStaticManifest: Array<{
  url: string;
  fileName: string;
  directory: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  category: "IMAGE" | "PDF" | "VIDEO";
}> | null = null;

function getStaticManifest() {
  if (cachedStaticManifest) return cachedStaticManifest;

  const manifestPath = path.join(process.cwd(), "src", "server", "media", "publicMediaManifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      if (Array.isArray(data)) {
        cachedStaticManifest = data;
        return cachedStaticManifest;
      }
    } catch (err) {
      serverLogger.warn("Could not parse publicMediaManifest.json", err, { module: "mediaCatalog", action: "loadStaticManifest" });
    }
  }

  cachedStaticManifest = [];
  return cachedStaticManifest;
}

const CATALOG_TTL_MS = 60 * 1000;
const STORAGE_CHECK_CONCURRENCY = 15;

let cachedCatalog: {
  assets: UnifiedMediaAsset[];
  builtAt: number;
  usageBuiltAt: number;
} | null = null;
let inflightCatalogBuild: Promise<UnifiedMediaAsset[]> | null = null;

export function resetCatalogCache() {
  cachedStaticManifest = null;
  cachedCatalog = null;
  invalidateMediaUsageCache();
}

async function checkStorageAvailabilityBatch(keys: string[]): Promise<Map<string, MediaStorageStatus>> {
  const result = new Map<string, MediaStorageStatus>();
  for (let i = 0; i < keys.length; i += STORAGE_CHECK_CONCURRENCY) {
    const chunk = keys.slice(i, i + STORAGE_CHECK_CONCURRENCY);
    const checks = await Promise.all(
      chunk.map(async (key) => {
        try {
          const exists = await MediaStorageService.exists(key);
          return [key, exists ? ("AVAILABLE" as const) : ("MISSING" as const)] as const;
        } catch {
          return [key, "MISSING" as const] as const;
        }
      })
    );
    for (const [key, status] of checks) {
      result.set(key, status);
    }
  }
  return result;
}

/**
 * Builds the unified, deduplicated list of all media assets across
 * MariaDB MediaAsset records and static public repository files, enriched
 * with complete usage counts across DB tables, JSON columns, Blog, and src/.
 */
export async function getUnifiedMediaCatalog(): Promise<UnifiedMediaAsset[]> {
  const usageIndex = await getMediaUsageIndex();
  if (
    cachedCatalog &&
    cachedCatalog.usageBuiltAt === usageIndex.builtAt &&
    Date.now() - cachedCatalog.builtAt < CATALOG_TTL_MS
  ) {
    return cachedCatalog.assets;
  }

  if (inflightCatalogBuild) {
    return inflightCatalogBuild;
  }

  inflightCatalogBuild = (async () => {
    const staticItems = getStaticManifest();

    // Fetch all DB MediaAssets with relational usage counts
    const dbAssets = await prisma.mediaAsset.findMany({
      include: {
        _count: {
          select: {
            galleryImages: true,
            departmentsAsHero: true,
            programsAsHero: true,
            facultyPortraits: true,
            heroBanners: true,
            downloads: true,
            blogMediaAssets: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const storageStatuses = await checkStorageAvailabilityBatch(
      dbAssets.map((db) => db.storageKey)
    );

    // Map to store deduplicated assets by normalized relative URL (lowercase)
    const catalogMap = new Map<string, UnifiedMediaAsset>();

    // 1. Populate from static manifest
    for (const item of staticItems) {
      const normUrl = item.url.trim().toLowerCase();
      const isCmsUpload = normUrl.startsWith("/uploads/cms/");
      const usage = lookupMediaUsage(usageIndex, item.url);

      catalogMap.set(normUrl, {
        id: `static:${item.url}`,
        url: item.url,
        fileName: item.fileName,
        directory: item.directory,
        extension: item.extension,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        category: item.category,
        altText: null,
        caption: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        source: "static",
        usageCount: usage.usageCount,
        isReferenced: usage.usageCount > 0,
        canDelete: isCmsUpload && usage.usageCount === 0,
        storageStatus: "AVAILABLE",
      });
    }

    // 2. Merge database MediaAsset records
    for (const db of dbAssets) {
      const normUrl = (db.url || "").trim().toLowerCase();
      const relationalUsage = Object.values(db._count).reduce((sum, c) => sum + c, 0);
      const indexedUsage = lookupMediaUsage(usageIndex, db.url).usageCount;
      const effectiveUsage = Math.max(relationalUsage, indexedUsage);
      const isCmsUpload = normUrl.startsWith("/uploads/cms/") || db.storageKey.startsWith("uploads/cms/");

      const ext =
        path.extname(db.fileName).replace(/^\./, "").toLowerCase() ||
        (db.mimeType.startsWith("image/") ? "webp" : "pdf");

      let cat: "IMAGE" | "PDF" | "VIDEO" = "IMAGE";
      if (
        db.mimeType === "application/pdf" ||
        ["pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "zip"].includes(ext)
      ) {
        cat = "PDF";
      } else if (db.mimeType.startsWith("video/") || ["mp4", "webm", "mov", "m4v"].includes(ext)) {
        cat = "VIDEO";
      }

      const status = storageStatuses.get(db.storageKey) ?? "AVAILABLE";

      if (catalogMap.has(normUrl)) {
        // Merge with existing static item: DB record metadata takes precedence!
        const existing = catalogMap.get(normUrl)!;
        const mergedUsage = Math.max(effectiveUsage, existing.usageCount);
        existing.id = db.id;
        existing.altText = db.altText || existing.altText;
        existing.caption = db.caption || existing.caption;
        existing.createdAt = db.createdAt;
        existing.updatedAt = db.updatedAt;
        existing.usageCount = mergedUsage;
        existing.isReferenced = mergedUsage > 0;
        existing.canDelete = isCmsUpload && mergedUsage === 0;
        existing.source = "db";
        existing.storageStatus = status;
        existing.storageKey = db.storageKey;
      } else {
        // Dynamic upload or /api/media/[key] asset not present in static manifest
        const dir = normUrl.startsWith("/") ? normUrl.split("/").slice(1, -1).join("/") || "(root)" : "(root)";

        catalogMap.set(normUrl, {
          id: db.id,
          url: db.url,
          fileName: db.fileName,
          directory: dir,
          extension: ext,
          mimeType: db.mimeType,
          sizeBytes: db.sizeBytes,
          category: cat,
          altText: db.altText || null,
          caption: db.caption || null,
          createdAt: db.createdAt,
          updatedAt: db.updatedAt,
          source: "db",
          usageCount: effectiveUsage,
          isReferenced: effectiveUsage > 0,
          canDelete: isCmsUpload && effectiveUsage === 0,
          storageStatus: status,
          storageKey: db.storageKey,
        });
      }
    }

    const result = Array.from(catalogMap.values());
    cachedCatalog = {
      assets: result,
      builtAt: Date.now(),
      usageBuiltAt: usageIndex.builtAt,
    };
    return result;
  })().finally(() => {
    inflightCatalogBuild = null;
  });

  return inflightCatalogBuild;
}

/**
 * Queries the unified catalog with search, category filtering, directory filtering,
 * sorting, and pagination.
 */
export async function queryUnifiedMediaCatalog(
  filters: CatalogQueryFilters = {}
): Promise<CatalogQueryResult> {
  const allAssets = await getUnifiedMediaCatalog();

  const query = (filters.query || "").trim().toLowerCase();
  const category = filters.category || "ALL";
  const directory = (filters.directory || "").trim().toLowerCase();
  const usage = filters.usage || "ALL";
  const sort = filters.sort || "newest";
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.max(1, Math.min(filters.pageSize ?? 24, 100));

  // Compute overall collection metrics
  let imageCount = 0;
  let pdfCount = 0;
  let videoCount = 0;
  let inUseCount = 0;
  const directorySet = new Set<string>();

  for (const a of allAssets) {
    if (a.category === "IMAGE") imageCount++;
    else if (a.category === "PDF") pdfCount++;
    else if (a.category === "VIDEO") videoCount++;

    if (a.isReferenced || a.usageCount > 0) inUseCount++;

    const topDir = a.directory.split("/")[0];
    if (topDir && topDir !== "(root)") directorySet.add(topDir);
  }

  // Filter items
  const filtered = allAssets.filter((asset) => {
    // 1. Category Filter
    if (category !== "ALL" && asset.category !== category) {
      return false;
    }

    // 2. Directory Filter
    if (directory && directory !== "all") {
      const assetDir = asset.directory.toLowerCase();
      if (!assetDir.startsWith(directory)) return false;
    }

    // 3. Usage Filter
    if (usage === "USED" && asset.usageCount === 0 && !asset.isReferenced) {
      return false;
    }
    if (usage === "UNUSED" && (asset.usageCount > 0 || asset.isReferenced)) {
      return false;
    }

    // 4. Search Query Filter (multi-token, case-insensitive, tolerant of hyphens/spaces/underscores)
    if (query) {
      const cleanQ = query.replace(/[-_]/g, " ");
      const qTokens = cleanQ.split(/\s+/).filter(Boolean);

      const fileNameNorm = asset.fileName.toLowerCase().replace(/[-_]/g, " ");
      const urlNorm = asset.url.toLowerCase().replace(/[-_]/g, " ");
      const dirNorm = asset.directory.toLowerCase().replace(/[-_]/g, " ");
      const altNorm = (asset.altText || "").toLowerCase().replace(/[-_]/g, " ");
      const capNorm = (asset.caption || "").toLowerCase().replace(/[-_]/g, " ");

      const searchableText = `${fileNameNorm} ${urlNorm} ${dirNorm} ${altNorm} ${capNorm}`;

      const matchesAllTokens = qTokens.every((token) => searchableText.includes(token));
      if (!matchesAllTokens) return false;
    }

    return true;
  });

  // Sort items
  filtered.sort((a, b) => {
    switch (sort) {
      case "name_asc":
        return a.fileName.localeCompare(b.fileName);
      case "name_desc":
        return b.fileName.localeCompare(a.fileName);
      case "size_desc":
        return b.sizeBytes - a.sizeBytes;
      case "size_asc":
        return a.sizeBytes - b.sizeBytes;
      case "oldest":
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case "newest":
      default:
        // Put DB assets / recently created first, then deterministic filename
        const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.fileName.localeCompare(b.fileName);
    }
  });

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedAssets = filtered.slice(startIndex, startIndex + pageSize);

  const sortedDirs = Array.from(directorySet).sort();

  return {
    assets: paginatedAssets,
    totalCount,
    page: safePage,
    pageSize,
    totalPages,
    metrics: {
      total: allAssets.length,
      images: imageCount,
      documents: pdfCount,
      videos: videoCount,
      inUse: inUseCount,
    },
    directories: sortedDirs,
  };
}

/**
 * Finds a single unified media asset by ID or URL.
 */
export async function getUnifiedMediaAssetByIdOrUrl(idOrUrl: string): Promise<UnifiedMediaAsset | null> {
  if (!idOrUrl) return null;
  const decoded = decodeURIComponent(idOrUrl).trim();
  const lower = decoded.toLowerCase();

  const all = await getUnifiedMediaCatalog();

  // Try direct ID match
  const byId = all.find((a) => a.id === decoded || a.id.toLowerCase() === lower);
  if (byId) return byId;

  // Try URL match
  const byUrl = all.find((a) => a.url.toLowerCase() === lower || a.url.toLowerCase() === `/${lower.replace(/^\//, "")}`);
  if (byUrl) return byUrl;

  return null;
}

/**
 * Saves or updates searchable metadata (altText, caption) for any asset in the catalog.
 * Upserts a MediaAsset record in Aiven MySQL if the asset was previously only static.
 */
export async function updateUnifiedMediaAssetMetadata(params: {
  idOrUrl: string;
  altText?: string | null;
  caption?: string | null;
  userId?: string;
}): Promise<{ success: boolean; asset?: UnifiedMediaAsset; error?: string }> {
  try {
    const target = await getUnifiedMediaAssetByIdOrUrl(params.idOrUrl);
    if (!target) {
      return { success: false, error: "Asset not found in media catalog." };
    }

    const storageKey = target.url.startsWith("/") ? target.url.slice(1) : target.url;

    const upserted = await prisma.$transaction(async (tx) => {
      const existing = await tx.mediaAsset.findFirst({
        where: {
          OR: [{ id: target.id }, { url: target.url }, { storageKey }],
        },
      });

      let record;
      if (existing) {
        record = await tx.mediaAsset.update({
          where: { id: existing.id },
          data: {
            altText: params.altText !== undefined ? params.altText : existing.altText,
            caption: params.caption !== undefined ? params.caption : existing.caption,
          },
        });

        if (params.userId) {
          await tx.auditLog.create({
            data: {
              actorId: params.userId,
              action: AuditAction.UPDATE,
              entityType: "MediaAsset",
              entityId: record.id,
              before: existing,
              after: record,
            },
          });
        }
      } else {
        record = await tx.mediaAsset.create({
          data: {
            fileName: target.fileName,
            storageKey,
            url: target.url,
            mimeType: target.mimeType,
            sizeBytes: target.sizeBytes,
            altText: params.altText || null,
            caption: params.caption || null,
            createdById: params.userId || null,
          },
        });

        if (params.userId) {
          await tx.auditLog.create({
            data: {
              actorId: params.userId,
              action: AuditAction.CREATE,
              entityType: "MediaAsset",
              entityId: record.id,
              after: record,
            },
          });
        }
      }

      return record;
    });

    target.id = upserted.id;
    target.altText = upserted.altText;
    target.caption = upserted.caption;
    target.source = "db";

    return { success: true, asset: target };
  } catch (err: any) {
    serverLogger.error("Error updating media asset metadata", err, { module: "mediaCatalog", action: "updateMetadata", idOrUrl: params.idOrUrl });
    return { success: false, error: sanitizeErrorMessage(err, "Failed to update asset metadata.") };
  }
}

/**
 * Ensures a MediaAsset database record exists for a given catalog asset URL or ID.
 * Returns the MediaAsset record with valid database ID.
 */
export async function ensureMediaAssetRecord(idOrUrl: string, userId?: string) {
  const asset = await getUnifiedMediaAssetByIdOrUrl(idOrUrl);
  if (!asset) throw new Error(`Asset not found: ${idOrUrl}`);

  const storageKey = asset.url.startsWith("/") ? asset.url.slice(1) : asset.url;

  const existing = await prisma.mediaAsset.findFirst({
    where: { OR: [{ id: asset.id }, { storageKey }, { url: asset.url }] },
  });

  if (existing) return existing;

  const created = await prisma.mediaAsset.create({
    data: {
      fileName: asset.fileName,
      storageKey,
      url: asset.url,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
      altText: asset.altText,
      caption: asset.caption,
      createdById: userId || null,
    },
  });

  return created;
}

/**
 * Deletes an asset safely.
 * Rejects deletion of static repository files.
 * Rejects deletion of assets actively referenced in CMS records or database models.
 */
export async function deleteUnifiedMediaAssetSafe(params: {
  idOrUrl: string;
  userId?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const target = await getUnifiedMediaAssetByIdOrUrl(params.idOrUrl);
    if (!target) {
      return { success: false, error: "Asset not found." };
    }

    // 1. Never permit deletion of repository static files
    const isManagedUpload = target.url.startsWith("/uploads/cms/");
    if (!isManagedUpload) {
      return {
        success: false,
        error: "Cannot delete repository-managed asset. Static assets in public/ are tracked in the codebase and cannot be deleted via the Media Library.",
      };
    }

    // 2. Check relational references in database
    const dbAsset = await prisma.mediaAsset.findFirst({
      where: { OR: [{ id: target.id }, { url: target.url }] },
      include: {
        _count: {
          select: {
            galleryImages: true,
            departmentsAsHero: true,
            programsAsHero: true,
            facultyPortraits: true,
            heroBanners: true,
            downloads: true,
          },
        },
      },
    });

    if (dbAsset) {
      const relCount = Object.values(dbAsset._count).reduce((sum, c) => sum + c, 0);
      if (relCount > 0) {
        return {
          success: false,
          error: `This file is referenced by ${relCount} database record(s) and cannot be deleted.`,
        };
      }
    }

    // 3. Check CMS content field usage (PageSection, Department JSON, etc.)
    const usage = await checkMediaAssetUsage(target.url);
    if (usage.isShared || usage.totalUsageCount > 0) {
      return {
        success: false,
        error: `This file is actively used across ${usage.totalUsageCount} CMS page section(s) and cannot be deleted.`,
      };
    }

    // 4. Safe deletion: remove DB record, persistent storage object, and local cache
    if (dbAsset) {
      await prisma.$transaction(async (tx) => {
        await tx.mediaAsset.delete({ where: { id: dbAsset.id } });
        if (params.userId) {
          await tx.auditLog.create({
            data: {
              actorId: params.userId,
              action: AuditAction.DELETE,
              entityType: "MediaAsset",
              entityId: dbAsset.id,
              before: dbAsset,
            },
          });
        }
      });
    }

    // Delete from persistent storage
    const storageKeyToDelete = dbAsset?.storageKey || (target.url.startsWith("/") ? target.url.slice(1) : target.url);
    await MediaStorageService.delete(storageKeyToDelete).catch(() => {});

    // Remove file on disk if it exists under public/uploads/cms
    if (target.url.startsWith("/uploads/cms/")) {
      const cmsSubPath = target.url.replace(/^\/uploads\/cms\//, "");
      const diskPath = path.join(process.cwd(), "public", "uploads", "cms", cmsSubPath);
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch (err) {
          serverLogger.warn("Could not remove file on disk", err, { module: "mediaCatalog", action: "deletePhysicalFile" });
        }
      }
    }

    resetCatalogCache();
    return { success: true };
  } catch (err: any) {
    serverLogger.error("Error deleting media asset", err, { module: "mediaCatalog", action: "deleteAsset", idOrUrl: params.idOrUrl });
    return { success: false, error: sanitizeErrorMessage(err, "Failed to delete media asset.") };
  }
}

/**
 * Replaces the binary contents of an existing media asset.
 * Preserves the database ID, URL, storageKey, and all existing relationships.
 */
export async function replaceMediaAssetBinary(params: {
  idOrUrl: string;
  bytes: Buffer;
  fileName: string;
  userId?: string;
}): Promise<{ success: boolean; asset?: UnifiedMediaAsset; error?: string }> {
  try {
    const target = await getUnifiedMediaAssetByIdOrUrl(params.idOrUrl);
    if (!target) {
      return { success: false, error: "Asset not found." };
    }

    // Detect format and magic bytes
    const format = detectFormat(params.bytes);
    if (!format) {
      return { success: false, error: "Unsupported file format. Please upload a valid image or PDF." };
    }

    let finalBytes = params.bytes;
    let finalWidth: number | null = null;
    let finalHeight: number | null = null;

    if (format.isImage) {
      try {
        const opt = await optimizeImageBuffer(params.bytes, {
          profile: "default",
        });
        finalBytes = opt.buffer;
        finalWidth = opt.width || null;
        finalHeight = opt.height || null;
      } catch (optErr) {
        serverLogger.warn("Image optimization skipped during binary replace", optErr);
      }
    }

    // Look up or ensure MediaAsset record
    const storageKey = target.storageKey || (target.url.startsWith("/") ? target.url.slice(1) : target.url);

    // 1. Write to persistent storage
    await MediaStorageService.upload(storageKey, finalBytes, format.mimeType);

    // 2. Verify write immediately
    const verified = await MediaStorageService.verifyIntegrity(storageKey, finalBytes.length);
    if (!verified.valid) {
      throw new Error(`Persistent storage verification failed: ${verified.reason}`);
    }

    // 3. Mirror to local disk ONLY in non-production development
    if (process.env.NODE_ENV !== "production" && target.url.startsWith("/uploads/cms/")) {
      const cmsSubPath = target.url.replace(/^\/uploads\/cms\//, "");
      const diskPath = path.join(process.cwd(), "public", "uploads", "cms", cmsSubPath);
      try {
        fs.mkdirSync(path.dirname(diskPath), { recursive: true });
        fs.writeFileSync(diskPath, finalBytes);
      } catch {}
    }

    // 4. Update database record
    const dbAsset = await prisma.mediaAsset.findFirst({
      where: { OR: [{ id: target.id }, { storageKey }, { url: target.url }] },
    });

    if (dbAsset) {
      await prisma.$transaction(async (tx) => {
        await tx.mediaAsset.update({
          where: { id: dbAsset.id },
          data: {
            sizeBytes: finalBytes.length,
            width: finalWidth,
            height: finalHeight,
            mimeType: format.mimeType,
            updatedAt: new Date(),
          },
        });

        if (params.userId) {
          await tx.auditLog.create({
            data: {
              actorId: params.userId,
              action: AuditAction.UPDATE,
              entityType: "MediaAsset",
              entityId: dbAsset.id,
              after: {
                action: "REPLACE_BINARY",
                sizeBytes: finalBytes.length,
                width: finalWidth,
                height: finalHeight,
              },
            },
          });
        }
      });
    }

    resetCatalogCache();
    target.sizeBytes = finalBytes.length;
    target.storageStatus = "AVAILABLE";

    return { success: true, asset: target };
  } catch (err: any) {
    serverLogger.error("Failed to replace media asset binary", err, {
      module: "mediaCatalog",
      action: "replaceBinary",
      idOrUrl: params.idOrUrl,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(err, "Failed to replace asset binary."),
    };
  }
}
