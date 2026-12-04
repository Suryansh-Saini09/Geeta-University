"use server";

import { revalidatePath } from "next/cache";
import { BlogCommentStatus } from "@prisma/client";
import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import {
  executeDeleteBlogComment,
  executeModerateBlogComments,
  executeReplyToBlogComment,
  type BlogCommentMutationResult,
} from "@/server/services/adminBlogComments";
import type {
  BlogCommentModerationInput,
  BlogCommentReplyInput,
} from "@/validations/blog";

function revalidateCommentViews() {
  try {
    revalidatePath("/admin/blogs/comments");
    revalidatePath("/admin/blogs");
  } catch {
    // Ignore outside request context
  }
}

export async function moderateBlogCommentsAction(
  rawInput: BlogCommentModerationInput
): Promise<BlogCommentMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "publishContent");
    if (rawInput.targetStatus === BlogCommentStatus.TRASHED) {
      assertPermission(session.user.role, "deleteContent");
    }

    const result = await executeModerateBlogComments(
      prisma,
      session.user,
      rawInput
    );
    if (result.success) {
      revalidateCommentViews();
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to moderate blog comments", error, {
      module: "blogCommentActions",
      action: "moderate",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not moderate comments."),
    };
  }
}

export async function replyToBlogCommentAction(
  rawInput: BlogCommentReplyInput
): Promise<BlogCommentMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "publishContent");

    const result = await executeReplyToBlogComment(
      prisma,
      session.user,
      rawInput
    );
    if (result.success) {
      revalidateCommentViews();
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to reply to blog comment", error, {
      module: "blogCommentActions",
      action: "reply",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not post comment reply."),
    };
  }
}

export async function deleteBlogCommentAction(
  id: string
): Promise<BlogCommentMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "deleteContent");

    const result = await executeDeleteBlogComment(prisma, session.user, { id });
    if (result.success) {
      revalidateCommentViews();
    }
    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to delete blog comment", error, {
      module: "blogCommentActions",
      action: "delete",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete comment."),
    };
  }
}
