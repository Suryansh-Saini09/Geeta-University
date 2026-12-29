"use server";

import { revalidatePath } from "next/cache";
import { BlogPostStatus } from "@prisma/client";
import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import { CACHE_TAGS, invalidateCacheTag } from "@/server/cache/tags";
import {
  executeBulkBlogPostOperation,
  executeCreateBlogPost,
  executeDeleteBlogPostPermanently,
  executeDuplicateBlogPost,
  executeRestoreBlogRevision,
  executeTransitionBlogStatus,
  executeUpdateBlogPost,
  type BlogWorkflowResult,
  type BulkBlogOperationResult,
} from "@/server/services/adminBlogWorkflow";
import {
  retryBlogPostSearchSync,
  syncBlogPostsBatch,
  type BlogSearchBatchSyncResult,
  type BlogSearchSyncResult,
} from "@/server/services/blogSearchSync";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import type {
  BlogBulkOperationInput,
  BlogPostSaveInput,
} from "@/validations/blog";

export type BlogActionResult = Omit<BlogWorkflowResult, "affectedSlugs">;
export type BulkBlogActionResult = Omit<
  BulkBlogOperationResult,
  "affectedSlugs"
>;

function invalidateAllBlogCaches(slugs: string[]) {
  const tags = new Set<string>([
    CACHE_TAGS.blogPostsList,
    CACHE_TAGS.blogCategories,
    CACHE_TAGS.blogSettings,
  ]);
  for (const s of slugs) {
    if (s) tags.add(CACHE_TAGS.blogPost(s));
  }
  invalidateCacheTag(...Array.from(tags));

  try {
    revalidatePath("/admin");
    revalidatePath("/admin/blogs");
    revalidatePath("/blog");
    revalidatePath("/sitemap.xml");
    for (const s of slugs) {
      if (s) revalidatePath(`/blog/${s}`);
    }
  } catch {
    // Safe no-op outside Next.js request lifecycle
  }
}

export async function createBlogPostAction(
  rawInput: BlogPostSaveInput
): Promise<BlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");
    const res = await executeCreateBlogPost(prisma, session.user, rawInput);
    if (res.success && res.affectedSlugs) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Failed to create blog post", error, {
      module: "adminBlogs",
      action: "createBlogPost",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not create blog post."),
    };
  }
}

export async function updateBlogPostAction(params: {
  id: string;
  expectedUpdatedAt: string;
  data: BlogPostSaveInput;
}): Promise<BlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");
    const res = await executeUpdateBlogPost(prisma, session.user, params);
    if (res.success && res.affectedSlugs) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Failed to update blog post", error, {
      module: "adminBlogs",
      action: "updateBlogPost",
      id: params.id,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save blog post."),
    };
  }
}

export async function transitionBlogStatusAction(rawInput: {
  id: string;
  targetStatus: BlogPostStatus;
  scheduledFor?: string | null;
  expectedUpdatedAt: string;
}): Promise<BlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");
    const res = await executeTransitionBlogStatus(prisma, session.user, rawInput);
    if (res.success && res.affectedSlugs) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Failed to transition blog status", error, {
      module: "adminBlogs",
      action: "transitionBlogStatus",
      id: rawInput.id,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not update post status."),
    };
  }
}

export async function restoreBlogRevisionAction(params: {
  postId: string;
  revisionId: string;
  expectedUpdatedAt: string;
}): Promise<BlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");
    const res = await executeRestoreBlogRevision(prisma, session.user, params);
    if (res.success && res.affectedSlugs) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Failed to restore blog revision", error, {
      module: "adminBlogs",
      action: "restoreRevision",
      postId: params.postId,
      revisionId: params.revisionId,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not restore revision."),
    };
  }
}

export async function retryBlogSearchSyncAction(postId: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  searchSync?: BlogSearchSyncResult;
}> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const cleanId = postId?.trim();
    if (!cleanId) {
      return { success: false, error: "Blog post ID is missing." };
    }

    const searchSync = await retryBlogPostSearchSync(prisma, cleanId);
    if (!searchSync.ok) {
      return {
        success: false,
        error: searchSync.error || "Could not synchronize blog post with search index.",
        searchSync,
      };
    }

    return {
      success: true,
      searchSync,
      message:
        searchSync.action === "upserted"
          ? "Site-wide search index synchronized."
          : "Site-wide search index updated (post excluded as ineligible).",
    };
  } catch (error: unknown) {
    serverLogger.error("Failed to retry blog search sync", error, {
      module: "adminBlogs",
      action: "retryBlogSearchSync",
      postId,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not synchronize search index."),
    };
  }
}

export async function repairBlogSearchIndexAction(): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  summary?: BlogSearchBatchSyncResult;
}> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "publishContent");

    const summary = await syncBlogPostsBatch(prisma, { pruneOrphans: true });
    if (!summary.ok) {
      return {
        success: false,
        summary,
        error: `Search index repair finished with ${summary.failed} failure(s) (${summary.indexed} indexed, ${summary.removed + summary.stalePruned} removed).`,
      };
    }

    return {
      success: true,
      summary,
      message: `Blog search index repaired: ${summary.indexed} indexed, ${summary.skipped} skipped, ${summary.removed + summary.stalePruned} removed.`,
    };
  } catch (error: unknown) {
    serverLogger.error("Failed to repair blog search index", error, {
      module: "adminBlogs",
      action: "repairBlogSearchIndex",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not repair blog search index."),
    };
  }
}

export async function bulkBlogPostsAction(
  rawInput: BlogBulkOperationInput
): Promise<BulkBlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const res = await executeBulkBlogPostOperation(
      prisma,
      session.user,
      rawInput
    );
    if (res.affectedSlugs.length > 0) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Bulk blog operation failed", error, {
      module: "adminBlogs",
      action: "bulkBlogPosts",
    });
    return {
      success: false,
      partialFailure: false,
      totalRequested: rawInput.items?.length ?? 0,
      succeededCount: 0,
      failedCount: rawInput.items?.length ?? 0,
      succeededIds: [],
      results: [],
      searchSyncedCount: 0,
      searchSyncFailures: [],
      error: sanitizeErrorMessage(error, "Could not run bulk blog operation."),
    };
  }
}

export async function duplicateBlogPostAction(
  id: string
): Promise<BlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageContent");

    const res = await executeDuplicateBlogPost(prisma, session.user, { id });
    if (res.success && res.affectedSlugs) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Failed to duplicate blog post", error, {
      module: "adminBlogs",
      action: "duplicateBlogPost",
      id,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not duplicate blog post."),
    };
  }
}

export async function deleteBlogPostPermanentlyAction(params: {
  id: string;
  expectedUpdatedAt: string;
}): Promise<BlogActionResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const res = await executeDeleteBlogPostPermanently(
      prisma,
      session.user,
      params
    );
    if (res.success && res.affectedSlugs) {
      invalidateAllBlogCaches(res.affectedSlugs);
    }
    const { affectedSlugs: _ignore, ...clientRes } = res;
    return clientRes;
  } catch (error: unknown) {
    serverLogger.error("Failed to permanently delete blog post", error, {
      module: "adminBlogs",
      action: "deleteBlogPostPermanently",
      id: params.id,
    });
    return {
      success: false,
      error: sanitizeErrorMessage(
        error,
        "Could not permanently delete blog post."
      ),
    };
  }
}
