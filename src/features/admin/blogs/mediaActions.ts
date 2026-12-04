"use server";

import { revalidatePath } from "next/cache";
import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { CACHE_TAGS, invalidateCacheTag } from "@/server/cache/tags";
import { prisma } from "@/server/db/client";
import {
  browseBlogMediaLibrary,
  executeDeleteBlogMedia,
  executeUpdateBlogMediaMetadata,
  inspectBlogMediaUsage,
  promoteMediaAssetToBlogMedia,
  uploadBlogImageAsset,
  type BlogMediaBrowserResult,
  type BlogMediaLibraryFilter,
  type BlogMediaMutationResult,
  type BlogMediaUploadResult,
  type BlogMediaUsageInspectionResult,
} from "@/server/media/blogAdminMediaService";
import { MAX_IMAGE_BYTES } from "@/server/media/cmsUploadService";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import type { BlogMediaMetadataUpdateInput } from "@/validations/blog";

export async function uploadBlogMediaAction(
  formData: FormData
): Promise<BlogMediaUploadResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { success: false, error: "Please select a valid image to upload." };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return {
        success: false,
        error: `Image exceeds the maximum ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB upload limit.`,
      };
    }

    const purpose =
      formData.get("purpose") === "featured" ? "featured" : "content";
    const altText =
      typeof formData.get("altText") === "string"
        ? (formData.get("altText") as string)
        : null;
    const caption =
      typeof formData.get("caption") === "string"
        ? (formData.get("caption") as string)
        : null;

    const bytes = Buffer.from(await file.arrayBuffer());
    const result = await uploadBlogImageAsset(bytes, file.name, {
      purpose,
      altText,
      caption,
      userId: session.user.id,
    });

    if (result.success) {
      revalidatePath("/admin/media");
      revalidatePath("/admin/blogs");
      revalidatePath("/admin/blogs/media");
    }

    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to upload blog image", error, {
      module: "blogMediaActions",
      action: "uploadBlogMedia",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not upload image."),
    };
  }
}

export async function browseBlogMediaAction(params: {
  source?: "blog" | "cms";
  query?: string;
  filter?: BlogMediaLibraryFilter;
  page?: number;
}): Promise<BlogMediaBrowserResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    return await browseBlogMediaLibrary({
      source: params.source,
      query: params.query,
      filter: params.filter,
      page: params.page,
    });
  } catch (error: unknown) {
    serverLogger.error("Failed to browse blog media", error, {
      module: "blogMediaActions",
      action: "browseBlogMedia",
    });
    return {
      success: false,
      schemaReady: true,
      items: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      error: sanitizeErrorMessage(error, "Could not load media library."),
    };
  }
}

export async function promoteMediaAssetToBlogMediaAction(
  mediaAssetId: string
): Promise<BlogMediaUploadResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const res = await promoteMediaAssetToBlogMedia(mediaAssetId, session.user.id);
    if (res.success) {
      revalidatePath("/admin/blogs/media");
    }
    return res;
  } catch (error: unknown) {
    serverLogger.error("Failed to link media asset for blog", error, {
      module: "blogMediaActions",
      action: "promoteMediaAsset",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not prepare selected media."),
    };
  }
}

export async function inspectBlogMediaUsageAction(
  id: string
): Promise<BlogMediaUsageInspectionResult> {
  const session = await requireAdminSession();
  assertPermission(session.user.role, "manageContent");
  return inspectBlogMediaUsage(id, prisma);
}

export async function updateBlogMediaMetadataAction(
  rawInput: BlogMediaMetadataUpdateInput
): Promise<BlogMediaMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const result = await executeUpdateBlogMediaMetadata(
      prisma,
      session.user,
      rawInput
    );

    if (result.success) {
      const tags: string[] = [
        CACHE_TAGS.blogPostsList,
        CACHE_TAGS.blogSettings,
        ...(result.affectedSlugs ?? []).map((slug) =>
          CACHE_TAGS.blogPost(slug)
        ),
      ];
      invalidateCacheTag(...tags);
      revalidatePath("/admin/blogs/media");
      revalidatePath("/admin/blogs");
      revalidatePath("/blog");
    }

    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to update blog media metadata", error, {
      module: "blogMediaActions",
      action: "updateMetadata",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not update media metadata."),
    };
  }
}

export async function deleteBlogMediaAction(
  id: string
): Promise<BlogMediaMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const result = await executeDeleteBlogMedia(prisma, session.user, id);
    if (result.success) {
      revalidatePath("/admin/blogs/media");
      revalidatePath("/admin/media");
      revalidatePath("/admin/blogs");
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to delete blog media", error, {
      module: "blogMediaActions",
      action: "deleteMedia",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog media."),
    };
  }
}
