import {
  AdminRole,
  AdminUserStatus,
  AuditAction,
  BlogPostStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import type { AdminSessionUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
} from "@/lib/blog/blogContent";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import { prisma } from "@/server/db/client";
import { isMissingBlogSchemaError } from "@/server/services/adminBlogs";
import { sanitizeAuditPayload } from "@/server/services/auditLogs";
import {
  blogAuthorSaveSchema,
  type BlogAuthorSaveInput,
} from "@/validations/blog";

export interface AdminBlogAuthorRow {
  id: string;
  wpUserId: number | null;
  wpUserLogin: string | null;
  wpRoleRaw: string | null;
  slug: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  bio: string | null;
  avatarUrl: string | null;
  websiteUrl: string | null;
  adminUserId: string | null;
  adminUserName: string | null;
  isLegacyOnly: boolean;
  totalPostCount: number;
  publishedPostCount: number;
  revisionCount: number;
}

export interface AdminLinkableUserOption {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

export interface AdminBlogAuthorsListResult {
  schemaReady: boolean;
  authors: AdminBlogAuthorRow[];
  adminUsers: AdminLinkableUserOption[];
  canManageAccountLinks: boolean;
  errorMessage?: string;
}

export interface BlogAuthorMutationResult {
  success: boolean;
  message?: string;
  error?: string;
  id?: string;
  affectedSlugs?: string[];
}

export async function listAdminBlogAuthors(params: {
  role: AdminRole;
  query?: string;
}): Promise<AdminBlogAuthorsListResult> {
  const canManageAccountLinks = hasPermission(params.role, "publishContent");
  const search = params.query?.trim().slice(0, 120) ?? "";

  try {
    const [authorRows, adminUserRows] = await Promise.all([
      prisma.blogAuthor.findMany({
        where: search
          ? {
              OR: [
                { displayName: { contains: search } },
                { slug: { contains: search } },
                { firstName: { contains: search } },
                { lastName: { contains: search } },
              ],
            }
          : undefined,
        orderBy: [{ isLegacyOnly: "asc" }, { displayName: "asc" }],
        select: {
          id: true,
          wpUserId: true,
          wpUserLogin: true,
          wpRoleRaw: true,
          slug: true,
          displayName: true,
          firstName: true,
          lastName: true,
          email: true,
          bio: true,
          avatarUrl: true,
          websiteUrl: true,
          adminUserId: true,
          isLegacyOnly: true,
          adminUser: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              posts: { where: { postType: "post" } },
              revisions: true,
            },
          },
        },
      }),
      canManageAccountLinks
        ? prisma.adminUser.findMany({
            where: { status: AdminUserStatus.ACTIVE },
            orderBy: [{ role: "asc" }, { name: "asc" }],
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const publishedCounts =
      authorRows.length > 0
        ? await prisma.blogPost.groupBy({
            by: ["authorId"],
            where: {
              authorId: { in: authorRows.map((a) => a.id) },
              postType: "post",
              status: BlogPostStatus.PUBLISHED,
            },
            _count: { _all: true },
          })
        : [];

    const publishedByAuthor = new Map(
      publishedCounts
        .filter((r): r is typeof r & { authorId: string } => Boolean(r.authorId))
        .map((r) => [r.authorId, r._count._all])
    );

    return {
      schemaReady: true,
      canManageAccountLinks,
      adminUsers: adminUserRows,
      authors: authorRows.map((a) => ({
        id: a.id,
        wpUserId: a.wpUserId,
        wpUserLogin: a.wpUserLogin,
        wpRoleRaw: a.wpRoleRaw,
        slug: a.slug,
        displayName: decodeBlogHtmlEntities(a.displayName),
        firstName: decodeOptionalBlogText(a.firstName),
        lastName: decodeOptionalBlogText(a.lastName),
        email: canManageAccountLinks ? a.email : null,
        bio: decodeOptionalBlogText(a.bio),
        avatarUrl: a.avatarUrl,
        websiteUrl: a.websiteUrl,
        adminUserId: canManageAccountLinks ? a.adminUserId : null,
        adminUserName: a.adminUser?.name ?? null,
        isLegacyOnly: a.isLegacyOnly,
        totalPostCount: a._count.posts,
        publishedPostCount: publishedByAuthor.get(a.id) ?? 0,
        revisionCount: a._count.revisions,
      })),
    };
  } catch (error: unknown) {
    if (isMissingBlogSchemaError(error)) {
      return {
        schemaReady: false,
        authors: [],
        adminUsers: [],
        canManageAccountLinks,
      };
    }
    serverLogger.error("Failed to list blog authors", error, {
      module: "adminBlogAuthors",
      action: "listAuthors",
    });
    return {
      schemaReady: true,
      authors: [],
      adminUsers: [],
      canManageAccountLinks,
      errorMessage: "Unable to load blog authors.",
    };
  }
}

export async function executeSaveBlogAuthor(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: BlogAuthorSaveInput
): Promise<BlogAuthorMutationResult> {
  try {
    if (!hasPermission(user.role, "manageContent")) {
      return {
        success: false,
        error: "Forbidden: missing content management permission.",
      };
    }

    const parsed = blogAuthorSaveSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Please check the author form fields.",
      };
    }

    const input = parsed.data;
    const canManageAccountLinks = hasPermission(user.role, "publishContent");

    if (!input.id && !canManageAccountLinks && (input.email || input.adminUserId)) {
      return {
        success: false,
        error:
          "Forbidden: setting author email or linking CMS user accounts requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      const slugOwner = await tx.blogAuthor.findFirst({
        where: {
          slug: input.slug,
          ...(input.id ? { id: { not: input.id } } : {}),
        },
        select: { id: true },
      });
      if (slugOwner) {
        throw new Error("This URL slug is already in use.");
      }

      if (canManageAccountLinks && input.adminUserId) {
        const linkedAdmin = await tx.adminUser.findUnique({
          where: { id: input.adminUserId },
          select: { id: true, status: true },
        });
        if (!linkedAdmin || linkedAdmin.status !== AdminUserStatus.ACTIVE) {
          throw new Error("Selected CMS admin account is invalid or inactive.");
        }
      }

      if (!input.id) {
        const created = await tx.blogAuthor.create({
          data: {
            slug: input.slug,
            displayName: input.displayName,
            firstName: input.firstName,
            lastName: input.lastName,
            email: canManageAccountLinks ? input.email : null,
            bio: input.bio,
            avatarUrl: input.avatarUrl,
            websiteUrl: input.websiteUrl,
            adminUserId: canManageAccountLinks ? input.adminUserId : null,
            isLegacyOnly: input.isLegacyOnly ?? false,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: AuditAction.CREATE,
            entityType: "BlogAuthor",
            entityId: created.id,
            after: sanitizeAuditPayload({
              displayName: created.displayName,
              slug: created.slug,
              adminUserId: created.adminUserId,
            }) as Prisma.InputJsonValue,
          },
        });

        return {
          id: created.id,
          affectedSlugs: [] as string[],
          message: `Author "${created.displayName}" created successfully.`,
        };
      }

      const existing = await tx.blogAuthor.findUnique({
        where: { id: input.id },
      });
      if (!existing) {
        throw new Error("Selected author was not found.");
      }

      const nextEmail = canManageAccountLinks ? input.email : existing.email;
      const nextAdminUserId = canManageAccountLinks
        ? input.adminUserId
        : existing.adminUserId;

      const updated = await tx.blogAuthor.update({
        where: { id: existing.id },
        data: {
          slug: input.slug,
          displayName: input.displayName,
          firstName: input.firstName,
          lastName: input.lastName,
          email: nextEmail,
          bio: input.bio,
          avatarUrl: input.avatarUrl,
          websiteUrl: input.websiteUrl,
          adminUserId: nextAdminUserId,
          isLegacyOnly: input.isLegacyOnly ?? existing.isLegacyOnly,
        },
      });

      const affectedPosts = await tx.blogPost.findMany({
        where: {
          authorId: updated.id,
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
          entityType: "BlogAuthor",
          entityId: updated.id,
          before: sanitizeAuditPayload({
            displayName: existing.displayName,
            slug: existing.slug,
            adminUserId: existing.adminUserId,
            isLegacyOnly: existing.isLegacyOnly,
          }) as Prisma.InputJsonValue,
          after: sanitizeAuditPayload({
            displayName: updated.displayName,
            slug: updated.slug,
            adminUserId: updated.adminUserId,
            isLegacyOnly: updated.isLegacyOnly,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        id: updated.id,
        affectedSlugs: affectedPosts.map((p) => p.slug),
        message: `Author "${updated.displayName}" updated successfully.`,
      };
    });

    return {
      success: true,
      id: txResult.id,
      affectedSlugs: txResult.affectedSlugs,
      message: txResult.message,
    };
  } catch (error: unknown) {
    const rawMsg = error instanceof Error ? error.message : "";
    if (rawMsg.includes("Selected CMS admin account")) {
      return { success: false, error: rawMsg };
    }
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save blog author."),
    };
  }
}

export async function executeDeleteBlogAuthor(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  id: string
): Promise<BlogAuthorMutationResult> {
  try {
    if (!hasPermission(user.role, "deleteContent")) {
      return {
        success: false,
        error: "Forbidden: deleting authors requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    return await db.$transaction(async (tx) => {
      const existing = await tx.blogAuthor.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              posts: true,
              revisions: true,
            },
          },
        },
      });

      if (!existing) {
        return { success: false, error: "Selected author was not found." };
      }

      if (existing.wpUserId !== null) {
        return {
          success: false,
          error:
            "Migrated WordPress authors are preserved to retain historical byline attribution.",
        };
      }

      if (existing._count.posts > 0) {
        return {
          success: false,
          error: `This author still has ${existing._count.posts} post(s) assigned. Reassign those posts before deleting.`,
        };
      }

      if (existing._count.revisions > 0) {
        return {
          success: false,
          error:
            "Historical blog revisions reference this author and cannot be deleted.",
        };
      }

      await tx.blogAuthor.delete({ where: { id: existing.id } });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.DELETE,
          entityType: "BlogAuthor",
          entityId: existing.id,
          before: sanitizeAuditPayload({
            displayName: existing.displayName,
            slug: existing.slug,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        message: `Author "${existing.displayName}" deleted.`,
      };
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not delete blog author."),
    };
  }
}
