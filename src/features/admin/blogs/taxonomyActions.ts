"use server";

import { revalidatePath } from "next/cache";
import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { CACHE_TAGS, invalidateCacheTag } from "@/server/cache/tags";
import { prisma } from "@/server/db/client";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import {
  executeDeleteBlogTaxonomyTerm,
  executeMergeBlogTags,
  executeSaveBlogTaxonomyTerm,
  type BlogTaxonomyMutationResult,
} from "@/server/services/adminBlogTaxonomies";
import { syncBlogPostsForTaxonomyTerm } from "@/server/services/blogSearchSync";
import type {
  BlogCategorySaveInput,
  BlogTagMergeInput,
  BlogTagSaveInput,
} from "@/validations/blog";

function revalidateTaxonomyCaches(
  taxonomyType: "category" | "post_tag",
  affectedSlugs: string[] = []
) {
  const tags: string[] = [CACHE_TAGS.blogPostsList];
  if (taxonomyType === "category") {
    tags.push(CACHE_TAGS.blogCategories, CACHE_TAGS.blogSettings);
    for (const slug of affectedSlugs) {
      if (slug) tags.push(CACHE_TAGS.blogCategory(slug));
    }
    revalidatePath("/admin/blogs/categories");
  } else {
    for (const slug of affectedSlugs) {
      if (slug) tags.push(CACHE_TAGS.blogTag(slug));
    }
    revalidatePath("/admin/blogs/tags");
  }

  invalidateCacheTag(...tags);
  revalidatePath("/admin/blogs");
  revalidatePath("/blog");
}

export async function saveBlogCategoryAction(
  rawInput: BlogCategorySaveInput
): Promise<BlogTaxonomyMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const result = await executeSaveBlogTaxonomyTerm(
      prisma,
      session.user,
      "category",
      rawInput
    );

    if (result.success) {
      revalidateTaxonomyCaches("category", result.affectedSlugs);
      if (rawInput.id && result.id) {
        await syncBlogPostsForTaxonomyTerm(prisma, result.id);
      }
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to save blog category", error, {
      module: "blogTaxonomyActions",
      action: "saveCategory",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save blog category."),
    };
  }
}

export async function deleteBlogCategoryAction(
  id: string
): Promise<BlogTaxonomyMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const result = await executeDeleteBlogTaxonomyTerm(
      prisma,
      session.user,
      "category",
      id
    );

    if (result.success) {
      revalidateTaxonomyCaches("category", result.affectedSlugs);
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to delete blog category", error, {
      module: "blogTaxonomyActions",
      action: "deleteCategory",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog category."),
    };
  }
}

export async function saveBlogTagAction(
  rawInput: BlogTagSaveInput
): Promise<BlogTaxonomyMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const result = await executeSaveBlogTaxonomyTerm(
      prisma,
      session.user,
      "post_tag",
      rawInput
    );

    if (result.success) {
      revalidateTaxonomyCaches("post_tag", result.affectedSlugs);
      if (rawInput.id && result.id) {
        await syncBlogPostsForTaxonomyTerm(prisma, result.id);
      }
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to save blog tag", error, {
      module: "blogTaxonomyActions",
      action: "saveTag",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save blog tag."),
    };
  }
}

export async function mergeBlogTagsAction(
  rawInput: BlogTagMergeInput
): Promise<BlogTaxonomyMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const result = await executeMergeBlogTags(prisma, session.user, rawInput);

    if (result.success) {
      revalidateTaxonomyCaches("post_tag", result.affectedSlugs);
      await syncBlogPostsForTaxonomyTerm(prisma, rawInput.targetId);
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to merge blog tags", error, {
      module: "blogTaxonomyActions",
      action: "mergeTags",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not merge blog tags."),
    };
  }
}

export async function deleteBlogTagAction(
  id: string
): Promise<BlogTaxonomyMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const result = await executeDeleteBlogTaxonomyTerm(
      prisma,
      session.user,
      "post_tag",
      id
    );

    if (result.success) {
      revalidateTaxonomyCaches("post_tag", result.affectedSlugs);
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to delete blog tag", error, {
      module: "blogTaxonomyActions",
      action: "deleteTag",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog tag."),
    };
  }
}
