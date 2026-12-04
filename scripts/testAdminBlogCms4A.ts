import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AdminRole,
  AuditAction,
  BlogCommentStatus,
  BlogPostStatus,
  type PrismaClient,
} from "@prisma/client";
import { navigationGroups } from "../src/components/admin/AdminSidebarNav";
import {
  buildAdminBlogCommentsUrl,
  canRoleViewCommentPii,
  executeDeleteBlogComment,
  executeModerateBlogComments,
  executeReplyToBlogComment,
  listAdminBlogComments,
  parseAdminBlogCommentFilters,
} from "../src/server/services/adminBlogComments";
import {
  executeCreateBlogPost,
  executeUpdateBlogPost,
} from "../src/server/services/adminBlogWorkflow";

// Never connect to remote DB
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

interface InMemoryCommentStore {
  posts: Array<{
    id: string;
    postType: string;
    status: BlogPostStatus;
    slug: string;
    title: string;
    excerpt: string | null;
    contentHtml: string;
    contentFormat: string;
    commentStatus: string | null;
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
    updatedAt: Date;
    createdAt: Date;
  }>;
  comments: Array<{
    id: string;
    postId: string;
    wpCommentId: number | null;
    wpPostId: number | null;
    parentId: string | null;
    authorName: string;
    authorEmail: string | null;
    authorIp: string | null;
    userAgent: string | null;
    content: string;
    status: BlogCommentStatus;
    commentType: string;
    commentedAt: Date;
  }>;
  commentMeta: Array<{ id: string; commentId: string; metaKey: string; metaValue: string | null }>;
  revisions: Array<{ id: string; postId: string; revisionNumber: number }>;
  auditLogs: Array<{
    actorId: string | null;
    action: AuditAction;
    entityType: string;
    entityId: string | null;
    before: unknown;
    after: unknown;
  }>;
}

function createMemoryDb(store: InMemoryCommentStore): PrismaClient {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const tx = {
    blogPost: {
      findUnique: async ({ where }: { where: { id?: string; postType_slug?: { postType: string; slug: string } } }) => {
        const found = where.id
          ? store.posts.find((p) => p.id === where.id)
          : where.postType_slug
          ? store.posts.find(
              (p) =>
                p.postType === where.postType_slug!.postType &&
                p.slug === where.postType_slug!.slug
            )
          : undefined;
        return found ? { ...found, taxonomies: [] } : null;
      },
      create: async ({ data }: { data: Partial<InMemoryCommentStore["posts"][number]> }) => {
        const now = new Date();
        const created: InMemoryCommentStore["posts"][number] = {
          id: nextId("post"),
          postType: data.postType ?? "post",
          status: data.status ?? BlogPostStatus.DRAFT,
          slug: data.slug!,
          title: data.title!,
          excerpt: data.excerpt ?? null,
          contentHtml: data.contentHtml ?? "",
          contentFormat: data.contentFormat ?? "tiptap-html",
          commentStatus: data.commentStatus ?? null,
          authorId: data.authorId ?? null,
          featuredMediaId: data.featuredMediaId ?? null,
          publishedAt: data.publishedAt ?? null,
          scheduledFor: data.scheduledFor ?? null,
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
          structuredData: null,
          updatedAt: now,
          createdAt: now,
        };
        store.posts.push(created);
        return created;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; updatedAt: Date };
        data: Partial<InMemoryCommentStore["posts"][number]>;
      }) => {
        const idx = store.posts.findIndex(
          (p) =>
            p.id === where.id &&
            p.updatedAt.getTime() === where.updatedAt.getTime()
        );
        if (idx === -1) return { count: 0 };
        store.posts[idx] = {
          ...store.posts[idx],
          ...data,
          updatedAt: new Date(store.posts[idx].updatedAt.getTime() + 1000),
        };
        return { count: 1 };
      },
    },
    blogAuthor: {
      findFirst: async () => null,
      findUnique: async () => null,
    },
    blogPostRevision: {
      findFirst: async () => null,
      create: async ({ data }: { data: { postId: string; revisionNumber: number } }) => {
        const rev = { id: nextId("rev"), ...data };
        store.revisions.push(rev);
        return rev;
      },
    },
    blogPostTaxonomy: {
      deleteMany: async () => {},
      createMany: async () => {},
    },
    blogComment: {
      count: async (args?: { where?: Record<string, unknown> }) =>
        filterMockComments(store, args?.where).length,
      findMany: async (args?: {
        where?: Record<string, unknown>;
        select?: Record<string, unknown>;
      }) => {
        const list = filterMockComments(store, args?.where);
        return list.map((c) => {
          const post = store.posts.find((p) => p.id === c.postId)!;
          const parent = c.parentId
            ? store.comments.find((p) => p.id === c.parentId) ?? null
            : null;
          const sel = args?.select;
          const base: Record<string, unknown> = {
            ...c,
            createdAt: c.commentedAt,
            updatedAt: c.commentedAt,
            wpApprovedRaw: null,
            post,
            parent,
            _count: {
              meta: store.commentMeta.filter((m) => m.commentId === c.id).length,
              children: store.comments.filter((ch) => ch.parentId === c.id).length,
            },
          };
          if (sel) {
            if (!sel.authorEmail) delete base.authorEmail;
            if (!sel.authorIp) delete base.authorIp;
            if (!sel.userAgent) delete base.userAgent;
          }
          return base;
        });
      },
      findUnique: async ({
        where,
      }: {
        where: { id: string };
      }) => {
        const row = store.comments.find((c) => c.id === where.id);
        if (!row) return null;
        const post = store.posts.find((p) => p.id === row.postId);
        return {
          ...row,
          post: { postType: post?.postType ?? "post" },
          _count: {
            meta: store.commentMeta.filter((m) => m.commentId === row.id).length,
            children: store.comments.filter((ch) => ch.parentId === row.id).length,
          },
        };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: { in: string[] } };
        data: { status: BlogCommentStatus };
      }) => {
        let count = 0;
        for (const c of store.comments) {
          if (where.id.in.includes(c.id)) {
            c.status = data.status;
            count += 1;
          }
        }
        return { count };
      },
      create: async ({
        data,
      }: {
        data: Omit<InMemoryCommentStore["comments"][number], "id" | "wpCommentId" | "wpPostId">;
      }) => {
        const created = {
          id: nextId("cmt"),
          wpCommentId: null,
          wpPostId: null,
          ...data,
        };
        store.comments.push(created);
        return created;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        store.comments = store.comments.filter((c) => c.id !== where.id);
      },
    },
    auditLog: {
      create: async ({ data }: { data: InMemoryCommentStore["auditLogs"][number] }) => {
        store.auditLogs.push(data);
        return data;
      },
    },
  };

  return {
    blogComment: tx.blogComment,
    $transaction: async <R>(fn: (client: never) => Promise<R>): Promise<R> =>
      fn(tx as never),
  } as unknown as PrismaClient;
}

function filterMockComments(
  store: InMemoryCommentStore,
  where?: Record<string, unknown>
): InMemoryCommentStore["comments"] {
  if (!where) return store.comments;
  const matchCond = (
    c: InMemoryCommentStore["comments"][number],
    cond: Record<string, unknown>
  ): boolean => {
    if (Array.isArray(cond.AND)) {
      return cond.AND.every((sub) =>
        matchCond(c, sub as Record<string, unknown>)
      );
    }
    if (Array.isArray(cond.OR)) {
      return cond.OR.some((sub) =>
        matchCond(c, sub as Record<string, unknown>)
      );
    }
    if (cond.status && c.status !== cond.status) return false;
    if (cond.postId && c.postId !== cond.postId) return false;
    if (cond.id && typeof cond.id === "object" && "in" in cond.id) {
      const list = (cond.id as { in: string[] }).in;
      if (!list.includes(c.id)) return false;
    }
    if (cond.wpCommentId !== undefined) {
      if (cond.wpCommentId === null && c.wpCommentId !== null) return false;
      if (
        cond.wpCommentId &&
        typeof cond.wpCommentId === "object" &&
        "not" in cond.wpCommentId &&
        c.wpCommentId === null
      ) {
        return false;
      }
    }
    if (
      cond.authorName &&
      typeof cond.authorName === "object" &&
      "contains" in cond.authorName
    ) {
      const needle = String((cond.authorName as { contains: string }).contains).toLowerCase();
      if (!c.authorName.toLowerCase().includes(needle)) return false;
    }
    if (
      cond.authorEmail &&
      typeof cond.authorEmail === "object" &&
      "contains" in cond.authorEmail
    ) {
      const needle = String((cond.authorEmail as { contains: string }).contains).toLowerCase();
      if (!(c.authorEmail ?? "").toLowerCase().includes(needle)) return false;
    }
    if (
      cond.content &&
      typeof cond.content === "object" &&
      "contains" in cond.content
    ) {
      const needle = String((cond.content as { contains: string }).contains).toLowerCase();
      if (!c.content.toLowerCase().includes(needle)) return false;
    }
    if (cond.post && typeof cond.post === "object") {
      const p = store.posts.find((x) => x.id === c.postId);
      if (!p) return false;
      const postCond = cond.post as Record<string, { contains?: string }>;
      if (
        postCond.title?.contains &&
        !p.title.toLowerCase().includes(postCond.title.contains.toLowerCase())
      ) {
        return false;
      }
      if (
        postCond.slug?.contains &&
        !p.slug.toLowerCase().includes(postCond.slug.contains.toLowerCase())
      ) {
        return false;
      }
    }
    return true;
  };
  return store.comments.filter((c) => matchCond(c, where));
}

async function runTests() {
  console.log("=== CMS-4A Blog Comments Moderation & Security Tests ===\n");

  const editor = { id: "u_editor", name: "Editor User", role: AdminRole.EDITOR };
  const admin = { id: "u_admin", name: "Admin User", role: AdminRole.ADMIN };

  const store: InMemoryCommentStore = {
    posts: [
      {
        id: "post_wp_1",
        postType: "post",
        status: BlogPostStatus.PUBLISHED,
        slug: "migrated-article",
        title: "Migrated Article",
        excerpt: null,
        contentHtml: "<p>Legacy content</p>",
        contentFormat: "wordpress-html",
        commentStatus: "open",
        authorId: null,
        featuredMediaId: null,
        publishedAt: new Date("2026-10-01T00:00:00Z"),
        scheduledFor: null,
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
        structuredData: null,
        createdAt: new Date("2026-10-01T00:00:00Z"),
        updatedAt: new Date("2026-10-01T00:00:00Z"),
      },
    ],
    comments: [
      {
        id: "cmt_wp_pending",
        postId: "post_wp_1",
        wpCommentId: 501,
        wpPostId: 2324,
        parentId: null,
        authorName: "Prospective Student",
        authorEmail: "student@secret.example",
        authorIp: "203.0.113.42",
        userAgent: "Mozilla/5.0 SecretBrowser",
        content: "When do B.Tech admissions close?",
        status: BlogCommentStatus.PENDING,
        commentType: "comment",
        commentedAt: new Date("2026-11-15T10:00:00Z"),
      },
      {
        id: "cmt_wp_2",
        postId: "post_wp_1",
        wpCommentId: 502,
        wpPostId: 2324,
        parentId: null,
        authorName: "Alumni Reviewer",
        authorEmail: "alumni@secret.example",
        authorIp: "198.51.100.8",
        userAgent: "SecretUA/2.0",
        content: "Great overview of labs!",
        status: BlogCommentStatus.APPROVED,
        commentType: "comment",
        commentedAt: new Date("2026-11-16T10:00:00Z"),
      },
      {
        id: "cmt_cms_spam",
        postId: "post_wp_1",
        wpCommentId: null,
        wpPostId: null,
        parentId: null,
        authorName: "CMS Bot",
        authorEmail: "bot@spam.example",
        authorIp: "192.0.2.5",
        userAgent: "SpamBot",
        content: "Buy cheap links",
        status: BlogCommentStatus.SPAM,
        commentType: "comment",
        commentedAt: new Date("2026-11-17T10:00:00Z"),
      },
      {
        id: "cmt_cms_meta_protected",
        postId: "post_wp_1",
        wpCommentId: null,
        wpPostId: null,
        parentId: null,
        authorName: "With Meta",
        authorEmail: null,
        authorIp: null,
        userAgent: null,
        content: "Meta attached comment",
        status: BlogCommentStatus.TRASHED,
        commentType: "comment",
        commentedAt: new Date("2026-11-18T10:00:00Z"),
      },
    ],
    commentMeta: [
      { id: "cm_1", commentId: "cmt_cms_meta_protected", metaKey: "akismet_result", metaValue: "true" },
    ],
    revisions: [],
    auditLogs: [],
  };

  const db = createMemoryDb(store);

  // 1. Sidebar, filter parsing, and PII RBAC policy
  const assetsGroup = navigationGroups.find((g) => g.id === "assets-publishing");
  const blogSub = assetsGroup?.subgroups?.find((s) => s.id === "blog-workspace");
  assert.ok(blogSub?.children.some((c) => c.href === "/admin/blogs/comments"));

  const filters = parseAdminBlogCommentFilters({
    status: "pending",
    origin: "wp",
    q: "admission",
    page: "2",
  });
  assert.equal(filters.status, BlogCommentStatus.PENDING);
  assert.equal(filters.origin, "wp");
  assert.equal(filters.page, 2);
  assert.equal(
    buildAdminBlogCommentsUrl(filters, { page: 1 }),
    "/admin/blogs/comments?q=admission&status=PENDING&origin=wp"
  );

  // EDITOR cannot receive comment PII or search by commenter email
  assert.equal(canRoleViewCommentPii(AdminRole.EDITOR), false);
  assert.equal(canRoleViewCommentPii(AdminRole.ADMIN), true);
  assert.equal(canRoleViewCommentPii(AdminRole.SUPER_ADMIN), true);

  const editorList = await listAdminBlogComments(
    AdminRole.EDITOR,
    parseAdminBlogCommentFilters({}),
    db
  );
  assert.equal(editorList.canViewPii, false);
  assert.equal(editorList.canModerate, false);
  assert.ok(editorList.items.length > 0);
  for (const row of editorList.items) {
    assert.equal(row.authorEmail, null);
    assert.equal(row.authorIp, null);
    assert.equal(row.userAgent, null);
  }
  const editorEmailProbe = await listAdminBlogComments(
    AdminRole.EDITOR,
    parseAdminBlogCommentFilters({ q: "secret.example" }),
    db
  );
  assert.equal(editorEmailProbe.totalCount, 0);

  const adminList = await listAdminBlogComments(
    AdminRole.ADMIN,
    parseAdminBlogCommentFilters({ q: "student@secret.example" }),
    db
  );
  assert.equal(adminList.canViewPii, true);
  assert.equal(adminList.totalCount, 1);
  assert.equal(adminList.items[0].authorEmail, "student@secret.example");
  assert.equal(adminList.items[0].authorIp, "203.0.113.42");
  assert.equal(adminList.items[0].userAgent, "Mozilla/5.0 SecretBrowser");
  console.log("[PASS] 1. Navigation, filter builders & runtime EDITOR PII exclusion verified");

  // 2. EDITOR blocked from moderating, replying, or deleting comments
  const editorMod = await executeModerateBlogComments(db, editor, {
    commentIds: ["cmt_wp_pending"],
    targetStatus: BlogCommentStatus.APPROVED,
  });
  assert.equal(editorMod.success, false);
  assert.ok(editorMod.error?.includes("Forbidden"));

  const editorReply = await executeReplyToBlogComment(db, editor, {
    parentId: "cmt_wp_pending",
    content: "Unauthorized reply",
  });
  assert.equal(editorReply.success, false);
  assert.ok(editorReply.error?.includes("Forbidden"));

  const editorDel = await executeDeleteBlogComment(db, editor, {
    id: "cmt_cms_spam",
  });
  assert.equal(editorDel.success, false);
  assert.ok(editorDel.error?.includes("Forbidden"));
  console.log("[PASS] 2. RBAC blocks EDITOR from moderating, replying, or deleting comments");

  // 3. Single & bulk moderation + zero PII leaked into AuditLog
  const bulkApprove = await executeModerateBlogComments(db, admin, {
    commentIds: ["cmt_wp_pending", "cmt_wp_2"],
    targetStatus: BlogCommentStatus.APPROVED,
  });
  assert.equal(bulkApprove.success, true);
  assert.equal(bulkApprove.updatedCount, 2);
  assert.equal(
    store.comments.find((c) => c.id === "cmt_wp_pending")?.status,
    BlogCommentStatus.APPROVED
  );

  const auditJson = JSON.stringify(store.auditLogs);
  assert.equal(auditJson.includes("student@secret.example"), false);
  assert.equal(auditJson.includes("203.0.113.42"), false);
  assert.equal(auditJson.includes("SecretBrowser"), false);
  console.log("[PASS] 3. Bulk comment moderation updates status & excludes all PII from AuditLog");

  // 4. Threaded admin reply sanitizes XSS, rejects XSS-only/spam parents, creates APPROVED child
  const xssOnlyReply = await executeReplyToBlogComment(db, admin, {
    parentId: "cmt_wp_pending",
    content: '<script>alert(1)</script><iframe src="https://evil.example"></iframe>',
  });
  assert.equal(xssOnlyReply.success, false);

  const spamReply = await executeReplyToBlogComment(db, admin, {
    parentId: "cmt_cms_spam",
    content: "Should not reply to spam",
  });
  assert.equal(spamReply.success, false);

  const validReply = await executeReplyToBlogComment(db, admin, {
    parentId: "cmt_wp_pending",
    content:
      '<p>Admissions stay open until July. <a href="https://geetauniversity.edu.in" target="_blank">Apply</a><script>steal()</script><img src="https://evil.example/x.png" onerror="alert(1)" /></p>',
  });
  assert.equal(validReply.success, true);
  const createdReply = store.comments.find((c) => c.id === validReply.replyId);
  assert.ok(createdReply);
  assert.equal(createdReply.parentId, "cmt_wp_pending");
  assert.equal(createdReply.status, BlogCommentStatus.APPROVED);
  assert.equal(createdReply.authorEmail, null);
  assert.equal(createdReply.authorIp, null);
  assert.equal(/<script|onerror|<img|evil\.example/i.test(createdReply.content), false);
  assert.ok(createdReply.content.includes("noopener noreferrer"));
  console.log("[PASS] 4. Admin threaded reply sanitizes HTML, strips XSS & attaches cleanly");

  // 5. Migrated WP & metadata/reply delete protection vs clean CMS spam purge
  const delWpAttempt = await executeDeleteBlogComment(db, admin, {
    id: "cmt_wp_pending",
  });
  assert.equal(delWpAttempt.success, false);
  assert.ok(delWpAttempt.error?.includes("Migrated WordPress comments"));

  const trashWpThenDel = await executeModerateBlogComments(db, admin, {
    commentIds: ["cmt_wp_2"],
    targetStatus: BlogCommentStatus.TRASHED,
  });
  assert.equal(trashWpThenDel.success, true);
  const stillBlockedWp = await executeDeleteBlogComment(db, admin, {
    id: "cmt_wp_2",
  });
  assert.equal(stillBlockedWp.success, false);

  const delMetaProtected = await executeDeleteBlogComment(db, admin, {
    id: "cmt_cms_meta_protected",
  });
  assert.equal(delMetaProtected.success, false);
  assert.ok(delMetaProtected.error?.includes("metadata records"));

  const delCmsSpam = await executeDeleteBlogComment(db, admin, {
    id: "cmt_cms_spam",
  });
  assert.equal(delCmsSpam.success, true);
  assert.equal(store.comments.some((c) => c.id === "cmt_cms_spam"), false);
  console.log("[PASS] 5. WordPress comments & metadata protected; CMS-only spam/trash deletes cleanly");

  // 6. Per-post open/closed commentStatus persistence without disturbing omitted legacy posts
  const createWithClosed = await executeCreateBlogPost(db, editor, {
    title: "Comments Closed Article",
    slug: "comments-closed-article",
    excerpt: null,
    contentHtml: "<p>Article body</p>",
    contentDirty: true,
    status: BlogPostStatus.DRAFT,
    commentStatus: "closed",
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
  assert.equal(createWithClosed.success, true);
  const newPost = store.posts.find((p) => p.id === createWithClosed.id)!;
  assert.equal(newPost.commentStatus, "closed");

  const toggleOpen = await executeUpdateBlogPost(db, editor, {
    id: newPost.id,
    expectedUpdatedAt: newPost.updatedAt.toISOString(),
    data: {
      title: newPost.title,
      slug: newPost.slug,
      excerpt: null,
      contentHtml: newPost.contentHtml,
      contentDirty: false,
      status: BlogPostStatus.DRAFT,
      commentStatus: "open",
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
  assert.equal(toggleOpen.success, true);
  const updatedNewPost = store.posts.find((p) => p.id === newPost.id)!;
  assert.equal(updatedNewPost.commentStatus, "open");

  // Confirm omitting commentStatus preserves existing value rather than resetting
  const omitCommentStatus = await executeUpdateBlogPost(db, editor, {
    id: newPost.id,
    expectedUpdatedAt: updatedNewPost.updatedAt.toISOString(),
    data: {
      title: updatedNewPost.title,
      slug: updatedNewPost.slug,
      excerpt: null,
      contentHtml: updatedNewPost.contentHtml,
      contentDirty: false,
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
  assert.equal(omitCommentStatus.success, true);
  assert.equal(
    store.posts.find((p) => p.id === newPost.id)?.commentStatus,
    "open"
  );

  // Confirm admin-only boundary: public blog post page was NOT modified for comment display/submission
  const publicPostSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/blog/[slug]/page.tsx"),
    "utf8"
  );
  assert.equal(publicPostSrc.includes("BlogComment"), false);
  console.log("[PASS] 6. Per-post commentStatus toggle & admin-only comment scope verified");

  console.log("\nAll 6 CMS-4A verification suites passed.");
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
