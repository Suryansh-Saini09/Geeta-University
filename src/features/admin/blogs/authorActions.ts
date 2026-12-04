"use server";

import { revalidatePath } from "next/cache";
import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { CACHE_TAGS, invalidateCacheTag } from "@/server/cache/tags";
import { prisma } from "@/server/db/client";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import {
  executeDeleteBlogAuthor,
  executeSaveBlogAuthor,
  type BlogAuthorMutationResult,
} from "@/server/services/adminBlogAuthors";
import type { BlogAuthorSaveInput } from "@/validations/blog";

function revalidateAuthorCaches(affectedSlugs: string[] = []) {
  const tags: string[] = [CACHE_TAGS.blogPostsList];
  for (const slug of affectedSlugs) {
    if (slug) tags.push(CACHE_TAGS.blogPost(slug));
  }
  invalidateCacheTag(...tags);
  revalidatePath("/admin/blogs/authors");
  revalidatePath("/admin/blogs");
  revalidatePath("/blog");
}

export async function saveBlogAuthorAction(
  rawInput: BlogAuthorSaveInput
): Promise<BlogAuthorMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const result = await executeSaveBlogAuthor(prisma, session.user, rawInput);
    if (result.success) {
      revalidateAuthorCaches(result.affectedSlugs);
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to save blog author", error, {
      module: "blogAuthorActions",
      action: "saveAuthor",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save blog author."),
    };
  }
}

export async function deleteBlogAuthorAction(
  id: string
): Promise<BlogAuthorMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const result = await executeDeleteBlogAuthor(prisma, session.user, id);
    if (result.success) {
      revalidateAuthorCaches();
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to delete blog author", error, {
      module: "blogAuthorActions",
      action: "deleteAuthor",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog author."),
    };
  }
}
