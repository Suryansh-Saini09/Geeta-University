import { BlogMediaCopyStatus, BlogPostStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import {
  decodeBlogHtmlEntities,
  isValidBlogSlug,
} from "@/lib/blog/blogContent";
import {
  selectBlogMediaImage,
  type BlogMediaLike,
  type SelectedBlogMediaImage,
} from "@/lib/blog/blogMedia";
import { serverLogger } from "@/lib/security/logger";
import {
  ADMIN_BLOG_CONTENT_FORMAT_OPTIONS,
  ADMIN_BLOG_MAX_PAGE,
  ADMIN_BLOG_PAGE_SIZE,
  ADMIN_BLOG_RECENT_DAYS,
  ADMIN_BLOG_SORT_OPTIONS,
  ADMIN_BLOG_UNASSIGNED_AUTHOR,
  buildAdminBlogsUrl,
  type AdminBlogContentFormatFilter,
  type AdminBlogFilters,
  type AdminBlogSortOption,
} from "@/lib/blog/adminBlogUrls";

export {
  ADMIN_BLOG_CONTENT_FORMAT_OPTIONS,
  ADMIN_BLOG_MAX_PAGE,
  ADMIN_BLOG_PAGE_SIZE,
  ADMIN_BLOG_RECENT_DAYS,
  ADMIN_BLOG_SORT_OPTIONS,
  ADMIN_BLOG_UNASSIGNED_AUTHOR,
  buildAdminBlogsUrl,
  type AdminBlogContentFormatFilter,
  type AdminBlogFilters,
  type AdminBlogSortOption,
};

export interface AdminBlogDashboardStats {
  schemaReady: boolean;
  total: number;
  published: number;
  draft: number;
  pendingReview: number;
  scheduled: number;
  privateCount: number;
  archived: number;
  trashed: number;
  recentlyUpdated: number;
}

export interface AdminBlogTaxonomyOption {
  id: string;
  name: string;
  slug: string;
  postCount: number;
}

export interface AdminBlogAuthorFilterOption {
  id: string;
  displayName: string;
  slug: string;
  postCount: number;
}

export interface AdminBlogTermBadge {
  id: string;
  name: string;
  slug: string;
  isPrimary: boolean;
}

export interface AdminBlogListItem {
  id: string;
  wpPostId: number | null;
  slug: string;
  title: string;
  status: BlogPostStatus;
  hasShortcodes: boolean;
  isPubliclyVisible: boolean;
  publishedAt: Date | null;
  scheduledFor: Date | null;
  updatedAt: Date;
  effectiveUpdatedAt: Date;
  author: {
    id: string;
    displayName: string;
    slug: string;
  } | null;
  thumbnail: SelectedBlogMediaImage | null;
  hasMissingMediaSource: boolean;
  categories: AdminBlogTermBadge[];
  tags: AdminBlogTermBadge[];
  contentFormat?: string;
  hasVerifyMarker?: boolean;
  isMissingFeaturedMedia?: boolean;
  isCmsOnlyPost?: boolean;
}

export interface AdminBlogListResult {
  schemaReady: boolean;
  errorMessage?: string;
  posts: AdminBlogListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const ADMIN_BLOG_LIST_SELECT = {
  id: true,
  wpPostId: true,
  slug: true,
  title: true,
  status: true,
  hasShortcodes: true,
  publishedAt: true,
  scheduledFor: true,
  wpModifiedAt: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      displayName: true,
      slug: true,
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

export type RawAdminBlogPostRow = Prisma.BlogPostGetPayload<{
  select: typeof ADMIN_BLOG_LIST_SELECT;
}>;

const VALID_STATUS_SET = new Set<string>(Object.values(BlogPostStatus));
const VALID_SORT_SET = new Set<string>(ADMIN_BLOG_SORT_OPTIONS);
const VALID_FORMAT_SET = new Set<string>(ADMIN_BLOG_CONTENT_FORMAT_OPTIONS);
const SAFE_TAXONOMY_FILTER_SLUG_REGEX = /^[a-z0-9-]+$/i;
const SAFE_AUTHOR_FILTER_SLUG_REGEX = /^[a-z0-9_-]+$/i;

function firstSearchParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

function isTruthyParam(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "on";
}

/**
 * Parses and normalizes `/admin/blogs` searchParams into safe bounded filters.
 */
export function parseAdminBlogFilters(
  rawParams: Record<string, string | string[] | undefined>
): AdminBlogFilters {
  const rawQuery = firstSearchParam(rawParams.q).trim().slice(0, 120);
  const rawStatus = firstSearchParam(rawParams.status).trim().toUpperCase();
  const rawCategory = firstSearchParam(rawParams.category).trim().slice(0, 120);
  const rawTag = firstSearchParam(rawParams.tag).trim().slice(0, 120);
  const rawRecent = firstSearchParam(rawParams.recent).trim().toLowerCase();
  const rawSort = firstSearchParam(rawParams.sort).trim().toLowerCase();
  const rawPage = firstSearchParam(rawParams.page).trim();
  const rawAuthor = firstSearchParam(rawParams.author).trim().slice(0, 120);
  const rawFormat = firstSearchParam(rawParams.format).trim().toLowerCase();
  const verifyOnly = isTruthyParam(firstSearchParam(rawParams.verify));
  const shortcodesOnly = isTruthyParam(firstSearchParam(rawParams.shortcodes));
  const missingMediaOnly = isTruthyParam(
    firstSearchParam(rawParams.missingMedia)
  );

  const status: BlogPostStatus | "ALL" = VALID_STATUS_SET.has(rawStatus)
    ? (rawStatus as BlogPostStatus)
    : "ALL";

  const category = SAFE_TAXONOMY_FILTER_SLUG_REGEX.test(rawCategory)
    ? rawCategory
    : "";
  const tag = SAFE_TAXONOMY_FILTER_SLUG_REGEX.test(rawTag) ? rawTag : "";
  const recentOnly = rawRecent === "1" || rawRecent === "true";

  const author =
    rawAuthor === ADMIN_BLOG_UNASSIGNED_AUTHOR ||
    SAFE_AUTHOR_FILTER_SLUG_REGEX.test(rawAuthor)
      ? rawAuthor
      : "";

  const contentFormat = VALID_FORMAT_SET.has(rawFormat)
    ? (rawFormat as AdminBlogContentFormatFilter)
    : undefined;

  const sort: AdminBlogSortOption = VALID_SORT_SET.has(rawSort)
    ? (rawSort as AdminBlogSortOption)
    : "published_desc";

  const parsedPage = Number.parseInt(rawPage, 10);
  const page =
    /^\d+$/.test(rawPage) &&
    Number.isSafeInteger(parsedPage) &&
    parsedPage >= 1 &&
    parsedPage <= ADMIN_BLOG_MAX_PAGE
      ? parsedPage
      : 1;

  return {
    query: rawQuery,
    status,
    category,
    tag,
    recentOnly,
    sort,
    page,
    ...(author ? { author } : {}),
    ...(contentFormat ? { contentFormat } : {}),
    ...(verifyOnly ? { verifyOnly: true } : {}),
    ...(shortcodesOnly ? { shortcodesOnly: true } : {}),
    ...(missingMediaOnly ? { missingMediaOnly: true } : {}),
  };
}

/**
 * Builds the Prisma `where` clause for admin blog queries.
 */
export function buildAdminBlogWhere(
  filters: AdminBlogFilters,
  now = new Date()
): Prisma.BlogPostWhereInput {
  const andConditions: Prisma.BlogPostWhereInput[] = [{ postType: "post" }];

  if (filters.status !== "ALL") {
    andConditions.push({ status: filters.status });
  }

  if (filters.recentOnly) {
    const cutoff = new Date(
      now.getTime() - ADMIN_BLOG_RECENT_DAYS * 24 * 60 * 60 * 1000
    );
    andConditions.push({
      OR: [
        { wpModifiedAt: { gte: cutoff } },
        { wpModifiedAt: null, updatedAt: { gte: cutoff } },
      ],
    });
  }

  if (filters.category) {
    andConditions.push({
      taxonomies: {
        some: {
          termTaxonomy: {
            taxonomyType: "category",
            term: { slug: filters.category },
          },
        },
      },
    });
  }

  if (filters.tag) {
    andConditions.push({
      taxonomies: {
        some: {
          termTaxonomy: {
            taxonomyType: "post_tag",
            term: { slug: filters.tag },
          },
        },
      },
    });
  }

  if (filters.author) {
    if (filters.author === ADMIN_BLOG_UNASSIGNED_AUTHOR) {
      andConditions.push({ authorId: null });
    } else {
      andConditions.push({
        author: {
          is: { slug: filters.author },
        },
      });
    }
  }

  if (filters.contentFormat) {
    andConditions.push({ contentFormat: filters.contentFormat });
  }

  if (filters.verifyOnly) {
    andConditions.push({ contentHtml: { contains: "[VERIFY]" } });
  }

  if (filters.shortcodesOnly) {
    andConditions.push({ hasShortcodes: true });
  }

  if (filters.missingMediaOnly) {
    andConditions.push({
      OR: [
        { featuredMediaId: null },
        { featuredMedia: { is: { copyStatus: BlogMediaCopyStatus.MISSING_SOURCE } } },
      ],
    });
  }

  if (filters.query) {
    andConditions.push({
      OR: [
        { title: { contains: filters.query } },
        { slug: { contains: filters.query } },
        { excerpt: { contains: filters.query } },
        { author: { is: { displayName: { contains: filters.query } } } },
      ],
    });
  }

  return andConditions.length === 1
    ? andConditions[0]
    : { AND: andConditions };
}

/**
 * Maps an admin sort selection to deterministic Prisma `orderBy` clauses.
 */
export function buildAdminBlogOrderBy(
  sort: AdminBlogSortOption
): Prisma.BlogPostOrderByWithRelationInput[] {
  switch (sort) {
    case "published_asc":
      return [{ publishedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }];
    case "updated_desc":
      return [{ updatedAt: "desc" }, { wpModifiedAt: "desc" }, { id: "desc" }];
    case "updated_asc":
      return [{ updatedAt: "asc" }, { wpModifiedAt: "asc" }, { id: "asc" }];
    case "title_asc":
      return [{ title: "asc" }, { id: "asc" }];
    case "title_desc":
      return [{ title: "desc" }, { id: "desc" }];
    case "published_desc":
    default:
      return [{ publishedAt: "desc" }, { updatedAt: "desc" }, { id: "desc" }];
  }
}

/**
 * Resolves the effective modification timestamp for display:
 * preserves historical `wpModifiedAt` on untouched imported posts and
 * shows CMS `updatedAt` once edited in Next.js or on newly authored posts.
 */
export function resolveEffectiveBlogUpdatedAt(row: {
  createdAt: Date;
  updatedAt: Date;
  wpModifiedAt: Date | null;
}): Date {
  if (!row.wpModifiedAt) return row.updatedAt;
  const editedAfterCreation =
    row.updatedAt.getTime() - row.createdAt.getTime() > 5000;
  return editedAfterCreation ? row.updatedAt : row.wpModifiedAt;
}

/**
 * Maps a raw Prisma BlogPost row to a safe, decoded admin table item.
 * Excludes `MISSING_SOURCE` thumbnails and decodes WP HTML entities in titles/terms.
 */
export function mapAdminBlogPostRow(
  row: RawAdminBlogPostRow,
  now = new Date()
): AdminBlogListItem {
  const decodedTitle = decodeBlogHtmlEntities(row.title) || "(Untitled)";

  const categories: AdminBlogTermBadge[] = [];
  const tags: AdminBlogTermBadge[] = [];

  for (const rel of row.taxonomies) {
    const tt = rel.termTaxonomy;
    if (!tt?.term) continue;
    const item: AdminBlogTermBadge = {
      id: tt.id,
      name: decodeBlogHtmlEntities(tt.term.name),
      slug: tt.term.slug,
      isPrimary: rel.isPrimary,
    };
    if (tt.taxonomyType === "category") {
      categories.push(item);
    } else if (tt.taxonomyType === "post_tag") {
      tags.push(item);
    }
  }

  const featuredMedia = row.featuredMedia as BlogMediaLike | null;
  const thumbnail = selectBlogMediaImage(featuredMedia, {
    role: "card",
    fallbackAlt: decodedTitle,
    cardMinWidth: 300,
  });

  const isPubliclyVisible =
    row.status === BlogPostStatus.PUBLISHED &&
    Boolean(row.publishedAt && row.publishedAt.getTime() <= now.getTime()) &&
    isValidBlogSlug(row.slug);

  return {
    id: row.id,
    wpPostId: row.wpPostId,
    slug: row.slug,
    title: decodedTitle,
    status: row.status,
    hasShortcodes: row.hasShortcodes,
    isPubliclyVisible,
    publishedAt: row.publishedAt,
    scheduledFor: row.scheduledFor,
    updatedAt: row.updatedAt,
    effectiveUpdatedAt: resolveEffectiveBlogUpdatedAt(row),
    author: row.author
      ? {
          id: row.author.id,
          displayName: decodeBlogHtmlEntities(row.author.displayName),
          slug: row.author.slug,
        }
      : null,
    thumbnail,
    hasMissingMediaSource: featuredMedia?.copyStatus === "MISSING_SOURCE",
    categories,
    tags,
  };
}

/**
 * Detects missing-table errors (`P2021` or MariaDB/MySQL 1146) when inspecting
 * an environment where the blog migration has not yet been applied.
 */
export function isMissingBlogSchemaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; message?: unknown; meta?: unknown };
  if (err.code === "P2021") return true;
  if (err.code === "P2022") return false;
  const msg = typeof err.message === "string" ? err.message : "";
  return (
    msg.includes("doesn't exist") ||
    msg.includes("ER_NO_SUCH_TABLE") ||
    (msg.includes("does not exist in the current database") &&
      !msg.toLowerCase().includes("column"))
  );
}

const ZERO_DASHBOARD_STATS: AdminBlogDashboardStats = {
  schemaReady: false,
  total: 0,
  published: 0,
  draft: 0,
  pendingReview: 0,
  scheduled: 0,
  privateCount: 0,
  archived: 0,
  trashed: 0,
  recentlyUpdated: 0,
};

/**
 * Queries real database-derived blog counts for `/admin/blogs`.
 * Never invents numbers; if blog tables are not yet deployed, returns `schemaReady: false` with zeros.
 */
export async function getAdminBlogDashboardStats(): Promise<AdminBlogDashboardStats> {
  const now = new Date();
  const recentCutoff = new Date(
    now.getTime() - ADMIN_BLOG_RECENT_DAYS * 24 * 60 * 60 * 1000
  );

  try {
    const [groupedStatuses, recentlyUpdated] = await Promise.all([
      prisma.blogPost.groupBy({
        by: ["status"],
        where: { postType: "post" },
        _count: { _all: true },
      }),
      prisma.blogPost.count({
        where: {
          postType: "post",
          OR: [
            { wpModifiedAt: { gte: recentCutoff } },
            { wpModifiedAt: null, updatedAt: { gte: recentCutoff } },
          ],
        },
      }),
    ]);

    const countsByStatus = new Map<BlogPostStatus, number>();
    let total = 0;
    for (const row of groupedStatuses) {
      countsByStatus.set(row.status, row._count._all);
      total += row._count._all;
    }

    return {
      schemaReady: true,
      total,
      published: countsByStatus.get(BlogPostStatus.PUBLISHED) ?? 0,
      draft: countsByStatus.get(BlogPostStatus.DRAFT) ?? 0,
      pendingReview: countsByStatus.get(BlogPostStatus.PENDING_REVIEW) ?? 0,
      scheduled: countsByStatus.get(BlogPostStatus.SCHEDULED) ?? 0,
      privateCount: countsByStatus.get(BlogPostStatus.PRIVATE) ?? 0,
      archived: countsByStatus.get(BlogPostStatus.ARCHIVED) ?? 0,
      trashed: countsByStatus.get(BlogPostStatus.TRASHED) ?? 0,
      recentlyUpdated,
    };
  } catch (error) {
    if (isMissingBlogSchemaError(error)) {
      return ZERO_DASHBOARD_STATS;
    }
    serverLogger.error("Failed to fetch admin blog dashboard stats", error, {
      module: "adminBlogsService",
      action: "getAdminBlogDashboardStats",
    });
    throw error;
  }
}

/**
 * Fetches category, tag, and author filter options with relational post counts.
 */
export async function getAdminBlogFilterOptions(): Promise<{
  schemaReady: boolean;
  categories: AdminBlogTaxonomyOption[];
  tags: AdminBlogTaxonomyOption[];
  authors: AdminBlogAuthorFilterOption[];
}> {
  try {
    const [rows, authorRows] = await Promise.all([
      prisma.blogTermTaxonomy.findMany({
        where: {
          taxonomyType: { in: ["category", "post_tag"] },
        },
        select: {
          id: true,
          taxonomyType: true,
          term: {
            select: {
              name: true,
              slug: true,
            },
          },
          _count: {
            select: {
              posts: {
                where: {
                  post: { postType: "post" },
                },
              },
            },
          },
        },
        orderBy: [{ count: "desc" }, { term: { name: "asc" } }],
      }),
      prisma.blogAuthor.findMany({
        select: {
          id: true,
          displayName: true,
          slug: true,
          _count: {
            select: {
              posts: {
                where: { postType: "post" },
              },
            },
          },
        },
        orderBy: [{ displayName: "asc" }],
      }),
    ]);

    const categories: AdminBlogTaxonomyOption[] = [];
    const tags: AdminBlogTaxonomyOption[] = [];

    for (const row of rows) {
      if (!row.term) continue;
      const option: AdminBlogTaxonomyOption = {
        id: row.id,
        name: decodeBlogHtmlEntities(row.term.name),
        slug: row.term.slug,
        postCount: row._count.posts,
      };
      if (row.taxonomyType === "category") {
        categories.push(option);
      } else if (row.taxonomyType === "post_tag") {
        tags.push(option);
      }
    }

    const authors: AdminBlogAuthorFilterOption[] = authorRows.map((a) => ({
      id: a.id,
      displayName: decodeBlogHtmlEntities(a.displayName),
      slug: a.slug,
      postCount: a._count.posts,
    }));

    return { schemaReady: true, categories, tags, authors };
  } catch (error) {
    if (isMissingBlogSchemaError(error)) {
      return { schemaReady: false, categories: [], tags: [], authors: [] };
    }
    serverLogger.error("Failed to fetch admin blog filter options", error, {
      module: "adminBlogsService",
      action: "getAdminBlogFilterOptions",
    });
    throw error;
  }
}

/**
 * Queries server-side paginated, filtered, and sorted blog posts for `/admin/blogs`.
 */
export async function getAdminBlogPosts(
  filters: AdminBlogFilters,
  pageSize = ADMIN_BLOG_PAGE_SIZE
): Promise<AdminBlogListResult> {
  const safePageSize =
    Number.isSafeInteger(pageSize) && pageSize >= 1 && pageSize <= 50
      ? pageSize
      : ADMIN_BLOG_PAGE_SIZE;

  const now = new Date();
  const where = buildAdminBlogWhere(filters, now);
  const orderBy = buildAdminBlogOrderBy(filters.sort);

  try {
    const totalCount = await prisma.blogPost.count({ where });
    const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
    const safePage = Math.min(Math.max(1, filters.page), totalPages);

    const rows = await prisma.blogPost.findMany({
      where,
      select: ADMIN_BLOG_LIST_SELECT,
      orderBy,
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    });

    const pagePostIds = rows.map((r) => r.id);
    const [editorialFlags, verifyMatches] =
      pagePostIds.length > 0
        ? await Promise.all([
            prisma.blogPost.findMany({
              where: { id: { in: pagePostIds } },
              select: {
                id: true,
                contentFormat: true,
                featuredMediaId: true,
                wpPostId: true,
                wpParentId: true,
                wpGuid: true,
                wpOriginalSlug: true,
                wpStatusRaw: true,
                wpModifiedAt: true,
                legacySource: true,
                _count: {
                  select: {
                    meta: true,
                    comments: true,
                    featuredInSetup: true,
                  },
                },
              },
            }),
            prisma.blogPost.findMany({
              where: {
                id: { in: pagePostIds },
                contentHtml: { contains: "[VERIFY]" },
              },
              select: { id: true },
            }),
          ])
        : [[], []];

    const flagsById = new Map(editorialFlags.map((f) => [f.id, f]));
    const verifyIdSet = new Set(verifyMatches.map((m) => m.id));

    return {
      schemaReady: true,
      posts: rows.map((row) => {
        const mapped = mapAdminBlogPostRow(row, now);
        const flags = flagsById.get(row.id);
        const isCmsOnlyPost = flags
          ? flags.wpPostId === null &&
            flags.wpParentId === null &&
            !flags.wpGuid &&
            !flags.wpOriginalSlug &&
            !flags.wpStatusRaw &&
            flags.wpModifiedAt === null &&
            flags.legacySource === "nextjs-cms" &&
            flags._count.meta === 0 &&
            flags._count.comments === 0 &&
            flags._count.featuredInSetup === 0
          : false;
        return {
          ...mapped,
          contentFormat: flags?.contentFormat,
          hasVerifyMarker: verifyIdSet.has(row.id),
          isMissingFeaturedMedia:
            !flags?.featuredMediaId || mapped.hasMissingMediaSource,
          isCmsOnlyPost,
        };
      }),
      totalCount,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
    };
  } catch (error) {
    if (isMissingBlogSchemaError(error)) {
      return {
        schemaReady: false,
        posts: [],
        totalCount: 0,
        page: 1,
        pageSize: safePageSize,
        totalPages: 1,
      };
    }
    serverLogger.error("Failed to query admin blog posts", error, {
      module: "adminBlogsService",
      action: "getAdminBlogPosts",
    });
    return {
      schemaReady: true,
      errorMessage: "Unable to load blog posts right now. Please try again.",
      posts: [],
      totalCount: 0,
      page: 1,
      pageSize: safePageSize,
      totalPages: 1,
    };
  }
}
