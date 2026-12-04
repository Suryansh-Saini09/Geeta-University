import { BlogPostStatus, type Prisma, type PrismaClient } from "@prisma/client";
import {
  buildBlogExcerptText,
  decodeBlogHtmlEntities,
  extractValidBlogFaqs,
  formatBlogDate,
} from "@/lib/blog/blogContent";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { cleanSearchText, invalidateSearchCache } from "@/lib/search/searchRepository";
import { resolveCanonicalUrl } from "@/lib/search/urlResolver";
import { stripEzTocShortcodes } from "@/lib/security/blogHtmlSanitizer";
import { serverLogger } from "@/lib/security/logger";

export const BLOG_SEARCH_CATEGORY = "Blog";
export const BLOG_SEARCH_DOC_ID_PREFIX = "blog-";

export type BlogSearchSyncOperation =
  | "create"
  | "update"
  | "publish"
  | "unpublish"
  | "archive"
  | "trash"
  | "restore"
  | "schedule_publish"
  | "taxonomy_update"
  | "reindex"
  | "retry"
  | "manual_sync"
  | "remove";

export interface BlogSearchTaxonomyLink {
  isPrimary?: boolean;
  termOrder?: number;
  termTaxonomy?: {
    taxonomyType?: string;
    term?: {
      name: string;
      slug?: string;
    } | null;
  } | null;
}

export interface BlogPostSearchSource {
  id: string;
  postType: string;
  status: BlogPostStatus;
  slug: string;
  title: string;
  excerpt: string | null;
  contentHtml: string;
  publishedAt: Date | string | null;
  noIndex: boolean;
  canonicalUrl?: string | null;
  seoDescription?: string | null;
  structuredData?: unknown;
  taxonomies?: BlogSearchTaxonomyLink[];
}

export interface BlogSearchDocumentPayload {
  id: string;
  postId: string;
  title: string;
  slug: string;
  href: string;
  category: string;
  subcategory: string | null;
  description: string;
  content: string;
  tags: string[];
  publishedAt: Date;
  createdAt: Date;
}

export type BlogSearchEvaluation =
  | {
      eligible: true;
      document: BlogSearchDocumentPayload;
    }
  | {
      eligible: false;
      reason: string;
      candidateHref: string | null;
    };

export interface BlogSearchSyncResult {
  ok: boolean;
  action: "upserted" | "removed" | "noop" | "failed";
  operation: BlogSearchSyncOperation;
  postId: string;
  href?: string;
  removedHrefs?: string[];
  reason?: string;
  error?: string;
  retryable: boolean;
}

export interface BlogSearchBatchSyncResult {
  ok: boolean;
  dryRun: boolean;
  processed: number;
  indexed: number;
  removed: number;
  skipped: number;
  stalePruned: number;
  failed: number;
  failedPostIds: string[];
  errors: Array<{ postId: string; error: string }>;
}

export const BLOG_POST_SEARCH_SELECT = {
  id: true,
  postType: true,
  status: true,
  slug: true,
  title: true,
  excerpt: true,
  contentHtml: true,
  publishedAt: true,
  noIndex: true,
  canonicalUrl: true,
  seoDescription: true,
  structuredData: true,
  taxonomies: {
    orderBy: [{ isPrimary: "desc" }, { termOrder: "asc" }],
    select: {
      isPrimary: true,
      termOrder: true,
      termTaxonomy: {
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
  },
} satisfies Prisma.BlogPostSelect;

export function getBlogSearchDocumentId(postId: string): string {
  return `${BLOG_SEARCH_DOC_ID_PREFIX}${postId}`;
}

export function resolveBlogPostHrefCandidate(slug: string | null | undefined): string | null {
  if (!slug || typeof slug !== "string") return null;
  const trimmed = slug.trim();
  if (!trimmed) return null;
  const resolved = resolveCanonicalUrl(`/blog/${trimmed}`, {
    category: BLOG_SEARCH_CATEGORY,
  });
  return resolved.valid ? resolved.canonicalUrl : null;
}

/**
 * Extracts safe, human-readable plain text from migrated WordPress or Tiptap HTML.
 * Strips HTML comments, scripts, styles, iframes, embeds, shortcodes, raw tags,
 * embedded URLs/upload paths, and decodes HTML entities cleanly.
 */
export function extractCleanBlogSearchText(rawHtml: string | null | undefined): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";

  const stripped = stripEzTocShortcodes(rawHtml)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, " ")
    .replace(/<embed\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  const decoded = decodeBlogHtmlEntities(stripped)
    .replace(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi, " ")
    .replace(/\/(?:blog\/wp-content\/uploads|uploads)\/[^\s<>"{}|\\^`[\]]+/gi, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleanSearchText(decoded);
}

function parseValidDate(raw: Date | string | null | undefined): Date | null {
  if (!raw) return null;
  const d = raw instanceof Date ? new Date(raw.getTime()) : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Single authoritative evaluator determining search index eligibility and extracting
 * normalized SearchDocument data without mutating source BlogPost records.
 */
export function evaluateBlogPostForSearch(
  post: BlogPostSearchSource,
  options?: { now?: Date }
): BlogSearchEvaluation {
  const now = options?.now ?? new Date();
  const candidateHref = resolveBlogPostHrefCandidate(post.slug);

  if (post.postType !== "post") {
    return {
      eligible: false,
      reason: `Unsupported postType '${post.postType}'`,
      candidateHref,
    };
  }

  if (post.status !== BlogPostStatus.PUBLISHED) {
    return {
      eligible: false,
      reason: `Status '${post.status}' is not publicly published`,
      candidateHref,
    };
  }

  if (post.noIndex === true) {
    return {
      eligible: false,
      reason: "Post is marked noIndex",
      candidateHref,
    };
  }

  const publishedAtDate = parseValidDate(post.publishedAt);
  if (!publishedAtDate || publishedAtDate.getTime() > now.getTime()) {
    return {
      eligible: false,
      reason: publishedAtDate ? "Publication date is in the future" : "Missing valid publishedAt timestamp",
      candidateHref,
    };
  }

  if (!candidateHref) {
    return {
      eligible: false,
      reason: "Post slug does not resolve to a valid canonical /blog/[slug] URL",
      candidateHref: null,
    };
  }

  const cleanTitle = extractCleanBlogSearchText(post.title);
  const cleanExcerpt = extractCleanBlogSearchText(post.excerpt);
  const cleanSeoDesc = extractCleanBlogSearchText(post.seoDescription);
  const cleanBody = extractCleanBlogSearchText(post.contentHtml);

  let faqText = "";
  if (post.structuredData) {
    try {
      const faqs = extractValidBlogFaqs(post.structuredData);
      if (faqs.length > 0) {
        faqText = faqs
          .map((faq) => `${extractCleanBlogSearchText(faq.question)} ${extractCleanBlogSearchText(faq.answerText)}`)
          .filter(Boolean)
          .join(" ");
      }
    } catch {
      faqText = "";
    }
  }

  if (!cleanTitle && !cleanExcerpt && !cleanBody) {
    return {
      eligible: false,
      reason: "Post contains no indexable plain-text content",
      candidateHref,
    };
  }

  const categories: Array<{ name: string; isPrimary: boolean }> = [];
  const tagNames: string[] = [];

  for (const link of post.taxonomies ?? []) {
    const tt = link.termTaxonomy;
    const rawName = tt?.term?.name;
    if (!tt || !rawName) continue;
    const cleanName = extractCleanBlogSearchText(rawName);
    if (!cleanName) continue;

    if (tt.taxonomyType === "category") {
      categories.push({ name: cleanName, isPrimary: Boolean(link.isPrimary) });
    } else if (tt.taxonomyType === "post_tag") {
      tagNames.push(cleanName);
    }
  }

  const primaryCategory = categories.find((c) => c.isPrimary) ?? categories[0] ?? null;
  const seenTagLower = new Set<string>();
  const combinedTags: string[] = [];
  for (const label of [...categories.map((c) => c.name), ...tagNames]) {
    const key = label.toLowerCase();
    if (!seenTagLower.has(key)) {
      seenTagLower.add(key);
      combinedTags.push(label);
    }
  }

  const formattedPublishedDate = formatBlogDate(publishedAtDate);
  const description =
    cleanExcerpt ||
    cleanSeoDesc ||
    buildBlogExcerptText(null, cleanBody, 240) ||
    cleanTitle;

  const content = [
    cleanBody,
    faqText,
    formattedPublishedDate ? `Published ${formattedPublishedDate}` : "",
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  const normalizedSlug = candidateHref.slice("/blog/".length);

  return {
    eligible: true,
    document: {
      id: getBlogSearchDocumentId(post.id),
      postId: post.id,
      title: cleanTitle || normalizedSlug,
      slug: normalizedSlug,
      href: candidateHref,
      category: BLOG_SEARCH_CATEGORY,
      subcategory: primaryCategory?.name ?? null,
      description,
      content,
      tags: combinedTags,
      publishedAt: publishedAtDate,
      createdAt: publishedAtDate,
    },
  };
}

interface SearchSyncDelegates {
  blogPost: Pick<PrismaClient["blogPost"], "findUnique" | "findMany">;
  searchDocument: Pick<PrismaClient["searchDocument"], "findMany" | "deleteMany" | "upsert">;
  $transaction?: PrismaClient["$transaction"];
}

function resolveSearchSyncDelegates(db: unknown): SearchSyncDelegates | null {
  if (!db || typeof db !== "object") return null;
  const client = db as Partial<PrismaClient>;
  if (
    !client.searchDocument ||
    typeof client.searchDocument.upsert !== "function" ||
    typeof client.searchDocument.deleteMany !== "function" ||
    !client.blogPost ||
    typeof client.blogPost.findUnique !== "function"
  ) {
    return null;
  }

  return {
    blogPost: client.blogPost,
    searchDocument: client.searchDocument,
    $transaction:
      typeof client.$transaction === "function"
        ? client.$transaction.bind(client)
        : undefined,
  };
}

function collectCandidateHrefsForDelete(
  slug: string | null | undefined,
  previousSlug: string | null | undefined
): string[] {
  const hrefs = new Set<string>();
  for (const raw of [slug, previousSlug]) {
    if (!raw || typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const resolved = resolveBlogPostHrefCandidate(trimmed);
    if (resolved) {
      hrefs.add(resolved);
    } else if (!trimmed.includes("/") && !trimmed.includes("\\")) {
      hrefs.add(`/blog/${trimmed.toLowerCase()}`);
    }
  }
  return Array.from(hrefs);
}

/**
 * Removes an ineligible or deleted blog post's entries (current ID, current href,
 * and optional previousSlug href) from `search_documents`.
 */
export async function removeBlogPostFromSearchIndex(
  db: unknown,
  params: {
    postId: string;
    slug?: string | null;
    previousSlug?: string | null;
    operation?: BlogSearchSyncOperation;
  }
): Promise<BlogSearchSyncResult> {
  const operation = params.operation ?? "remove";
  const delegates = resolveSearchSyncDelegates(db);
  if (!delegates) {
    return {
      ok: false,
      action: "failed",
      operation,
      postId: params.postId,
      error: "Search index delegate is unavailable.",
      retryable: true,
    };
  }

  const docId = getBlogSearchDocumentId(params.postId);
  const candidateHrefs = collectCandidateHrefsForDelete(params.slug, params.previousSlug);

  try {
    const orWhere: Prisma.SearchDocumentWhereInput[] = [{ id: docId }];
    if (candidateHrefs.length > 0) {
      orWhere.push({ href: { in: candidateHrefs } });
    }

    const runDelete = async (
      searchDoc: Pick<PrismaClient["searchDocument"], "findMany" | "deleteMany">
    ): Promise<string[]> => {
      let existingHrefs: string[] = [];
      if (typeof searchDoc.findMany === "function") {
        const matches = await searchDoc.findMany({
          where: { OR: orWhere },
          select: { id: true, href: true },
        });
        existingHrefs = matches.map((m) => m.href);
        if (matches.length === 0) {
          return [];
        }
      }
      await searchDoc.deleteMany({ where: { OR: orWhere } });
      return existingHrefs;
    };

    const removedHrefs =
      delegates.$transaction
        ? await delegates.$transaction(async (tx) => {
            const txSearch = (tx as Partial<PrismaClient>).searchDocument;
            return runDelete(txSearch ?? delegates.searchDocument);
          })
        : await runDelete(delegates.searchDocument);

    invalidateSearchCache();

    return {
      ok: true,
      action: removedHrefs.length > 0 ? "removed" : "noop",
      operation,
      postId: params.postId,
      removedHrefs,
      retryable: false,
    };
  } catch (error: unknown) {
    serverLogger.error("Blog search document removal failed", error, {
      module: "blogSearchSync",
      action: operation,
      postId: params.postId,
      retryOperation: "removeBlogPostFromSearchIndex",
    });

    return {
      ok: false,
      action: "failed",
      operation,
      postId: params.postId,
      error: sanitizeErrorMessage(error, "Failed to remove blog post from search index."),
      retryable: true,
    };
  }
}

/**
 * Atomically upserts an eligible blog post into `search_documents` and prunes
 * any stale URL entries caused by slug changes or legacy duplicate rows.
 */
export async function upsertBlogPostSearchDocument(
  db: unknown,
  doc: BlogSearchDocumentPayload,
  options?: {
    previousSlug?: string | null;
    operation?: BlogSearchSyncOperation;
  }
): Promise<BlogSearchSyncResult> {
  const operation = options?.operation ?? "update";
  const delegates = resolveSearchSyncDelegates(db);
  if (!delegates) {
    return {
      ok: false,
      action: "failed",
      operation,
      postId: doc.postId,
      error: "Search index delegate is unavailable.",
      retryable: true,
    };
  }

  const previousHrefs = collectCandidateHrefsForDelete(null, options?.previousSlug).filter(
    (h) => h !== doc.href
  );

  try {
    const runUpsert = async (
      searchDoc: Pick<PrismaClient["searchDocument"], "findMany" | "deleteMany" | "upsert">
    ) => {
      const staleOrSelectors: Prisma.SearchDocumentWhereInput[] = [
        { id: doc.id, href: { not: doc.href } },
        { href: doc.href, id: { not: doc.id } },
      ];
      for (const prevHref of previousHrefs) {
        staleOrSelectors.push({ href: prevHref });
      }

      let removedHrefs: string[] = [];
      if (typeof searchDoc.findMany === "function") {
        const staleRows = await searchDoc.findMany({
          where: { OR: staleOrSelectors },
          select: { id: true, href: true },
        });
        removedHrefs = staleRows.map((r) => r.href);
        if (staleRows.length > 0) {
          await searchDoc.deleteMany({
            where: { OR: staleOrSelectors },
          });
        }
      } else {
        await searchDoc.deleteMany({
          where: { OR: staleOrSelectors },
        });
        removedHrefs = previousHrefs;
      }

      await searchDoc.upsert({
        where: { href: doc.href },
        update: {
          title: doc.title,
          slug: doc.slug,
          category: doc.category,
          subcategory: doc.subcategory,
          description: doc.description,
          content: doc.content,
          tags: doc.tags,
          createdAt: doc.createdAt,
        },
        create: {
          id: doc.id,
          title: doc.title,
          slug: doc.slug,
          href: doc.href,
          category: doc.category,
          subcategory: doc.subcategory,
          description: doc.description,
          content: doc.content,
          tags: doc.tags,
          createdAt: doc.createdAt,
        },
      });

      return removedHrefs;
    };

    const removedHrefs = delegates.$transaction
      ? await delegates.$transaction(async (tx) => {
          const txSearch = (tx as Partial<PrismaClient>).searchDocument;
          return runUpsert(txSearch ?? delegates.searchDocument);
        })
      : await runUpsert(delegates.searchDocument);

    invalidateSearchCache();

    return {
      ok: true,
      action: "upserted",
      operation,
      postId: doc.postId,
      href: doc.href,
      removedHrefs,
      retryable: false,
    };
  } catch (error: unknown) {
    serverLogger.error("Blog search document upsert failed", error, {
      module: "blogSearchSync",
      action: operation,
      postId: doc.postId,
      retryOperation: "upsertBlogPostSearchDocument",
    });

    return {
      ok: false,
      action: "failed",
      operation,
      postId: doc.postId,
      error: sanitizeErrorMessage(error, "Failed to update site-wide search index."),
      retryable: true,
    };
  }
}

/**
 * Synchronizes a single blog post with `search_documents` after an editorial
 * lifecycle mutation (create, update, publish, unpublish, archive, trash,
 * restore, slug/noIndex edit, or scheduled publish).
 * Never mutates `BlogPost` records and never throws to break editorial callers.
 */
export async function syncBlogPostToSearchIndex(
  db: unknown,
  params: {
    postId: string;
    operation: BlogSearchSyncOperation;
    previousSlug?: string | null;
    now?: Date;
  }
): Promise<BlogSearchSyncResult> {
  const delegates = resolveSearchSyncDelegates(db);
  if (!delegates) {
    return {
      ok: false,
      action: "failed",
      operation: params.operation,
      postId: params.postId,
      error: "Search index delegate is unavailable.",
      retryable: true,
    };
  }

  try {
    const post = await delegates.blogPost.findUnique({
      where: { id: params.postId },
      select: BLOG_POST_SEARCH_SELECT,
    });

    if (!post) {
      return await removeBlogPostFromSearchIndex(db, {
        postId: params.postId,
        previousSlug: params.previousSlug,
        operation: params.operation,
      });
    }

    const evaluation = evaluateBlogPostForSearch(post, { now: params.now });
    if (!evaluation.eligible) {
      const removed = await removeBlogPostFromSearchIndex(db, {
        postId: post.id,
        slug: post.slug,
        previousSlug: params.previousSlug,
        operation: params.operation,
      });
      return {
        ...removed,
        reason: evaluation.reason,
      };
    }

    return await upsertBlogPostSearchDocument(db, evaluation.document, {
      previousSlug: params.previousSlug,
      operation: params.operation,
    });
  } catch (error: unknown) {
    serverLogger.error("Blog search synchronization failed", error, {
      module: "blogSearchSync",
      action: params.operation,
      postId: params.postId,
      retryOperation: "syncBlogPostToSearchIndex",
    });

    return {
      ok: false,
      action: "failed",
      operation: params.operation,
      postId: params.postId,
      error: sanitizeErrorMessage(error, "Blog search synchronization failed."),
      retryable: true,
    };
  }
}

/**
 * Explicitly retries synchronization for a single post ID (recovery helper).
 */
export async function retryBlogPostSearchSync(
  db: unknown,
  postId: string,
  options?: { previousSlug?: string | null; now?: Date }
): Promise<BlogSearchSyncResult> {
  return syncBlogPostToSearchIndex(db, {
    postId,
    operation: "retry",
    previousSlug: options?.previousSlug,
    now: options?.now,
  });
}

/**
 * Synchronizes all published blog posts assigned to a specific taxonomy term
 * (e.g. after a category rename or tag merge).
 */
export async function syncBlogPostsForTaxonomyTerm(
  db: unknown,
  termTaxonomyId: string,
  now = new Date()
): Promise<BlogSearchBatchSyncResult> {
  const delegates = resolveSearchSyncDelegates(db);
  if (!delegates || !termTaxonomyId?.trim()) {
    return {
      ok: false,
      dryRun: false,
      processed: 0,
      indexed: 0,
      removed: 0,
      skipped: 0,
      stalePruned: 0,
      failed: 0,
      failedPostIds: [],
      errors: [{ postId: termTaxonomyId || "unknown", error: "Search sync unavailable." }],
    };
  }

  try {
    const affected = await delegates.blogPost.findMany({
      where: {
        postType: "post",
        taxonomies: {
          some: { termTaxonomyId },
        },
      },
      select: { id: true },
    });

    return syncBlogPostsBatch(db, {
      postIds: affected.map((p) => p.id),
      pruneOrphans: false,
      now,
    });
  } catch (error: unknown) {
    serverLogger.error("Failed to sync taxonomy-linked blog posts to search", error, {
      module: "blogSearchSync",
      action: "taxonomy_update",
      termTaxonomyId,
    });
    return {
      ok: false,
      dryRun: false,
      processed: 0,
      indexed: 0,
      removed: 0,
      skipped: 0,
      stalePruned: 0,
      failed: 1,
      failedPostIds: [],
      errors: [
        {
          postId: termTaxonomyId,
          error: sanitizeErrorMessage(error, "Failed to synchronize taxonomy posts."),
        },
      ],
    };
  }
}

/**
 * Batch blog search synchronizer for full repair or targeted reindexing.
 * Never deletes unrelated non-blog search documents and never mutates BlogPost rows.
 */
export async function syncBlogPostsBatch(
  db: unknown,
  options?: {
    postIds?: string[];
    pruneOrphans?: boolean;
    dryRun?: boolean;
    now?: Date;
  }
): Promise<BlogSearchBatchSyncResult> {
  const delegates = resolveSearchSyncDelegates(db);
  const dryRun = Boolean(options?.dryRun);
  const pruneOrphans = options?.pruneOrphans ?? !options?.postIds;
  const now = options?.now ?? new Date();

  if (!delegates || typeof delegates.blogPost.findMany !== "function") {
    return {
      ok: false,
      dryRun,
      processed: 0,
      indexed: 0,
      removed: 0,
      skipped: 0,
      stalePruned: 0,
      failed: 0,
      failedPostIds: [],
      errors: [{ postId: "batch", error: "Search index delegate is unavailable." }],
    };
  }

  let processed = 0;
  let indexed = 0;
  let removed = 0;
  let skipped = 0;
  let stalePruned = 0;
  let failed = 0;
  const failedPostIds: string[] = [];
  const errors: Array<{ postId: string; error: string }> = [];
  const eligibleHrefs: string[] = [];
  const eligibleDocIds: string[] = [];

  try {
    const posts = await delegates.blogPost.findMany({
      where: {
        postType: "post",
        ...(options?.postIds && options.postIds.length > 0
          ? { id: { in: options.postIds } }
          : {}),
      },
      orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
      select: BLOG_POST_SEARCH_SELECT,
    });

    for (const post of posts) {
      processed++;
      const evaluation = evaluateBlogPostForSearch(post, { now });

      if (!evaluation.eligible) {
        skipped++;
        if (dryRun) continue;

        const rmRes = await removeBlogPostFromSearchIndex(db, {
          postId: post.id,
          slug: post.slug,
          operation: "reindex",
        });
        if (!rmRes.ok) {
          failed++;
          failedPostIds.push(post.id);
          errors.push({
            postId: post.id,
            error: rmRes.error ?? "Failed to remove ineligible blog post.",
          });
        } else if (rmRes.action === "removed") {
          removed++;
        }
        continue;
      }

      eligibleHrefs.push(evaluation.document.href);
      eligibleDocIds.push(evaluation.document.id);

      if (dryRun) {
        indexed++;
        continue;
      }

      const upsertRes = await upsertBlogPostSearchDocument(db, evaluation.document, {
        operation: "reindex",
      });

      if (!upsertRes.ok) {
        failed++;
        failedPostIds.push(post.id);
        errors.push({
          postId: post.id,
          error: upsertRes.error ?? "Failed to index eligible blog post.",
        });
      } else {
        indexed++;
      }
    }

    // Prune ONLY orphaned blog search entries (never unrelated non-blog pages or `/blog`)
    if (pruneOrphans && typeof delegates.searchDocument.findMany === "function") {
      try {
        const failedSet = new Set(failedPostIds);
        const eligibleHrefSet = new Set(eligibleHrefs);
        const existingBlogDocs = await delegates.searchDocument.findMany({
          where: {
            OR: [
              { id: { startsWith: BLOG_SEARCH_DOC_ID_PREFIX } },
              { category: BLOG_SEARCH_CATEGORY },
              { href: { startsWith: "/blog/" } },
            ],
          },
          select: { id: true, href: true },
        });

        const orphanHrefs: string[] = [];
        for (const doc of existingBlogDocs) {
          // Preserve top-level /blog landing doc if separately indexed
          if (doc.href === "/blog") continue;
          const docPostId = doc.id.startsWith(BLOG_SEARCH_DOC_ID_PREFIX)
            ? doc.id.slice(BLOG_SEARCH_DOC_ID_PREFIX.length)
            : null;
          if (docPostId && failedSet.has(docPostId)) continue;
          if (!eligibleHrefSet.has(doc.href)) {
            orphanHrefs.push(doc.href);
          }
        }

        if (orphanHrefs.length > 0) {
          stalePruned = orphanHrefs.length;
          if (!dryRun) {
            await delegates.searchDocument.deleteMany({
              where: { href: { in: orphanHrefs } },
            });
            invalidateSearchCache();
          }
        }
      } catch (pruneErr: unknown) {
        serverLogger.error("Blog search orphan pruning failed", pruneErr, {
          module: "blogSearchSync",
          action: "reindex",
          postId: "batch-prune",
        });
        failed++;
        errors.push({
          postId: "batch-prune",
          error: sanitizeErrorMessage(pruneErr, "Failed to prune orphaned blog search entries."),
        });
      }
    }
  } catch (batchErr: unknown) {
    serverLogger.error("Batch blog search synchronization failed", batchErr, {
      module: "blogSearchSync",
      action: "reindex",
      postId: "batch",
    });
    return {
      ok: false,
      dryRun,
      processed,
      indexed,
      removed,
      skipped,
      stalePruned,
      failed: failed + 1,
      failedPostIds,
      errors: [
        ...errors,
        {
          postId: "batch",
          error: sanitizeErrorMessage(batchErr, "Batch blog search synchronization failed."),
        },
      ],
    };
  }

  return {
    ok: failed === 0,
    dryRun,
    processed,
    indexed,
    removed,
    skipped,
    stalePruned,
    failed,
    failedPostIds,
    errors,
  };
}
