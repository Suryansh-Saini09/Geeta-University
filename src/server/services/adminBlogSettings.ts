import {
  AuditAction,
  BlogMediaCopyStatus,
  BlogPostStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import type { AdminSessionUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  BLOG_DEFAULT_POSTS_PER_PAGE,
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
  normalizePostsPerPage,
} from "@/lib/blog/blogContent";
import { selectBlogMediaImage } from "@/lib/blog/blogMedia";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import { prisma } from "@/server/db/client";
import { isMissingBlogSchemaError } from "@/server/services/adminBlogs";
import { sanitizeAuditPayload } from "@/server/services/auditLogs";
import {
  blogSettingsSaveSchema,
  type BlogSettingsSaveInput,
} from "@/validations/blog";

export interface AdminBlogSettingsViewData {
  blogTitle: string;
  blogDescription: string | null;
  postsPerPage: number;
  heroMediaId: string | null;
  heroMediaPreviewUrl: string | null;
  heroMediaFileName: string | null;
  featuredPostId: string | null;
  featuredCategoryId: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  ogImageUrl: string | null;
  legacySiteUrl: string | null;
  updatedAt: Date | null;
}

export interface AdminBlogSettingsBootstrap {
  schemaReady: boolean;
  settings: AdminBlogSettingsViewData;
  publishedPosts: Array<{
    id: string;
    title: string;
    slug: string;
    publishedAt: Date | null;
  }>;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    postCount: number;
  }>;
  errorMessage?: string;
}

export interface BlogSettingsMutationResult {
  success: boolean;
  message?: string;
  error?: string;
}

const DEFAULT_SETTINGS_VIEW: AdminBlogSettingsViewData = {
  blogTitle: "Geeta University Blog",
  blogDescription: null,
  postsPerPage: BLOG_DEFAULT_POSTS_PER_PAGE,
  heroMediaId: null,
  heroMediaPreviewUrl: null,
  heroMediaFileName: null,
  featuredPostId: null,
  featuredCategoryId: null,
  seoTitle: null,
  seoDescription: null,
  ogImageUrl: null,
  legacySiteUrl: null,
  updatedAt: null,
};

export async function getAdminBlogSettingsBootstrap(): Promise<AdminBlogSettingsBootstrap> {
  try {
    const [settingsRow, publishedPostRows, categoryRows] = await Promise.all([
      prisma.blogSettings.findUnique({
        where: { id: "default" },
        include: {
          heroMedia: {
            select: {
              id: true,
              fileName: true,
              publicPath: true,
              storageKey: true,
              copyStatus: true,
              altText: true,
              derivatives: true,
            },
          },
        },
      }),
      prisma.blogPost.findMany({
        where: {
          postType: "post",
          status: BlogPostStatus.PUBLISHED,
        },
        orderBy: [{ publishedAt: "desc" }, { title: "asc" }],
        take: 250,
        select: {
          id: true,
          title: true,
          slug: true,
          publishedAt: true,
        },
      }),
      prisma.blogTermTaxonomy.findMany({
        where: { taxonomyType: "category" },
        orderBy: [{ count: "desc" }, { term: { name: "asc" } }],
        select: {
          id: true,
          count: true,
          term: { select: { name: true, slug: true } },
        },
      }),
    ]);

    const heroPreview = settingsRow?.heroMedia
      ? selectBlogMediaImage(settingsRow.heroMedia, {
          role: "hero",
          fallbackAlt: settingsRow.heroMedia.fileName,
        })
      : null;

    const settings: AdminBlogSettingsViewData = settingsRow
      ? {
          blogTitle:
            decodeOptionalBlogText(settingsRow.blogTitle) ??
            "Geeta University Blog",
          blogDescription: decodeOptionalBlogText(settingsRow.blogDescription),
          postsPerPage: normalizePostsPerPage(settingsRow.postsPerPage),
          heroMediaId: settingsRow.heroMediaId,
          heroMediaPreviewUrl:
            heroPreview?.src ?? settingsRow.heroMedia?.publicPath ?? null,
          heroMediaFileName: settingsRow.heroMedia?.fileName ?? null,
          featuredPostId: settingsRow.featuredPostId,
          featuredCategoryId: settingsRow.featuredCategoryId,
          seoTitle: decodeOptionalBlogText(settingsRow.seoTitle),
          seoDescription: decodeOptionalBlogText(settingsRow.seoDescription),
          ogImageUrl: settingsRow.ogImageUrl,
          legacySiteUrl: settingsRow.legacySiteUrl,
          updatedAt: settingsRow.updatedAt,
        }
      : DEFAULT_SETTINGS_VIEW;

    return {
      schemaReady: true,
      settings,
      publishedPosts: publishedPostRows.map((p) => ({
        id: p.id,
        title: decodeBlogHtmlEntities(p.title),
        slug: p.slug,
        publishedAt: p.publishedAt,
      })),
      categories: categoryRows
        .filter((c) => Boolean(c.term))
        .map((c) => ({
          id: c.id,
          name: decodeBlogHtmlEntities(c.term.name),
          slug: c.term.slug,
          postCount: c.count,
        })),
    };
  } catch (error: unknown) {
    if (isMissingBlogSchemaError(error)) {
      return {
        schemaReady: false,
        settings: DEFAULT_SETTINGS_VIEW,
        publishedPosts: [],
        categories: [],
      };
    }
    serverLogger.error("Failed to load blog settings bootstrap", error, {
      module: "adminBlogSettings",
      action: "getBootstrap",
    });
    return {
      schemaReady: true,
      settings: DEFAULT_SETTINGS_VIEW,
      publishedPosts: [],
      categories: [],
      errorMessage: "Unable to load blog settings.",
    };
  }
}

export async function executeUpdateBlogSettings(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: BlogSettingsSaveInput
): Promise<BlogSettingsMutationResult> {
  try {
    if (!hasPermission(user.role, "manageSettings")) {
      return {
        success: false,
        error: "Forbidden: updating blog settings requires SUPER_ADMIN permissions.",
      };
    }

    const parsed = blogSettingsSaveSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Please check the settings fields.",
      };
    }

    const input = parsed.data;

    return await db.$transaction(async (tx) => {
      if (input.heroMediaId) {
        const media = await tx.blogMedia.findUnique({
          where: { id: input.heroMediaId },
          select: { id: true, copyStatus: true },
        });
        if (
          !media ||
          (media.copyStatus !== BlogMediaCopyStatus.VERIFIED &&
            media.copyStatus !== BlogMediaCopyStatus.COPIED)
        ) {
          return {
            success: false,
            error:
              "Selected hero image must be an existing VERIFIED or COPIED blog media asset.",
          };
        }
      }

      if (input.featuredPostId) {
        const post = await tx.blogPost.findUnique({
          where: { id: input.featuredPostId },
          select: { id: true, postType: true, status: true },
        });
        if (!post || post.postType !== "post" || post.status !== BlogPostStatus.PUBLISHED) {
          return {
            success: false,
            error:
              "Selected featured post must be an existing published blog article.",
          };
        }
      }

      if (input.featuredCategoryId) {
        const cat = await tx.blogTermTaxonomy.findUnique({
          where: { id: input.featuredCategoryId },
          select: { id: true, taxonomyType: true },
        });
        if (!cat || cat.taxonomyType !== "category") {
          return {
            success: false,
            error: "Selected featured category was not found.",
          };
        }
      }

      const existing = await tx.blogSettings.findUnique({
        where: { id: "default" },
      });

      const payload = {
        blogTitle: input.blogTitle,
        blogDescription: input.blogDescription,
        postsPerPage: normalizePostsPerPage(input.postsPerPage),
        heroMediaId: input.heroMediaId,
        featuredPostId: input.featuredPostId,
        featuredCategoryId: input.featuredCategoryId,
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
        ogImageUrl: input.ogImageUrl,
      };

      const saved = await tx.blogSettings.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          ...payload,
        },
        update: payload,
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.UPDATE,
          entityType: "BlogSettings",
          entityId: "default",
          before: existing
            ? (sanitizeAuditPayload({
                blogTitle: existing.blogTitle,
                postsPerPage: existing.postsPerPage,
                featuredPostId: existing.featuredPostId,
                featuredCategoryId: existing.featuredCategoryId,
                heroMediaId: existing.heroMediaId,
                seoTitle: existing.seoTitle,
              }) as Prisma.InputJsonValue)
            : undefined,
          after: sanitizeAuditPayload({
            blogTitle: saved.blogTitle,
            postsPerPage: saved.postsPerPage,
            featuredPostId: saved.featuredPostId,
            featuredCategoryId: saved.featuredCategoryId,
            heroMediaId: saved.heroMediaId,
            seoTitle: saved.seoTitle,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        message: "Blog settings saved successfully.",
      };
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not update blog settings."),
    };
  }
}
