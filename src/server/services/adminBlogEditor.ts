import {
  AdminRole,
  AuditAction,
  BlogMediaCopyStatus,
  BlogPostStatus,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/server/db/client";
import { hasPermission } from "@/server/auth/permissions";
import {
  decodeBlogHtmlEntities,
  extractValidBlogFaqs,
  isValidBlogSlug,
  type BlogFaqItem,
} from "@/lib/blog/blogContent";
import { selectBlogMediaImage, type SelectedBlogMediaImage } from "@/lib/blog/blogMedia";
import { sanitizeBlogHtmlForStorage } from "@/lib/security/blogHtmlSanitizer";
import { serverLogger } from "@/lib/security/logger";
import { isMissingBlogSchemaError } from "@/server/services/adminBlogs";
import { BLOG_ALLOWED_STATUS_TRANSITIONS } from "@/validations/blog";
import type { PublicBlogPostDetail, PublicBlogTermBadge } from "@/server/services/blog";

export interface AdminBlogAuthorOption {
  id: string;
  displayName: string;
  slug: string;
  isLegacyOnly: boolean;
}

export interface AdminBlogTermOption {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  postCount: number;
}

export interface AdminBlogRevisionSummary {
  id: string;
  revisionNumber: number;
  isAutosave: boolean;
  wpRevisionId: number | null;
  title: string;
  slug: string | null;
  excerpt: string | null;
  note: string | null;
  authorName: string | null;
  createdAt: Date;
  wpModifiedAt: Date | null;
}

export interface AdminBlogEditorPostData {
  id: string;
  wpPostId: number | null;
  wpOriginalSlug: string | null;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  contentFormat: string;
  hasShortcodes: boolean;
  detectedShortcodes: string[];
  detectedBlocks: string[];
  status: BlogPostStatus;
  commentStatus: string | null;
  authorId: string | null;
  featuredMediaId: string | null;
  featuredMedia: {
    id: string;
    fileName: string;
    publicUrl: string;
    altText: string;
    caption: string;
    width: number | null;
    height: number | null;
    copyStatus: BlogMediaCopyStatus;
  } | null;
  publishedAt: Date | null;
  scheduledFor: Date | null;
  wpModifiedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
  categoryIds: string[];
  primaryCategoryId: string | null;
  tagIds: string[];
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  noIndex: boolean;
  noFollow: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string;
  twitterCard: "summary_large_image" | "summary";
  faqs: BlogFaqItem[];
  structuredData: unknown;
  seoPluginSource: string | null;
  postMetaCount: number;
  revisions: AdminBlogRevisionSummary[];
}

export interface AdminBlogPreviewData {
  schemaReady: boolean;
  post: (PublicBlogPostDetail & {
    status: BlogPostStatus;
    scheduledFor: Date | null;
    contentFormat: string;
    hasShortcodes: boolean;
    wpPostId: number | null;
    isPubliclyVisible: boolean;
  }) | null;
}

const ADMIN_EDIT_AUTHOR_SELECT = {
  id: true,
  displayName: true,
  slug: true,
  isLegacyOnly: true,
} satisfies Prisma.BlogAuthorSelect;

/**
 * Explicit scalar select matching deployed `BlogPost` columns so editor and
 * workflow queries do not fail with `P2022` when optional future schema columns
 * (such as `focusKeyword`) have not been altered into a target database yet.
 */
export const BLOG_POST_BASE_SELECT = {
  id: true,
  wpPostId: true,
  wpParentId: true,
  wpGuid: true,
  wpOriginalSlug: true,
  slug: true,
  postType: true,
  title: true,
  excerpt: true,
  contentHtml: true,
  contentFormat: true,
  hasShortcodes: true,
  detectedShortcodes: true,
  detectedBlocks: true,
  wpStatusRaw: true,
  status: true,
  authorId: true,
  featuredMediaId: true,
  publishedAt: true,
  wpModifiedAt: true,
  scheduledFor: true,
  commentStatus: true,
  pingStatus: true,
  menuOrder: true,
  seoTitle: true,
  seoDescription: true,
  canonicalUrl: true,
  noIndex: true,
  noFollow: true,
  ogTitle: true,
  ogDescription: true,
  ogImageUrl: true,
  ogType: true,
  twitterTitle: true,
  twitterDescription: true,
  twitterImageUrl: true,
  twitterCard: true,
  structuredData: true,
  seoPluginSource: true,
  legacySource: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BlogPostSelect;

/**
 * Pure server-side RBAC check for blog creation and editing transitions.
 * Throws `Error("Forbidden")` or a descriptive domain error on unauthorized actions.
 */
export function assertBlogMutationPermissions(params: {
  role: AdminRole;
  currentStatus: BlogPostStatus | null;
  nextStatus: BlogPostStatus;
}): void {
  const { role, currentStatus, nextStatus } = params;

  if (!hasPermission(role, "manageContent")) {
    throw new Error("Forbidden: missing content management permission.");
  }

  if (currentStatus) {
    const allowedTargets = BLOG_ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [];
    if (!allowedTargets.includes(nextStatus)) {
      throw new Error(
        `Status transition from ${currentStatus} to ${nextStatus} is not permitted.`
      );
    }
  }

  const requiresPublish =
    nextStatus === BlogPostStatus.PUBLISHED ||
    nextStatus === BlogPostStatus.SCHEDULED ||
    nextStatus === BlogPostStatus.PRIVATE ||
    currentStatus === BlogPostStatus.PUBLISHED ||
    currentStatus === BlogPostStatus.SCHEDULED ||
    currentStatus === BlogPostStatus.PRIVATE;

  if (requiresPublish && !hasPermission(role, "publishContent")) {
    throw new Error(
      "Forbidden: publishing, scheduling, unpublishing, or modifying published posts requires ADMIN or SUPER_ADMIN permissions."
    );
  }

  const requiresDelete =
    nextStatus === BlogPostStatus.ARCHIVED ||
    nextStatus === BlogPostStatus.TRASHED ||
    currentStatus === BlogPostStatus.ARCHIVED ||
    currentStatus === BlogPostStatus.TRASHED;

  if (requiresDelete && !hasPermission(role, "deleteContent")) {
    throw new Error(
      "Forbidden: archiving, trashing, or restoring archived/trashed posts requires ADMIN or SUPER_ADMIN permissions."
    );
  }
}

/**
 * Resolves `contentHtml` and `contentFormat` for saving while protecting untouched
 * migrated WordPress HTML from accidental reformatting.
 */
export function resolveBlogContentForSave(params: {
  existing: { contentHtml: string; contentFormat: string } | null;
  submittedHtml: string;
  contentDirty: boolean;
}): { contentHtml: string; contentFormat: string } {
  if (params.existing && !params.contentDirty) {
    return {
      contentHtml: params.existing.contentHtml,
      contentFormat: params.existing.contentFormat,
    };
  }

  const sanitized = sanitizeBlogHtmlForStorage(params.submittedHtml);
  if (!sanitized.trim()) {
    throw new Error(
      "Blog content cannot be empty after HTML sanitization."
    );
  }

  return {
    contentHtml: sanitized,
    contentFormat: "tiptap-html",
  };
}

/**
 * Calculates deterministic `publishedAt` and `scheduledFor` timestamps for save/status actions.
 */
export function computeBlogPublishDates(params: {
  nextStatus: BlogPostStatus;
  existingPublishedAt: Date | null;
  existingScheduledFor: Date | null;
  publishedAtInput?: string | null;
  scheduledForInput?: string | null;
  now?: Date;
}): { publishedAt: Date | null; scheduledFor: Date | null } {
  const now = params.now ?? new Date();
  const parsedPub = params.publishedAtInput
    ? new Date(params.publishedAtInput)
    : null;
  const parsedSched = params.scheduledForInput
    ? new Date(params.scheduledForInput)
    : null;

  if (params.nextStatus === BlogPostStatus.PUBLISHED) {
    const effectivePublished =
      parsedPub && !Number.isNaN(parsedPub.getTime())
        ? parsedPub
        : params.existingPublishedAt ?? now;
    return { publishedAt: effectivePublished, scheduledFor: null };
  }

  if (params.nextStatus === BlogPostStatus.SCHEDULED) {
    const effectiveScheduled =
      parsedSched && !Number.isNaN(parsedSched.getTime())
        ? parsedSched
        : params.existingScheduledFor;
    if (!effectiveScheduled) {
      throw new Error(
        "A valid scheduled publication date/time is required when status is SCHEDULED."
      );
    }
    return { publishedAt: null, scheduledFor: effectiveScheduled };
  }

  return {
    publishedAt: params.existingPublishedAt,
    scheduledFor: null,
  };
}

/**
 * Builds the `BlogPostRevision` create input capturing the pre-edit state of an existing post.
 */
export function buildPreEditRevisionData(params: {
  postId: string;
  nextRevisionNumber: number;
  existing: {
    title: string;
    slug: string;
    excerpt: string | null;
    contentHtml: string;
    contentFormat: string;
    status: BlogPostStatus;
    commentStatus?: string | null;
    authorId: string | null;
    featuredMediaId: string | null;
    publishedAt: Date | null;
    scheduledFor: Date | null;
    seoTitle: string | null;
    seoDescription: string | null;
    canonicalUrl: string | null;
    noIndex: boolean;
    noFollow: boolean;
    ogTitle: string | null;
    ogDescription: string | null;
    ogImageUrl: string | null;
    twitterTitle: string | null;
    twitterDescription: string | null;
    twitterImageUrl: string | null;
    twitterCard: string | null;
    structuredData: unknown;
    categoryIds?: string[];
    tagIds?: string[];
  };
  actorId: string;
  note: string;
}): Prisma.BlogPostRevisionUncheckedCreateInput {
  const { existing } = params;
  return {
    postId: params.postId,
    revisionNumber: params.nextRevisionNumber,
    isAutosave: false,
    title: existing.title,
    slug: existing.slug,
    excerpt: existing.excerpt,
    contentHtml: existing.contentHtml,
    note: params.note,
    authorId: existing.authorId,
    createdByAdminId: params.actorId,
    snapshot: {
      title: existing.title,
      slug: existing.slug,
      excerpt: existing.excerpt,
      contentFormat: existing.contentFormat,
      status: existing.status,
      commentStatus: existing.commentStatus ?? null,
      authorId: existing.authorId,
      featuredMediaId: existing.featuredMediaId,
      publishedAt: existing.publishedAt?.toISOString() ?? null,
      scheduledFor: existing.scheduledFor?.toISOString() ?? null,
      seoTitle: existing.seoTitle,
      seoDescription: existing.seoDescription,
      canonicalUrl: existing.canonicalUrl,
      noIndex: existing.noIndex,
      noFollow: existing.noFollow,
      ogTitle: existing.ogTitle,
      ogDescription: existing.ogDescription,
      ogImageUrl: existing.ogImageUrl,
      twitterTitle: existing.twitterTitle,
      twitterDescription: existing.twitterDescription,
      twitterImageUrl: existing.twitterImageUrl,
      twitterCard: existing.twitterCard,
      structuredData: existing.structuredData ?? null,
      categoryIds: existing.categoryIds ?? [],
      tagIds: existing.tagIds ?? [],
    } as Prisma.InputJsonValue,
  };
}

/**
 * Determines which `AuditAction` best describes a status/content mutation.
 */
export function resolveBlogAuditAction(
  prevStatus: BlogPostStatus | null,
  nextStatus: BlogPostStatus
): AuditAction {
  if (!prevStatus) {
    return nextStatus === BlogPostStatus.PUBLISHED
      ? AuditAction.PUBLISH
      : AuditAction.CREATE;
  }
  if (
    prevStatus !== BlogPostStatus.PUBLISHED &&
    nextStatus === BlogPostStatus.PUBLISHED
  ) {
    return AuditAction.PUBLISH;
  }
  if (
    prevStatus === BlogPostStatus.PUBLISHED &&
    nextStatus !== BlogPostStatus.PUBLISHED
  ) {
    return AuditAction.UNPUBLISH;
  }
  if (
    nextStatus === BlogPostStatus.TRASHED ||
    nextStatus === BlogPostStatus.ARCHIVED
  ) {
    return AuditAction.DELETE;
  }
  return AuditAction.UPDATE;
}

function parseJsonStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim());
}

/**
 * Loads available authors, categories, and tags for the Blog Post editor dropdowns.
 */
export async function getAdminBlogEditorBootstrap(): Promise<{
  schemaReady: boolean;
  authors: AdminBlogAuthorOption[];
  categories: AdminBlogTermOption[];
  tags: AdminBlogTermOption[];
}> {
  try {
    const [authors, termTaxonomies] = await Promise.all([
      prisma.blogAuthor.findMany({
        select: ADMIN_EDIT_AUTHOR_SELECT,
        orderBy: [{ isLegacyOnly: "asc" }, { displayName: "asc" }],
      }),
      prisma.blogTermTaxonomy.findMany({
        where: { taxonomyType: { in: ["category", "post_tag"] } },
        select: {
          id: true,
          taxonomyType: true,
          parentId: true,
          term: { select: { name: true, slug: true } },
          _count: {
            select: {
              posts: { where: { post: { postType: "post" } } },
            },
          },
        },
        orderBy: [{ count: "desc" }, { term: { name: "asc" } }],
      }),
    ]);

    const categories: AdminBlogTermOption[] = [];
    const tags: AdminBlogTermOption[] = [];

    for (const row of termTaxonomies) {
      if (!row.term) continue;
      const option: AdminBlogTermOption = {
        id: row.id,
        name: decodeBlogHtmlEntities(row.term.name),
        slug: row.term.slug,
        parentId: row.parentId,
        postCount: row._count.posts,
      };
      if (row.taxonomyType === "category") categories.push(option);
      else if (row.taxonomyType === "post_tag") tags.push(option);
    }

    return {
      schemaReady: true,
      authors: authors.map((a) => ({
        ...a,
        displayName: decodeBlogHtmlEntities(a.displayName),
      })),
      categories,
      tags,
    };
  } catch (error) {
    if (isMissingBlogSchemaError(error)) {
      return { schemaReady: false, authors: [], categories: [], tags: [] };
    }
    serverLogger.error("Failed to load blog editor bootstrap options", error, {
      module: "adminBlogEditor",
      action: "getBootstrap",
    });
    throw error;
  }
}

/**
 * Loads a `BlogPost` with taxonomy assignments, media details, metadata counts, and revisions
 * for `/admin/blogs/[id]/edit`. Never exposes `author.email` or `BlogComment` PII.
 */
export async function getAdminBlogPostForEdit(id: string): Promise<{
  schemaReady: boolean;
  post: AdminBlogEditorPostData | null;
}> {
  try {
    const row = await prisma.blogPost.findUnique({
      where: { id },
      select: {
        ...BLOG_POST_BASE_SELECT,
        featuredMedia: {
          select: {
            id: true,
            fileName: true,
            publicPath: true,
            storageKey: true,
            copyStatus: true,
            altText: true,
            caption: true,
            width: true,
            height: true,
            derivatives: true,
          },
        },
        taxonomies: {
          orderBy: [{ isPrimary: "desc" }, { termOrder: "asc" }],
          select: {
            termTaxonomyId: true,
            isPrimary: true,
            termTaxonomy: { select: { taxonomyType: true } },
          },
        },
        revisions: {
          orderBy: [{ revisionNumber: "desc" }, { createdAt: "desc" }],
          take: 25,
          select: {
            id: true,
            revisionNumber: true,
            isAutosave: true,
            wpRevisionId: true,
            title: true,
            slug: true,
            excerpt: true,
            note: true,
            createdAt: true,
            wpModifiedAt: true,
            author: { select: { displayName: true } },
            createdByAdmin: { select: { name: true } },
          },
        },
        _count: { select: { meta: true } },
      },
    });

    if (!row || row.postType !== "post") {
      return { schemaReady: true, post: null };
    }

    const categoryIds: string[] = [];
    let primaryCategoryId: string | null = null;
    const tagIds: string[] = [];

    for (const rel of row.taxonomies) {
      if (rel.termTaxonomy.taxonomyType === "category") {
        categoryIds.push(rel.termTaxonomyId);
        if (rel.isPrimary && !primaryCategoryId) {
          primaryCategoryId = rel.termTaxonomyId;
        }
      } else if (rel.termTaxonomy.taxonomyType === "post_tag") {
        tagIds.push(rel.termTaxonomyId);
      }
    }
    if (!primaryCategoryId && categoryIds.length > 0) {
      primaryCategoryId = categoryIds[0];
    }

    let featuredMedia: AdminBlogEditorPostData["featuredMedia"] = null;
    if (row.featuredMedia) {
      const selected: SelectedBlogMediaImage | null = selectBlogMediaImage(
        row.featuredMedia,
        { role: "hero", fallbackAlt: decodeBlogHtmlEntities(row.title) }
      );
      featuredMedia = {
        id: row.featuredMedia.id,
        fileName: row.featuredMedia.fileName,
        publicUrl: selected?.src ?? row.featuredMedia.publicPath ?? "",
        altText: row.featuredMedia.altText
          ? decodeBlogHtmlEntities(row.featuredMedia.altText)
          : "",
        caption: row.featuredMedia.caption
          ? decodeBlogHtmlEntities(row.featuredMedia.caption)
          : "",
        width: row.featuredMedia.width,
        height: row.featuredMedia.height,
        copyStatus: row.featuredMedia.copyStatus,
      };
    }

    return {
      schemaReady: true,
      post: {
        id: row.id,
        wpPostId: row.wpPostId,
        wpOriginalSlug: row.wpOriginalSlug,
        title: decodeBlogHtmlEntities(row.title),
        slug: row.slug,
        excerpt: row.excerpt ? decodeBlogHtmlEntities(row.excerpt) : "",
        contentHtml: row.contentHtml,
        contentFormat: row.contentFormat,
        hasShortcodes: row.hasShortcodes,
        detectedShortcodes: parseJsonStringArray(row.detectedShortcodes),
        detectedBlocks: parseJsonStringArray(row.detectedBlocks),
        status: row.status,
        commentStatus: row.commentStatus ?? null,
        authorId: row.authorId,
        featuredMediaId: row.featuredMediaId,
        featuredMedia,
        publishedAt: row.publishedAt,
        scheduledFor: row.scheduledFor,
        wpModifiedAt: row.wpModifiedAt,
        updatedAt: row.updatedAt,
        createdAt: row.createdAt,
        categoryIds,
        primaryCategoryId,
        tagIds,
        seoTitle: row.seoTitle ? decodeBlogHtmlEntities(row.seoTitle) : "",
        seoDescription: row.seoDescription
          ? decodeBlogHtmlEntities(row.seoDescription)
          : "",
        canonicalUrl: row.canonicalUrl ?? "",
        noIndex: row.noIndex,
        noFollow: row.noFollow,
        ogTitle: row.ogTitle ? decodeBlogHtmlEntities(row.ogTitle) : "",
        ogDescription: row.ogDescription
          ? decodeBlogHtmlEntities(row.ogDescription)
          : "",
        ogImageUrl: row.ogImageUrl ?? "",
        twitterTitle: row.twitterTitle
          ? decodeBlogHtmlEntities(row.twitterTitle)
          : "",
        twitterDescription: row.twitterDescription
          ? decodeBlogHtmlEntities(row.twitterDescription)
          : "",
        twitterImageUrl: row.twitterImageUrl ?? "",
        twitterCard:
          row.twitterCard === "summary" ? "summary" : "summary_large_image",
        faqs: extractValidBlogFaqs(row.structuredData),
        structuredData: row.structuredData,
        seoPluginSource: row.seoPluginSource,
        postMetaCount: row._count.meta,
        revisions: row.revisions.map((rev) => ({
          id: rev.id,
          revisionNumber: rev.revisionNumber,
          isAutosave: rev.isAutosave,
          wpRevisionId: rev.wpRevisionId,
          title: decodeBlogHtmlEntities(rev.title),
          slug: rev.slug,
          excerpt: rev.excerpt ? decodeBlogHtmlEntities(rev.excerpt) : null,
          note: rev.note,
          authorName:
            rev.createdByAdmin?.name ??
            (rev.author?.displayName
              ? decodeBlogHtmlEntities(rev.author.displayName)
              : null),
          createdAt: rev.createdAt,
          wpModifiedAt: rev.wpModifiedAt,
        })),
      },
    };
  } catch (error) {
    if (isMissingBlogSchemaError(error)) {
      return { schemaReady: false, post: null };
    }
    serverLogger.error("Failed to fetch blog post for editing", error, {
      module: "adminBlogEditor",
      action: "getPostForEdit",
      id,
    });
    throw error;
  }
}

/**
 * Loads any post (including DRAFT, PENDING_REVIEW, SCHEDULED, PRIVATE, ARCHIVED)
 * for authenticated admin preview at `/admin/blogs/[id]/preview`.
 */
export async function getAdminBlogPostForPreview(
  id: string
): Promise<AdminBlogPreviewData> {
  try {
    const row = await prisma.blogPost.findUnique({
      where: { id },
      select: {
        id: true,
        wpPostId: true,
        postType: true,
        slug: true,
        title: true,
        excerpt: true,
        contentHtml: true,
        contentFormat: true,
        hasShortcodes: true,
        status: true,
        publishedAt: true,
        scheduledFor: true,
        wpModifiedAt: true,
        updatedAt: true,
        seoTitle: true,
        seoDescription: true,
        canonicalUrl: true,
        noIndex: true,
        noFollow: true,
        ogTitle: true,
        ogDescription: true,
        ogImageUrl: true,
        ogType: true,
        twitterTitle: true,
        twitterDescription: true,
        twitterImageUrl: true,
        twitterCard: true,
        structuredData: true,
        author: {
          select: {
            displayName: true,
            slug: true,
            bio: true,
            avatarUrl: true,
          },
        },
        featuredMedia: {
          select: {
            id: true,
            fileName: true,
            publicPath: true,
            storageKey: true,
            copyStatus: true,
            altText: true,
            caption: true,
            width: true,
            height: true,
            derivatives: true,
          },
        },
        taxonomies: {
          orderBy: [{ isPrimary: "desc" }, { termOrder: "asc" }],
          select: {
            isPrimary: true,
            termTaxonomy: {
              select: {
                id: true,
                taxonomyType: true,
                term: { select: { name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!row || row.postType !== "post") {
      return { schemaReady: true, post: null };
    }

    const categories: PublicBlogTermBadge[] = [];
    const tags: PublicBlogTermBadge[] = [];
    const categoryTermTaxonomyIds: string[] = [];

    for (const rel of row.taxonomies) {
      const tt = rel.termTaxonomy;
      if (!tt?.term) continue;
      const badge: PublicBlogTermBadge = {
        name: decodeBlogHtmlEntities(tt.term.name),
        slug: tt.term.slug,
        isPrimary: rel.isPrimary,
      };
      if (tt.taxonomyType === "category") {
        categories.push(badge);
        categoryTermTaxonomyIds.push(tt.id);
      } else if (tt.taxonomyType === "post_tag") {
        tags.push(badge);
      }
    }

    const now = new Date();
    const isPubliclyVisible =
      row.status === BlogPostStatus.PUBLISHED &&
      Boolean(row.publishedAt && row.publishedAt.getTime() <= now.getTime()) &&
      isValidBlogSlug(row.slug);

    return {
      schemaReady: true,
      post: {
        id: row.id,
        wpPostId: row.wpPostId,
        slug: row.slug,
        title: decodeBlogHtmlEntities(row.title),
        excerpt: row.excerpt ? decodeBlogHtmlEntities(row.excerpt) : null,
        contentHtml: row.contentHtml,
        contentFormat: row.contentFormat,
        hasShortcodes: row.hasShortcodes,
        status: row.status,
        scheduledFor: row.scheduledFor,
        publishedAt: row.publishedAt,
        wpModifiedAt: row.wpModifiedAt,
        updatedAt: row.updatedAt,
        isPubliclyVisible,
        seoTitle: row.seoTitle ? decodeBlogHtmlEntities(row.seoTitle) : null,
        seoDescription: row.seoDescription
          ? decodeBlogHtmlEntities(row.seoDescription)
          : null,
        canonicalUrl: row.canonicalUrl,
        noIndex: row.noIndex,
        noFollow: row.noFollow,
        ogTitle: row.ogTitle ? decodeBlogHtmlEntities(row.ogTitle) : null,
        ogDescription: row.ogDescription
          ? decodeBlogHtmlEntities(row.ogDescription)
          : null,
        ogImageUrl: row.ogImageUrl,
        ogType: row.ogType,
        twitterTitle: row.twitterTitle
          ? decodeBlogHtmlEntities(row.twitterTitle)
          : null,
        twitterDescription: row.twitterDescription
          ? decodeBlogHtmlEntities(row.twitterDescription)
          : null,
        twitterImageUrl: row.twitterImageUrl,
        twitterCard: row.twitterCard,
        structuredData: row.structuredData,
        author: row.author
          ? {
              displayName: decodeBlogHtmlEntities(row.author.displayName),
              slug: row.author.slug,
              bio: row.author.bio ? decodeBlogHtmlEntities(row.author.bio) : null,
              avatarUrl: row.author.avatarUrl,
            }
          : null,
        featuredMedia: row.featuredMedia,
        categories,
        tags,
        primaryCategory: categories[0] ?? null,
        categoryTermTaxonomyIds,
      },
    };
  } catch (error) {
    if (isMissingBlogSchemaError(error)) {
      return { schemaReady: false, post: null };
    }
    serverLogger.error("Failed to fetch blog post for preview", error, {
      module: "adminBlogEditor",
      action: "getPostForPreview",
      id,
    });
    throw error;
  }
}

/**
 * Recalculates cached `BlogTermTaxonomy.count` for affected categories and tags
 * inside the mutation transaction.
 */
export async function recalculateBlogTermCounts(
  tx: Prisma.TransactionClient,
  termTaxonomyIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(termTaxonomyIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  for (const termTaxonomyId of uniqueIds) {
    const publishedCount = await tx.blogPostTaxonomy.count({
      where: {
        termTaxonomyId,
        post: {
          postType: "post",
          status: BlogPostStatus.PUBLISHED,
        },
      },
    });
    await tx.blogTermTaxonomy.update({
      where: { id: termTaxonomyId },
      data: { count: publishedCount },
    });
  }
}
