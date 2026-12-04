import assert from "node:assert/strict";
import {
  AdminRole,
  AuditAction,
  BlogCommentStatus,
  BlogMediaCopyStatus,
  BlogPostStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  ADMIN_BLOG_UNASSIGNED_AUTHOR,
  buildAdminBlogWhere,
  buildAdminBlogsUrl,
  parseAdminBlogFilters,
} from "../src/server/services/adminBlogs";
import {
  executeBulkBlogPostOperation,
  executeCreateBlogPost,
  executeDeleteBlogPostPermanently,
  executeDuplicateBlogPost,
  executeTransitionBlogStatus,
} from "../src/server/services/adminBlogWorkflow";
import { retryBlogPostSearchSync } from "../src/server/services/blogSearchSync";

// Strictly offline execution — never connect to remote database
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

interface MemPost {
  id: string;
  wpPostId: number | null;
  wpParentId: number | null;
  wpGuid: string | null;
  wpOriginalSlug: string | null;
  slug: string;
  postType: string;
  title: string;
  excerpt: string | null;
  contentHtml: string;
  contentFormat: string;
  hasShortcodes: boolean;
  detectedShortcodes: unknown;
  detectedBlocks: unknown;
  wpStatusRaw: string | null;
  status: BlogPostStatus;
  commentStatus: string | null;
  pingStatus: string | null;
  menuOrder: number;
  authorId: string | null;
  featuredMediaId: string | null;
  publishedAt: Date | null;
  wpModifiedAt: Date | null;
  scheduledFor: Date | null;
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
  seoPluginSource: string | null;
  legacySource: string;
  createdAt: Date;
  updatedAt: Date;
}

function createCms4CMockDb() {
  let seq = 1;
  let clockMs = Date.now() - 180_000;
  const tick = () => {
    clockMs += 1000;
    return new Date(clockMs);
  };
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const authors = new Map([
    [
      "author_wp_legacy",
      {
        id: "author_wp_legacy",
        adminUserId: "u_other_user",
        displayName: "Legacy WP Author",
        slug: "legacy-wp-author",
      },
    ],
    [
      "author_acting_admin",
      {
        id: "author_acting_admin",
        adminUserId: "u_admin",
        displayName: "Acting Admin Author",
        slug: "acting-admin-author",
      },
    ],
  ]);

  const media = new Map([
    [
      "media_verified",
      {
        id: "media_verified",
        copyStatus: BlogMediaCopyStatus.VERIFIED,
      },
    ],
  ]);

  const terms = new Map([
    ["term_adm", { id: "term_adm", name: "Admissions", slug: "admissions" }],
    ["term_eng", { id: "term_eng", name: "Engineering", slug: "engineering" }],
    ["term_ai", { id: "term_ai", name: "AI Tag", slug: "ai-tag" }],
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
  ]);

  const posts = new Map<string, MemPost>();
  const postTaxonomies: Array<{
    postId: string;
    termTaxonomyId: string;
    isPrimary: boolean;
    termOrder: number;
  }> = [];
  const revisions: Array<{
    id: string;
    postId: string;
    revisionNumber: number;
    wpRevisionId: number | null;
    wpParentPostId: number | null;
    wpPostType: string | null;
    wpStatusRaw: string | null;
    wpCreatedAt: Date | null;
    wpModifiedAt: Date | null;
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
  const postMeta: Array<{ id: string; postId: string; wpMetaId: number | null; metaKey: string; metaValue: string | null }> = [];
  const comments: Array<{ id: string; postId: string; wpCommentId: number | null; status: BlogCommentStatus }> = [];
  const settings: Array<{ id: string; featuredPostId: string | null }> = [
    { id: "default", featuredPostId: null },
  ];
  const auditLogs: Array<Record<string, unknown>> = [];
  const searchDocs = new Map<string, Record<string, unknown>>();

  let failSearchUpsertForSlug: string | null = null;

  const hydratePost = (post: MemPost) => ({
    ...post,
    taxonomies: postTaxonomies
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
      }),
  });

  const matchSearchWhere = (doc: Record<string, any>, where: any): boolean => {
    if (!where) return true;
    if (where.OR) return where.OR.some((c: any) => matchSearchWhere(doc, c));
    if (where.AND) return where.AND.every((c: any) => matchSearchWhere(doc, c));
    if (where.id) {
      if (typeof where.id === "string") {
        if (doc.id !== where.id) return false;
      } else {
        if (where.id.not !== undefined && doc.id === where.id.not) return false;
        if (typeof where.id.startsWith === "string" && !String(doc.id).startsWith(where.id.startsWith)) return false;
      }
    }
    if (where.href) {
      if (typeof where.href === "string") {
        if (doc.href !== where.href) return false;
      } else {
        if (where.href.not !== undefined && doc.href === where.href.not) return false;
        if (Array.isArray(where.href.in) && !where.href.in.includes(doc.href)) return false;
        if (typeof where.href.startsWith === "string" && !String(doc.href).startsWith(where.href.startsWith)) return false;
      }
    }
    return true;
  };

  const txClient: any = {
    blogAuthor: {
      findUnique: async ({ where }: any) => authors.get(where.id) ?? null,
      findFirst: async ({ where }: any) =>
        Array.from(authors.values()).find((a) => a.adminUserId === where.adminUserId) ?? null,
    },
    blogMedia: {
      findUnique: async ({ where }: any) => media.get(where.id) ?? null,
      update: async () => null,
    },
    blogTermTaxonomy: {
      findUnique: async ({ where }: any) => termTaxonomies.get(where.id) ?? null,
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
      findMany: async ({ where }: any) =>
        postTaxonomies.filter((r) => r.postId === where.postId),
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (let i = postTaxonomies.length - 1; i >= 0; i--) {
          if (postTaxonomies[i].postId === where.postId) {
            postTaxonomies.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        for (const row of data) {
          const exists = postTaxonomies.some(
            (r) => r.postId === row.postId && r.termTaxonomyId === row.termTaxonomyId
          );
          if (!exists) postTaxonomies.push({ ...row });
        }
        return { count: data.length };
      },
      count: async ({ where }: any) => {
        let c = 0;
        for (const rel of postTaxonomies) {
          if (rel.termTaxonomyId !== where.termTaxonomyId) continue;
          const p = posts.get(rel.postId);
          if (p && p.postType === where.post.postType && p.status === where.post.status) {
            c++;
          }
        }
        return c;
      },
    },
    blogPostMeta: {
      count: async ({ where }: any) =>
        postMeta.filter((m) => m.postId === where.postId).length,
    },
    blogComment: {
      count: async ({ where }: any) =>
        comments.filter((c) => c.postId === where.postId).length,
    },
    blogSettings: {
      count: async ({ where }: any) =>
        settings.filter((s) => s.featuredPostId === where.featuredPostId).length,
    },
    blogPostRevision: {
      findFirst: async ({ where }: any) => {
        const matches = revisions
          .filter((r) => r.postId === where.postId)
          .sort((a, b) => b.revisionNumber - a.revisionNumber);
        return matches[0] ?? null;
      },
      count: async ({ where }: any) => {
        return revisions.filter((r) => {
          if (r.postId !== where.postId) return false;
          if (where.OR) {
            return (
              r.wpRevisionId !== null ||
              r.wpParentPostId !== null ||
              r.wpCreatedAt !== null ||
              r.wpModifiedAt !== null ||
              r.wpPostType !== null ||
              r.wpStatusRaw !== null
            );
          }
          return true;
        }).length;
      },
      create: async ({ data }: any) => {
        const rev = {
          id: nextId("rev"),
          wpRevisionId: data.wpRevisionId ?? null,
          wpParentPostId: data.wpParentPostId ?? null,
          wpPostType: data.wpPostType ?? null,
          wpStatusRaw: data.wpStatusRaw ?? null,
          wpCreatedAt: data.wpCreatedAt ?? null,
          wpModifiedAt: data.wpModifiedAt ?? null,
          ...data,
          createdAt: tick(),
        };
        revisions.push(rev);
        return rev;
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (let i = revisions.length - 1; i >= 0; i--) {
          const r = revisions[i];
          if (
            r.postId === where.postId &&
            (where.wpRevisionId === undefined || r.wpRevisionId === where.wpRevisionId) &&
            (where.wpParentPostId === undefined || r.wpParentPostId === where.wpParentPostId)
          ) {
            revisions.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
    },
    blogPost: {
      findUnique: async ({ where }: any) => {
        let found: MemPost | undefined;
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
          if (where?.slug?.startsWith && !p.slug.startsWith(where.slug.startsWith)) continue;
          out.push(hydratePost(p));
        }
        return out;
      },
      create: async ({ data }: any) => {
        const now = tick();
        const created: MemPost = {
          id: data.id ?? nextId("post"),
          wpPostId: data.wpPostId ?? null,
          wpParentId: data.wpParentId ?? null,
          wpGuid: data.wpGuid ?? null,
          wpOriginalSlug: data.wpOriginalSlug ?? null,
          slug: data.slug,
          postType: data.postType ?? "post",
          title: data.title,
          excerpt: data.excerpt ?? null,
          contentHtml: data.contentHtml,
          contentFormat: data.contentFormat ?? "tiptap-html",
          hasShortcodes: Boolean(data.hasShortcodes),
          detectedShortcodes: data.detectedShortcodes ?? null,
          detectedBlocks: data.detectedBlocks ?? null,
          wpStatusRaw: data.wpStatusRaw ?? null,
          status: data.status ?? BlogPostStatus.DRAFT,
          commentStatus: data.commentStatus ?? "open",
          pingStatus: data.pingStatus ?? null,
          menuOrder: data.menuOrder ?? 0,
          authorId: data.authorId ?? null,
          featuredMediaId: data.featuredMediaId ?? null,
          publishedAt: data.publishedAt ?? null,
          wpModifiedAt: data.wpModifiedAt ?? null,
          scheduledFor: data.scheduledFor ?? null,
          seoTitle: data.seoTitle ?? null,
          seoDescription: data.seoDescription ?? null,
          canonicalUrl: data.canonicalUrl ?? null,
          noIndex: Boolean(data.noIndex),
          noFollow: Boolean(data.noFollow),
          ogTitle: data.ogTitle ?? null,
          ogDescription: data.ogDescription ?? null,
          ogImageUrl: data.ogImageUrl ?? null,
          ogType: data.ogType ?? null,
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
      deleteMany: async ({ where }: any) => {
        const existing = posts.get(where.id);
        if (!existing) return { count: 0 };
        if (where.status && existing.status !== where.status) return { count: 0 };
        if (where.wpPostId === null && existing.wpPostId !== null) return { count: 0 };
        if (where.legacySource && existing.legacySource !== where.legacySource) return { count: 0 };
        if (where.updatedAt && existing.updatedAt.getTime() !== where.updatedAt.getTime()) {
          return { count: 0 };
        }
        // Simulate DB foreign-key RESTRICT check!
        if (
          postMeta.some((m) => m.postId === where.id) ||
          comments.some((c) => c.postId === where.id) ||
          revisions.some((r) => r.postId === where.id) ||
          postTaxonomies.some((t) => t.postId === where.id)
        ) {
          throw new Error("Foreign key restrict violation: dependent records exist");
        }
        posts.delete(where.id);
        return { count: 1 };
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
      findMany: async ({ where }: any = {}) =>
        Array.from(searchDocs.values()).filter((d) => matchSearchWhere(d, where)),
      deleteMany: async ({ where }: any) => {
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
        if (failSearchUpsertForSlug && where.href === `/blog/${failSearchUpsertForSlug}`) {
          failSearchUpsertForSlug = null;
          throw new Error("Simulated bulk search upsert error");
        }
        const existing = searchDocs.get(where.href);
        if (existing) {
          const updated = { ...existing, ...update, href: where.href };
          searchDocs.set(where.href, updated);
          return updated;
        }
        const created = { ...create, href: where.href };
        searchDocs.set(where.href, created);
        return created;
      },
    },
  };

  const db = {
    ...txClient,
    $transaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => fn(txClient),
  };

  return {
    db: db as unknown as PrismaClient,
    posts,
    postTaxonomies,
    revisions,
    postMeta,
    comments,
    settings,
    terms,
    termTaxonomies,
    auditLogs,
    searchDocs,
    setFailSearchUpsertForSlug: (slug: string | null) => {
      failSearchUpsertForSlug = slug;
    },
  };
}

async function runTests() {
  console.log("==================================================");
  console.log("🧪 RUNNING CMS-4C EDITORIAL OPERATIONS TESTS");
  console.log("==================================================\n");

  /* ── 1 & 2. Advanced Filters & Combined URL/Query Builders ── */
  const baseDefaults = parseAdminBlogFilters({});
  assert.deepEqual(baseDefaults, {
    query: "",
    status: "ALL",
    category: "",
    tag: "",
    recentOnly: false,
    sort: "published_desc",
    page: 1,
  });

  const parsedAdvanced = parseAdminBlogFilters({
    q: "btech",
    status: "PUBLISHED",
    author: "legacy-wp-author",
    format: "wordpress-html",
    verify: "1",
    shortcodes: "true",
    missingMedia: "1",
    category: "engineering",
    tag: "ai-tag",
    sort: "updated_desc",
    page: "2",
  });
  assert.equal(parsedAdvanced.author, "legacy-wp-author");
  assert.equal(parsedAdvanced.contentFormat, "wordpress-html");
  assert.equal(parsedAdvanced.verifyOnly, true);
  assert.equal(parsedAdvanced.shortcodesOnly, true);
  assert.equal(parsedAdvanced.missingMediaOnly, true);
  assert.equal(parsedAdvanced.page, 2);

  const parsedBad = parseAdminBlogFilters({
    author: "../evil",
    format: "markdown-unsupported",
    verify: "0",
    shortcodes: "no",
    missingMedia: "false",
  });
  assert.equal(parsedBad.author, undefined);
  assert.equal(parsedBad.contentFormat, undefined);
  assert.equal(parsedBad.verifyOnly, undefined);

  const unassignedParsed = parseAdminBlogFilters({
    author: ADMIN_BLOG_UNASSIGNED_AUTHOR,
    format: "tiptap-html",
  });
  assert.equal(unassignedParsed.author, ADMIN_BLOG_UNASSIGNED_AUTHOR);
  assert.equal(unassignedParsed.contentFormat, "tiptap-html");

  const nextUrl = buildAdminBlogsUrl(parsedAdvanced, { page: 3 });
  assert.ok(nextUrl.includes("author=legacy-wp-author"));
  assert.ok(nextUrl.includes("format=wordpress-html"));
  assert.ok(nextUrl.includes("verify=1"));
  assert.ok(nextUrl.includes("shortcodes=1"));
  assert.ok(nextUrl.includes("missingMedia=1"));
  assert.ok(nextUrl.includes("page=3"));

  const whereCombined = buildAdminBlogWhere(parsedAdvanced);
  const whereJson = JSON.stringify(whereCombined);
  assert.ok(whereJson.includes('"author":{"is":{"slug":"legacy-wp-author"}}'));
  assert.ok(whereJson.includes('"contentFormat":"wordpress-html"'));
  assert.ok(whereJson.includes('"contains":"[VERIFY]"'));
  assert.ok(whereJson.includes('"hasShortcodes":true'));
  assert.ok(whereJson.includes('"featuredMediaId":null'));
  assert.ok(whereJson.includes('"copyStatus":"MISSING_SOURCE"'));

  const whereUnassigned = JSON.stringify(buildAdminBlogWhere(unassignedParsed));
  assert.ok(whereUnassigned.includes('"authorId":null'));
  assert.ok(whereUnassigned.includes('"contentFormat":"tiptap-html"'));
  console.log("[PASS] 1 & 2. Author, format, and review-flag filtering with combined URL & pagination support");

  /* ── Seed Posts for Bulk, Duplicate & Permanent Delete Tests ── */
  const mock = createCms4CMockDb();
  const editorUser = { id: "u_editor", role: AdminRole.EDITOR };
  const adminUser = { id: "u_admin", role: AdminRole.ADMIN };
  const superUser = { id: "u_super", role: AdminRole.SUPER_ADMIN };

  const baseSaveFields = {
    excerpt: "Short editorial summary.",
    contentHtml: "<p>Editorial content body [VERIFY]</p>",
    contentDirty: true,
    authorId: null,
    featuredMediaId: null,
    featuredImageAlt: null,
    featuredImageCaption: null,
    publishedAt: null,
    scheduledFor: null,
    categoryIds: ["tt_cat_adm"],
    primaryCategoryId: "tt_cat_adm",
    tagIds: ["tt_tag_ai"],
    seoTitle: "SEO Title",
    seoDescription: "SEO Description",
    canonicalUrl: null,
    noIndex: false,
    noFollow: false,
    ogTitle: "OG Title",
    ogDescription: "OG Desc",
    ogImageUrl: null,
    twitterTitle: null,
    twitterDescription: null,
    twitterImageUrl: null,
    twitterCard: "summary_large_image" as const,
    faqs: [
      {
        question: "What is B.Tech CSE duration?",
        answerHtml: "<p>4 years full-time.</p>",
      },
    ],
    revisionNote: null,
  };

  const d1 = await executeCreateBlogPost(mock.db, editorUser, {
    ...baseSaveFields,
    title: "Draft One Bulk",
    slug: "draft-one-bulk",
    status: BlogPostStatus.DRAFT,
  });
  const d2 = await executeCreateBlogPost(mock.db, editorUser, {
    ...baseSaveFields,
    title: "Draft Two Bulk",
    slug: "draft-two-bulk",
    status: BlogPostStatus.DRAFT,
  });
  const d3 = await executeCreateBlogPost(mock.db, editorUser, {
    ...baseSaveFields,
    title: "Draft Three Trash",
    slug: "draft-three-trash",
    status: BlogPostStatus.DRAFT,
  });
  assert.equal(d1.success && d2.success && d3.success, true);

  // Move d3 to TRASHED so we can test TRASHED -> PUBLISHED transition denial & permanent deletion
  const d3Trash = await executeTransitionBlogStatus(mock.db, adminUser, {
    id: d3.id!,
    targetStatus: BlogPostStatus.TRASHED,
    expectedUpdatedAt: mock.posts.get(d3.id!)!.updatedAt.toISOString(),
  });
  assert.equal(d3Trash.success, true);

  /* ── 3, 4, 5, 6, 7 & 15. Bulk Operations, RBAC, Partial Failures, Taxonomy Counts & Search Sync ── */
  // 6. Unauthorized bulk operations rejected for EDITOR
  const edBulkPub = await executeBulkBlogPostOperation(mock.db, editorUser, {
    action: "PUBLISH",
    items: [{ id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() }],
  });
  assert.equal(edBulkPub.success, false);
  assert.match(edBulkPub.error ?? "", /Forbidden/);

  const edBulkTrash = await executeBulkBlogPostOperation(mock.db, editorUser, {
    action: "MOVE_TO_TRASH",
    items: [{ id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() }],
  });
  assert.equal(edBulkTrash.success, false);
  assert.match(edBulkTrash.error ?? "", /Forbidden/);

  // 3, 7 & 15. Partial failure: [d1 (valid DRAFT), d3 (TRASHED -> cannot direct publish), d2 (stale timestamp)] + simulated search failure for d1
  mock.setFailSearchUpsertForSlug("draft-one-bulk");
  const partialBulkPub = await executeBulkBlogPostOperation(mock.db, adminUser, {
    action: "PUBLISH",
    items: [
      { id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() },
      { id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() }, // duplicate id deduped
      { id: d3.id!, expectedUpdatedAt: mock.posts.get(d3.id!)!.updatedAt.toISOString() }, // TRASHED cannot direct PUBLISH
      { id: d2.id!, expectedUpdatedAt: new Date(1000).toISOString() }, // stale concurrency token
    ],
  });
  assert.equal(partialBulkPub.success, false, "Batch with failures must not claim full success");
  assert.equal(partialBulkPub.partialFailure, true);
  assert.equal(partialBulkPub.totalRequested, 3, "Duplicate IDs must be deduplicated");
  assert.equal(partialBulkPub.succeededCount, 1);
  assert.equal(partialBulkPub.failedCount, 2);
  assert.deepEqual(partialBulkPub.succeededIds, [d1.id!]);
  assert.equal(partialBulkPub.results.find((r) => r.id === d3.id)?.success, false);
  assert.equal(partialBulkPub.results.find((r) => r.id === d2.id)?.conflict, true);
  assert.equal(partialBulkPub.searchSyncedCount, 0);
  assert.equal(partialBulkPub.searchSyncFailures.length, 1);
  assert.equal(partialBulkPub.searchSyncFailures[0].postId, d1.id!);
  assert.equal(mock.posts.get(d1.id!)?.status, BlogPostStatus.PUBLISHED);
  assert.equal(mock.posts.get(d2.id!)?.status, BlogPostStatus.DRAFT);

  // Retry search sync repairs d1 into search_documents
  const retrySync = await retryBlogPostSearchSync(mock.db, d1.id!);
  assert.equal(retrySync.ok, true);
  assert.ok(mock.searchDocs.has("/blog/draft-one-bulk"));

  // Publish d2 cleanly -> both d1 and d2 published -> taxonomy count == 2
  const pubD2 = await executeBulkBlogPostOperation(mock.db, adminUser, {
    action: "PUBLISH",
    items: [{ id: d2.id!, expectedUpdatedAt: mock.posts.get(d2.id!)!.updatedAt.toISOString() }],
  });
  assert.equal(pubD2.success, true);
  assert.equal(pubD2.searchSyncedCount, 1);
  assert.equal(mock.termTaxonomies.get("tt_cat_adm")?.count, 2);
  assert.equal(mock.termTaxonomies.get("tt_tag_ai")?.count, 2);

  // 5. Bulk ASSIGN_CATEGORY preserves existing primary category (tt_cat_adm) & existing tag (tt_tag_ai)
  const invalidCatRes = await executeBulkBlogPostOperation(mock.db, adminUser, {
    action: "ASSIGN_CATEGORY",
    items: [{ id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() }],
    categoryId: "tt_tag_ai", // tag, NOT category!
  });
  assert.equal(invalidCatRes.success, false);

  const bulkCatRes = await executeBulkBlogPostOperation(mock.db, adminUser, {
    action: "ASSIGN_CATEGORY",
    items: [
      { id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() },
      { id: d2.id!, expectedUpdatedAt: mock.posts.get(d2.id!)!.updatedAt.toISOString() },
    ],
    categoryId: "tt_cat_eng",
  });
  assert.equal(bulkCatRes.success, true);
  assert.equal(bulkCatRes.succeededCount, 2);
  assert.equal(mock.termTaxonomies.get("tt_cat_eng")?.count, 2);

  const d1TaxLinks = mock.postTaxonomies.filter((t) => t.postId === d1.id);
  assert.equal(d1TaxLinks.find((t) => t.termTaxonomyId === "tt_cat_adm")?.isPrimary, true, "Primary category must remain preserved");
  assert.equal(d1TaxLinks.find((t) => t.termTaxonomyId === "tt_cat_eng")?.isPrimary, false, "Newly assigned category must not overwrite primary");
  assert.ok(d1TaxLinks.some((t) => t.termTaxonomyId === "tt_tag_ai"), "Unrelated tag must be preserved");
  assert.ok(
    (mock.searchDocs.get("/blog/draft-one-bulk")?.tags as string[])?.includes("Engineering"),
    "Published post search doc must reflect assigned category"
  );

  // 4. Bulk ARCHIVE (d1) & MOVE_TO_TRASH (d2) -> removes both from search & decrements published taxonomy counts
  const bulkArch = await executeBulkBlogPostOperation(mock.db, superUser, {
    action: "ARCHIVE",
    items: [{ id: d1.id!, expectedUpdatedAt: mock.posts.get(d1.id!)!.updatedAt.toISOString() }],
  });
  assert.equal(bulkArch.success, true);
  assert.equal(mock.posts.get(d1.id!)?.status, BlogPostStatus.ARCHIVED);
  assert.equal(mock.searchDocs.has("/blog/draft-one-bulk"), false);

  const bulkTrash = await executeBulkBlogPostOperation(mock.db, superUser, {
    action: "MOVE_TO_TRASH",
    items: [{ id: d2.id!, expectedUpdatedAt: mock.posts.get(d2.id!)!.updatedAt.toISOString() }],
  });
  assert.equal(bulkTrash.success, true);
  assert.equal(mock.posts.get(d2.id!)?.status, BlogPostStatus.TRASHED);
  assert.equal(mock.searchDocs.has("/blog/draft-two-bulk"), false);

  // Bulk MOVE_TO_DRAFT restores trashed d2 to DRAFT
  const bulkToDraft = await executeBulkBlogPostOperation(mock.db, superUser, {
    action: "MOVE_TO_DRAFT",
    items: [{ id: d2.id!, expectedUpdatedAt: mock.posts.get(d2.id!)!.updatedAt.toISOString() }],
  });
  assert.equal(bulkToDraft.success, true);
  assert.equal(mock.posts.get(d2.id!)?.status, BlogPostStatus.DRAFT);
  assert.equal(mock.termTaxonomies.get("tt_cat_eng")?.count, 0);
  console.log("[PASS] 3, 4, 5, 6, 7 & 15. Bulk operations, RBAC, partial failures, primary preservation & search sync");

  /* ── 8, 9 & 10. Duplicate as Draft (Preservation, Collisions, Zero WP Provenance) ── */
  const wpRawHtml = '<!-- wp:paragraph --><p>Legacy WP body [custom-shortcode]</p><!-- /wp:paragraph -->';
  const wpSource = await txCreateDirectWpPost(mock, {
    slug: "wordpress-original-post",
    title: "Legacy WP Campus Story",
    contentHtml: wpRawHtml,
  });

  const dup1 = await executeDuplicateBlogPost(mock.db, adminUser, { id: wpSource.id });
  assert.equal(dup1.success, true);
  assert.equal(dup1.slug, "wordpress-original-post-copy");
  assert.notEqual(dup1.id, wpSource.id);
  const dup1Row = mock.posts.get(dup1.id!)!;
  assert.equal(dup1Row.status, BlogPostStatus.DRAFT);
  assert.equal(dup1Row.publishedAt, null);
  assert.equal(dup1Row.scheduledFor, null);
  assert.equal(dup1Row.title, "Legacy WP Campus Story (Copy)");
  assert.equal(dup1Row.excerpt, wpSource.excerpt);
  assert.equal(dup1Row.contentHtml, wpRawHtml, "WordPress HTML must not be rewritten on duplicate");
  assert.equal(dup1Row.contentFormat, "wordpress-html", "Content format must be preserved");
  assert.equal(dup1Row.seoTitle, wpSource.seoTitle);
  assert.equal(dup1Row.seoDescription, wpSource.seoDescription);
  assert.equal(dup1Row.featuredMediaId, "media_verified");
  assert.ok(JSON.stringify(dup1Row.structuredData).includes("What is FAQ 1?"));
  assert.equal(JSON.stringify(dup1Row.structuredData).includes("yoast-wp-id"), false);

  // Zero WP provenance / account inheritance checks
  assert.equal(dup1Row.wpPostId, null);
  assert.equal(dup1Row.wpParentId, null);
  assert.equal(dup1Row.wpGuid, null);
  assert.equal(dup1Row.wpOriginalSlug, null);
  assert.equal(dup1Row.wpStatusRaw, null);
  assert.equal(dup1Row.wpModifiedAt, null);
  assert.equal(dup1Row.canonicalUrl, null);
  assert.equal(dup1Row.legacySource, "nextjs-cms");
  assert.equal(dup1Row.authorId, "author_acting_admin", "Must not inherit WP/foreign author account");

  // Taxonomies preserved on duplicate, published counts unaffected
  const dupTax = mock.postTaxonomies.filter((t) => t.postId === dup1Row.id);
  assert.equal(dupTax.length, 2);
  assert.equal(dupTax.find((t) => t.termTaxonomyId === "tt_cat_adm")?.isPrimary, true);

  // Initial revision #1 created fresh; WP revisions/comments/meta NOT copied
  const dupRevs = mock.revisions.filter((r) => r.postId === dup1Row.id);
  assert.equal(dupRevs.length, 1);
  assert.equal(dupRevs[0].wpRevisionId, null);
  assert.equal(mock.comments.filter((c) => c.postId === dup1Row.id).length, 0);
  assert.equal(mock.postMeta.filter((m) => m.postId === dup1Row.id).length, 0);

  // 9. Slug collision generates -copy-2
  const dup2 = await executeDuplicateBlogPost(mock.db, adminUser, { id: wpSource.id });
  assert.equal(dup2.success, true);
  assert.equal(dup2.slug, "wordpress-original-post-copy-2");

  // Duplicate authorization: EDITOR cannot duplicate PRIVATE post
  const privPost = await executeCreateBlogPost(mock.db, adminUser, {
    ...baseSaveFields,
    title: "Secret Private Post",
    slug: "secret-private-post",
    status: BlogPostStatus.PRIVATE,
  });
  const edDupPriv = await executeDuplicateBlogPost(mock.db, editorUser, { id: privPost.id! });
  assert.equal(edDupPriv.success, false);
  assert.match(edDupPriv.error ?? "", /Forbidden/);
  console.log("[PASS] 8, 9 & 10. Duplicate to draft preservation, slug collision handling & zero WP provenance");

  /* ── 11, 12, 13 & 14. Permanent Deletion Safety & Eligibility ── */
  // 11. Non-trashed post refused; EDITOR refused
  const nonTrashedDel = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: d2.id!, // currently DRAFT
    expectedUpdatedAt: mock.posts.get(d2.id!)!.updatedAt.toISOString(),
  });
  assert.equal(nonTrashedDel.success, false);
  assert.match(nonTrashedDel.error ?? "", /Only trashed/);

  const edPermDel = await executeDeleteBlogPostPermanently(mock.db, editorUser, {
    id: d3.id!,
    expectedUpdatedAt: mock.posts.get(d3.id!)!.updatedAt.toISOString(),
  });
  assert.equal(edPermDel.success, false);
  assert.match(edPermDel.error ?? "", /Forbidden/);

  // 12. Migrated WordPress post refused even when TRASHED
  await executeTransitionBlogStatus(mock.db, superUser, {
    id: wpSource.id,
    targetStatus: BlogPostStatus.TRASHED,
    expectedUpdatedAt: mock.posts.get(wpSource.id)!.updatedAt.toISOString(),
  });
  const wpPermDel = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: wpSource.id,
    expectedUpdatedAt: mock.posts.get(wpSource.id)!.updatedAt.toISOString(),
  });
  assert.equal(wpPermDel.success, false);
  assert.match(wpPermDel.error ?? "", /Migrated WordPress posts cannot/);

  // Even wpPostId === null with legacy WP provenance refused
  const provenancePost = await txCreateSyntheticProvenancePost(mock);
  const provDel = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: provenancePost.id,
    expectedUpdatedAt: provenancePost.updatedAt.toISOString(),
  });
  assert.equal(provDel.success, false);
  assert.match(provDel.error ?? "", /WordPress migration provenance/);

  // 13. CMS-created trashed post (`wpPostId: null`, `legacySource: "nextjs-cms"`) with unsafe dependent records MUST be refused!
  // 13a. Post with comment
  const commentPost = await executeCreateBlogPost(mock.db, editorUser, {
    ...baseSaveFields,
    title: "Post With Comment",
    slug: "post-with-comment",
    status: BlogPostStatus.DRAFT,
  });
  await executeTransitionBlogStatus(mock.db, adminUser, {
    id: commentPost.id!,
    targetStatus: BlogPostStatus.TRASHED,
    expectedUpdatedAt: mock.posts.get(commentPost.id!)!.updatedAt.toISOString(),
  });
  mock.comments.push({
    id: "cmt_1",
    postId: commentPost.id!,
    wpCommentId: null,
    status: BlogCommentStatus.PENDING,
  });
  const delWithComment = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: commentPost.id!,
    expectedUpdatedAt: mock.posts.get(commentPost.id!)!.updatedAt.toISOString(),
  });
  assert.equal(delWithComment.success, false);
  assert.match(delWithComment.error ?? "", /comment/);
  assert.ok(mock.posts.has(commentPost.id!));

  // 13b. Post with BlogPostMeta
  mock.comments.length = 0;
  mock.postMeta.push({
    id: "pm_1",
    postId: commentPost.id!,
    wpMetaId: 5001,
    metaKey: "_yoast_test",
    metaValue: "preserved",
  });
  const delWithMeta = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: commentPost.id!,
    expectedUpdatedAt: mock.posts.get(commentPost.id!)!.updatedAt.toISOString(),
  });
  assert.equal(delWithMeta.success, false);
  assert.match(delWithMeta.error ?? "", /metadata/);

  // 13c. Post referenced in BlogSettings.featuredPostId
  mock.postMeta.length = 0;
  mock.settings[0].featuredPostId = commentPost.id!;
  const delFeatured = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: commentPost.id!,
    expectedUpdatedAt: mock.posts.get(commentPost.id!)!.updatedAt.toISOString(),
  });
  assert.equal(delFeatured.success, false);
  assert.match(delFeatured.error ?? "", /Featured Post/);

  // 13d. Post with WP-origin revision
  mock.settings[0].featuredPostId = null;
  mock.revisions.push({
    id: "rev_wp_injected",
    postId: commentPost.id!,
    revisionNumber: 99,
    wpRevisionId: 8899,
    wpParentPostId: null,
    wpPostType: "revision",
    wpStatusRaw: "inherit",
    wpCreatedAt: new Date(),
    wpModifiedAt: new Date(),
    title: "WP rev",
    slug: null,
    excerpt: null,
    contentHtml: "<p>Old</p>",
    note: null,
    authorId: null,
    createdByAdminId: null,
    snapshot: {},
    createdAt: new Date(),
  });
  const delWpRev = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: commentPost.id!,
    expectedUpdatedAt: mock.posts.get(commentPost.id!)!.updatedAt.toISOString(),
  });
  assert.equal(delWpRev.success, false);
  assert.match(delWpRev.error ?? "", /revision/);

  // 14. Genuinely eligible CMS-only trashed post (`d3`) deletes cleanly inside transaction
  mock.searchDocs.set("/blog/draft-three-trash", {
    id: "blog-post_stale_d3",
    href: "/blog/draft-three-trash",
  });
  const auditBefore = mock.auditLogs.length;
  const eligibleDel = await executeDeleteBlogPostPermanently(mock.db, superUser, {
    id: d3.id!,
    expectedUpdatedAt: mock.posts.get(d3.id!)!.updatedAt.toISOString(),
  });
  assert.equal(eligibleDel.success, true, `Expected deletion to succeed, got: ${eligibleDel.error}`);
  assert.equal(mock.posts.has(d3.id!), false);
  assert.equal(mock.revisions.some((r) => r.postId === d3.id), false);
  assert.equal(mock.postTaxonomies.some((t) => t.postId === d3.id), false);
  assert.ok(mock.termTaxonomies.has("tt_cat_adm"), "Category termTaxonomy record must remain intact");
  assert.equal(mock.searchDocs.has("/blog/draft-three-trash"), false);
  assert.equal(mock.auditLogs.length, auditBefore + 1);
  assert.equal(mock.auditLogs[mock.auditLogs.length - 1].action, AuditAction.DELETE);
  console.log("[PASS] 11, 12, 13 & 14. Non-trashed, WP-provenance & unsafe-dependency guards + clean CMS deletion");

  console.log("\nAll 15 CMS-4C verification suites passed.");
}

async function txCreateDirectWpPost(
  mock: ReturnType<typeof createCms4CMockDb>,
  params: { slug: string; title: string; contentHtml: string }
): Promise<MemPost> {
  const created = (await (mock.db as any).blogPost.create({
    data: {
      wpPostId: 2048,
      wpParentId: 0,
      wpGuid: "https://blog.geetauniversity.edu.in/?p=2048",
      wpOriginalSlug: params.slug,
      wpStatusRaw: "publish",
      wpModifiedAt: new Date("2025-10-01T00:00:00Z"),
      legacySource: "wordpress-blog-a",
      postType: "post",
      title: params.title,
      slug: params.slug,
      excerpt: "Legacy WP excerpt",
      contentHtml: params.contentHtml,
      contentFormat: "wordpress-html",
      hasShortcodes: true,
      status: BlogPostStatus.PUBLISHED,
      publishedAt: new Date("2025-10-01T00:00:00Z"),
      authorId: "author_wp_legacy",
      featuredMediaId: "media_verified",
      seoTitle: "WP SEO Title",
      seoDescription: "WP SEO Description",
      canonicalUrl: "https://blog.geetauniversity.edu.in/" + params.slug + "/",
      seoPluginSource: "rankmath",
      structuredData: {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "@id": "yoast-wp-id-should-not-copy",
        mainEntity: [
          {
            "@type": "Question",
            name: "What is FAQ 1?",
            acceptedAnswer: { "@type": "Answer", text: "<p>Verified FAQ answer</p>" },
          },
        ],
      },
    },
  })) as MemPost;

  mock.postTaxonomies.push(
    { postId: created.id, termTaxonomyId: "tt_cat_adm", isPrimary: true, termOrder: 0 },
    { postId: created.id, termTaxonomyId: "tt_tag_ai", isPrimary: false, termOrder: 0 }
  );
  mock.postMeta.push({
    id: "wp_meta_1",
    postId: created.id,
    wpMetaId: 9001,
    metaKey: "_wp_old_slug",
    metaValue: params.slug,
  });
  mock.comments.push({
    id: "wp_cmt_1",
    postId: created.id,
    wpCommentId: 500,
    status: BlogCommentStatus.APPROVED,
  });
  mock.revisions.push({
    id: "wp_rev_1",
    postId: created.id,
    revisionNumber: 1,
    wpRevisionId: 3001,
    wpParentPostId: 2048,
    wpPostType: "revision",
    wpStatusRaw: "inherit",
    wpCreatedAt: new Date("2025-10-01T00:00:00Z"),
    wpModifiedAt: new Date("2025-10-01T00:00:00Z"),
    title: params.title,
    slug: params.slug,
    excerpt: null,
    contentHtml: params.contentHtml,
    note: null,
    authorId: "author_wp_legacy",
    createdByAdminId: null,
    snapshot: {},
    createdAt: new Date("2025-10-01T00:00:00Z"),
  });

  return created;
}

async function txCreateSyntheticProvenancePost(
  mock: ReturnType<typeof createCms4CMockDb>
): Promise<MemPost> {
  return (await (mock.db as any).blogPost.create({
    data: {
      wpPostId: null,
      wpGuid: "https://blog.geetauniversity.edu.in/?p=orphan-guid",
      legacySource: "wordpress-blog-a",
      postType: "post",
      title: "Synthetic Provenance Post",
      slug: "synthetic-provenance-post",
      contentHtml: "<p>Provenance</p>",
      contentFormat: "wordpress-html",
      status: BlogPostStatus.TRASHED,
    },
  })) as MemPost;
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
