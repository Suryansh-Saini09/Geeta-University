import { BlogPostStatus, type Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS, DEFAULT_CACHE_TTL } from "@/server/cache/tags";
import { prisma } from "@/server/db/client";
import { serverLogger } from "@/lib/security/logger";
import {
  BLOG_DEFAULT_POSTS_PER_PAGE,
  BLOG_MAX_PAGE_NUMBER,
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
  isValidBlogSlug,
  normalizePostsPerPage,
  stripHtmlToPlainText,
} from "@/lib/blog/blogContent";
import type { BlogMediaLike } from "@/lib/blog/blogMedia";

export interface PublicBlogTermBadge {
  name: string;
  slug: string;
  isPrimary: boolean;
}

export interface PublicBlogPostListItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  contentHtml: string;
  publishedAt: Date | null;
  author: {
    displayName: string;
    slug: string;
  } | null;
  featuredMedia: BlogMediaLike | null;
  categories: PublicBlogTermBadge[];
  tags: PublicBlogTermBadge[];
  primaryCategory: PublicBlogTermBadge | null;
}

export interface PublicBlogPostDetail extends PublicBlogPostListItem {
  wpModifiedAt: Date | null;
  updatedAt: Date;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalUrl: string | null;
  noIndex: boolean;
  noFollow: boolean;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  ogType: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImageUrl: string | null;
  twitterCard: string | null;
  structuredData: unknown;
  author: {
    displayName: string;
    slug: string;
    bio: string | null;
    avatarUrl: string | null;
  } | null;
  categoryTermTaxonomyIds: string[];
}

export interface PublicBlogSettingsData {
  blogTitle: string;
  blogDescription: string | null;
  postsPerPage: number;
  seoTitle: string | null;
  seoDescription: string | null;
  ogImageUrl: string | null;
  heroMedia: BlogMediaLike | null;
  featuredPost: PublicBlogPostListItem | null;
  featuredCategory: {
    name: string;
    slug: string;
  } | null;
}

export interface PaginatedBlogPostsResult {
  posts: PublicBlogPostListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  outOfRange: boolean;
}

const BLOG_MEDIA_PUBLIC_SELECT = {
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
} satisfies Prisma.BlogMediaSelect;

const BLOG_POST_LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  contentHtml: true,
  publishedAt: true,
  author: {
    select: {
      displayName: true,
      slug: true,
    },
  },
  featuredMedia: {
    select: BLOG_MEDIA_PUBLIC_SELECT,
  },
  taxonomies: {
    orderBy: [{ isPrimary: "desc" }, { termOrder: "asc" }],
    select: {
      isPrimary: true,
      termTaxonomy: {
        select: {
          id: true,
          taxonomyType: true,
          term: {
            select: {
              name: true,
              slug: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.BlogPostSelect;

const BLOG_POST_DETAIL_SELECT = {
  ...BLOG_POST_LIST_SELECT,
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
} satisfies Prisma.BlogPostSelect;

type RawBlogPostListRow = Prisma.BlogPostGetPayload<{ select: typeof BLOG_POST_LIST_SELECT }>;
type RawBlogPostDetailRow = Prisma.BlogPostGetPayload<{ select: typeof BLOG_POST_DETAIL_SELECT }>;

/**
 * Reusable strict public visibility filter applied to every public blog query.
 */
export function buildPublicBlogPostWhere(now = new Date()): Prisma.BlogPostWhereInput {
  return {
    postType: "post",
    status: BlogPostStatus.PUBLISHED,
    publishedAt: { not: null, lte: now },
    slug: { not: "" },
  };
}

/**
 * Pure runtime visibility check used for nested relations (e.g. `BlogSettings.featuredPost`).
 */
export function isPublicBlogPostRecord(
  post:
    | {
        postType: string;
        status: BlogPostStatus;
        publishedAt: Date | null;
        slug: string;
      }
    | null
    | undefined,
  now = new Date()
): boolean {
  if (!post) return false;
  if (post.postType !== "post") return false;
  if (post.status !== BlogPostStatus.PUBLISHED) return false;
  if (!post.publishedAt || post.publishedAt.getTime() > now.getTime()) return false;
  return isValidBlogSlug(post.slug);
}

function mapRawPostToListItem(row: RawBlogPostListRow): PublicBlogPostListItem {
  const categories: PublicBlogTermBadge[] = [];
  const tags: PublicBlogTermBadge[] = [];

  for (const link of row.taxonomies) {
    const tt = link.termTaxonomy;
    if (!tt?.term) continue;
    const badge: PublicBlogTermBadge = {
      name: decodeBlogHtmlEntities(tt.term.name),
      slug: tt.term.slug,
      isPrimary: link.isPrimary,
    };
    if (tt.taxonomyType === "category") {
      categories.push(badge);
    } else if (tt.taxonomyType === "post_tag") {
      tags.push(badge);
    }
  }

  const primaryCategory =
    categories.find((c) => c.isPrimary) ?? categories[0] ?? null;

  return {
    id: row.id,
    slug: row.slug,
    title: decodeBlogHtmlEntities(row.title),
    excerpt: row.excerpt ? stripHtmlToPlainText(row.excerpt) || null : null,
    contentHtml: row.contentHtml,
    publishedAt: row.publishedAt,
    author: row.author
      ? {
          displayName: decodeBlogHtmlEntities(row.author.displayName),
          slug: row.author.slug,
        }
      : null,
    featuredMedia: row.featuredMedia,
    categories,
    tags,
    primaryCategory,
  };
}

function mapRawPostToDetail(row: RawBlogPostDetailRow): PublicBlogPostDetail {
  const base = mapRawPostToListItem(row);
  const categoryTermTaxonomyIds = row.taxonomies
    .filter((t) => t.termTaxonomy?.taxonomyType === "category")
    .map((t) => t.termTaxonomy.id);

  return {
    ...base,
    wpModifiedAt: row.wpModifiedAt,
    updatedAt: row.updatedAt,
    seoTitle: decodeOptionalBlogText(row.seoTitle),
    seoDescription: decodeOptionalBlogText(row.seoDescription),
    canonicalUrl: row.canonicalUrl,
    noIndex: row.noIndex,
    noFollow: row.noFollow,
    ogTitle: decodeOptionalBlogText(row.ogTitle),
    ogDescription: decodeOptionalBlogText(row.ogDescription),
    ogImageUrl: row.ogImageUrl,
    ogType: row.ogType,
    twitterTitle: decodeOptionalBlogText(row.twitterTitle),
    twitterDescription: decodeOptionalBlogText(row.twitterDescription),
    twitterImageUrl: row.twitterImageUrl,
    twitterCard: row.twitterCard,
    structuredData: row.structuredData,
    author: row.author
      ? {
          displayName: decodeBlogHtmlEntities(row.author.displayName),
          slug: row.author.slug,
          bio: decodeOptionalBlogText(row.author.bio),
          avatarUrl: row.author.avatarUrl,
        }
      : null,
    categoryTermTaxonomyIds,
  };
}

const getCachedBlogSettings = unstable_cache(
  async (): Promise<PublicBlogSettingsData> => {
    try {
      const settings = await prisma.blogSettings.findUnique({
        where: { id: "default" },
        select: {
          blogTitle: true,
          blogDescription: true,
          postsPerPage: true,
          seoTitle: true,
          seoDescription: true,
          ogImageUrl: true,
          heroMedia: {
            select: BLOG_MEDIA_PUBLIC_SELECT,
          },
          featuredPost: {
            select: {
              ...BLOG_POST_LIST_SELECT,
              postType: true,
              status: true,
            },
          },
          featuredCategory: {
            select: {
              taxonomyType: true,
              term: {
                select: {
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
      });

      if (!settings) {
        return {
          blogTitle: "Geeta University Blog",
          blogDescription: null,
          postsPerPage: BLOG_DEFAULT_POSTS_PER_PAGE,
          seoTitle: null,
          seoDescription: null,
          ogImageUrl: null,
          heroMedia: null,
          featuredPost: null,
          featuredCategory: null,
        };
      }

      const eligibleFeatured = isPublicBlogPostRecord(settings.featuredPost)
        ? mapRawPostToListItem(settings.featuredPost!)
        : null;

      return {
        blogTitle: decodeOptionalBlogText(settings.blogTitle) || "Geeta University Blog",
        blogDescription: decodeOptionalBlogText(settings.blogDescription),
        postsPerPage: normalizePostsPerPage(settings.postsPerPage),
        seoTitle: decodeOptionalBlogText(settings.seoTitle),
        seoDescription: decodeOptionalBlogText(settings.seoDescription),
        ogImageUrl: settings.ogImageUrl,
        heroMedia: settings.heroMedia,
        featuredPost: eligibleFeatured,
        featuredCategory:
          settings.featuredCategory?.taxonomyType === "category" &&
          settings.featuredCategory.term
            ? {
                name: decodeBlogHtmlEntities(settings.featuredCategory.term.name),
                slug: settings.featuredCategory.term.slug,
              }
            : null,
      };
    } catch (error) {
      serverLogger.error("Failed to fetch BlogSettings", error, {
        module: "blogService",
        action: "getBlogSettings",
      });
      throw error;
    }
  },
  ["blog-settings-default"],
  { revalidate: DEFAULT_CACHE_TTL, tags: [CACHE_TAGS.blogSettings] }
);

export async function getBlogSettings(): Promise<PublicBlogSettingsData> {
  return getCachedBlogSettings();
}

export async function getPublishedBlogPosts(params: {
  page: number;
  pageSize?: number;
  categorySlug?: string;
  tagSlug?: string;
}): Promise<PaginatedBlogPostsResult> {
  const safePageSize = normalizePostsPerPage(params.pageSize);
  const safePage =
    Number.isSafeInteger(params.page) && params.page >= 1 && params.page <= BLOG_MAX_PAGE_NUMBER
      ? params.page
      : 1;

  const now = new Date();
  const baseWhere = buildPublicBlogPostWhere(now);
  const where: Prisma.BlogPostWhereInput = { ...baseWhere };

  if (params.categorySlug) {
    where.taxonomies = {
      some: {
        termTaxonomy: {
          taxonomyType: "category",
          term: { slug: params.categorySlug },
        },
      },
    };
  } else if (params.tagSlug) {
    where.taxonomies = {
      some: {
        termTaxonomy: {
          taxonomyType: "post_tag",
          term: { slug: params.tagSlug },
        },
      },
    };
  }

  try {
    const [totalCount, rows] = await Promise.all([
      prisma.blogPost.count({ where }),
      prisma.blogPost.findMany({
        where,
        select: BLOG_POST_LIST_SELECT,
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
        skip: (safePage - 1) * safePageSize,
        take: safePageSize,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
    const outOfRange =
      (totalCount === 0 && safePage > 1) || (totalCount > 0 && safePage > totalPages);

    return {
      posts: rows.filter((r) => isValidBlogSlug(r.slug)).map(mapRawPostToListItem),
      totalCount,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
      outOfRange,
    };
  } catch (error) {
    serverLogger.error("Failed to fetch published blog posts", error, {
      module: "blogService",
      action: "getPublishedBlogPosts",
    });
    throw error;
  }
}

export async function getPublishedBlogPostBySlug(
  slug: string
): Promise<PublicBlogPostDetail | null> {
  if (!isValidBlogSlug(slug)) {
    return null;
  }

  try {
    const row = await prisma.blogPost.findFirst({
      where: {
        ...buildPublicBlogPostWhere(new Date()),
        slug: slug.trim(),
      },
      select: BLOG_POST_DETAIL_SELECT,
    });

    if (!row || !isValidBlogSlug(row.slug)) {
      return null;
    }

    return mapRawPostToDetail(row);
  } catch (error) {
    serverLogger.error("Failed to fetch blog post detail", error, {
      module: "blogService",
      action: "getPublishedBlogPostBySlug",
    });
    throw error;
  }
}

export async function getPublishedRelatedBlogPosts(params: {
  excludePostId: string;
  categoryTermTaxonomyIds: string[];
  limit?: number;
}): Promise<PublicBlogPostListItem[]> {
  if (!params.categoryTermTaxonomyIds.length) {
    return [];
  }

  try {
    const rows = await prisma.blogPost.findMany({
      where: {
        ...buildPublicBlogPostWhere(new Date()),
        id: { not: params.excludePostId },
        taxonomies: {
          some: {
            termTaxonomyId: { in: params.categoryTermTaxonomyIds },
          },
        },
      },
      select: BLOG_POST_LIST_SELECT,
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: params.limit ?? 3,
    });

    return rows.filter((r) => isValidBlogSlug(r.slug)).map(mapRawPostToListItem);
  } catch (error) {
    serverLogger.error("Failed to fetch related blog posts", error, {
      module: "blogService",
      action: "getPublishedRelatedBlogPosts",
    });
    return [];
  }
}
