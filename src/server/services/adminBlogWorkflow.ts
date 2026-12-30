import {
  AuditAction,
  BlogPostStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import type { AdminSessionUser } from "@/server/auth/session";
import {
  extractValidBlogFaqs,
} from "@/lib/blog/blogContent";
import {
  BLOG_POST_BASE_SELECT,
  assertBlogMutationPermissions,
  buildPreEditRevisionData,
  computeBlogPublishDates,
  recalculateBlogTermCounts,
  resolveBlogAuditAction,
  resolveBlogContentForSave,
} from "@/server/services/adminBlogEditor";
import {
  sanitizeAuditPayload,
} from "@/server/services/auditLogs";
import {
  removeBlogPostFromSearchIndex,
  syncBlogPostToSearchIndex,
  type BlogSearchSyncOperation,
  type BlogSearchSyncResult,
} from "@/server/services/blogSearchSync";
import { hasPermission } from "@/server/auth/permissions";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import {
  BLOG_ALLOWED_STATUS_TRANSITIONS,
  blogBulkOperationSchema,
  blogDuplicatePostSchema,
  blogPermanentDeleteSchema,
  blogPostSaveSchema,
  blogStatusTransitionSchema,
  buildFaqStructuredData,
  type BlogBulkActionType,
  type BlogBulkOperationInput,
  type BlogPostSaveInput,
} from "@/validations/blog";

export interface BlogWorkflowResult {
  success: boolean;
  message?: string;
  error?: string;
  conflict?: boolean;
  id?: string;
  slug?: string;
  status?: BlogPostStatus;
  updatedAt?: string;
  redirectTo?: string;
  affectedSlugs?: string[];
  searchSync?: BlogSearchSyncResult;
}

function resolveSearchSyncOperation(
  prevStatus: BlogPostStatus | null,
  nextStatus: BlogPostStatus
): BlogSearchSyncOperation {
  if (!prevStatus) {
    return nextStatus === BlogPostStatus.PUBLISHED ? "publish" : "create";
  }
  if (nextStatus === BlogPostStatus.PUBLISHED && prevStatus !== BlogPostStatus.PUBLISHED) {
    return "publish";
  }
  if (nextStatus === BlogPostStatus.TRASHED && prevStatus !== BlogPostStatus.TRASHED) {
    return "trash";
  }
  if (nextStatus === BlogPostStatus.ARCHIVED && prevStatus !== BlogPostStatus.ARCHIVED) {
    return "archive";
  }
  if (prevStatus === BlogPostStatus.TRASHED && nextStatus !== BlogPostStatus.TRASHED) {
    return "restore";
  }
  if (prevStatus === BlogPostStatus.PUBLISHED && nextStatus !== BlogPostStatus.PUBLISHED) {
    return "unpublish";
  }
  return "update";
}

async function resolveVerifiedAuthorId(
  tx: Prisma.TransactionClient,
  requestedAuthorId: string | null,
  fallbackAdmin: { id: string }
): Promise<string | null> {
  if (requestedAuthorId) {
    const found = await tx.blogAuthor.findUnique({
      where: { id: requestedAuthorId },
      select: { id: true },
    });
    if (!found) {
      throw new Error("Selected blog author was not found.");
    }
    return found.id;
  }

  const linked = await tx.blogAuthor.findFirst({
    where: { adminUserId: fallbackAdmin.id },
    select: { id: true },
  });
  return linked?.id ?? null;
}

async function validateFeaturedMediaId(
  tx: Prisma.TransactionClient,
  featuredMediaId: string | null
): Promise<string | null> {
  if (!featuredMediaId) return null;
  const media = await tx.blogMedia.findUnique({
    where: { id: featuredMediaId },
    select: { id: true },
  });
  if (!media) {
    throw new Error("Selected featured image record was not found.");
  }
  return media.id;
}

async function validateTermTaxonomySelections(
  tx: Prisma.TransactionClient,
  categoryIds: string[],
  primaryCategoryId: string | null,
  tagIds: string[]
): Promise<{
  taxonomyRows: Array<{
    termTaxonomyId: string;
    isPrimary: boolean;
    termOrder: number;
  }>;
  allAffectedTermIds: string[];
}> {
  const uniqueCategories = Array.from(new Set(categoryIds.filter(Boolean)));
  const uniqueTags = Array.from(new Set(tagIds.filter(Boolean)));
  const requestedIds = [...uniqueCategories, ...uniqueTags];

  if (requestedIds.length === 0) {
    return { taxonomyRows: [], allAffectedTermIds: [] };
  }

  const foundRows = await tx.blogTermTaxonomy.findMany({
    where: { id: { in: requestedIds } },
    select: { id: true, taxonomyType: true },
  });

  const byId = new Map(foundRows.map((r) => [r.id, r.taxonomyType]));
  for (const catId of uniqueCategories) {
    if (byId.get(catId) !== "category") {
      throw new Error("Invalid category selection.");
    }
  }
  for (const tagId of uniqueTags) {
    if (byId.get(tagId) !== "post_tag") {
      throw new Error("Invalid tag selection.");
    }
  }

  const resolvedPrimary =
    primaryCategoryId && uniqueCategories.includes(primaryCategoryId)
      ? primaryCategoryId
      : uniqueCategories[0] ?? null;

  const taxonomyRows: Array<{
    termTaxonomyId: string;
    isPrimary: boolean;
    termOrder: number;
  }> = [];

  uniqueCategories.forEach((id, idx) => {
    taxonomyRows.push({
      termTaxonomyId: id,
      isPrimary: id === resolvedPrimary,
      termOrder: idx,
    });
  });

  uniqueTags.forEach((id, idx) => {
    taxonomyRows.push({
      termTaxonomyId: id,
      isPrimary: false,
      termOrder: idx,
    });
  });

  return { taxonomyRows, allAffectedTermIds: requestedIds };
}

export async function executeCreateBlogPost(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: BlogPostSaveInput
): Promise<BlogWorkflowResult> {
  try {
    const parsed = blogPostSaveSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ?? "Please check the blog form fields.",
      };
    }

    const input = parsed.data;
    assertBlogMutationPermissions({
      role: user.role,
      currentStatus: null,
      nextStatus: input.status,
    });

    const content = resolveBlogContentForSave({
      existing: null,
      submittedHtml: input.contentHtml,
      contentDirty: true,
    });

    const { publishedAt, scheduledFor } = computeBlogPublishDates({
      nextStatus: input.status,
      existingPublishedAt: null,
      existingScheduledFor: null,
      publishedAtInput: input.publishedAt,
      scheduledForInput: input.scheduledFor,
    });

    const structuredData = buildFaqStructuredData(input.faqs, null);

    const created = await db.$transaction(async (tx) => {
      const slugOwner = await tx.blogPost.findUnique({
        where: { postType_slug: { postType: "post", slug: input.slug } },
        select: { id: true },
      });
      if (slugOwner) {
        throw new Error("This URL slug is already in use.");
      }

      const [authorId, featuredMediaId, taxSelection] = await Promise.all([
        resolveVerifiedAuthorId(tx, input.authorId, user),
        validateFeaturedMediaId(tx, input.featuredMediaId),
        validateTermTaxonomySelections(
          tx,
          input.categoryIds,
          input.primaryCategoryId,
          input.tagIds
        ),
      ]);

      if (
        featuredMediaId &&
        (input.featuredImageAlt !== null || input.featuredImageCaption !== null)
      ) {
        await tx.blogMedia.update({
          where: { id: featuredMediaId },
          data: {
            ...(input.featuredImageAlt !== null
              ? { altText: input.featuredImageAlt }
              : {}),
            ...(input.featuredImageCaption !== null
              ? { caption: input.featuredImageCaption }
              : {}),
          },
        });
      }

      const post = await tx.blogPost.create({
        data: {
          postType: "post",
          title: input.title,
          slug: input.slug,
          excerpt: input.excerpt,
          contentHtml: content.contentHtml,
          contentFormat: content.contentFormat,
          status: input.status,
          commentStatus:
            input.commentStatus === "closed"
              ? "closed"
              : input.commentStatus === "open"
              ? "open"
              : "open",
          authorId,
          featuredMediaId,
          publishedAt,
          scheduledFor,
          seoTitle: input.seoTitle,
          seoDescription: input.seoDescription,
          canonicalUrl: input.canonicalUrl,
          noIndex: input.noIndex,
          noFollow: input.noFollow,
          ogTitle: input.ogTitle,
          ogDescription: input.ogDescription,
          ogImageUrl: input.ogImageUrl,
          twitterTitle: input.twitterTitle,
          twitterDescription: input.twitterDescription,
          twitterImageUrl: input.twitterImageUrl,
          twitterCard: input.twitterCard ?? "summary_large_image",
          structuredData: (structuredData ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          seoPluginSource: "cms",
          legacySource: "nextjs-cms",
        },
        select: BLOG_POST_BASE_SELECT,
      });

      if (taxSelection.taxonomyRows.length > 0) {
        await tx.blogPostTaxonomy.createMany({
          data: taxSelection.taxonomyRows.map((row) => ({
            postId: post.id,
            termTaxonomyId: row.termTaxonomyId,
            isPrimary: row.isPrimary,
            termOrder: row.termOrder,
          })),
        });
        await recalculateBlogTermCounts(tx, taxSelection.allAffectedTermIds);
      }

      await tx.blogPostRevision.create({
        data: buildPreEditRevisionData({
          postId: post.id,
          nextRevisionNumber: 1,
          existing: {
            ...post,
            categoryIds: input.categoryIds,
            tagIds: input.tagIds,
          },
          actorId: user.id,
          note: input.revisionNote || "Initial CMS version",
        }),
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: resolveBlogAuditAction(null, post.status),
          entityType: "BlogPost",
          entityId: post.id,
          after: sanitizeAuditPayload({
            id: post.id,
            title: post.title,
            slug: post.slug,
            status: post.status,
            publishedAt: post.publishedAt,
            scheduledFor: post.scheduledFor,
          }) as Prisma.InputJsonValue,
        },
      });

      return post;
    });

    const syncOperation = resolveSearchSyncOperation(null, created.status);
    const searchSync = await syncBlogPostToSearchIndex(db, {
      postId: created.id,
      operation: syncOperation,
    });

    const redirectSuffix = searchSync.ok ? "" : "&searchSyncFailed=1";

    return {
      success: true,
      id: created.id,
      slug: created.slug,
      status: created.status,
      updatedAt: created.updatedAt.toISOString(),
      redirectTo: `/admin/blogs/${created.id}/edit?created=1${redirectSuffix}`,
      affectedSlugs: [created.slug],
      searchSync,
      message: searchSync.ok
        ? "Blog post created successfully."
        : "Blog post created, but site-wide search index synchronization failed and can be retried.",
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not create blog post."),
    };
  }
}

export async function executeUpdateBlogPost(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  params: {
    id: string;
    expectedUpdatedAt: string;
    data: BlogPostSaveInput;
  }
): Promise<BlogWorkflowResult> {
  try {
    const id = params.id?.trim();
    if (!id) {
      return { success: false, error: "Blog post ID is missing." };
    }

    const expectedDate = new Date(params.expectedUpdatedAt);
    if (!params.expectedUpdatedAt || Number.isNaN(expectedDate.getTime())) {
      return {
        success: false,
        error: "Invalid concurrency timestamp. Please reload the editor.",
      };
    }

    const parsed = blogPostSaveSchema.safeParse(params.data);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ?? "Please check the blog form fields.",
      };
    }

    const input = parsed.data;

    const txResult = await db.$transaction(async (tx) => {
      const existing = await tx.blogPost.findUnique({
        where: { id },
        select: {
          ...BLOG_POST_BASE_SELECT,
          taxonomies: {
            select: {
              termTaxonomyId: true,
              termTaxonomy: { select: { taxonomyType: true } },
            },
          },
        },
      });

      if (!existing || existing.postType !== "post") {
        throw new Error("Blog post not found.");
      }

      if (existing.updatedAt.getTime() !== expectedDate.getTime()) {
        return { conflict: true as const };
      }

      assertBlogMutationPermissions({
        role: user.role,
        currentStatus: existing.status,
        nextStatus: input.status,
      });

      if (input.slug !== existing.slug) {
        const slugOwner = await tx.blogPost.findUnique({
          where: { postType_slug: { postType: "post", slug: input.slug } },
          select: { id: true },
        });
        if (slugOwner && slugOwner.id !== id) {
          throw new Error("This URL slug is already in use.");
        }
      }

      const content = resolveBlogContentForSave({
        existing: {
          contentHtml: existing.contentHtml,
          contentFormat: existing.contentFormat,
        },
        submittedHtml: input.contentHtml,
        contentDirty: input.contentDirty,
      });

      const { publishedAt, scheduledFor } = computeBlogPublishDates({
        nextStatus: input.status,
        existingPublishedAt: existing.publishedAt,
        existingScheduledFor: existing.scheduledFor,
        publishedAtInput: input.publishedAt,
        scheduledForInput: input.scheduledFor,
      });

      const structuredData = buildFaqStructuredData(
        input.faqs,
        existing.structuredData
      );

      const [authorId, featuredMediaId, taxSelection, latestRev] =
        await Promise.all([
          resolveVerifiedAuthorId(tx, input.authorId, user),
          validateFeaturedMediaId(tx, input.featuredMediaId),
          validateTermTaxonomySelections(
            tx,
            input.categoryIds,
            input.primaryCategoryId,
            input.tagIds
          ),
          tx.blogPostRevision.findFirst({
            where: { postId: id },
            orderBy: [{ revisionNumber: "desc" }],
            select: { revisionNumber: true },
          }),
        ]);

      const existingCategoryIds = existing.taxonomies
        .filter((t) => t.termTaxonomy.taxonomyType === "category")
        .map((t) => t.termTaxonomyId);
      const existingTagIds = existing.taxonomies
        .filter((t) => t.termTaxonomy.taxonomyType === "post_tag")
        .map((t) => t.termTaxonomyId);
      const previousTermIds = existing.taxonomies.map((t) => t.termTaxonomyId);

      // Save pre-edit revision snapshot BEFORE updating BlogPost
      await tx.blogPostRevision.create({
        data: buildPreEditRevisionData({
          postId: id,
          nextRevisionNumber: (latestRev?.revisionNumber ?? 0) + 1,
          existing: {
            ...existing,
            categoryIds: existingCategoryIds,
            tagIds: existingTagIds,
          },
          actorId: user.id,
          note:
            input.revisionNote ||
            (existing.contentFormat === "wordpress-html" && input.contentDirty
              ? "Pre-edit snapshot (migrated WordPress HTML)"
              : "CMS revision before save"),
        }),
      });

      const atomicUpdate = await tx.blogPost.updateMany({
        where: { id, updatedAt: expectedDate },
        data: {
          title: input.title,
          slug: input.slug,
          excerpt: input.excerpt,
          contentHtml: content.contentHtml,
          contentFormat: content.contentFormat,
          status: input.status,
          ...(input.commentStatus !== undefined
            ? { commentStatus: input.commentStatus }
            : {}),
          authorId,
          featuredMediaId,
          publishedAt,
          scheduledFor,
          seoTitle: input.seoTitle,
          seoDescription: input.seoDescription,
          canonicalUrl: input.canonicalUrl,
          noIndex: input.noIndex,
          noFollow: input.noFollow,
          ogTitle: input.ogTitle,
          ogDescription: input.ogDescription,
          ogImageUrl: input.ogImageUrl,
          twitterTitle: input.twitterTitle,
          twitterDescription: input.twitterDescription,
          twitterImageUrl: input.twitterImageUrl,
          twitterCard: input.twitterCard ?? "summary_large_image",
          structuredData: (structuredData ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
        },
      });

      if (atomicUpdate.count === 0) {
        return { conflict: true as const };
      }

      if (
        featuredMediaId &&
        (input.featuredImageAlt !== null || input.featuredImageCaption !== null)
      ) {
        await tx.blogMedia.update({
          where: { id: featuredMediaId },
          data: {
            ...(input.featuredImageAlt !== null
              ? { altText: input.featuredImageAlt }
              : {}),
            ...(input.featuredImageCaption !== null
              ? { caption: input.featuredImageCaption }
              : {}),
          },
        });
      }

      await tx.blogPostTaxonomy.deleteMany({ where: { postId: id } });
      if (taxSelection.taxonomyRows.length > 0) {
        await tx.blogPostTaxonomy.createMany({
          data: taxSelection.taxonomyRows.map((row) => ({
            postId: id,
            termTaxonomyId: row.termTaxonomyId,
            isPrimary: row.isPrimary,
            termOrder: row.termOrder,
          })),
        });
      }

      await recalculateBlogTermCounts(tx, [
        ...previousTermIds,
        ...taxSelection.allAffectedTermIds,
      ]);

      const updatedPost = await tx.blogPost.findUnique({
        where: { id },
        select: {
          id: true,
          slug: true,
          status: true,
          title: true,
          updatedAt: true,
          publishedAt: true,
          scheduledFor: true,
          contentFormat: true,
        },
      });

      if (!updatedPost) {
        throw new Error("Updated blog post could not be reloaded.");
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: resolveBlogAuditAction(existing.status, updatedPost.status),
          entityType: "BlogPost",
          entityId: id,
          before: sanitizeAuditPayload({
            title: existing.title,
            slug: existing.slug,
            status: existing.status,
            publishedAt: existing.publishedAt,
            scheduledFor: existing.scheduledFor,
            contentFormat: existing.contentFormat,
          }) as Prisma.InputJsonValue,
          after: sanitizeAuditPayload({
            title: updatedPost.title,
            slug: updatedPost.slug,
            status: updatedPost.status,
            publishedAt: updatedPost.publishedAt,
            scheduledFor: updatedPost.scheduledFor,
            contentFormat: updatedPost.contentFormat,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        conflict: false as const,
        existingSlug: existing.slug,
        existingStatus: existing.status,
        updatedPost,
      };
    });

    if (txResult.conflict) {
      return {
        success: false,
        conflict: true,
        error:
          "This post was modified by another administrator since you opened it. Reload the latest version before saving to avoid overwriting changes.",
      };
    }

    const syncOperation = resolveSearchSyncOperation(
      txResult.existingStatus,
      txResult.updatedPost.status
    );
    const previousSlug =
      txResult.existingSlug !== txResult.updatedPost.slug
        ? txResult.existingSlug
        : undefined;
    const searchSync = await syncBlogPostToSearchIndex(db, {
      postId: txResult.updatedPost.id,
      operation: syncOperation,
      previousSlug,
    });

    return {
      success: true,
      id: txResult.updatedPost.id,
      slug: txResult.updatedPost.slug,
      status: txResult.updatedPost.status,
      updatedAt: txResult.updatedPost.updatedAt.toISOString(),
      affectedSlugs: [txResult.existingSlug, txResult.updatedPost.slug],
      searchSync,
      message: searchSync.ok
        ? "Blog post saved successfully."
        : "Blog post saved, but site-wide search index synchronization failed and can be retried.",
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not save blog post."),
    };
  }
}

export async function executeTransitionBlogStatus(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: {
    id: string;
    targetStatus: BlogPostStatus;
    scheduledFor?: string | null;
    expectedUpdatedAt: string;
  }
): Promise<BlogWorkflowResult> {
  try {
    const parsed = blogStatusTransitionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid status transition.",
      };
    }

    const { id, targetStatus, scheduledFor: schedStr, expectedUpdatedAt } =
      parsed.data;
    const expectedDate = new Date(expectedUpdatedAt);
    if (Number.isNaN(expectedDate.getTime())) {
      return { success: false, error: "Invalid concurrency timestamp." };
    }

    const txResult = await db.$transaction(async (tx) => {
      const existing = await tx.blogPost.findUnique({
        where: { id },
        select: {
          ...BLOG_POST_BASE_SELECT,
          taxonomies: { select: { termTaxonomyId: true } },
        },
      });

      if (!existing || existing.postType !== "post") {
        throw new Error("Blog post not found.");
      }

      if (existing.updatedAt.getTime() !== expectedDate.getTime()) {
        return { conflict: true as const };
      }

      assertBlogMutationPermissions({
        role: user.role,
        currentStatus: existing.status,
        nextStatus: targetStatus,
      });

      const { publishedAt, scheduledFor } = computeBlogPublishDates({
        nextStatus: targetStatus,
        existingPublishedAt: existing.publishedAt,
        existingScheduledFor: existing.scheduledFor,
        scheduledForInput: schedStr,
      });

      const updated = await tx.blogPost.updateMany({
        where: { id, updatedAt: expectedDate },
        data: {
          status: targetStatus,
          publishedAt,
          scheduledFor,
        },
      });

      if (updated.count === 0) {
        return { conflict: true as const };
      }

      await recalculateBlogTermCounts(
        tx,
        existing.taxonomies.map((t) => t.termTaxonomyId)
      );

      const reloaded = await tx.blogPost.findUnique({
        where: { id },
        select: { id: true, slug: true, status: true, updatedAt: true },
      });
      if (!reloaded) throw new Error("Post disappeared after status update.");

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: resolveBlogAuditAction(existing.status, targetStatus),
          entityType: "BlogPost",
          entityId: id,
          before: {
            status: existing.status,
            publishedAt: existing.publishedAt,
            scheduledFor: existing.scheduledFor,
          },
          after: {
            status: reloaded.status,
            publishedAt,
            scheduledFor,
          },
        },
      });

      return {
        conflict: false as const,
        previousStatus: existing.status,
        reloaded,
      };
    });

    if (txResult.conflict) {
      return {
        success: false,
        conflict: true,
        error:
          "This post was updated elsewhere. Refresh the page before changing status.",
      };
    }

    const syncOperation = resolveSearchSyncOperation(
      txResult.previousStatus,
      txResult.reloaded.status
    );
    const searchSync = await syncBlogPostToSearchIndex(db, {
      postId: txResult.reloaded.id,
      operation: syncOperation,
    });

    return {
      success: true,
      id: txResult.reloaded.id,
      slug: txResult.reloaded.slug,
      status: txResult.reloaded.status,
      updatedAt: txResult.reloaded.updatedAt.toISOString(),
      affectedSlugs: [txResult.reloaded.slug],
      searchSync,
      message: searchSync.ok
        ? `Status updated to ${txResult.reloaded.status}.`
        : `Status updated to ${txResult.reloaded.status}, but site-wide search index synchronization failed and can be retried.`,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not update post status."),
    };
  }
}

export async function executeRestoreBlogRevision(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  params: {
    postId: string;
    revisionId: string;
    expectedUpdatedAt: string;
  }
): Promise<BlogWorkflowResult> {
  try {
    const expectedDate = new Date(params.expectedUpdatedAt);
    if (!params.expectedUpdatedAt || Number.isNaN(expectedDate.getTime())) {
      return { success: false, error: "Invalid concurrency timestamp." };
    }

    const txResult = await db.$transaction(async (tx) => {
      const [existing, revision, latestRev] = await Promise.all([
        tx.blogPost.findUnique({
          where: { id: params.postId },
          select: {
            ...BLOG_POST_BASE_SELECT,
            taxonomies: {
              select: {
                termTaxonomyId: true,
                termTaxonomy: { select: { taxonomyType: true } },
              },
            },
          },
        }),
        tx.blogPostRevision.findFirst({
          where: { id: params.revisionId, postId: params.postId },
        }),
        tx.blogPostRevision.findFirst({
          where: { postId: params.postId },
          orderBy: [{ revisionNumber: "desc" }],
          select: { revisionNumber: true },
        }),
      ]);

      if (!existing || existing.postType !== "post") {
        throw new Error("Blog post not found.");
      }
      if (!revision) {
        throw new Error("Revision record not found.");
      }
      if (existing.updatedAt.getTime() !== expectedDate.getTime()) {
        return { conflict: true as const };
      }

      assertBlogMutationPermissions({
        role: user.role,
        currentStatus: existing.status,
        nextStatus: existing.status,
      });

      const existingCategoryIds = existing.taxonomies
        .filter((t) => t.termTaxonomy.taxonomyType === "category")
        .map((t) => t.termTaxonomyId);
      const existingTagIds = existing.taxonomies
        .filter((t) => t.termTaxonomy.taxonomyType === "post_tag")
        .map((t) => t.termTaxonomyId);

      await tx.blogPostRevision.create({
        data: buildPreEditRevisionData({
          postId: existing.id,
          nextRevisionNumber: (latestRev?.revisionNumber ?? 0) + 1,
          existing: {
            ...existing,
            categoryIds: existingCategoryIds,
            tagIds: existingTagIds,
          },
          actorId: user.id,
          note: `Pre-restore snapshot before reverting to revision #${revision.revisionNumber}`,
        }),
      });

      const snapshotObj =
        revision.snapshot &&
        typeof revision.snapshot === "object" &&
        !Array.isArray(revision.snapshot)
          ? (revision.snapshot as Record<string, unknown>)
          : null;

      const restoredFormat =
        typeof snapshotObj?.contentFormat === "string"
          ? snapshotObj.contentFormat
          : revision.wpRevisionId
          ? "wordpress-html"
          : existing.contentFormat;

      const atomicUpdate = await tx.blogPost.updateMany({
        where: { id: existing.id, updatedAt: expectedDate },
        data: {
          title: revision.title,
          excerpt: revision.excerpt,
          contentHtml: revision.contentHtml,
          contentFormat: restoredFormat,
          ...(typeof snapshotObj?.seoTitle === "string" ||
          snapshotObj?.seoTitle === null
            ? { seoTitle: (snapshotObj.seoTitle as string | null) ?? null }
            : {}),
          ...(typeof snapshotObj?.seoDescription === "string" ||
          snapshotObj?.seoDescription === null
            ? {
                seoDescription:
                  (snapshotObj.seoDescription as string | null) ?? null,
              }
            : {}),
        },
      });

      if (atomicUpdate.count === 0) {
        return { conflict: true as const };
      }

      const reloaded = await tx.blogPost.findUnique({
        where: { id: existing.id },
        select: { id: true, slug: true, status: true, updatedAt: true },
      });
      if (!reloaded) throw new Error("Post disappeared after revision restore.");

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.UPDATE,
          entityType: "BlogPost",
          entityId: existing.id,
          before: {
            title: existing.title,
            contentFormat: existing.contentFormat,
          },
          after: {
            restoredRevisionId: revision.id,
            restoredRevisionNumber: revision.revisionNumber,
            title: revision.title,
            contentFormat: restoredFormat,
          },
        },
      });

      return { conflict: false as const, reloaded };
    });

    if (txResult.conflict) {
      return {
        success: false,
        conflict: true,
        error:
          "This post was modified by another administrator. Reload before restoring a revision.",
      };
    }

    const searchSync = await syncBlogPostToSearchIndex(db, {
      postId: txResult.reloaded.id,
      operation: "restore",
    });

    return {
      success: true,
      id: txResult.reloaded.id,
      slug: txResult.reloaded.slug,
      status: txResult.reloaded.status,
      updatedAt: txResult.reloaded.updatedAt.toISOString(),
      affectedSlugs: [txResult.reloaded.slug],
      searchSync,
      message: searchSync.ok
        ? "Revision restored successfully."
        : "Revision restored, but site-wide search index synchronization failed and can be retried.",
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not restore revision."),
    };
  }
}

export interface BulkBlogOperationItemResult {
  id: string;
  slug?: string;
  success: boolean;
  error?: string;
  conflict?: boolean;
}

export interface BulkBlogSearchSyncFailure {
  postId: string;
  slug?: string;
  error: string;
}

export interface BulkBlogOperationResult {
  success: boolean;
  partialFailure: boolean;
  action?: BlogBulkActionType;
  totalRequested: number;
  succeededCount: number;
  failedCount: number;
  succeededIds: string[];
  results: BulkBlogOperationItemResult[];
  affectedSlugs: string[];
  searchSyncedCount: number;
  searchSyncFailures: BulkBlogSearchSyncFailure[];
  message?: string;
  error?: string;
}

const BULK_STATUS_MAP: Partial<Record<BlogBulkActionType, BlogPostStatus>> = {
  PUBLISH: BlogPostStatus.PUBLISHED,
  MOVE_TO_DRAFT: BlogPostStatus.DRAFT,
  ARCHIVE: BlogPostStatus.ARCHIVED,
  MOVE_TO_TRASH: BlogPostStatus.TRASHED,
};

function resolvePermittedTargetCheckError(
  role: AdminSessionUser["role"],
  action: BlogBulkActionType
): string | null {
  if (!hasPermission(role, "manageContent")) {
    return "Forbidden: missing content management permission.";
  }
  if (action === "PUBLISH" && !hasPermission(role, "publishContent")) {
    return "Forbidden: bulk publishing requires ADMIN or SUPER_ADMIN permissions.";
  }
  if (
    (action === "ARCHIVE" || action === "MOVE_TO_TRASH") &&
    !hasPermission(role, "deleteContent")
  ) {
    return "Forbidden: bulk archiving or trashing requires ADMIN or SUPER_ADMIN permissions.";
  }
  return null;
}

/**
 * Validates and executes bulk editorial actions (`PUBLISH`, `MOVE_TO_DRAFT`,
 * `ARCHIVE`, `MOVE_TO_TRASH`, `ASSIGN_CATEGORY`) with per-post optimistic
 * concurrency, RBAC, status-transition enforcement, partial failure reporting,
 * primary category preservation, and post-commit CMS-4B search sync.
 */
export async function executeBulkBlogPostOperation(
  db: Pick<
    PrismaClient,
    "$transaction" | "blogPost" | "blogTermTaxonomy"
  >,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: BlogBulkOperationInput
): Promise<BulkBlogOperationResult> {
  const emptyFailure = (error: string): BulkBlogOperationResult => ({
    success: false,
    partialFailure: false,
    totalRequested: 0,
    succeededCount: 0,
    failedCount: 0,
    succeededIds: [],
    results: [],
    affectedSlugs: [],
    searchSyncedCount: 0,
    searchSyncFailures: [],
    error,
  });

  try {
    const parsed = blogBulkOperationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return emptyFailure(
        parsed.error.issues[0]?.message ?? "Invalid bulk operation payload."
      );
    }

    const { action, categoryId } = parsed.data;

    // Deduplicate items by post ID while preserving selection order
    const dedupedItems: Array<{ id: string; expectedUpdatedAt: string }> = [];
    const seenIds = new Set<string>();
    for (const item of parsed.data.items) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      dedupedItems.push(item);
    }

    const actionAuthError = resolvePermittedTargetCheckError(user.role, action);
    if (actionAuthError) {
      return {
        ...emptyFailure(actionAuthError),
        action,
        totalRequested: dedupedItems.length,
      };
    }

    if (action === "ASSIGN_CATEGORY") {
      const catRow = await db.blogTermTaxonomy.findUnique({
        where: { id: categoryId! },
        select: { id: true, taxonomyType: true },
      });
      if (!catRow || catRow.taxonomyType !== "category") {
        return {
          ...emptyFailure("Selected category was not found."),
          action,
          totalRequested: dedupedItems.length,
        };
      }
    }

    // Load and validate every selected post before mutating
    const existingPosts = await db.blogPost.findMany({
      where: { id: { in: dedupedItems.map((i) => i.id) } },
      include: {
        taxonomies: {
          select: {
            termTaxonomyId: true,
            isPrimary: true,
            termOrder: true,
            termTaxonomy: { select: { taxonomyType: true } },
          },
        },
      },
    });
    const postById = new Map(existingPosts.map((p) => [p.id, p]));

    const itemResults: BulkBlogOperationItemResult[] = [];
    const validatedQueue: Array<{
      id: string;
      expectedDate: Date;
      post: (typeof existingPosts)[number];
    }> = [];

    for (const item of dedupedItems) {
      const expectedDate = new Date(item.expectedUpdatedAt);
      if (Number.isNaN(expectedDate.getTime())) {
        itemResults.push({
          id: item.id,
          success: false,
          error: "Invalid concurrency timestamp.",
        });
        continue;
      }

      const existing = postById.get(item.id);
      if (!existing || existing.postType !== "post") {
        itemResults.push({
          id: item.id,
          success: false,
          error: "Blog post not found.",
        });
        continue;
      }

      if (existing.updatedAt.getTime() !== expectedDate.getTime()) {
        itemResults.push({
          id: existing.id,
          slug: existing.slug,
          success: false,
          conflict: true,
          error:
            "Post was modified by another administrator. Refresh before running bulk actions.",
        });
        continue;
      }

      const targetStatus = BULK_STATUS_MAP[action] ?? existing.status;

      try {
        assertBlogMutationPermissions({
          role: user.role,
          currentStatus: existing.status,
          nextStatus: targetStatus,
        });
      } catch (permErr: unknown) {
        itemResults.push({
          id: existing.id,
          slug: existing.slug,
          success: false,
          error:
            permErr instanceof Error
              ? permErr.message
              : "Transition is not permitted.",
        });
        continue;
      }

      validatedQueue.push({ id: existing.id, expectedDate, post: existing });
    }

    const succeededIds: string[] = [];
    const affectedSlugs = new Set<string>();
    const searchSyncQueue: Array<{
      id: string;
      slug: string;
      operation: BlogSearchSyncOperation;
    }> = [];

    for (const entry of validatedQueue) {
      try {
        const txOutcome = await db.$transaction(async (tx) => {
          const current = await tx.blogPost.findUnique({
            where: { id: entry.id },
            include: {
              taxonomies: {
                select: {
                  termTaxonomyId: true,
                  isPrimary: true,
                  termOrder: true,
                  termTaxonomy: { select: { taxonomyType: true } },
                },
              },
            },
          });

          if (!current || current.postType !== "post") {
            return {
              success: false as const,
              error: "Blog post no longer exists.",
            };
          }

          if (current.updatedAt.getTime() !== entry.expectedDate.getTime()) {
            return {
              success: false as const,
              conflict: true,
              error:
                "Post was modified concurrently before this bulk operation completed.",
            };
          }

          if (action === "ASSIGN_CATEGORY") {
            const targetCatId = categoryId!;
            const currentCategories = current.taxonomies.filter(
              (t) => t.termTaxonomy.taxonomyType === "category"
            );
            const alreadyAssigned = currentCategories.some(
              (t) => t.termTaxonomyId === targetCatId
            );

            const atomic = await tx.blogPost.updateMany({
              where: { id: current.id, updatedAt: entry.expectedDate },
              data: { updatedAt: new Date() },
            });
            if (atomic.count === 0) {
              return {
                success: false as const,
                conflict: true,
                error: "Post was modified concurrently.",
              };
            }

            if (!alreadyAssigned) {
              const hasPrimary = currentCategories.some((c) => c.isPrimary);
              const maxOrder = currentCategories.reduce(
                (max, c) => Math.max(max, c.termOrder),
                -1
              );

              await tx.blogPostTaxonomy.createMany({
                data: [
                  {
                    postId: current.id,
                    termTaxonomyId: targetCatId,
                    isPrimary: !hasPrimary && currentCategories.length === 0,
                    termOrder: maxOrder + 1,
                  },
                ],
                skipDuplicates: true,
              });
              await recalculateBlogTermCounts(tx, [targetCatId]);
            }

            await tx.auditLog.create({
              data: {
                actorId: user.id,
                action: AuditAction.UPDATE,
                entityType: "BlogPost",
                entityId: current.id,
                after: sanitizeAuditPayload({
                  bulkAction: action,
                  categoryId: targetCatId,
                  alreadyAssigned,
                }) as Prisma.InputJsonValue,
              },
            });

            return {
              success: true as const,
              slug: current.slug,
              syncOperation: "taxonomy_update" as BlogSearchSyncOperation,
            };
          }

          const targetStatus = BULK_STATUS_MAP[action]!;
          const allowedTargets =
            BLOG_ALLOWED_STATUS_TRANSITIONS[current.status] ?? [];
          if (!allowedTargets.includes(targetStatus)) {
            return {
              success: false as const,
              error: `Status transition from ${current.status} to ${targetStatus} is not permitted.`,
            };
          }

          const { publishedAt, scheduledFor } = computeBlogPublishDates({
            nextStatus: targetStatus,
            existingPublishedAt: current.publishedAt,
            existingScheduledFor: current.scheduledFor,
          });

          const atomic = await tx.blogPost.updateMany({
            where: { id: current.id, updatedAt: entry.expectedDate },
            data: {
              status: targetStatus,
              publishedAt,
              scheduledFor,
            },
          });

          if (atomic.count === 0) {
            return {
              success: false as const,
              conflict: true,
              error: "Post was modified concurrently.",
            };
          }

          const existingTermIds = current.taxonomies.map(
            (t) => t.termTaxonomyId
          );
          if (existingTermIds.length > 0) {
            await recalculateBlogTermCounts(tx, existingTermIds);
          }

          await tx.auditLog.create({
            data: {
              actorId: user.id,
              action: resolveBlogAuditAction(current.status, targetStatus),
              entityType: "BlogPost",
              entityId: current.id,
              before: sanitizeAuditPayload({
                bulkAction: action,
                status: current.status,
                publishedAt: current.publishedAt,
                scheduledFor: current.scheduledFor,
              }) as Prisma.InputJsonValue,
              after: sanitizeAuditPayload({
                bulkAction: action,
                status: targetStatus,
                publishedAt,
                scheduledFor,
              }) as Prisma.InputJsonValue,
            },
          });

          return {
            success: true as const,
            slug: current.slug,
            syncOperation: resolveSearchSyncOperation(
              current.status,
              targetStatus
            ),
          };
        });

        if (!txOutcome.success) {
          itemResults.push({
            id: entry.id,
            slug: entry.post.slug,
            success: false,
            conflict: txOutcome.conflict,
            error: txOutcome.error,
          });
          continue;
        }

        succeededIds.push(entry.id);
        affectedSlugs.add(txOutcome.slug);
        itemResults.push({
          id: entry.id,
          slug: txOutcome.slug,
          success: true,
        });
        searchSyncQueue.push({
          id: entry.id,
          slug: txOutcome.slug,
          operation: txOutcome.syncOperation,
        });
      } catch (itemErr: unknown) {
        itemResults.push({
          id: entry.id,
          slug: entry.post.slug,
          success: false,
          error: sanitizeErrorMessage(itemErr, "Bulk operation failed for post."),
        });
      }
    }

    let searchSyncedCount = 0;
    const searchSyncFailures: BulkBlogSearchSyncFailure[] = [];

    for (const syncItem of searchSyncQueue) {
      const syncRes = await syncBlogPostToSearchIndex(db, {
        postId: syncItem.id,
        operation: syncItem.operation,
      });
      if (syncRes.ok) {
        searchSyncedCount++;
      } else {
        searchSyncFailures.push({
          postId: syncItem.id,
          slug: syncItem.slug,
          error: syncRes.error ?? "Search index synchronization failed.",
        });
      }
    }

    const failedCount = itemResults.filter((r) => !r.success).length;
    const succeededCount = succeededIds.length;
    const allOk = succeededCount > 0 && failedCount === 0;
    const partialFailure = succeededCount > 0 && failedCount > 0;

    let summaryMessage = `${succeededCount} post(s) updated`;
    if (failedCount > 0) {
      summaryMessage += `, ${failedCount} failed`;
    }
    if (searchSyncFailures.length > 0) {
      summaryMessage += `; ${searchSyncFailures.length} search index sync(s) failed and can be retried`;
    }
    summaryMessage += ".";

    return {
      success: allOk,
      partialFailure,
      action,
      totalRequested: dedupedItems.length,
      succeededCount,
      failedCount,
      succeededIds,
      results: itemResults,
      affectedSlugs: Array.from(affectedSlugs),
      searchSyncedCount,
      searchSyncFailures,
      message: summaryMessage,
      ...(failedCount > 0
        ? {
            error:
              itemResults.find((r) => !r.success)?.error ??
              "One or more selected posts could not be updated.",
          }
        : {}),
    };
  } catch (error: unknown) {
    return {
      ...emptyFailure(
        sanitizeErrorMessage(error, "Bulk blog operation failed.")
      ),
    };
  }
}

async function generateUniqueDuplicateSlug(
  tx: Prisma.TransactionClient,
  sourceSlug: string
): Promise<string> {
  const normalizedBase =
    sourceSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "") || "post";

  const trimmedBase = normalizedBase.slice(0, 220).replace(/-+$/g, "") || "post";
  const copyBase = trimmedBase.endsWith("-copy")
    ? trimmedBase
    : `${trimmedBase}-copy`;

  const existingRows = await tx.blogPost.findMany({
    where: {
      postType: "post",
      slug: { startsWith: copyBase },
    },
    select: { slug: true },
  });
  const taken = new Set(existingRows.map((r) => r.slug.toLowerCase()));

  if (!taken.has(copyBase)) {
    return copyBase;
  }

  for (let suffix = 2; suffix <= 500; suffix++) {
    const candidate = `${copyBase}-${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return `${copyBase.slice(0, 230)}-${Date.now().toString(36)}`;
}

/**
 * Duplicates an existing blog post as a fresh, independent CMS `DRAFT` post
 * without copying WordPress provenance, wpPostId, revisions, comments,
 * comment metadata, BlogPostMeta, audit history, or foreign account links.
 */
export async function executeDuplicateBlogPost(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: { id: string }
): Promise<BlogWorkflowResult> {
  try {
    if (!hasPermission(user.role, "manageContent")) {
      return {
        success: false,
        error: "Forbidden: missing content management permission.",
      };
    }

    const parsed = blogDuplicatePostSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid blog post ID.",
      };
    }

    const sourceId = parsed.data.id;

    const duplicated = await db.$transaction(async (tx) => {
      const existing = await tx.blogPost.findUnique({
        where: { id: sourceId },
        select: {
          ...BLOG_POST_BASE_SELECT,
          taxonomies: {
            orderBy: [{ isPrimary: "desc" }, { termOrder: "asc" }],
            select: {
              termTaxonomyId: true,
              isPrimary: true,
              termOrder: true,
            },
          },
        },
      });

      if (!existing || existing.postType !== "post") {
        throw new Error("Source blog post not found.");
      }

      if (
        existing.status === BlogPostStatus.PRIVATE &&
        !hasPermission(user.role, "publishContent")
      ) {
        throw new Error(
          "Forbidden: duplicating private posts requires ADMIN or SUPER_ADMIN permissions."
        );
      }
      if (
        (existing.status === BlogPostStatus.TRASHED ||
          existing.status === BlogPostStatus.ARCHIVED) &&
        !hasPermission(user.role, "deleteContent")
      ) {
        throw new Error(
          "Forbidden: duplicating archived or trashed posts requires ADMIN or SUPER_ADMIN permissions."
        );
      }

      const [duplicateSlug, authorId, verifiedMediaId] = await Promise.all([
        generateUniqueDuplicateSlug(tx, existing.slug),
        resolveVerifiedAuthorId(tx, null, user),
        validateFeaturedMediaId(tx, existing.featuredMediaId),
      ]);

      const rawTitle = existing.title.trim() || "Untitled Blog Post";
      const duplicateTitle = rawTitle.endsWith("(Copy)")
        ? rawTitle.slice(0, 512)
        : `${rawTitle.slice(0, 505).trimEnd()} (Copy)`;

      const validFaqs = extractValidBlogFaqs(existing.structuredData);
      const cleanStructuredData = buildFaqStructuredData(
        validFaqs.length > 0
          ? validFaqs.map((f) => ({
              question: f.question,
              answerHtml: f.answerHtml,
            }))
          : undefined,
        null
      );

      const created = await tx.blogPost.create({
        data: {
          postType: "post",
          title: duplicateTitle,
          slug: duplicateSlug,
          excerpt: existing.excerpt,
          contentHtml: existing.contentHtml,
          contentFormat: existing.contentFormat,
          hasShortcodes: existing.hasShortcodes,
          detectedShortcodes:
            (existing.detectedShortcodes ?? undefined) as
              | Prisma.InputJsonValue
              | undefined,
          detectedBlocks:
            (existing.detectedBlocks ?? undefined) as
              | Prisma.InputJsonValue
              | undefined,
          status: BlogPostStatus.DRAFT,
          commentStatus: "open",
          pingStatus: null,
          menuOrder: 0,
          wpPostId: null,
          wpParentId: null,
          wpGuid: null,
          wpOriginalSlug: null,
          wpStatusRaw: null,
          wpModifiedAt: null,
          authorId,
          featuredMediaId: verifiedMediaId,
          publishedAt: null,
          scheduledFor: null,
          seoTitle: existing.seoTitle,
          seoDescription: existing.seoDescription,
          canonicalUrl: null,
          noIndex: existing.noIndex,
          noFollow: existing.noFollow,
          ogTitle: existing.ogTitle,
          ogDescription: existing.ogDescription,
          ogImageUrl: existing.ogImageUrl,
          ogType: existing.ogType,
          twitterTitle: existing.twitterTitle,
          twitterDescription: existing.twitterDescription,
          twitterImageUrl: existing.twitterImageUrl,
          twitterCard: existing.twitterCard ?? "summary_large_image",
          structuredData: (cleanStructuredData ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          seoPluginSource: "cms",
          legacySource: "nextjs-cms",
        },
        select: BLOG_POST_BASE_SELECT,
      });

      const taxonomyIds: string[] = [];
      if (existing.taxonomies.length > 0) {
        const validTaxRows = await tx.blogTermTaxonomy.findMany({
          where: { id: { in: existing.taxonomies.map((t) => t.termTaxonomyId) } },
          select: { id: true },
        });
        const validSet = new Set(validTaxRows.map((r) => r.id));
        const rowsToCopy = existing.taxonomies
          .filter((t) => validSet.has(t.termTaxonomyId))
          .map((t) => ({
            postId: created.id,
            termTaxonomyId: t.termTaxonomyId,
            isPrimary: t.isPrimary,
            termOrder: t.termOrder,
          }));
        if (rowsToCopy.length > 0) {
          await tx.blogPostTaxonomy.createMany({ data: rowsToCopy });
          rowsToCopy.forEach((r) => taxonomyIds.push(r.termTaxonomyId));
          await recalculateBlogTermCounts(tx, taxonomyIds);
        }
      }

      await tx.blogPostRevision.create({
        data: buildPreEditRevisionData({
          postId: created.id,
          nextRevisionNumber: 1,
          existing: {
            ...created,
            categoryIds: taxonomyIds,
            tagIds: [],
          },
          actorId: user.id,
          note: "Duplicated as draft from source post",
        }),
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.CREATE,
          entityType: "BlogPost",
          entityId: created.id,
          after: sanitizeAuditPayload({
            id: created.id,
            title: created.title,
            slug: created.slug,
            status: created.status,
            duplicatedFromPostId: existing.id,
            contentFormat: created.contentFormat,
          }) as Prisma.InputJsonValue,
        },
      });

      return created;
    });

    return {
      success: true,
      id: duplicated.id,
      slug: duplicated.slug,
      status: duplicated.status,
      updatedAt: duplicated.updatedAt.toISOString(),
      redirectTo: `/admin/blogs/${duplicated.id}/edit?duplicated=1`,
      affectedSlugs: [duplicated.slug],
      message: `Created draft duplicate "/blog/${duplicated.slug}".`,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not duplicate blog post."),
    };
  }
}

/**
 * Permanently deletes an eligible CMS-created trashed blog post after verifying:
 * - `deleteContent` RBAC permission
 * - `TRASHED` status
 * - ZERO WordPress provenance (`wpPostId`, `wpParentId`, `wpGuid`, `wpOriginalSlug`, `wpStatusRaw`, `wpModifiedAt`, `legacySource`)
 * - ZERO dependent comments, post metadata, featured-settings links, or migrated revisions
 * - Optimistic concurrency match on `updatedAt`
 */
export async function executeDeleteBlogPostPermanently(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: {
    id: string;
    expectedUpdatedAt: string;
  }
): Promise<BlogWorkflowResult> {
  try {
    if (!hasPermission(user.role, "deleteContent")) {
      return {
        success: false,
        error:
          "Forbidden: permanent deletion requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const parsed = blogPermanentDeleteSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Invalid permanent deletion request.",
      };
    }

    const { id, expectedUpdatedAt } = parsed.data;
    const expectedDate = new Date(expectedUpdatedAt);
    if (Number.isNaN(expectedDate.getTime())) {
      return {
        success: false,
        error: "Invalid concurrency timestamp.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      const existing = await tx.blogPost.findUnique({
        where: { id },
        select: {
          id: true,
          postType: true,
          status: true,
          slug: true,
          title: true,
          updatedAt: true,
          wpPostId: true,
          wpParentId: true,
          wpGuid: true,
          wpOriginalSlug: true,
          wpStatusRaw: true,
          wpModifiedAt: true,
          legacySource: true,
        },
      });

      if (!existing || existing.postType !== "post") {
        throw new Error("Blog post not found.");
      }

      if (existing.updatedAt.getTime() !== expectedDate.getTime()) {
        return { conflict: true as const };
      }

      if (existing.status !== BlogPostStatus.TRASHED) {
        throw new Error(
          "Only trashed blog posts can be permanently deleted. Move this post to Trash first."
        );
      }

      if (existing.wpPostId !== null) {
        throw new Error(
          "Migrated WordPress posts cannot be permanently deleted."
        );
      }

      if (
        existing.wpParentId !== null ||
        Boolean(existing.wpGuid) ||
        Boolean(existing.wpOriginalSlug) ||
        Boolean(existing.wpStatusRaw) ||
        existing.wpModifiedAt !== null ||
        existing.legacySource !== "nextjs-cms"
      ) {
        throw new Error(
          "Posts carrying WordPress migration provenance cannot be permanently deleted."
        );
      }

      const [
        metaCount,
        commentCount,
        featuredSettingsCount,
        wpRevisionCount,
        taxonomyLinks,
      ] = await Promise.all([
        tx.blogPostMeta.count({ where: { postId: id } }),
        tx.blogComment.count({ where: { postId: id } }),
        tx.blogSettings.count({ where: { featuredPostId: id } }),
        tx.blogPostRevision.count({
          where: {
            postId: id,
            OR: [
              { wpRevisionId: { not: null } },
              { wpParentPostId: { not: null } },
              { wpCreatedAt: { not: null } },
              { wpModifiedAt: { not: null } },
              { wpPostType: { not: null } },
              { wpStatusRaw: { not: null } },
            ],
          },
        }),
        tx.blogPostTaxonomy.findMany({
          where: { postId: id },
          select: { termTaxonomyId: true },
        }),
      ]);

      if (commentCount > 0) {
        throw new Error(
          `Permanent deletion blocked: this post still has ${commentCount} comment record(s).`
        );
      }

      if (metaCount > 0) {
        throw new Error(
          `Permanent deletion blocked: this post still has ${metaCount} post metadata record(s).`
        );
      }

      if (featuredSettingsCount > 0) {
        throw new Error(
          "Permanent deletion blocked: this post is referenced as the Featured Post in Blog Settings."
        );
      }

      if (wpRevisionCount > 0) {
        throw new Error(
          `Permanent deletion blocked: this post has ${wpRevisionCount} WordPress or legacy revision record(s).`
        );
      }

      // Clean up safe CMS-owned child links & CMS-only revisions before deleting restricted parent
      const termIds = taxonomyLinks.map((t) => t.termTaxonomyId);
      if (termIds.length > 0) {
        await tx.blogPostTaxonomy.deleteMany({ where: { postId: id } });
        await recalculateBlogTermCounts(tx, termIds);
      }

      await tx.blogPostRevision.deleteMany({
        where: {
          postId: id,
          wpRevisionId: null,
          wpParentPostId: null,
        },
      });

      const deleted = await tx.blogPost.deleteMany({
        where: {
          id,
          status: BlogPostStatus.TRASHED,
          wpPostId: null,
          legacySource: "nextjs-cms",
          updatedAt: expectedDate,
        },
      });

      if (deleted.count === 0) {
        return { conflict: true as const };
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.DELETE,
          entityType: "BlogPost",
          entityId: id,
          before: sanitizeAuditPayload({
            id: existing.id,
            slug: existing.slug,
            title: existing.title,
            status: existing.status,
            legacySource: existing.legacySource,
            permanentDelete: true,
          }) as Prisma.InputJsonValue,
        },
      });

      return { conflict: false as const, deletedPost: existing };
    });

    if (txResult.conflict) {
      return {
        success: false,
        conflict: true,
        error:
          "This post was modified concurrently. Refresh before attempting permanent deletion.",
      };
    }

    const searchSync = await removeBlogPostFromSearchIndex(db, {
      postId: txResult.deletedPost.id,
      slug: txResult.deletedPost.slug,
      operation: "remove",
    });

    return {
      success: true,
      id: txResult.deletedPost.id,
      slug: txResult.deletedPost.slug,
      affectedSlugs: [txResult.deletedPost.slug],
      searchSync,
      message: searchSync.ok
        ? `Permanently deleted "${txResult.deletedPost.title}".`
        : `Permanently deleted "${txResult.deletedPost.title}", but search index cleanup failed.`,
    };
  } catch (error: unknown) {
    const rawMsg = error instanceof Error ? error.message : "";
    if (
      rawMsg.includes("Only trashed") ||
      rawMsg.includes("Migrated WordPress") ||
      rawMsg.includes("WordPress migration provenance") ||
      rawMsg.includes("Permanent deletion blocked") ||
      rawMsg.includes("Forbidden:")
    ) {
      return { success: false, error: rawMsg };
    }
    return {
      success: false,
      error: sanitizeErrorMessage(
        error,
        "Could not permanently delete blog post."
      ),
    };
  }
}
