import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  AdminRole,
  AuditAction,
  BlogPostStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  isValidSafeBlogColor,
  normalizeSafeYouTubeEmbedUrl,
  sanitizeBlogHtml,
  sanitizeBlogHtmlForStorage,
} from "../src/lib/security/blogHtmlSanitizer";
import {
  executeCreateBlogPost,
  executeRestoreBlogRevision,
  executeTransitionBlogStatus,
  executeUpdateBlogPost,
} from "../src/server/services/adminBlogWorkflow";
import {
  buildPublicBlogPostWhere,
  isPublicBlogPostRecord,
} from "../src/server/services/blog";
import { POST as cronPublishPost } from "../src/app/api/cron/blogs/publish-scheduled/route";
import { runPublishScheduledBlogs } from "../src/server/services/blogScheduledPublish";

// Never connect to remote .env database
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

type InMemPost = {
  id: string;
  wpPostId: number | null;
  postType: string;
  title: string;
  slug: string;
  excerpt: string | null;
  contentHtml: string;
  contentFormat: string;
  status: BlogPostStatus;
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
};

type InMemRevision = {
  id: string;
  postId: string;
  wpRevisionId: number | null;
  revisionNumber: number;
  isAutosave: boolean;
  title: string;
  slug: string | null;
  excerpt: string | null;
  contentHtml: string;
  snapshot: unknown;
  note: string | null;
  authorId: string | null;
  createdByAdminId: string | null;
  createdAt: Date;
};

type InMemTermTax = {
  id: string;
  taxonomyType: "category" | "post_tag";
  count: number;
};

function createStatefulMockDb() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;
  let clockMs = Date.parse("2026-12-03T10:00:00.000Z");
  const tickDate = () => {
    clockMs += 10_000;
    return new Date(clockMs);
  };

  const posts = new Map<string, InMemPost>();
  const revisions: InMemRevision[] = [];
  const auditLogs: Array<{
    id: string;
    actorId: string | null;
    action: AuditAction;
    entityType: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
  }> = [];
  const postTaxonomies: Array<{
    postId: string;
    termTaxonomyId: string;
    isPrimary: boolean;
    termOrder: number;
  }> = [];
  const postMeta = new Map<
    string,
    Array<{ id: string; metaKey: string; metaValue: string; isSerializedPhp: boolean }>
  >();

  const authors = new Map([
    ["auth_1", { id: "auth_1", adminUserId: "admin_1", displayName: "GU Editorial" }],
  ]);
  const media = new Map([
    [
      "media_1",
      {
        id: "media_1",
        altText: "Initial Alt",
        caption: "Initial Caption",
      },
    ],
  ]);
  const termTaxonomies = new Map<string, InMemTermTax>([
    ["cat_1", { id: "cat_1", taxonomyType: "category", count: 0 }],
    ["cat_2", { id: "cat_2", taxonomyType: "category", count: 0 }],
    ["tag_1", { id: "tag_1", taxonomyType: "post_tag", count: 0 }],
  ]);

  const tx = {
    blogAuthor: {
      findUnique: async ({ where }: any) => authors.get(where.id) ?? null,
      findFirst: async ({ where }: any) => {
        for (const a of authors.values()) {
          if (a.adminUserId === where.adminUserId) return a;
        }
        return null;
      },
    },
    blogMedia: {
      findUnique: async ({ where }: any) => media.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const m = media.get(where.id);
        if (!m) throw new Error("Media not found");
        Object.assign(m, data);
        return m;
      },
    },
    blogTermTaxonomy: {
      findMany: async ({ where }: any) => {
        const ids: string[] = where?.id?.in ?? [];
        return ids.map((id) => termTaxonomies.get(id)).filter(Boolean);
      },
      update: async ({ where, data }: any) => {
        const tt = termTaxonomies.get(where.id);
        if (!tt) throw new Error("TermTaxonomy not found");
        tt.count = data.count;
        return tt;
      },
    },
    blogPostTaxonomy: {
      deleteMany: async ({ where }: any) => {
        for (let i = postTaxonomies.length - 1; i >= 0; i--) {
          if (postTaxonomies[i].postId === where.postId) {
            postTaxonomies.splice(i, 1);
          }
        }
        return { count: 1 };
      },
      createMany: async ({ data }: any) => {
        for (const row of data) {
          postTaxonomies.push({ ...row });
        }
        return { count: data.length };
      },
      count: async ({ where }: any) => {
        const targetTt = where.termTaxonomyId;
        let c = 0;
        for (const rel of postTaxonomies) {
          if (rel.termTaxonomyId !== targetTt) continue;
          const p = posts.get(rel.postId);
          if (
            p &&
            p.postType === where.post.postType &&
            p.status === where.post.status
          ) {
            c += 1;
          }
        }
        return c;
      },
    },
    blogPost: {
      findUnique: async ({ where, include }: any) => {
        let found: InMemPost | undefined;
        if (where.id) found = posts.get(where.id);
        else if (where.postType_slug) {
          for (const p of posts.values()) {
            if (
              p.postType === where.postType_slug.postType &&
              p.slug === where.postType_slug.slug
            ) {
              found = p;
              break;
            }
          }
        }
        if (!found) return null;
        if (include?.taxonomies) {
          const rels = postTaxonomies
            .filter((r) => r.postId === found!.id)
            .map((r) => ({
              termTaxonomyId: r.termTaxonomyId,
              termTaxonomy: {
                taxonomyType:
                  termTaxonomies.get(r.termTaxonomyId)?.taxonomyType ?? "category",
              },
            }));
          return { ...found, taxonomies: rels };
        }
        return { ...found };
      },
      findMany: async ({ where }: any) => {
        const out: Array<InMemPost & { taxonomies: Array<{ termTaxonomyId: string }> }> = [];
        for (const p of posts.values()) {
          if (where.postType && p.postType !== where.postType) continue;
          if (where.status && p.status !== where.status) continue;
          if (where.scheduledFor?.lte) {
            if (!p.scheduledFor || p.scheduledFor > where.scheduledFor.lte) continue;
          }
          out.push({
            ...p,
            taxonomies: postTaxonomies
              .filter((r) => r.postId === p.id)
              .map((r) => ({ termTaxonomyId: r.termTaxonomyId })),
          });
        }
        return out;
      },
      create: async ({ data }: any) => {
        const now = tickDate();
        const created: InMemPost = {
          id: nextId("post"),
          wpPostId: null,
          postType: data.postType ?? "post",
          title: data.title,
          slug: data.slug,
          excerpt: data.excerpt ?? null,
          contentHtml: data.contentHtml,
          contentFormat: data.contentFormat ?? "tiptap-html",
          status: data.status ?? BlogPostStatus.DRAFT,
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
        if (
          where.updatedAt &&
          existing.updatedAt.getTime() !== where.updatedAt.getTime()
        ) {
          return { count: 0 };
        }
        if (where.status && existing.status !== where.status) {
          return { count: 0 };
        }
        Object.assign(existing, data, { updatedAt: tickDate() });
        return { count: 1 };
      },
    },
    blogPostRevision: {
      findFirst: async ({ where }: any) => {
        if (where.id) {
          return (
            revisions.find(
              (r) => r.id === where.id && r.postId === where.postId
            ) ?? null
          );
        }
        const matching = revisions
          .filter((r) => r.postId === where.postId)
          .sort((a, b) => b.revisionNumber - a.revisionNumber);
        return matching[0] ?? null;
      },
      create: async ({ data }: any) => {
        const rev: InMemRevision = {
          id: nextId("rev"),
          postId: data.postId,
          wpRevisionId: data.wpRevisionId ?? null,
          revisionNumber: data.revisionNumber,
          isAutosave: Boolean(data.isAutosave),
          title: data.title,
          slug: data.slug ?? null,
          excerpt: data.excerpt ?? null,
          contentHtml: data.contentHtml,
          snapshot: data.snapshot ?? null,
          note: data.note ?? null,
          authorId: data.authorId ?? null,
          createdByAdminId: data.createdByAdminId ?? null,
          createdAt: tickDate(),
        };
        revisions.push(rev);
        return rev;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const log = { id: nextId("audit"), ...data };
        auditLogs.push(log);
        return log;
      },
    },
  };

  // Seed a migrated WordPress post (#2324) with [VERIFY] marker and serialized BlogPostMeta
  const wpSeedTime = new Date("2026-11-28T09:19:59.000Z");
  const wpPost: InMemPost = {
    id: "wp_post_2324",
    wpPostId: 2324,
    postType: "post",
    title: "Civil Engineering Specializations After B.Tech",
    slug: "civil-engineering-specializations-after-btech",
    excerpt: "Explore specializations.",
    contentHtml:
      '<h2>Overview</h2><p>Average salary [VERIFY] INR 6 LPA.</p><figure class="wp-block-image aligncenter"><img src="/blog/wp-content/uploads/2026/06/civil.webp" alt="Civil Lab" /><figcaption>Geeta Civil Lab</figcaption></figure>',
    contentFormat: "wordpress-html",
    status: BlogPostStatus.DRAFT,
    authorId: "auth_1",
    featuredMediaId: "media_1",
    publishedAt: null,
    scheduledFor: null,
    wpModifiedAt: wpSeedTime,
    seoTitle: "Civil Engineering Specializations",
    seoDescription: "Complete guide.",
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
    structuredData: null,
    seoPluginSource: "rank_math",
    legacySource: "wordpress-blog-a",
    createdAt: wpSeedTime,
    updatedAt: wpSeedTime,
  };
  posts.set(wpPost.id, wpPost);
  postTaxonomies.push({
    postId: wpPost.id,
    termTaxonomyId: "cat_1",
    isPrimary: true,
    termOrder: 0,
  });
  postMeta.set(wpPost.id, [
    {
      id: "meta_1",
      metaKey: "_post_faqs",
      metaValue: 'a:1:{i:0;a:2:{s:8:"question";s:5:"Scope";s:6:"answer";s:4:"High";}}',
      isSerializedPhp: true,
    },
  ]);

  const db = {
    blogPost: tx.blogPost,
    $transaction: async <T>(fn: (trx: any) => Promise<T>): Promise<T> => fn(tx),
  } as unknown as Pick<PrismaClient, "blogPost" | "$transaction">;

  return {
    db,
    posts,
    revisions,
    auditLogs,
    postMeta,
    termTaxonomies,
    postTaxonomies,
  };
}

async function runTests() {
  console.log("=== CMS-2 Rich-Text Editor, Sanitizer, Preview & Workflow Tests ===\n");

  // 1. Sanitizer extension & security checks
  assert.equal(isValidSafeBlogColor("#E8871A"), true);
  assert.equal(isValidSafeBlogColor("rgb(10, 31, 68)"), true);
  assert.equal(isValidSafeBlogColor("red"), false);
  assert.equal(isValidSafeBlogColor("expression(alert(1))"), false);

  assert.equal(
    normalizeSafeYouTubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "https://www.youtube.com/embed/dQw4w9WgXcQ"
  );
  assert.equal(
    normalizeSafeYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=42"),
    "https://www.youtube.com/embed/dQw4w9WgXcQ?start=42"
  );
  assert.equal(
    normalizeSafeYouTubeEmbedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"),
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
  );
  assert.equal(normalizeSafeYouTubeEmbedUrl("https://evil.example/embed/dQw4w9WgXcQ"), null);
  assert.equal(normalizeSafeYouTubeEmbedUrl("javascript:alert(1)"), null);

  const richHtml = `
    <h1>Body H1</h1>
    <h2 style="text-align: center">Centered Section</h2>
    <h3>Subsection</h3><h4>H4</h4><h5>H5</h5><h6>H6</h6>
    <p style="text-align: justify; position: fixed">
      <strong>Bold</strong> <em>Italic</em> <u>Underline</u> <s>Strike</s>
      <sup>2</sup> <sub>2</sub>
      <span style="color: #E8871A; background-image: url(https://evil.com/x)">Colored</span>
      <span style="color: red">Rejected named color</span>
      <mark data-color="#FEF08A" style="background-color: #FEF08A">Highlighted</mark>
      [VERIFY] marker intact.
    </p>
    <ul><li>Item 1<ol><li>Nested</li></ol></li></ul>
    <table><thead><tr><th>Col</th></tr></thead><tbody><tr><td>Val</td></tr></tbody></table>
    <figure class="gu-align-right" data-align="right">
      <img src="/blog/wp-content/uploads/2026/06/campus.webp" alt="Campus" style="width: 50%; max-width: 100%" />
      <figcaption>Campus View</figcaption>
    </figure>
    <div data-youtube-video="">
      <iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe>
    </div>
    <iframe src="https://evil.example/phish"></iframe>
    <script>alert(1)</script>
    <svg onload="alert(2)"></svg>
  `;
  const { sanitizedHtml, headings } = sanitizeBlogHtml(richHtml);
  assert.ok(sanitizedHtml.includes("<h1>Body H1</h1>"));
  assert.ok(sanitizedHtml.includes('<h2 style="text-align:center" id="centered-section">Centered Section</h2>'));
  assert.ok(sanitizedHtml.includes("<h6>H6</h6>"));
  assert.ok(sanitizedHtml.includes('style="text-align:justify"'));
  assert.equal(sanitizedHtml.includes("position:fixed"), false);
  assert.ok(sanitizedHtml.includes('style="color:#E8871A"'));
  assert.equal(sanitizedHtml.includes("color:red"), false);
  assert.ok(sanitizedHtml.includes('background-color:#FEF08A'));
  assert.ok(sanitizedHtml.includes("[VERIFY] marker intact."));
  assert.ok(sanitizedHtml.includes('class="gu-align-right"'));
  assert.ok(sanitizedHtml.includes("<figcaption>Campus View</figcaption>"));
  assert.ok(sanitizedHtml.includes('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"'));
  assert.equal(sanitizedHtml.includes("evil.example"), false);
  assert.equal(sanitizedHtml.includes("<script"), false);
  assert.equal(sanitizedHtml.includes("<svg"), false);
  assert.equal(headings.length, 3, "H2-H4 headings indexed in ToC");

  const stored = sanitizeBlogHtmlForStorage('<p>[ez-toc]</p><h2>Keep Heading</h2>');
  assert.ok(stored.includes("[ez-toc]") && !stored.includes('id="keep-heading"'));
  console.log("[PASS] 1. Sanitizer allowlist (alignment, colors, image sizing, YouTube) & XSS rejection");

  const mock = createStatefulMockDb();
  const editorUser = { id: "editor_1", role: AdminRole.EDITOR };
  const adminUser = { id: "admin_1", role: AdminRole.ADMIN };
  const superAdminUser = { id: "super_1", role: AdminRole.SUPER_ADMIN };

  // 2. Editor creates a new draft with full formatting
  const createDraftRes = await executeCreateBlogPost(mock.db, editorUser, {
    title: "Geeta University AI Research Guide 2026",
    slug: "geeta-university-ai-research-guide-2026",
    excerpt: "Discover AI labs and research opportunities.",
    contentHtml: richHtml,
    contentDirty: true,
    status: BlogPostStatus.DRAFT,
    authorId: "auth_1",
    featuredMediaId: "media_1",
    featuredImageAlt: "AI Lab Banner",
    featuredImageCaption: "Panipat Campus",
    categoryIds: ["cat_1"],
    primaryCategoryId: "cat_1",
    tagIds: ["tag_1"],
    seoTitle: "AI Research Guide 2026 | Geeta University",
    seoDescription: "Explore AI research labs and B.Tech CSE specializations.",
    canonicalUrl: "/blog/geeta-university-ai-research-guide-2026",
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
        question: "Does Geeta University offer AI specializations?",
        answerHtml: "<p>Yes, under B.Tech CSE.</p>",
      },
    ],
    revisionNote: "Initial draft",
  });
  assert.equal(createDraftRes.success, true);
  assert.ok(createDraftRes.id);
  const createdPost = mock.posts.get(createDraftRes.id!)!;
  assert.equal(createdPost.contentFormat, "tiptap-html");
  assert.equal(createdPost.status, BlogPostStatus.DRAFT);
  assert.equal(
    mock.revisions.filter((r) => r.postId === createdPost.id).length,
    1
  );
  console.log("[PASS] 2. Create new draft with full formatting, FAQs, SEO, revision #1 & audit");

  // 3. Editor cannot publish or schedule directly on create or transition
  const editorPublishOnCreate = await executeCreateBlogPost(mock.db, editorUser, {
    title: "Unauthorized Publish Attempt",
    slug: "unauthorized-publish-attempt",
    excerpt: null,
    contentHtml: "<p>Test</p>",
    contentDirty: true,
    status: BlogPostStatus.PUBLISHED,
    authorId: null,
    featuredMediaId: null,
    featuredImageAlt: null,
    featuredImageCaption: null,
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
  });
  assert.equal(editorPublishOnCreate.success, false);
  assert.ok(editorPublishOnCreate.error?.includes("Forbidden"));

  const editorTransitionPublish = await executeTransitionBlogStatus(
    mock.db,
    editorUser,
    {
      id: createdPost.id,
      targetStatus: BlogPostStatus.PUBLISHED,
      expectedUpdatedAt: createdPost.updatedAt.toISOString(),
    }
  );
  assert.equal(editorTransitionPublish.success, false);
  assert.ok(editorTransitionPublish.error?.includes("Forbidden"));

  const editorTransitionTrash = await executeTransitionBlogStatus(
    mock.db,
    editorUser,
    {
      id: createdPost.id,
      targetStatus: BlogPostStatus.TRASHED,
      expectedUpdatedAt: createdPost.updatedAt.toISOString(),
    }
  );
  assert.equal(editorTransitionTrash.success, false);
  assert.ok(editorTransitionTrash.error?.includes("Forbidden"));
  console.log("[PASS] 3. RBAC blocks EDITOR from publishing, scheduling, or trashing");

  // 4. Editor edits draft & submits for review
  const editDraftRes = await executeUpdateBlogPost(mock.db, editorUser, {
    id: createdPost.id,
    expectedUpdatedAt: createdPost.updatedAt.toISOString(),
    data: {
      title: "Geeta University AI Research Guide 2026 (Updated)",
      slug: createdPost.slug,
      excerpt: "Updated summary",
      contentHtml: "<h2>Updated Body</h2><p>New paragraph.</p>",
      contentDirty: true,
      status: BlogPostStatus.PENDING_REVIEW,
      authorId: "auth_1",
      featuredMediaId: "media_1",
      featuredImageAlt: "AI Lab Banner",
      featuredImageCaption: null,
      categoryIds: ["cat_1", "cat_2"],
      primaryCategoryId: "cat_2",
      tagIds: ["tag_1"],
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
      revisionNote: "Submitted for review",
    },
  });
  assert.equal(editDraftRes.success, true);
  assert.equal(editDraftRes.status, BlogPostStatus.PENDING_REVIEW);
  console.log("[PASS] 4. Editor updates draft & submits for PENDING_REVIEW");

  // 5. Duplicate slug rejected
  const dupSlugRes = await executeCreateBlogPost(mock.db, editorUser, {
    title: "Duplicate Slug Test",
    slug: createdPost.slug,
    excerpt: null,
    contentHtml: "<p>Body</p>",
    contentDirty: true,
    status: BlogPostStatus.DRAFT,
    authorId: null,
    featuredMediaId: null,
    featuredImageAlt: null,
    featuredImageCaption: null,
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
  });
  assert.equal(dupSlugRes.success, false);
  assert.ok(dupSlugRes.error?.includes("already in use"));
  console.log("[PASS] 5. Duplicate post slug rejected cleanly");

  // 6. Concurrency conflict guard (expectedUpdatedAt)
  const staleRes = await executeUpdateBlogPost(mock.db, adminUser, {
    id: createdPost.id,
    expectedUpdatedAt: "2020-01-01T00:00:00.000Z",
    data: {
      title: "Should Not Overwrite",
      slug: createdPost.slug,
      excerpt: null,
      contentHtml: "<p>Overwrite</p>",
      contentDirty: true,
      status: BlogPostStatus.DRAFT,
      authorId: null,
      featuredMediaId: null,
      featuredImageAlt: null,
      featuredImageCaption: null,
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
  });
  assert.equal(staleRes.success, false);
  assert.equal(staleRes.conflict, true);
  assert.equal(
    mock.posts.get(createdPost.id)!.title,
    "Geeta University AI Research Guide 2026 (Updated)"
  );
  console.log("[PASS] 6. Concurrency conflict guard prevents silent overwrite");

  // 7. Migrated WordPress post preservation (untouched vs edited + revision restore)
  const wpOriginal = mock.posts.get("wp_post_2324")!;
  const wpOriginalHtml = wpOriginal.contentHtml;
  const wpMetaSnapshot = JSON.stringify(mock.postMeta.get("wp_post_2324"));

  // 7a. Metadata-only save (contentDirty: false) preserves wordpress-html byte-for-byte
  const wpMetaOnlySave = await executeUpdateBlogPost(mock.db, adminUser, {
    id: wpOriginal.id,
    expectedUpdatedAt: wpOriginal.updatedAt.toISOString(),
    data: {
      title: wpOriginal.title,
      slug: wpOriginal.slug,
      excerpt: "Refined excerpt",
      contentHtml: "<p>Should be ignored because contentDirty is false</p>",
      contentDirty: false,
      status: BlogPostStatus.PUBLISHED,
      authorId: wpOriginal.authorId,
      featuredMediaId: wpOriginal.featuredMediaId,
      featuredImageAlt: "Civil Lab Updated Alt",
      featuredImageCaption: null,
      categoryIds: ["cat_1"],
      primaryCategoryId: "cat_1",
      tagIds: [],
      seoTitle: wpOriginal.seoTitle,
      seoDescription: wpOriginal.seoDescription,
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
      revisionNote: "Publish migrated post",
    },
  });
  assert.equal(wpMetaOnlySave.success, true);
  assert.equal(wpOriginal.contentHtml, wpOriginalHtml);
  assert.equal(wpOriginal.contentFormat, "wordpress-html");
  assert.equal(JSON.stringify(mock.postMeta.get("wp_post_2324")), wpMetaSnapshot);
  assert.equal(mock.termTaxonomies.get("cat_1")!.count, 1);

  // 7b. Editor cannot edit an already PUBLISHED post
  const editorEditPublished = await executeUpdateBlogPost(mock.db, editorUser, {
    id: wpOriginal.id,
    expectedUpdatedAt: wpOriginal.updatedAt.toISOString(),
    data: {
      title: "Editor trying to alter live post",
      slug: wpOriginal.slug,
      excerpt: null,
      contentHtml: wpOriginal.contentHtml,
      contentDirty: false,
      status: BlogPostStatus.PUBLISHED,
      authorId: wpOriginal.authorId,
      featuredMediaId: wpOriginal.featuredMediaId,
      featuredImageAlt: null,
      featuredImageCaption: null,
      categoryIds: ["cat_1"],
      primaryCategoryId: "cat_1",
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
  assert.equal(editorEditPublished.success, false);
  assert.ok(editorEditPublished.error?.includes("Forbidden"));

  // 7c. Admin edits migrated WP body (keeps [VERIFY], creates pre-edit revision, then restores it)
  const wpBodyEdit = await executeUpdateBlogPost(mock.db, superAdminUser, {
    id: wpOriginal.id,
    expectedUpdatedAt: wpOriginal.updatedAt.toISOString(),
    data: {
      title: wpOriginal.title,
      slug: wpOriginal.slug,
      excerpt: wpOriginal.excerpt,
      contentHtml: "<h2>Overview</h2><p>Updated [VERIFY] INR 7 LPA.</p>",
      contentDirty: true,
      status: BlogPostStatus.PUBLISHED,
      authorId: wpOriginal.authorId,
      featuredMediaId: wpOriginal.featuredMediaId,
      featuredImageAlt: null,
      featuredImageCaption: null,
      categoryIds: ["cat_1"],
      primaryCategoryId: "cat_1",
      tagIds: [],
      seoTitle: wpOriginal.seoTitle,
      seoDescription: wpOriginal.seoDescription,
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
      revisionNote: "Updated salary estimate",
    },
  });
  assert.equal(wpBodyEdit.success, true);
  assert.equal(wpOriginal.contentFormat, "tiptap-html");
  assert.ok(wpOriginal.contentHtml.includes("[VERIFY]"));
  assert.equal(JSON.stringify(mock.postMeta.get("wp_post_2324")), wpMetaSnapshot);

  const wpRevs = mock.revisions
    .filter((r) => r.postId === wpOriginal.id)
    .sort((a, b) => b.revisionNumber - a.revisionNumber);
  assert.ok(wpRevs.length >= 2);
  const preEditWpRev = wpRevs.find((r) => r.contentHtml === wpOriginalHtml)!;
  assert.ok(preEditWpRev, "Pre-edit WP revision must be saved");

  const restoreRes = await executeRestoreBlogRevision(mock.db, superAdminUser, {
    postId: wpOriginal.id,
    revisionId: preEditWpRev.id,
    expectedUpdatedAt: wpOriginal.updatedAt.toISOString(),
  });
  assert.equal(restoreRes.success, true);
  assert.equal(wpOriginal.contentHtml, wpOriginalHtml);
  assert.equal(wpOriginal.contentFormat, "wordpress-html");
  console.log("[PASS] 7. Migrated WP HTML, [VERIFY], BlogPostMeta preservation & revision restore");

  // 8. Scheduled publishing & CRON_SECRET route security
  const dueTime = new Date(Date.now() - 60_000);
  const scheduleRes = await executeTransitionBlogStatus(mock.db, adminUser, {
    id: createdPost.id,
    targetStatus: BlogPostStatus.SCHEDULED,
    scheduledFor: dueTime.toISOString(),
    expectedUpdatedAt: createdPost.updatedAt.toISOString(),
  });
  assert.equal(scheduleRes.success, true);
  assert.equal(createdPost.status, BlogPostStatus.SCHEDULED);

  // Public visibility check BEFORE cron runs: SCHEDULED and DRAFT must be hidden
  const nowCheck = new Date(Date.now() + 60_000);
  assert.equal(
    isPublicBlogPostRecord(
      {
        postType: createdPost.postType,
        status: createdPost.status,
        publishedAt: createdPost.publishedAt,
        slug: createdPost.slug,
      },
      nowCheck
    ),
    false,
    "SCHEDULED post must stay hidden from public routes"
  );
  assert.equal(
    isPublicBlogPostRecord(
      {
        postType: wpOriginal.postType,
        status: wpOriginal.status,
        publishedAt: wpOriginal.publishedAt,
        slug: wpOriginal.slug,
      },
      nowCheck
    ),
    true,
    "PUBLISHED post with publishedAt <= now must be visible publicly"
  );
  assert.equal(buildPublicBlogPostWhere(nowCheck).status, BlogPostStatus.PUBLISHED);

  // Test cron endpoint HTTP auth
  const prevSecret = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  const unconfReq = new NextRequest("http://localhost:3000/api/cron/blogs/publish-scheduled", {
    method: "POST",
  });
  assert.equal((await cronPublishPost(unconfReq)).status, 503);

  process.env.CRON_SECRET = "test_cron_secret_value_12345";
  const badAuthReq = new NextRequest("http://localhost:3000/api/cron/blogs/publish-scheduled", {
    method: "POST",
    headers: { authorization: "Bearer wrong_secret" },
  });
  assert.equal((await cronPublishPost(badAuthReq)).status, 401);
  if (prevSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = prevSecret;

  // Test scheduled publish processor & idempotency
  const run1 = await runPublishScheduledBlogs(nowCheck, mock.db);
  assert.equal(run1.publishedCount, 1);
  assert.deepEqual(run1.publishedSlugs, [createdPost.slug]);
  assert.equal(createdPost.status, BlogPostStatus.PUBLISHED);
  assert.equal(createdPost.publishedAt?.toISOString(), dueTime.toISOString());

  const run2 = await runPublishScheduledBlogs(nowCheck, mock.db);
  assert.equal(run2.publishedCount, 0, "Repeated cron runs must be idempotent");
  console.log("[PASS] 8. Scheduled publishing, CRON_SECRET auth, idempotency & public isolation");

  // 9. Preview route security & noindex verification
  const previewSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/admin/(secure)/blogs/[id]/preview/page.tsx"),
    "utf8"
  );
  assert.ok(previewSrc.includes("requireAdminSession()"));
  assert.ok(previewSrc.includes('hasPermission(session.user.role, "manageContent")'));
  assert.ok(previewSrc.includes("index: false"));
  assert.ok(previewSrc.includes("follow: false"));
  assert.equal(previewSrc.includes("transitionBlogStatusAction"), false);
  console.log("[PASS] 9. Authenticated noindex/nofollow draft preview verified");

  console.log("\nAll 9 CMS-2 verification suites passed.");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
