import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AdminRole,
  AuditAction,
  BlogPostStatus,
  type PrismaClient,
} from "@prisma/client";
import { runPublishScheduledBlogs } from "../src/server/services/blogScheduledPublish";
import { searchWebsite } from "../src/lib/search/searchEngine";
import { cleanSearchText } from "../src/lib/search/searchRepository";
import { resolveCanonicalUrl } from "../src/lib/search/urlResolver";
import {
  executeCreateBlogPost,
  executeRestoreBlogRevision,
  executeTransitionBlogStatus,
  executeUpdateBlogPost,
} from "../src/server/services/adminBlogWorkflow";
import {
  BLOG_SEARCH_CATEGORY,
  evaluateBlogPostForSearch,
  extractCleanBlogSearchText,
  getBlogSearchDocumentId,
  retryBlogPostSearchSync,
  syncBlogPostToSearchIndex,
  syncBlogPostsBatch,
  syncBlogPostsForTaxonomyTerm,
} from "../src/server/services/blogSearchSync";
import { runSearchReindex } from "./reindexSearch";

// Guarantee strictly offline test execution without touching any remote database
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

interface InMemPost {
  id: string;
  wpPostId: number | null;
  postType: string;
  title: string;
  slug: string;
  excerpt: string | null;
  contentHtml: string;
  contentFormat: string;
  status: BlogPostStatus;
  commentStatus: string | null;
  authorId: string | null;
  featuredMediaId: string | null;
  publishedAt: Date | null;
  scheduledFor: Date | null;
  wpModifiedAt: Date | null;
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
  seoPluginSource: string | null;
  legacySource: string;
  createdAt: Date;
  updatedAt: Date;
}

interface InMemSearchDoc {
  id: string;
  title: string;
  slug: string;
  href: string;
  category: string;
  subcategory: string | undefined;
  description: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

function createCms4BMockDb() {
  let seq = 1;
  let clockMs = Date.now() - 120_000;
  const tick = () => {
    clockMs += 1000;
    return new Date(clockMs);
  };
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const authors = new Map([
    ["author_1", { id: "author_1", adminUserId: "u_admin", displayName: "GU Editorial" }],
  ]);

  const terms = new Map([
    ["term_adm", { id: "term_adm", name: "Admissions &amp; Aid", slug: "admissions" }],
    ["term_eng", { id: "term_eng", name: "Engineering", slug: "engineering" }],
    ["term_ai", { id: "term_ai", name: "AI & ML", slug: "ai-ml" }],
    ["term_guts", { id: "term_guts", name: "GUTS Scholarship", slug: "guts-scholarship" }],
  ]);

  const termTaxonomies = new Map([
    [
      "tt_cat_adm",
      { id: "tt_cat_adm", taxonomyType: "category", termId: "term_adm", count: 0 },
    ],
    [
      "tt_cat_eng",
      { id: "tt_cat_eng", taxonomyType: "category", termId: "term_eng", count: 0 },
    ],
    [
      "tt_tag_ai",
      { id: "tt_tag_ai", taxonomyType: "post_tag", termId: "term_ai", count: 0 },
    ],
    [
      "tt_tag_guts",
      { id: "tt_tag_guts", taxonomyType: "post_tag", termId: "term_guts", count: 0 },
    ],
  ]);

  const postTaxonomies: Array<{
    postId: string;
    termTaxonomyId: string;
    isPrimary: boolean;
    termOrder: number;
  }> = [];

  const posts = new Map<string, InMemPost>();
  const revisions: Array<{
    id: string;
    postId: string;
    revisionNumber: number;
    wpRevisionId: number | null;
    title: string;
    slug: string | null;
    excerpt: string | null;
    contentHtml: string;
    note: string | null;
    authorId: string | null;
    createdByAdminId: string | null;
    snapshot: Record<string, unknown>;
    createdAt: Date;
  }> = [];
  const auditLogs: Array<Record<string, unknown>> = [];
  const searchDocs = new Map<string, InMemSearchDoc>(); // keyed by href

  let failSearchUpsertOnce = false;
  let failSearchDeleteOnce = false;

  const hydratePost = (post: InMemPost) => {
    const rels = postTaxonomies
      .filter((r) => r.postId === post.id)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.termOrder - b.termOrder)
      .map((r) => {
        const tt = termTaxonomies.get(r.termTaxonomyId);
        const term = tt ? terms.get(tt.termId) : undefined;
        return {
          termTaxonomyId: r.termTaxonomyId,
          isPrimary: r.isPrimary,
          termOrder: r.termOrder,
          termTaxonomy: tt
            ? {
                taxonomyType: tt.taxonomyType,
                term: term ? { name: term.name, slug: term.slug } : null,
              }
            : null,
        };
      });
    return { ...post, taxonomies: rels };
  };

  const matchSearchWhere = (doc: InMemSearchDoc, where: any): boolean => {
    if (!where) return true;
    if (where.OR && Array.isArray(where.OR)) {
      return where.OR.some((clause: any) => matchSearchWhere(doc, clause));
    }
    if (where.AND && Array.isArray(where.AND)) {
      return where.AND.every((clause: any) => matchSearchWhere(doc, clause));
    }
    if (where.id) {
      if (typeof where.id === "string") {
        if (doc.id !== where.id) return false;
      } else {
        if (where.id.not !== undefined && doc.id === where.id.not) return false;
        if (typeof where.id.startsWith === "string" && !doc.id.startsWith(where.id.startsWith)) return false;
      }
    }
    if (where.href) {
      if (typeof where.href === "string") {
        if (doc.href !== where.href) return false;
      } else {
        if (where.href.not !== undefined && doc.href === where.href.not) return false;
        if (Array.isArray(where.href.in) && !where.href.in.includes(doc.href)) return false;
        if (typeof where.href.startsWith === "string" && !doc.href.startsWith(where.href.startsWith)) return false;
      }
    }
    if (where.category !== undefined && doc.category !== where.category) return false;
    return true;
  };

  const txClient: any = {
    blogAuthor: {
      findUnique: async ({ where }: any) => authors.get(where.id) ?? null,
      findFirst: async ({ where }: any) =>
        Array.from(authors.values()).find((a) => a.adminUserId === where.adminUserId) ?? null,
    },
    blogMedia: {
      findUnique: async () => null,
      update: async () => null,
    },
    blogTermTaxonomy: {
      findMany: async ({ where }: any) => {
        const ids: string[] = where?.id?.in ?? [];
        return ids.map((id) => termTaxonomies.get(id)).filter(Boolean);
      },
      update: async ({ where, data }: any) => {
        const row = termTaxonomies.get(where.id);
        if (row && typeof data.count === "number") row.count = data.count;
        return row;
      },
    },
    blogPostTaxonomy: {
      deleteMany: async ({ where }: any) => {
        for (let i = postTaxonomies.length - 1; i >= 0; i--) {
          if (postTaxonomies[i].postId === where.postId) postTaxonomies.splice(i, 1);
        }
        return { count: 1 };
      },
      createMany: async ({ data }: any) => {
        for (const row of data) postTaxonomies.push({ ...row });
        return { count: data.length };
      },
      count: async ({ where }: any) => {
        let count = 0;
        for (const rel of postTaxonomies) {
          if (rel.termTaxonomyId !== where.termTaxonomyId) continue;
          const p = posts.get(rel.postId);
          if (p && p.postType === where.post.postType && p.status === where.post.status) {
            count++;
          }
        }
        return count;
      },
    },
    blogPost: {
      findUnique: async ({ where }: any) => {
        let found: InMemPost | undefined;
        if (where.id) found = posts.get(where.id);
        else if (where.postType_slug) {
          found = Array.from(posts.values()).find(
            (p) =>
              p.postType === where.postType_slug.postType &&
              p.slug === where.postType_slug.slug
          );
        }
        if (!found) return null;
        return hydratePost(found);
      },
      findMany: async ({ where }: any) => {
        const out = [];
        for (const p of posts.values()) {
          if (where?.postType && p.postType !== where.postType) continue;
          if (where?.status && p.status !== where.status) continue;
          if (where?.id?.in && !where.id.in.includes(p.id)) continue;
          if (where?.scheduledFor?.lte && (!p.scheduledFor || p.scheduledFor > where.scheduledFor.lte)) {
            continue;
          }
          if (where?.taxonomies?.some?.termTaxonomyId) {
            const targetTt = where.taxonomies.some.termTaxonomyId;
            if (!postTaxonomies.some((r) => r.postId === p.id && r.termTaxonomyId === targetTt)) {
              continue;
            }
          }
          out.push(hydratePost(p));
        }
        return out;
      },
      create: async ({ data }: any) => {
        const now = tick();
        const created: InMemPost = {
          id: data.id ?? nextId("post"),
          wpPostId: data.wpPostId ?? null,
          postType: data.postType ?? "post",
          title: data.title,
          slug: data.slug,
          excerpt: data.excerpt ?? null,
          contentHtml: data.contentHtml,
          contentFormat: data.contentFormat ?? "tiptap-html",
          status: data.status ?? BlogPostStatus.DRAFT,
          commentStatus: data.commentStatus ?? "open",
          authorId: data.authorId ?? null,
          featuredMediaId: data.featuredMediaId ?? null,
          publishedAt: data.publishedAt ?? null,
          scheduledFor: data.scheduledFor ?? null,
          wpModifiedAt: null,
          seoTitle: data.seoTitle ?? null,
          seoDescription: data.seoDescription ?? null,
          canonicalUrl: data.canonicalUrl ?? null,
          noIndex: Boolean(data.noIndex),
          noFollow: Boolean(data.noFollow),
          ogTitle: data.ogTitle ?? null,
          ogDescription: data.ogDescription ?? null,
          ogImageUrl: data.ogImageUrl ?? null,
          twitterTitle: data.twitterTitle ?? null,
          twitterDescription: data.twitterDescription ?? null,
          twitterImageUrl: data.twitterImageUrl ?? null,
          twitterCard: data.twitterCard ?? null,
          structuredData: data.structuredData ?? null,
          seoPluginSource: data.seoPluginSource ?? "cms",
          legacySource: data.legacySource ?? "nextjs-cms",
          createdAt: now,
          updatedAt: now,
        };
        posts.set(created.id, created);
        return { ...created };
      },
      updateMany: async ({ where, data }: any) => {
        const existing = posts.get(where.id);
        if (!existing) return { count: 0 };
        if (where.updatedAt && existing.updatedAt.getTime() !== where.updatedAt.getTime()) {
          return { count: 0 };
        }
        if (where.status && existing.status !== where.status) {
          return { count: 0 };
        }
        Object.assign(existing, data, { updatedAt: tick() });
        return { count: 1 };
      },
    },
    blogPostRevision: {
      findFirst: async ({ where }: any) => {
        if (where.id) {
          return revisions.find((r) => r.id === where.id && r.postId === where.postId) ?? null;
        }
        const sorted = revisions
          .filter((r) => r.postId === where.postId)
          .sort((a, b) => b.revisionNumber - a.revisionNumber);
        return sorted[0] ?? null;
      },
      create: async ({ data }: any) => {
        const rev = { ...data, id: nextId("rev"), createdAt: tick() };
        revisions.push(rev);
        return rev;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const row = { id: nextId("audit"), ...data, createdAt: tick() };
        auditLogs.push(row);
        return row;
      },
    },
    searchDocument: {
      findMany: async ({ where }: any = {}) => {
        return Array.from(searchDocs.values())
          .filter((doc) => matchSearchWhere(doc, where))
          .map((d) => ({ ...d }));
      },
      deleteMany: async ({ where }: any) => {
        if (failSearchDeleteOnce) {
          failSearchDeleteOnce = false;
          throw new Error("Simulated search index delete outage (password=leakcheck)");
        }
        let removed = 0;
        for (const [href, doc] of Array.from(searchDocs.entries())) {
          if (matchSearchWhere(doc, where)) {
            searchDocs.delete(href);
            removed++;
          }
        }
        return { count: removed };
      },
      upsert: async ({ where, update, create }: any) => {
        if (failSearchUpsertOnce) {
          failSearchUpsertOnce = false;
          throw new Error("Simulated search index connection failure for private write");
        }
        const targetHref = where.href;
        const existing = searchDocs.get(targetHref);
        if (existing) {
          const nextDoc: InMemSearchDoc = {
            ...existing,
            ...update,
            href: targetHref,
            subcategory: update.subcategory ?? undefined,
            description: update.description ?? "",
            content: update.content ?? "",
            tags: Array.isArray(update.tags) ? update.tags : existing.tags,
            updatedAt: tick(),
          };
          searchDocs.set(targetHref, nextDoc);
          return { ...nextDoc };
        }
        const desiredId = create.id ?? nextId("sdoc");
        for (const d of searchDocs.values()) {
          if (d.id === desiredId) {
            throw new Error(`Unique constraint failed on primary key id=${desiredId}`);
          }
        }
        const created: InMemSearchDoc = {
          id: desiredId,
          title: create.title,
          slug: create.slug ?? "",
          href: targetHref,
          category: create.category,
          subcategory: create.subcategory ?? undefined,
          description: create.description ?? "",
          content: create.content ?? "",
          tags: Array.isArray(create.tags) ? create.tags : [],
          createdAt: create.createdAt ?? tick(),
          updatedAt: tick(),
        };
        searchDocs.set(targetHref, created);
        return { ...created };
      },
    },
    // Unused tables cleanly throw/return empty depending on full reindex test
    page: { findMany: async () => [] },
    pageSection: { findMany: async () => [] },
    department: { findMany: async () => [] },
    program: { findMany: async () => [] },
    awardRanking: { findMany: async () => [] },
    newsArticle: { findMany: async () => [] },
    notice: { findMany: async () => [] },
    event: { findMany: async () => [] },
  };

  const db = {
    ...txClient,
    $transaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => fn(txClient),
  };

  return {
    db: db as unknown as PrismaClient,
    posts,
    searchDocs,
    terms,
    termTaxonomies,
    postTaxonomies,
    revisions,
    auditLogs,
    setFailUpsertOnce: (v: boolean) => {
      failSearchUpsertOnce = v;
    },
    setFailDeleteOnce: (v: boolean) => {
      failSearchDeleteOnce = v;
    },
  };
}

async function runTests() {
  console.log("==================================================");
  console.log("🧪 RUNNING CMS-4B BLOG SEARCH INTEGRATION TESTS");
  console.log("==================================================\n");

  /* ── 1 & 2. Valid Blog Canonical URLs ── */
  const validBlogCases: Array<[string, string]> = [
    ["/blog", "/blog"],
    ["/blog/", "/blog"],
    ["blog", "/blog"],
    ["https://geetauniversity.edu.in/blog/", "/blog"],
    ["/blog/btech-cse-guide", "/blog/btech-cse-guide"],
    ["/blog/btech-cse-guide/", "/blog/btech-cse-guide"],
    ["https://geetauniversity.edu.in/blog/BTech-CSE-Guide/", "/blog/btech-cse-guide"],
    ["/blog/category/admissions", "/blog/category/admissions"],
    ["/blog/category/Computer-Science/", "/blog/category/computer-science"],
    ["https://www.geetauniversity.edu.in/blog/category/placements/", "/blog/category/placements"],
    ["/blog/tag/guts-scholarship", "/blog/tag/guts-scholarship"],
    ["/blog/tag/AI-ML/", "/blog/tag/ai-ml"],
  ];

  for (const [input, expected] of validBlogCases) {
    const res = resolveCanonicalUrl(input);
    assert.equal(res.valid, true, `Expected valid blog URL for ${input}, got reason: ${res.reason}`);
    assert.equal(res.canonicalUrl, expected, `Expected canonical URL ${expected} for ${input}`);
  }
  // Ensure Certificate of Excellence blog post is not rewritten to /about-us#awards-ranking
  const blogCertRes = resolveCanonicalUrl("/blog/certificate-of-excellence", {
    category: "About",
    title: "Certificate of Excellence Story",
  });
  assert.equal(blogCertRes.valid, true);
  assert.equal(blogCertRes.canonicalUrl, "/blog/certificate-of-excellence");
  console.log("[PASS] 1 & 2. Valid /blog, /blog/[slug], /blog/category/[slug], and /blog/tag/[slug] resolution");

  /* ── 3 & 4. Invalid Blog, Admin, Preview, API, and Unapproved External URLs ── */
  const rejectedBlogCases = [
    "/admin",
    "/admin/blogs",
    "/admin/blogs/post_1/edit",
    "/admin/blogs/post_1/preview",
    "admin/blogs/post_1/preview",
    "/api",
    "/api/cron/blogs/publish-scheduled",
    "/api/search",
    "/blog/admin",
    "/blog/admin/posts",
    "/blog/preview",
    "/blog/preview/post_1",
    "/blog/api",
    "/blog/api/internal",
    "/blog/category",
    "/blog/category/",
    "/blog/tag",
    "/blog/tag/",
    "/blog/page",
    "/blog/page/2",
    "/blog/author/john",
    "/blog/category/admissions/page/2",
    "/blog/category/admissions/extra",
    "/blog/tag/ai/extra",
    "/blog/wp-content/uploads/2025/05/photo.webp",
    "/blog/wp-content/uploads/2025/05/folder",
    "/blog/random/nested/arbitrary",
    "/blog/my-post?preview=true",
    "/blog/-invalid-",
    "/blog/invalid.slug",
    "https://evil.com/blog/btech-cse-guide",
    "https://blog.geetauniversity.edu.in/btech-cse-guide",
  ];

  for (const bad of rejectedBlogCases) {
    const res = resolveCanonicalUrl(bad);
    assert.equal(res.valid, false, `Expected rejection for invalid/non-public path: ${bad}`);
  }
  console.log("[PASS] 3 & 4. Admin, preview, API, unapproved domains, and arbitrary /blog/* paths rejected");

  /* ── 5, 6, 10. Indexing Eligibility, Clean Extraction & Taxonomy Indexing ── */
  const mock = createCms4BMockDb();
  const adminUser = { id: "u_admin", role: AdminRole.ADMIN };
  const superUser = { id: "u_super", role: AdminRole.SUPER_ADMIN };
  const now = new Date();
  const pastPub = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const futurePub = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  // Publish an eligible post with HTML, script, style, iframe, WP comment, shortcode, FAQ, categories, tags
  const pubCreate = await executeCreateBlogPost(mock.db, adminUser, {
    title: "B.Tech AI &amp; Robotics Admissions Guide",
    slug: "btech-ai-robotics-guide",
    excerpt: "<p>Complete roadmap for <strong>AI &amp; Robotics</strong> admissions.</p>",
    contentHtml:
      '<!-- wp:paragraph --><p>Geeta University offers cutting-edge robotics labs.</p>[ez-toc]<script>window.evil="xss_leak"</script><style>.x{display:none}</style><div data-youtube-video><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ">Fallback</iframe></div><p>Apply via <a href="/admissions">admissions portal</a> today.</p><img src="/blog/wp-content/uploads/2026/01/lab.webp" alt="Lab" />',
    contentDirty: true,
    status: BlogPostStatus.PUBLISHED,
    authorId: "author_1",
    featuredMediaId: null,
    featuredImageAlt: null,
    featuredImageCaption: null,
    publishedAt: pastPub.toISOString(),
    scheduledFor: null,
    categoryIds: ["tt_cat_adm", "tt_cat_eng"],
    primaryCategoryId: "tt_cat_eng",
    tagIds: ["tt_tag_ai", "tt_tag_guts"],
    seoTitle: null,
    seoDescription: null,
    canonicalUrl: "https://blog.geetauniversity.edu.in/legacy-ignored-canonical/",
    noIndex: false,
    noFollow: false,
    ogTitle: null,
    ogDescription: null,
    ogImageUrl: null,
    twitterTitle: null,
    twitterDescription: null,
    twitterImageUrl: null,
    twitterCard: "summary_large_image",
    faqs: [
      {
        question: "What is the duration of B.Tech AI?",
        answerHtml: "<p>It is a 4-year undergraduate engineering degree.</p>",
      },
    ],
    revisionNote: null,
  });

  assert.equal(pubCreate.success, true);
  assert.equal(pubCreate.searchSync?.ok, true);
  assert.equal(pubCreate.searchSync?.action, "upserted");

  const indexedDoc = mock.searchDocs.get("/blog/btech-ai-robotics-guide");
  assert.ok(indexedDoc, "Published eligible post must be indexed at /blog/[slug]");
  assert.equal(indexedDoc.id, getBlogSearchDocumentId(pubCreate.id!));
  assert.equal(indexedDoc.category, BLOG_SEARCH_CATEGORY);
  assert.equal(indexedDoc.subcategory, "Engineering"); // primaryCategory
  assert.deepEqual(indexedDoc.tags, [
    "Engineering",
    "Admissions & Aid",
    "AI & ML",
    "GUTS Scholarship",
  ]);
  assert.equal(indexedDoc.title, "B.Tech AI & Robotics Admissions Guide");
  assert.equal(indexedDoc.createdAt.toISOString(), pastPub.toISOString());

  const combinedText = `${indexedDoc.title} ${indexedDoc.description} ${indexedDoc.content}`;
  assert.equal(combinedText.includes("<p>"), false);
  assert.equal(combinedText.includes("<script"), false);
  assert.equal(combinedText.includes("xss_leak"), false);
  assert.equal(combinedText.includes("<iframe"), false);
  assert.equal(combinedText.includes("[ez-toc]"), false);
  assert.equal(combinedText.includes("wp:paragraph"), false);
  assert.equal(combinedText.includes("/uploads/"), false);
  assert.equal(combinedText.includes("wordpress"), false);
  assert.ok(combinedText.includes("Geeta University offers cutting-edge robotics labs."));
  assert.ok(combinedText.includes("4-year undergraduate engineering degree"));
  assert.ok(combinedText.includes("Published "));

  // Verify live searchEngine finds the blog post via title, FAQ, category, and tag queries
  const tagSearch = searchWebsite("GUTS Scholarship robotics", 1, 10, [indexedDoc]);
  assert.equal(tagSearch.totalResults, 1);
  assert.equal(tagSearch.results[0].document.href, "/blog/btech-ai-robotics-guide");

  // Exclusion matrix check: draft, pending review, scheduled, private, archived, trashed, future-published, noIndex, page postType, bad slug
  const excludedCases: Array<{
    label: string;
    createInput?: Parameters<typeof executeCreateBlogPost>[2];
    directRecord?: Parameters<typeof evaluateBlogPostForSearch>[0];
  }> = [
    {
      label: "DRAFT",
      createInput: {
        title: "Draft Article",
        slug: "draft-article-hidden",
        excerpt: null,
        contentHtml: "<p>Secret draft content</p>",
        contentDirty: true,
        status: BlogPostStatus.DRAFT,
        authorId: "author_1",
        featuredMediaId: null,
        featuredImageAlt: null,
        featuredImageCaption: null,
        publishedAt: null,
        scheduledFor: null,
        categoryIds: [],
        primaryCategoryId: null,
        tagIds: [],
        seoTitle: null,
        seoDescription: null,
        canonicalUrl: null,
        noIndex: false,
        noFollow: false,
        ogTitle: null,
        ogDescription: null,
        ogImageUrl: null,
        twitterTitle: null,
        twitterDescription: null,
        twitterImageUrl: null,
        twitterCard: "summary_large_image",
        revisionNote: null,
      },
    },
    {
      label: "PENDING_REVIEW",
      createInput: {
        title: "Pending Article",
        slug: "pending-article-hidden",
        excerpt: null,
        contentHtml: "<p>Pending review</p>",
        contentDirty: true,
        status: BlogPostStatus.PENDING_REVIEW,
        authorId: "author_1",
        featuredMediaId: null,
        featuredImageAlt: null,
        featuredImageCaption: null,
        publishedAt: null,
        scheduledFor: null,
        categoryIds: [],
        primaryCategoryId: null,
        tagIds: [],
        seoTitle: null,
        seoDescription: null,
        canonicalUrl: null,
        noIndex: false,
        noFollow: false,
        ogTitle: null,
        ogDescription: null,
        ogImageUrl: null,
        twitterTitle: null,
        twitterDescription: null,
        twitterImageUrl: null,
        twitterCard: "summary_large_image",
        revisionNote: null,
      },
    },
    {
      label: "PRIVATE",
      createInput: {
        title: "Private Article",
        slug: "private-article-hidden",
        excerpt: null,
        contentHtml: "<p>Internal staff only</p>",
        contentDirty: true,
        status: BlogPostStatus.PRIVATE,
        authorId: "author_1",
        featuredMediaId: null,
        featuredImageAlt: null,
        featuredImageCaption: null,
        publishedAt: null,
        scheduledFor: null,
        categoryIds: [],
        primaryCategoryId: null,
        tagIds: [],
        seoTitle: null,
        seoDescription: null,
        canonicalUrl: null,
        noIndex: false,
        noFollow: false,
        ogTitle: null,
        ogDescription: null,
        ogImageUrl: null,
        twitterTitle: null,
        twitterDescription: null,
        twitterImageUrl: null,
        twitterCard: "summary_large_image",
        revisionNote: null,
      },
    },
    {
      label: "noIndex=true",
      createInput: {
        title: "NoIndex Published Article",
        slug: "noindex-published-article",
        excerpt: null,
        contentHtml: "<p>Published but excluded from index</p>",
        contentDirty: true,
        status: BlogPostStatus.PUBLISHED,
        authorId: "author_1",
        featuredMediaId: null,
        featuredImageAlt: null,
        featuredImageCaption: null,
        publishedAt: pastPub.toISOString(),
        scheduledFor: null,
        categoryIds: [],
        primaryCategoryId: null,
        tagIds: [],
        seoTitle: null,
        seoDescription: null,
        canonicalUrl: null,
        noIndex: true,
        noFollow: false,
        ogTitle: null,
        ogDescription: null,
        ogImageUrl: null,
        twitterTitle: null,
        twitterDescription: null,
        twitterImageUrl: null,
        twitterCard: "summary_large_image",
        revisionNote: null,
      },
    },
    {
      label: "FUTURE publishedAt",
      createInput: {
        title: "Future Dated Article",
        slug: "future-dated-article",
        excerpt: null,
        contentHtml: "<p>Wait until future date</p>",
        contentDirty: true,
        status: BlogPostStatus.PUBLISHED,
        authorId: "author_1",
        featuredMediaId: null,
        featuredImageAlt: null,
        featuredImageCaption: null,
        publishedAt: futurePub.toISOString(),
        scheduledFor: null,
        categoryIds: [],
        primaryCategoryId: null,
        tagIds: [],
        seoTitle: null,
        seoDescription: null,
        canonicalUrl: null,
        noIndex: false,
        noFollow: false,
        ogTitle: null,
        ogDescription: null,
        ogImageUrl: null,
        twitterTitle: null,
        twitterDescription: null,
        twitterImageUrl: null,
        twitterCard: "summary_large_image",
        revisionNote: null,
      },
    },
    {
      label: "ARCHIVED",
      directRecord: {
        id: "p_arch",
        postType: "post",
        status: BlogPostStatus.ARCHIVED,
        slug: "archived-post",
        title: "Archived Post",
        excerpt: null,
        contentHtml: "<p>Archived</p>",
        publishedAt: pastPub,
        noIndex: false,
      },
    },
    {
      label: "TRASHED",
      directRecord: {
        id: "p_trash",
        postType: "post",
        status: BlogPostStatus.TRASHED,
        slug: "trashed-post",
        title: "Trashed Post",
        excerpt: null,
        contentHtml: "<p>Trashed</p>",
        publishedAt: pastPub,
        noIndex: false,
      },
    },
    {
      label: "non-post postType",
      directRecord: {
        id: "p_page",
        postType: "page",
        status: BlogPostStatus.PUBLISHED,
        slug: "wp-page-not-post",
        title: "WP Page",
        excerpt: null,
        contentHtml: "<p>Non-post type</p>",
        publishedAt: pastPub,
        noIndex: false,
      },
    },
    {
      label: "reserved preview slug",
      directRecord: {
        id: "p_bad_slug",
        postType: "post",
        status: BlogPostStatus.PUBLISHED,
        slug: "preview",
        title: "Invalid Slug Post",
        excerpt: null,
        contentHtml: "<p>Should not index /blog/preview</p>",
        publishedAt: pastPub,
        noIndex: false,
      },
    },
  ];

  for (const item of excludedCases) {
    if (item.createInput) {
      const r = await executeCreateBlogPost(mock.db, adminUser, item.createInput);
      assert.equal(r.success, true, `Create failed for ${item.label}`);
      assert.equal(mock.searchDocs.has(`/blog/${item.createInput.slug}`), false, `${item.label} must NOT be indexed`);
    } else if (item.directRecord) {
      const evalRes = evaluateBlogPostForSearch(item.directRecord, { now });
      assert.equal(evalRes.eligible, false, `${item.label} must NOT be eligible`);
    }
  }
  console.log("[PASS] 5, 6 & 10. Eligible indexing, clean HTML/script/iframe stripping, taxonomies, and full exclusion checks");

  /* ── 7 & 8. Unpublish, Trash, Restore, noIndex Toggle & Slug Change Cleanup ── */
  const targetId = pubCreate.id!;
  let currentPost = mock.posts.get(targetId)!;
  const originalWpPostId = 777;
  currentPost.wpPostId = originalWpPostId; // verify WP migration field stays untouched!

  // 8a. Slug rename: btech-ai-robotics-guide -> btech-ai-robotics-2026
  const renameRes = await executeUpdateBlogPost(mock.db, adminUser, {
    id: targetId,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
    data: {
      title: "B.Tech AI & Robotics Admissions Guide 2026",
      slug: "btech-ai-robotics-2026",
      excerpt: "Updated guide.",
      contentHtml: "<p>Updated clean body text.</p>",
      contentDirty: true,
      status: BlogPostStatus.PUBLISHED,
      authorId: "author_1",
      featuredMediaId: null,
      featuredImageAlt: null,
      featuredImageCaption: null,
      publishedAt: pastPub.toISOString(),
      scheduledFor: null,
      categoryIds: ["tt_cat_adm"],
      primaryCategoryId: "tt_cat_adm",
      tagIds: ["tt_tag_ai"],
      seoTitle: null,
      seoDescription: null,
      canonicalUrl: null,
      noIndex: false,
      noFollow: false,
      ogTitle: null,
      ogDescription: null,
      ogImageUrl: null,
      twitterTitle: null,
      twitterDescription: null,
      twitterImageUrl: null,
      twitterCard: "summary_large_image",
      revisionNote: null,
    },
  });
  assert.equal(renameRes.success, true);
  assert.equal(mock.searchDocs.has("/blog/btech-ai-robotics-guide"), false, "Old slug URL must be removed after rename");
  assert.ok(mock.searchDocs.has("/blog/btech-ai-robotics-2026"), "New slug URL must be indexed after rename");
  assert.equal(currentPost.wpPostId, originalWpPostId, "BlogPost wpPostId must remain unmutated");

  // 7a. Toggle noIndex = true removes post from search
  currentPost = mock.posts.get(targetId)!;
  const noIndexToggleRes = await executeUpdateBlogPost(mock.db, adminUser, {
    id: targetId,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
    data: {
      title: currentPost.title,
      slug: currentPost.slug,
      excerpt: currentPost.excerpt,
      contentHtml: currentPost.contentHtml,
      contentDirty: false,
      status: BlogPostStatus.PUBLISHED,
      authorId: "author_1",
      featuredMediaId: null,
      featuredImageAlt: null,
      featuredImageCaption: null,
      publishedAt: pastPub.toISOString(),
      scheduledFor: null,
      categoryIds: ["tt_cat_adm"],
      primaryCategoryId: "tt_cat_adm",
      tagIds: ["tt_tag_ai"],
      seoTitle: null,
      seoDescription: null,
      canonicalUrl: null,
      noIndex: true,
      noFollow: false,
      ogTitle: null,
      ogDescription: null,
      ogImageUrl: null,
      twitterTitle: null,
      twitterDescription: null,
      twitterImageUrl: null,
      twitterCard: "summary_large_image",
      revisionNote: null,
    },
  });
  assert.equal(noIndexToggleRes.success, true);
  assert.equal(noIndexToggleRes.searchSync?.action, "removed");
  assert.equal(mock.searchDocs.has("/blog/btech-ai-robotics-2026"), false);

  // Re-enable index via noIndex=false
  currentPost = mock.posts.get(targetId)!;
  await executeUpdateBlogPost(mock.db, adminUser, {
    id: targetId,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
    data: {
      title: currentPost.title,
      slug: currentPost.slug,
      excerpt: currentPost.excerpt,
      contentHtml: currentPost.contentHtml,
      contentDirty: false,
      status: BlogPostStatus.PUBLISHED,
      authorId: "author_1",
      featuredMediaId: null,
      featuredImageAlt: null,
      featuredImageCaption: null,
      publishedAt: pastPub.toISOString(),
      scheduledFor: null,
      categoryIds: ["tt_cat_adm"],
      primaryCategoryId: "tt_cat_adm",
      tagIds: ["tt_tag_ai"],
      seoTitle: null,
      seoDescription: null,
      canonicalUrl: null,
      noIndex: false,
      noFollow: false,
      ogTitle: null,
      ogDescription: null,
      ogImageUrl: null,
      twitterTitle: null,
      twitterDescription: null,
      twitterImageUrl: null,
      twitterCard: "summary_large_image",
      revisionNote: null,
    },
  });
  assert.ok(mock.searchDocs.has("/blog/btech-ai-robotics-2026"));

  // 7b. Unpublish -> removes; Publish -> re-adds; Trash -> removes; Restore to Draft -> stays hidden
  currentPost = mock.posts.get(targetId)!;
  const unpubRes = await executeTransitionBlogStatus(mock.db, adminUser, {
    id: targetId,
    targetStatus: BlogPostStatus.DRAFT,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
  });
  assert.equal(unpubRes.success, true);
  assert.equal(mock.searchDocs.has("/blog/btech-ai-robotics-2026"), false);

  currentPost = mock.posts.get(targetId)!;
  await executeTransitionBlogStatus(mock.db, adminUser, {
    id: targetId,
    targetStatus: BlogPostStatus.PUBLISHED,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
  });
  assert.ok(mock.searchDocs.has("/blog/btech-ai-robotics-2026"));

  currentPost = mock.posts.get(targetId)!;
  const trashRes = await executeTransitionBlogStatus(mock.db, superUser, {
    id: targetId,
    targetStatus: BlogPostStatus.TRASHED,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
  });
  assert.equal(trashRes.success, true);
  assert.equal(mock.searchDocs.has("/blog/btech-ai-robotics-2026"), false);

  currentPost = mock.posts.get(targetId)!;
  const restoreFromTrash = await executeTransitionBlogStatus(mock.db, superUser, {
    id: targetId,
    targetStatus: BlogPostStatus.DRAFT,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
  });
  assert.equal(restoreFromTrash.success, true);
  assert.equal(mock.searchDocs.has("/blog/btech-ai-robotics-2026"), false, "Restoring from trash to DRAFT keeps post unindexed");

  // Re-publish and test revision restore content update sync
  currentPost = mock.posts.get(targetId)!;
  await executeTransitionBlogStatus(mock.db, superUser, {
    id: targetId,
    targetStatus: BlogPostStatus.PUBLISHED,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
  });
  const earlierRevision = mock.revisions.find(
    (r) => r.postId === targetId && r.contentHtml.includes("robotics labs")
  )!;
  assert.ok(earlierRevision);
  currentPost = mock.posts.get(targetId)!;
  const revRestoreRes = await executeRestoreBlogRevision(mock.db, superUser, {
    postId: targetId,
    revisionId: earlierRevision.id,
    expectedUpdatedAt: currentPost.updatedAt.toISOString(),
  });
  assert.equal(revRestoreRes.success, true);
  assert.ok(
    mock.searchDocs
      .get("/blog/btech-ai-robotics-2026")
      ?.content?.includes("cutting-edge robotics labs")
  );
  console.log("[PASS] 7 & 8. Slug change cleanup, noIndex toggle, unpublish, trash, and revision restore sync");

  /* ── 9. Scheduled Publishing Synchronization ── */
  const dueSchedTime = new Date(Date.now() - 5000);
  const schedCreate = await executeCreateBlogPost(mock.db, adminUser, {
    title: "Scheduled Convocation Highlights",
    slug: "scheduled-convocation-highlights",
    excerpt: "Convocation highlights for graduating students.",
    contentHtml: "<p>Convocation awards and gold medals ceremony.</p>",
    contentDirty: true,
    status: BlogPostStatus.SCHEDULED,
    authorId: "author_1",
    featuredMediaId: null,
    featuredImageAlt: null,
    featuredImageCaption: null,
    publishedAt: null,
    scheduledFor: dueSchedTime.toISOString(),
    categoryIds: ["tt_cat_adm"],
    primaryCategoryId: "tt_cat_adm",
    tagIds: [],
    seoTitle: null,
    seoDescription: null,
    canonicalUrl: null,
    noIndex: false,
    noFollow: false,
    ogTitle: null,
    ogDescription: null,
    ogImageUrl: null,
    twitterTitle: null,
    twitterDescription: null,
    twitterImageUrl: null,
    twitterCard: "summary_large_image",
    revisionNote: null,
  });
  assert.equal(schedCreate.success, true);
  assert.equal(
    mock.searchDocs.has("/blog/scheduled-convocation-highlights"),
    false,
    "SCHEDULED post must NOT be indexed before cron runs"
  );

  const cronRun = await runPublishScheduledBlogs(new Date(), mock.db);
  assert.equal(cronRun.publishedCount, 1);
  assert.equal(cronRun.searchSyncedCount, 1);
  assert.deepEqual(cronRun.searchSyncFailedIds, []);
  const cronIndexed = mock.searchDocs.get("/blog/scheduled-convocation-highlights");
  assert.ok(cronIndexed, "Cron-published post must immediately appear in search_documents");
  assert.equal(cronIndexed.createdAt.toISOString(), dueSchedTime.toISOString());

  // Taxonomy update helper test
  mock.terms.get("term_adm")!.name = "Admissions 2026";
  const taxBatch = await syncBlogPostsForTaxonomyTerm(mock.db, "tt_cat_adm");
  assert.equal(taxBatch.ok, true);
  assert.equal(
    mock.searchDocs.get("/blog/scheduled-convocation-highlights")?.subcategory,
    "Admissions 2026"
  );
  console.log("[PASS] 9. Scheduled publishing cron & taxonomy sync verified");

  /* ── 11. Repeatable & Duplicate-Safe Reindexing Without Deleting Unrelated Docs ── */
  // Seed unrelated search document + orphaned stale blog document
  mock.searchDocs.set("/programs/school-of-computer-science-and-engineering/btech-cse", {
    id: "prog-static-1",
    title: "B.Tech CSE",
    slug: "btech-cse",
    href: "/programs/school-of-computer-science-and-engineering/btech-cse",
    category: "Programs",
    subcategory: "Engineering",
    description: "CSE program",
    content: "B.Tech CSE curriculum",
    tags: ["btech", "cse"],
    createdAt: pastPub,
    updatedAt: pastPub,
  });
  mock.searchDocs.set("/blog/orphan-deleted-post", {
    id: "blog-post_deleted_999",
    title: "Old Orphan Post",
    slug: "orphan-deleted-post",
    href: "/blog/orphan-deleted-post",
    category: "Blog",
    subcategory: undefined,
    description: "Stale",
    content: "Should be pruned",
    tags: [],
    createdAt: pastPub,
    updatedAt: pastPub,
  });

  // Dry run must NOT modify searchDocs
  const drySummary = await runSearchReindex({ db: mock.db, dryRun: true, now: new Date() });
  assert.equal(drySummary.dryRun, true);
  assert.ok(mock.searchDocs.has("/blog/orphan-deleted-post"), "Dry run must not delete documents");

  // Full live reindex
  const reindex1 = await runSearchReindex({ db: mock.db, dryRun: false, now: new Date() });
  const reindex2 = await runSearchReindex({ db: mock.db, dryRun: false, now: new Date() });

  assert.equal(mock.searchDocs.has("/blog/orphan-deleted-post"), false, "Stale blog orphan must be pruned");
  assert.ok(
    mock.searchDocs.has("/programs/school-of-computer-science-and-engineering/btech-cse"),
    "Unrelated program search document must NOT be deleted"
  );
  assert.ok(reindex1.blogStats.processed >= 6);
  assert.equal(reindex1.blogStats.indexed, 2, "Exactly 2 eligible published posts indexed");
  assert.ok(reindex1.blogStats.skipped >= 4, "Draft/pending/private/noindex/future posts skipped");
  assert.equal(reindex1.blogStats.failed, 0);
  assert.equal(reindex2.blogStats.indexed, 2, "Repeated execution stays duplicate-safe");

  // Count blog docs to confirm zero duplicate entries for same post
  const blogDocCount = Array.from(mock.searchDocs.values()).filter(
    (d) => d.category === BLOG_SEARCH_CATEGORY
  ).length;
  assert.equal(blogDocCount, 2);

  // Batch sync (blogs-only mode) must also leave custom unrelated doc untouched
  mock.searchDocs.set("/custom-unrelated-entry", {
    id: "custom-unrelated",
    title: "Custom Notice",
    slug: "custom-unrelated-entry",
    href: "/custom-unrelated-entry",
    category: "General",
    subcategory: undefined,
    description: "Notice",
    content: "Unrelated notice",
    tags: [],
    createdAt: pastPub,
    updatedAt: pastPub,
  });
  const blogsOnlySummary = await runSearchReindex({
    db: mock.db,
    dryRun: false,
    blogsOnly: true,
    now: new Date(),
  });
  assert.equal(blogsOnlySummary.blogStats.indexed, 2);
  assert.ok(mock.searchDocs.has("/custom-unrelated-entry"));
  console.log("[PASS] 11. Repeatable duplicate-safe reindex, counts reporting, and unrelated doc preservation");

  /* ── 12. Search-Index Failure Handling, Logging & Retry ── */
  const loggedErrorLines: string[] = [];
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    loggedErrorLines.push(args.map((a) => String(a)).join(" "));
  };

  let failUpdateRes: Awaited<ReturnType<typeof executeUpdateBlogPost>>;
  try {
    mock.setFailUpsertOnce(true);
    currentPost = mock.posts.get(targetId)!;
    failUpdateRes = await executeUpdateBlogPost(mock.db, superUser, {
      id: targetId,
      expectedUpdatedAt: currentPost.updatedAt.toISOString(),
      data: {
        title: "Super Secret Recovery Post Title",
        slug: "recovery-slug-post",
        excerpt: "Summary after outage.",
        contentHtml: "<p>CONFIDENTIAL_BODY_TOKEN_98765 should never appear in failure log</p>",
        contentDirty: true,
        status: BlogPostStatus.PUBLISHED,
        authorId: "author_1",
        featuredMediaId: null,
        featuredImageAlt: null,
        featuredImageCaption: null,
        publishedAt: pastPub.toISOString(),
        scheduledFor: null,
        categoryIds: ["tt_cat_adm"],
        primaryCategoryId: "tt_cat_adm",
        tagIds: [],
        seoTitle: null,
        seoDescription: null,
        canonicalUrl: null,
        noIndex: false,
        noFollow: false,
        ogTitle: null,
        ogDescription: null,
        ogImageUrl: null,
        twitterTitle: null,
        twitterDescription: null,
        twitterImageUrl: null,
        twitterCard: "summary_large_image",
        revisionNote: null,
      },
    });
  } finally {
    console.error = origConsoleError;
  }

  assert.equal(failUpdateRes.success, true, "Editorial save MUST NOT fail when search sync throws");
  assert.equal(failUpdateRes.searchSync?.ok, false, "Must NOT claim indexed when search failed");
  assert.equal(failUpdateRes.searchSync?.action, "failed");
  assert.equal(failUpdateRes.searchSync?.retryable, true);
  assert.ok(
    failUpdateRes.message?.toLowerCase().includes("search index synchronization failed"),
    "Result message must honestly report search sync failure"
  );
  assert.ok(loggedErrorLines.length >= 1, "Failure must be logged, never swallowed silently");
  const combinedLog = loggedErrorLines.join("\n");
  assert.ok(combinedLog.includes(targetId), "Log must include affected postId");
  assert.ok(combinedLog.includes('"action":"update"'), "Log must include failing operation");
  assert.equal(
    combinedLog.includes("CONFIDENTIAL_BODY_TOKEN_98765"),
    false,
    "Log must NEVER leak private body content"
  );
  assert.equal(
    combinedLog.includes("leakcheck"),
    false,
    "Log must follow secret redaction"
  );

  // Also test search removal failure when trashing + safe retry
  const trashFailPostId = schedCreate.id!;
  let schedPostRow = mock.posts.get(trashFailPostId)!;
  mock.setFailDeleteOnce(true);
  console.error = (...args: unknown[]) => {
    loggedErrorLines.push(args.map((a) => String(a)).join(" "));
  };
  let failTrashRes: Awaited<ReturnType<typeof executeTransitionBlogStatus>>;
  try {
    failTrashRes = await executeTransitionBlogStatus(mock.db, superUser, {
      id: trashFailPostId,
      targetStatus: BlogPostStatus.TRASHED,
      expectedUpdatedAt: schedPostRow.updatedAt.toISOString(),
    });
  } finally {
    console.error = origConsoleError;
  }
  assert.equal(failTrashRes.success, true);
  assert.equal(failTrashRes.searchSync?.ok, false);
  assert.equal(failTrashRes.searchSync?.action, "failed");

  // Retry repairs both posts cleanly
  const retryUpsert = await retryBlogPostSearchSync(mock.db, targetId, {
    previousSlug: "btech-ai-robotics-2026",
  });
  assert.equal(retryUpsert.ok, true);
  assert.equal(retryUpsert.action, "upserted");
  assert.ok(mock.searchDocs.has("/blog/recovery-slug-post"));

  const retryRemove = await retryBlogPostSearchSync(mock.db, trashFailPostId);
  assert.equal(retryRemove.ok, true);
  assert.equal(retryRemove.action, "removed");
  assert.equal(mock.searchDocs.has("/blog/scheduled-convocation-highlights"), false);

  // Batch repair cleans up old-slug stale row even if retry had not passed previousSlug
  mock.searchDocs.set("/blog/stale-leftover", {
    id: "blog-stale-999",
    title: "Stale Leftover",
    slug: "stale-leftover",
    href: "/blog/stale-leftover",
    category: "Blog",
    subcategory: undefined,
    description: "",
    content: "",
    tags: [],
    createdAt: pastPub,
    updatedAt: pastPub,
  });
  const batchRepair = await syncBlogPostsBatch(mock.db, { pruneOrphans: true });
  assert.equal(batchRepair.ok, true);
  assert.equal(mock.searchDocs.has("/blog/stale-leftover"), false);
  assert.equal(mock.searchDocs.has("/blog/btech-ai-robotics-2026"), false);
  console.log("[PASS] 12. Failure tolerance, redacted logging with postId+operation, and reliable retry/repair");

  /* ── 13. Non-Blog Search Behavior Preservation & Extractor Safety ── */
  assert.equal(resolveCanonicalUrl("/about").canonicalUrl, "/about-us");
  assert.equal(
    resolveCanonicalUrl("/about/awards/certificate-of-excellence", {
      category: "About",
      subcategory: "Awards & Rankings",
    }).canonicalUrl,
    "/about-us#awards-ranking"
  );
  assert.equal(
    resolveCanonicalUrl("https://admissions.geetauniversity.edu.in").valid,
    true
  );
  assert.equal(
    resolveCanonicalUrl(
      "https://geetauniversity.edu.in/programs/school-of-computer-science-and-engineering/btech-cse"
    ).canonicalUrl,
    "/programs/school-of-computer-science-and-engineering/btech-cse"
  );
  assert.equal(
    extractCleanBlogSearchText(
      '<p>Hello &amp; welcome</p><script>alert(1)</script><style>body{}</style><noscript>nojs</noscript>'
    ),
    "Hello & welcome"
  );
  assert.equal(
    cleanSearchText('<script>bad()</script><p>Safe text</p>'),
    "Safe text"
  );

  // Confirm blogSync works if invoked cleanly via direct service on missing post
  const missingSync = await syncBlogPostToSearchIndex(mock.db, {
    postId: "nonexistent_post",
    operation: "manual_sync",
  });
  assert.equal(missingSync.ok, true);
  assert.equal(missingSync.action, "noop");

  // Verify searchEngine category filtering, ranking preservation & combined search with non-blog docs
  const allDocs = Array.from(mock.searchDocs.values()).map((d) => ({ ...d }));
  const blogOnlyFiltered = searchWebsite(
    "recovery",
    1,
    10,
    allDocs.filter((d) => d.category === "Blog")
  );
  assert.equal(blogOnlyFiltered.totalResults, 1);

  const btechSearch = searchWebsite("Recovery Post Outage", 1, 10, allDocs);
  assert.ok(
    btechSearch.results.some((r) => r.document.href === "/blog/recovery-slug-post"),
    "Published blog post must appear in combined site-wide search"
  );

  const awardSearch = searchWebsite("certificate of excellence", 1, 10, allDocs);
  assert.ok(awardSearch.totalResults > 0);
  assert.equal(awardSearch.results[0].document.href, "/about-us#awards-ranking");

  const stopWordOnlySearch = searchWebsite("of", 1, 10, allDocs);
  assert.equal(stopWordOnlySearch.totalResults, 0);

  const customNoticeSearch = searchWebsite("Unrelated notice", 1, 10, allDocs);
  assert.equal(customNoticeSearch.totalResults, 1);
  assert.equal(customNoticeSearch.results[0].document.href, "/custom-unrelated-entry");

  // Confirm partial non-blog DB error during full reindex does NOT prune unrelated non-blog docs
  const origNewsFindMany = (mock.db as any).newsArticle.findMany;
  try {
    (mock.db as any).newsArticle.findMany = async () => {
      throw new Error("Transient news query outage");
    };
    await runSearchReindex({ db: mock.db, dryRun: false, now: new Date() });
    assert.ok(
      mock.searchDocs.has("/custom-unrelated-entry"),
      "Non-blog docs must NOT be pruned if non-blog DB crawl had an error"
    );
  } finally {
    (mock.db as any).newsArticle.findMany = origNewsFindMany;
  }

  // Confirm protected files were untouched / public blog routes were not modified for comments/search
  const publicBlogPostPage = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/blog/[slug]/page.tsx"),
    "utf8"
  );
  assert.ok(publicBlogPostPage.includes("getPublishedBlogPostBySlug"));
  console.log("[PASS] 13. Non-blog URL resolution, search engine filtering, ranking & safety preserved");

  console.log("\nAll 13 CMS-4B verification suites passed.");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
