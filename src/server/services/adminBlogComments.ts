import {
  type AdminRole,
  AuditAction,
  BlogCommentStatus,
  type BlogPostStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import type { AdminSessionUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  decodeBlogHtmlEntities,
  stripHtmlToPlainText,
} from "@/lib/blog/blogContent";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { sanitizeRichText } from "@/lib/security/htmlSanitizer";
import { serverLogger } from "@/lib/security/logger";
import { prisma } from "@/server/db/client";
import { isMissingBlogSchemaError } from "@/server/services/adminBlogs";
import { sanitizeAuditPayload } from "@/server/services/auditLogs";
import {
  blogCommentDeleteSchema,
  blogCommentModerationSchema,
  blogCommentReplySchema,
  type BlogCommentModerationInput,
  type BlogCommentReplyInput,
} from "@/validations/blog";

import {
  buildAdminBlogCommentsUrl,
  type AdminBlogCommentFilters,
  type AdminBlogCommentOriginFilter,
} from "@/lib/blog/adminBlogUrls";

export {
  buildAdminBlogCommentsUrl,
  type AdminBlogCommentFilters,
  type AdminBlogCommentOriginFilter,
};

export const ADMIN_BLOG_COMMENTS_PAGE_SIZE = 20;
const VALID_COMMENT_STATUS_SET = new Set<string>(
  Object.values(BlogCommentStatus)
);

export interface AdminBlogCommentRow {
  id: string;
  postId: string;
  postTitle: string;
  postSlug: string;
  postStatus: BlogPostStatus;
  postCommentStatus: string | null;
  wpCommentId: number | null;
  wpApprovedRaw: string | null;
  commentType: string;
  parentId: string | null;
  parentAuthorName: string | null;
  parentContentSnippet: string | null;
  authorName: string;
  authorUrl: string | null;
  authorEmail: string | null;
  authorIp: string | null;
  userAgent: string | null;
  contentText: string;
  status: BlogCommentStatus;
  commentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  metaCount: number;
  replyCount: number;
  isLegacyWpComment: boolean;
}

export interface AdminBlogCommentStats {
  total: number;
  pending: number;
  approved: number;
  spam: number;
  trashed: number;
}

export interface AdminBlogCommentsListResult {
  schemaReady: boolean;
  canViewPii: boolean;
  canModerate: boolean;
  canDelete: boolean;
  stats: AdminBlogCommentStats;
  items: AdminBlogCommentRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  errorMessage?: string;
}

export interface BlogCommentMutationResult {
  success: boolean;
  message?: string;
  error?: string;
  updatedCount?: number;
  replyId?: string;
}

function firstParam(
  val: string | string[] | undefined
): string {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  return "";
}

export function parseAdminBlogCommentFilters(
  rawParams: Record<string, string | string[] | undefined>
): AdminBlogCommentFilters {
  const query = firstParam(rawParams.q).trim().slice(0, 120);
  const rawStatus = firstParam(rawParams.status).trim().toUpperCase();
  const rawOrigin = firstParam(rawParams.origin).trim().toLowerCase();
  const postId = firstParam(rawParams.postId).trim().slice(0, 64);
  const rawPage = firstParam(rawParams.page).trim();

  const status: "ALL" | BlogCommentStatus = VALID_COMMENT_STATUS_SET.has(
    rawStatus
  )
    ? (rawStatus as BlogCommentStatus)
    : "ALL";

  const origin: AdminBlogCommentOriginFilter =
    rawOrigin === "wp" || rawOrigin === "cms" ? rawOrigin : "all";

  const parsedPage = Number.parseInt(rawPage, 10);
  const page =
    /^\d+$/.test(rawPage) &&
    Number.isSafeInteger(parsedPage) &&
    parsedPage >= 1 &&
    parsedPage <= 1000
      ? parsedPage
      : 1;

  return {
    query,
    status,
    origin,
    postId,
    page,
  };
}

export function canRoleViewCommentPii(role: AdminRole): boolean {
  return hasPermission(role, "publishContent");
}

export async function listAdminBlogComments(
  role: AdminRole,
  filters: AdminBlogCommentFilters,
  db: Pick<PrismaClient, "blogComment"> = prisma
): Promise<AdminBlogCommentsListResult> {
  const canViewPii = canRoleViewCommentPii(role);
  const canModerate = hasPermission(role, "publishContent");
  const canDelete = hasPermission(role, "deleteContent");
  const pageSize = ADMIN_BLOG_COMMENTS_PAGE_SIZE;

  const emptyStats: AdminBlogCommentStats = {
    total: 0,
    pending: 0,
    approved: 0,
    spam: 0,
    trashed: 0,
  };

  if (!hasPermission(role, "manageContent")) {
    return {
      schemaReady: true,
      canViewPii: false,
      canModerate: false,
      canDelete: false,
      stats: emptyStats,
      items: [],
      totalCount: 0,
      page: 1,
      pageSize,
      totalPages: 1,
      errorMessage: "Forbidden: missing content management permission.",
    };
  }

  try {
    const andConditions: Prisma.BlogCommentWhereInput[] = [];

    if (filters.status !== "ALL") {
      andConditions.push({ status: filters.status });
    }
    if (filters.origin === "wp") {
      andConditions.push({ wpCommentId: { not: null } });
    } else if (filters.origin === "cms") {
      andConditions.push({ wpCommentId: null });
    }
    if (filters.postId) {
      andConditions.push({ postId: filters.postId });
    }
    if (filters.query) {
      const searchClauses: Prisma.BlogCommentWhereInput[] = [
        { authorName: { contains: filters.query } },
        { content: { contains: filters.query } },
        { post: { title: { contains: filters.query } } },
        { post: { slug: { contains: filters.query } } },
      ];
      // Prevent EDITOR from probing comment emails via search query
      if (canViewPii) {
        searchClauses.push({ authorEmail: { contains: filters.query } });
      }
      andConditions.push({ OR: searchClauses });
    }

    const where: Prisma.BlogCommentWhereInput =
      andConditions.length === 0
        ? {}
        : andConditions.length === 1
        ? andConditions[0]
        : { AND: andConditions };

    const [
      totalAll,
      pendingCount,
      approvedCount,
      spamCount,
      trashedCount,
      filteredCount,
      rows,
    ] = await Promise.all([
      db.blogComment.count(),
      db.blogComment.count({ where: { status: BlogCommentStatus.PENDING } }),
      db.blogComment.count({ where: { status: BlogCommentStatus.APPROVED } }),
      db.blogComment.count({ where: { status: BlogCommentStatus.SPAM } }),
      db.blogComment.count({ where: { status: BlogCommentStatus.TRASHED } }),
      db.blogComment.count({ where }),
      db.blogComment.findMany({
        where,
        orderBy: [{ commentedAt: "desc" }, { createdAt: "desc" }],
        skip: (filters.page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          postId: true,
          wpCommentId: true,
          wpApprovedRaw: true,
          commentType: true,
          parentId: true,
          authorName: true,
          authorUrl: true,
          ...(canViewPii
            ? {
                authorEmail: true,
                authorIp: true,
                userAgent: true,
              }
            : {}),
          content: true,
          status: true,
          commentedAt: true,
          createdAt: true,
          updatedAt: true,
          post: {
            select: {
              title: true,
              slug: true,
              status: true,
              commentStatus: true,
            },
          },
          parent: {
            select: {
              authorName: true,
              content: true,
            },
          },
          _count: {
            select: {
              meta: true,
              children: true,
            },
          },
        },
      }),
    ]);

    const items: AdminBlogCommentRow[] = rows.map((row) => {
      const safeContent = stripHtmlToPlainText(row.content);
      const safeParent = row.parent
        ? stripHtmlToPlainText(row.parent.content)
        : null;

      return {
        id: row.id,
        postId: row.postId,
        postTitle: decodeBlogHtmlEntities(row.post.title),
        postSlug: row.post.slug,
        postStatus: row.post.status,
        postCommentStatus: row.post.commentStatus,
        wpCommentId: row.wpCommentId,
        wpApprovedRaw: row.wpApprovedRaw,
        commentType: row.commentType,
        parentId: row.parentId,
        parentAuthorName: row.parent?.authorName
          ? decodeBlogHtmlEntities(row.parent.authorName)
          : null,
        parentContentSnippet: safeParent
          ? safeParent.slice(0, 110) + (safeParent.length > 110 ? "…" : "")
          : null,
        authorName: decodeBlogHtmlEntities(row.authorName),
        authorUrl: row.authorUrl,
        authorEmail: canViewPii && "authorEmail" in row ? (row.authorEmail ?? null) : null,
        authorIp: canViewPii && "authorIp" in row ? (row.authorIp ?? null) : null,
        userAgent: canViewPii && "userAgent" in row ? (row.userAgent ?? null) : null,
        contentText: safeContent,
        status: row.status,
        commentedAt: row.commentedAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        metaCount: row._count.meta,
        replyCount: row._count.children,
        isLegacyWpComment: row.wpCommentId !== null,
      };
    });

    return {
      schemaReady: true,
      canViewPii,
      canModerate,
      canDelete,
      stats: {
        total: totalAll,
        pending: pendingCount,
        approved: approvedCount,
        spam: spamCount,
        trashed: trashedCount,
      },
      items,
      totalCount: filteredCount,
      page: filters.page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(filteredCount / pageSize)),
    };
  } catch (error: unknown) {
    if (isMissingBlogSchemaError(error)) {
      return {
        schemaReady: false,
        canViewPii,
        canModerate,
        canDelete,
        stats: emptyStats,
        items: [],
        totalCount: 0,
        page: 1,
        pageSize,
        totalPages: 1,
      };
    }
    serverLogger.error("Failed to list blog comments", error, {
      module: "adminBlogComments",
      action: "listComments",
    });
    return {
      schemaReady: true,
      canViewPii,
      canModerate,
      canDelete,
      stats: emptyStats,
      items: [],
      totalCount: 0,
      page: 1,
      pageSize,
      totalPages: 1,
      errorMessage: "Unable to load blog comments.",
    };
  }
}

export async function executeModerateBlogComments(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: BlogCommentModerationInput
): Promise<BlogCommentMutationResult> {
  try {
    if (!hasPermission(user.role, "publishContent")) {
      return {
        success: false,
        error:
          "Forbidden: moderating blog comments requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const parsed = blogCommentModerationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid moderation request.",
      };
    }

    const targetStatus = parsed.data.targetStatus;
    if (
      targetStatus === BlogCommentStatus.TRASHED &&
      !hasPermission(user.role, "deleteContent")
    ) {
      return {
        success: false,
        error:
          "Forbidden: moving comments to trash requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const uniqueIds = Array.from(new Set(parsed.data.commentIds));

    return await db.$transaction(async (tx) => {
      const existingRows = await tx.blogComment.findMany({
        where: { id: { in: uniqueIds } },
        select: {
          id: true,
          postId: true,
          status: true,
          wpCommentId: true,
        },
      });

      if (existingRows.length === 0) {
        return {
          success: false,
          error: "No matching blog comments were found.",
        };
      }

      const idsToUpdate = existingRows.map((c) => c.id);
      await tx.blogComment.updateMany({
        where: { id: { in: idsToUpdate } },
        data: { status: targetStatus },
      });

      const auditAction =
        targetStatus === BlogCommentStatus.TRASHED
          ? AuditAction.DELETE
          : AuditAction.UPDATE;

      for (const row of existingRows) {
        // Strictly omit comment authorEmail, authorIp, userAgent, and authorName from audit payloads
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: auditAction,
            entityType: "BlogComment",
            entityId: row.id,
            before: sanitizeAuditPayload({
              postId: row.postId,
              status: row.status,
              wpCommentId: row.wpCommentId,
            }) as Prisma.InputJsonValue,
            after: sanitizeAuditPayload({
              postId: row.postId,
              status: targetStatus,
              wpCommentId: row.wpCommentId,
            }) as Prisma.InputJsonValue,
          },
        });
      }

      return {
        success: true,
        updatedCount: existingRows.length,
        message: `Updated ${existingRows.length} comment${existingRows.length === 1 ? "" : "s"} to ${targetStatus}.`,
      };
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not moderate selected comments."),
    };
  }
}

export async function executeReplyToBlogComment(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "name" | "role">,
  rawInput: BlogCommentReplyInput
): Promise<BlogCommentMutationResult> {
  try {
    if (!hasPermission(user.role, "publishContent")) {
      return {
        success: false,
        error:
          "Forbidden: replying to blog comments requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const parsed = blogCommentReplySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid reply payload.",
      };
    }

    const sanitizedReply = sanitizeRichText(parsed.data.content).trim();
    if (!stripHtmlToPlainText(sanitizedReply)) {
      return {
        success: false,
        error: "Reply content cannot be empty after sanitization.",
      };
    }

    return await db.$transaction(async (tx) => {
      const parent = await tx.blogComment.findUnique({
        where: { id: parsed.data.parentId },
        select: {
          id: true,
          postId: true,
          status: true,
          post: { select: { postType: true } },
        },
      });

      if (!parent || parent.post.postType !== "post") {
        return {
          success: false,
          error: "Parent comment was not found.",
        };
      }

      if (
        parent.status === BlogCommentStatus.SPAM ||
        parent.status === BlogCommentStatus.TRASHED
      ) {
        return {
          success: false,
          error:
            "Cannot reply to spam or trashed comments. Restore or approve the comment first.",
        };
      }

      const displayAuthor =
        user.name?.trim().slice(0, 191) || "Geeta University Editorial";

      const reply = await tx.blogComment.create({
        data: {
          postId: parent.postId,
          parentId: parent.id,
          authorName: displayAuthor,
          authorEmail: null,
          authorIp: null,
          userAgent: null,
          content: sanitizedReply,
          status: BlogCommentStatus.APPROVED,
          commentType: "comment",
          commentedAt: new Date(),
        },
      });

      // Strictly omit PII in AuditLog
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.CREATE,
          entityType: "BlogComment",
          entityId: reply.id,
          after: sanitizeAuditPayload({
            postId: reply.postId,
            parentId: reply.parentId,
            status: reply.status,
            isAdminReply: true,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        replyId: reply.id,
        message: "Admin reply added cleanly.",
      };
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save reply."),
    };
  }
}

export async function executeDeleteBlogComment(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: { id: string }
): Promise<BlogCommentMutationResult> {
  try {
    if (!hasPermission(user.role, "deleteContent")) {
      return {
        success: false,
        error:
          "Forbidden: deleting blog comments requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const parsed = blogCommentDeleteSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Comment ID is required.",
      };
    }

    return await db.$transaction(async (tx) => {
      const existing = await tx.blogComment.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          postId: true,
          status: true,
          wpCommentId: true,
          _count: {
            select: {
              meta: true,
              children: true,
            },
          },
        },
      });

      if (!existing) {
        return {
          success: false,
          error: "Selected comment was not found.",
        };
      }

      if (existing.wpCommentId !== null) {
        return {
          success: false,
          error:
            "Migrated WordPress comments are preserved and cannot be permanently deleted. Move to Trashed instead.",
        };
      }

      if (existing._count.meta > 0) {
        return {
          success: false,
          error:
            "Comments with preserved metadata records cannot be permanently deleted.",
        };
      }

      if (existing._count.children > 0) {
        return {
          success: false,
          error:
            "Comments with threaded replies cannot be permanently deleted. Delete child replies first or move to Trashed.",
        };
      }

      if (
        existing.status !== BlogCommentStatus.SPAM &&
        existing.status !== BlogCommentStatus.TRASHED
      ) {
        return {
          success: false,
          error:
            "Move the comment to Spam or Trashed before permanently deleting it.",
        };
      }

      await tx.blogComment.delete({ where: { id: existing.id } });

      // Strictly omit PII in AuditLog
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.DELETE,
          entityType: "BlogComment",
          entityId: existing.id,
          before: sanitizeAuditPayload({
            postId: existing.postId,
            status: existing.status,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        message: "CMS comment permanently deleted.",
      };
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog comment."),
    };
  }
}
