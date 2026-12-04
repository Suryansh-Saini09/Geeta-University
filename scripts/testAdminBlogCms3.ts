import assert from "node:assert/strict";
import {
  AdminRole,
  AdminUserStatus,
  AuditAction,
  BlogMediaCopyStatus,
  BlogPostStatus,
  type PrismaClient,
} from "@prisma/client";
import { navigationGroups } from "../src/components/admin/AdminSidebarNav";
import { hasPermission } from "../src/server/auth/permissions";
import {
  executeDeleteBlogTaxonomyTerm,
  executeMergeBlogTags,
  executeSaveBlogTaxonomyTerm,
} from "../src/server/services/adminBlogTaxonomies";
import {
  executeDeleteBlogAuthor,
  executeSaveBlogAuthor,
} from "../src/server/services/adminBlogAuthors";
import { executeUpdateBlogSettings } from "../src/server/services/adminBlogSettings";
import {
  executeDeleteBlogMedia,
  executeUpdateBlogMediaMetadata,
  inspectBlogMediaUsage,
} from "../src/server/media/blogAdminMediaService";

// Never connect to remote DB
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

interface InMemoryStore {
  blogTaxonomies: Array<{ id: string; key: string; label: string; hierarchical: boolean; isPublic: boolean }>;
  blogTerms: Array<{ id: string; wpTermId: number | null; name: string; slug: string; termGroup: number }>;
  blogTermMeta: Array<{ id: string; termId: string; metaKey: string; metaValue: string | null }>;
  blogTermTaxonomies: Array<{
    id: string;
    wpTermTaxonomyId: number | null;
    taxonomyId: string;
    termId: string;
    taxonomyType: string;
    description: string | null;
    parentId: string | null;
    count: number;
    seoTitle: string | null;
    seoDescription: string | null;
  }>;
  blogPosts: Array<{
    id: string;
    postType: string;
    status: BlogPostStatus;
    slug: string;
    title: string;
    contentHtml: string;
    authorId: string | null;
    featuredMediaId: string | null;
  }>;
  blogPostTaxonomies: Array<{
    postId: string;
    termTaxonomyId: string;
    termOrder: number;
    isPrimary: boolean;
  }>;
  blogPostRevisions: Array<{ id: string; postId: string; authorId: string | null }>;
  blogAuthors: Array<{
    id: string;
    wpUserId: number | null;
    wpUserLogin: string | null;
    wpUserNicename: string | null;
    wpRoleRaw: string | null;
    slug: string;
    displayName: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    bio: string | null;
    avatarUrl: string | null;
    websiteUrl: string | null;
    adminUserId: string | null;
    isLegacyOnly: boolean;
  }>;
  adminUsers: Array<{ id: string; name: string; email: string; role: AdminRole; status: AdminUserStatus }>;
  mediaAssets: Array<{
    id: string;
    storageKey: string;
    externalRefs: number;
  }>;
  blogMedia: Array<{
    id: string;
    fileName: string;
    publicPath: string | null;
    originalRelativePath: string | null;
    storageKey: string | null;
    altText: string | null;
    caption: string | null;
    description: string | null;
    copyStatus: BlogMediaCopyStatus;
    wpAttachmentId: number | null;
    mediaAssetId: string | null;
  }>;
  blogSettings: Array<{
    id: string;
    blogTitle: string;
    blogDescription: string | null;
    postsPerPage: number;
    heroMediaId: string | null;
    featuredPostId: string | null;
    featuredCategoryId: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    ogImageUrl: string | null;
    legacySiteUrl: string | null;
  }>;
  auditLogs: Array<{
    actorId: string | null;
    action: AuditAction;
    entityType: string;
    entityId: string | null;
    before: unknown;
    after: unknown;
  }>;
}

function createMemoryDb(store: InMemoryStore): PrismaClient {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const tx = {
    blogTaxonomy: {
      findUnique: async ({ where }: { where: { key?: string; id?: string } }) =>
        store.blogTaxonomies.find((t) => (where.key ? t.key === where.key : t.id === where.id)) ?? null,
      create: async ({ data }: { data: { key: string; label: string; hierarchical: boolean; isPublic: boolean } }) => {
        const created = { id: nextId("taxdef"), ...data };
        store.blogTaxonomies.push(created);
        return created;
      },
    },
    blogTerm: {
      create: async ({ data }: { data: { name: string; slug: string } }) => {
        const created = { id: nextId("term"), wpTermId: null, termGroup: 0, ...data };
        store.blogTerms.push(created);
        return created;
      },
      update: async ({ where, data }: { where: { id: string }; data: { name: string; slug: string } }) => {
        const idx = store.blogTerms.findIndex((t) => t.id === where.id);
        store.blogTerms[idx] = { ...store.blogTerms[idx], ...data };
        return store.blogTerms[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        store.blogTerms = store.blogTerms.filter((t) => t.id !== where.id);
      },
    },
    blogTermTaxonomy: {
      findFirst: async ({
        where,
      }: {
        where: { taxonomyType?: string; term?: { slug?: string }; id?: { not?: string } };
      }) => {
        return (
          store.blogTermTaxonomies.find((tt) => {
            if (where.taxonomyType && tt.taxonomyType !== where.taxonomyType) return false;
            if (where.id?.not && tt.id === where.id.not) return false;
            if (where.term?.slug) {
              const t = store.blogTerms.find((x) => x.id === tt.termId);
              if (!t || t.slug !== where.term.slug) return false;
            }
            return true;
          }) ?? null
        );
      },
      findUnique: async ({
        where,
        include,
      }: {
        where: { id: string };
        include?: { term?: boolean | { include?: { _count?: unknown } }; _count?: unknown };
      }) => {
        const row = store.blogTermTaxonomies.find((tt) => tt.id === where.id);
        if (!row) return null;
        const term = store.blogTerms.find((t) => t.id === row.termId)!;
        const taxCount = store.blogTermTaxonomies.filter((tt) => tt.termId === term.id).length;
        const metaCount = store.blogTermMeta.filter((m) => m.termId === term.id).length;
        const postCount = store.blogPostTaxonomies.filter((pt) => pt.termTaxonomyId === row.id).length;
        const childCount = store.blogTermTaxonomies.filter((c) => c.parentId === row.id).length;
        const featuredCount = store.blogSettings.filter((s) => s.featuredCategoryId === row.id).length;

        if (!include) return row;
        return {
          ...row,
          term: {
            ...term,
            _count: {
              termTaxonomies: taxCount,
              meta: metaCount,
            },
          },
          _count: {
            posts: postCount,
            children: childCount,
            featuredInSetup: featuredCount,
          },
        };
      },
      create: async ({ data }: { data: Omit<InMemoryStore["blogTermTaxonomies"][number], "id" | "wpTermTaxonomyId"> }) => {
        const created = { id: nextId("tt"), wpTermTaxonomyId: null, ...data };
        store.blogTermTaxonomies.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<InMemoryStore["blogTermTaxonomies"][number]>;
      }) => {
        const idx = store.blogTermTaxonomies.findIndex((t) => t.id === where.id);
        store.blogTermTaxonomies[idx] = { ...store.blogTermTaxonomies[idx], ...data };
        return store.blogTermTaxonomies[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        store.blogTermTaxonomies = store.blogTermTaxonomies.filter((t) => t.id !== where.id);
      },
    },
    blogPostTaxonomy: {
      count: async ({
        where,
      }: {
        where: { termTaxonomyId: string; post?: { postType?: string; status?: BlogPostStatus } };
      }) => {
        return store.blogPostTaxonomies.filter((pt) => {
          if (pt.termTaxonomyId !== where.termTaxonomyId) return false;
          if (where.post) {
            const p = store.blogPosts.find((post) => post.id === pt.postId);
            if (!p) return false;
            if (where.post.postType && p.postType !== where.post.postType) return false;
            if (where.post.status && p.status !== where.post.status) return false;
          }
          return true;
        }).length;
      },
      findMany: async ({ where }: { where: { termTaxonomyId: string } }) =>
        store.blogPostTaxonomies.filter((pt) => pt.termTaxonomyId === where.termTaxonomyId),
      createMany: async ({
        data,
      }: {
        data: InMemoryStore["blogPostTaxonomies"];
      }) => {
        for (const item of data) {
          const exists = store.blogPostTaxonomies.some(
            (pt) => pt.postId === item.postId && pt.termTaxonomyId === item.termTaxonomyId
          );
          if (!exists) store.blogPostTaxonomies.push(item);
        }
      },
      deleteMany: async ({ where }: { where: { termTaxonomyId: string } }) => {
        store.blogPostTaxonomies = store.blogPostTaxonomies.filter(
          (pt) => pt.termTaxonomyId !== where.termTaxonomyId
        );
      },
    },
    blogPost: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        store.blogPosts.find((p) => p.id === where.id) ?? null,
      findMany: async ({
        where,
      }: {
        where: {
          authorId?: string;
          featuredMediaId?: string;
          postType?: string;
          status?: BlogPostStatus;
          OR?: Array<{ contentHtml: { contains: string } }>;
        };
      }) => {
        return store.blogPosts.filter((p) => {
          if (where.authorId && p.authorId !== where.authorId) return false;
          if (where.featuredMediaId && p.featuredMediaId !== where.featuredMediaId) return false;
          if (where.postType && p.postType !== where.postType) return false;
          if (where.status && p.status !== where.status) return false;
          if (where.OR) {
            const matched = where.OR.some((cond) =>
              p.contentHtml.includes(cond.contentHtml.contains)
            );
            if (!matched) return false;
          }
          return true;
        });
      },
      count: async ({
        where,
      }: {
        where: {
          featuredMediaId?: string;
          OR?: Array<{ contentHtml: { contains: string } }>;
        };
      }) => {
        return store.blogPosts.filter((p) => {
          if (where.featuredMediaId && p.featuredMediaId !== where.featuredMediaId) return false;
          if (where.OR) {
            return where.OR.some((c) => p.contentHtml.includes(c.contentHtml.contains));
          }
          return true;
        }).length;
      },
    },
    blogAuthor: {
      findFirst: async ({
        where,
      }: {
        where: { slug: string; id?: { not?: string } };
      }) =>
        store.blogAuthors.find(
          (a) => a.slug === where.slug && (!where.id?.not || a.id !== where.id.not)
        ) ?? null,
      findUnique: async ({
        where,
        include,
      }: {
        where: { id: string };
        include?: { _count?: unknown };
      }) => {
        const a = store.blogAuthors.find((x) => x.id === where.id);
        if (!a) return null;
        if (!include) return a;
        return {
          ...a,
          _count: {
            posts: store.blogPosts.filter((p) => p.authorId === a.id).length,
            revisions: store.blogPostRevisions.filter((r) => r.authorId === a.id).length,
          },
        };
      },
      create: async ({ data }: { data: Omit<InMemoryStore["blogAuthors"][number], "id" | "wpUserId" | "wpUserLogin" | "wpUserNicename" | "wpRoleRaw"> }) => {
        const created = {
          id: nextId("author"),
          wpUserId: null,
          wpUserLogin: null,
          wpUserNicename: null,
          wpRoleRaw: null,
          ...data,
        };
        store.blogAuthors.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<InMemoryStore["blogAuthors"][number]>;
      }) => {
        const idx = store.blogAuthors.findIndex((a) => a.id === where.id);
        store.blogAuthors[idx] = { ...store.blogAuthors[idx], ...data };
        return store.blogAuthors[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        store.blogAuthors = store.blogAuthors.filter((a) => a.id !== where.id);
      },
    },
    adminUser: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        store.adminUsers.find((u) => u.id === where.id) ?? null,
    },
    blogMedia: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        store.blogMedia.find((m) => m.id === where.id) ?? null,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { altText?: string | null; caption?: string | null; description?: string | null };
      }) => {
        const idx = store.blogMedia.findIndex((m) => m.id === where.id);
        store.blogMedia[idx] = { ...store.blogMedia[idx], ...data };
        return store.blogMedia[idx];
      },
      count: async ({ where }: { where: { storageKey?: string; id?: { not?: string } } }) =>
        store.blogMedia.filter(
          (m) =>
            (!where.storageKey || m.storageKey === where.storageKey) &&
            (!where.id?.not || m.id !== where.id.not)
        ).length,
      delete: async ({ where }: { where: { id: string } }) => {
        store.blogMedia = store.blogMedia.filter((m) => m.id !== where.id);
      },
    },
    mediaAsset: {
      count: async ({ where }: { where: { storageKey?: string; id?: { not?: string } } }) =>
        store.mediaAssets.filter(
          (ma) =>
            (!where.storageKey || ma.storageKey === where.storageKey) &&
            (!where.id?.not || ma.id !== where.id.not)
        ).length,
      findUnique: async ({ where }: { where: { id: string } }) => {
        const ma = store.mediaAssets.find((x) => x.id === where.id);
        if (!ma) return null;
        return {
          ...ma,
          _count: {
            departmentsAsHero: ma.externalRefs,
            programsAsHero: 0,
            facultyPortraits: 0,
            heroBanners: 0,
            galleryImages: 0,
            downloads: 0,
            blogMediaAssets: store.blogMedia.filter((b) => b.mediaAssetId === ma.id).length,
          },
        };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        store.mediaAssets = store.mediaAssets.filter((ma) => ma.id !== where.id);
      },
    },
    blogSettings: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        store.blogSettings.find((s) => s.id === where.id) ?? null,
      count: async ({ where }: { where: { heroMediaId?: string } }) =>
        store.blogSettings.filter((s) => s.heroMediaId === where.heroMediaId).length,
      updateMany: async ({
        where,
        data,
      }: {
        where: { featuredCategoryId?: string };
        data: { featuredCategoryId: null };
      }) => {
        for (const s of store.blogSettings) {
          if (s.featuredCategoryId === where.featuredCategoryId) {
            s.featuredCategoryId = data.featuredCategoryId;
          }
        }
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { id: string };
        create: InMemoryStore["blogSettings"][number];
        update: Partial<InMemoryStore["blogSettings"][number]>;
      }) => {
        const idx = store.blogSettings.findIndex((s) => s.id === where.id);
        if (idx === -1) {
          const row = { ...create, legacySiteUrl: create.legacySiteUrl ?? null };
          store.blogSettings.push(row);
          return row;
        }
        store.blogSettings[idx] = { ...store.blogSettings[idx], ...update };
        return store.blogSettings[idx];
      },
    },
    auditLog: {
      create: async ({ data }: { data: InMemoryStore["auditLogs"][number] }) => {
        store.auditLogs.push(data);
        return data;
      },
    },
  };

  return {
    blogMedia: tx.blogMedia,
    blogPost: tx.blogPost,
    blogSettings: tx.blogSettings,
    $transaction: async <R>(fn: (client: never) => Promise<R>): Promise<R> =>
      fn(tx as never),
  } as unknown as PrismaClient;
}

async function runTests() {
  console.log("=== CMS-3 Categories, Tags, Authors, Blog Media & Settings Tests ===\n");

  const editor = { id: "u_editor", role: AdminRole.EDITOR };
  const admin = { id: "u_admin", role: AdminRole.ADMIN };
  const superAdmin = { id: "u_super", role: AdminRole.SUPER_ADMIN };

  const store: InMemoryStore = {
    blogTaxonomies: [
      { id: "tax_cat", key: "category", label: "Categories", hierarchical: true, isPublic: true },
      { id: "tax_tag", key: "post_tag", label: "Tags", hierarchical: false, isPublic: true },
    ],
    blogTerms: [
      { id: "term_shared", wpTermId: 42, name: "Engineering", slug: "engineering", termGroup: 0 },
      { id: "term_ai", wpTermId: null, name: "AI & ML", slug: "ai-ml", termGroup: 0 },
      { id: "term_ml", wpTermId: null, name: "Artificial Intelligence", slug: "artificial-intelligence", termGroup: 0 },
    ],
    blogTermMeta: [
      { id: "tm_1", termId: "term_shared", metaKey: "_yoast_test", metaValue: "a:1:{s:1:\"a\";i:1;}" },
    ],
    blogTermTaxonomies: [
      {
        id: "tt_cat_shared",
        wpTermTaxonomyId: 101,
        taxonomyId: "tax_cat",
        termId: "term_shared",
        taxonomyType: "category",
        description: "Engineering cat",
        parentId: null,
        count: 1,
        seoTitle: null,
        seoDescription: null,
      },
      {
        id: "tt_tag_shared",
        wpTermTaxonomyId: 205,
        taxonomyId: "tax_tag",
        termId: "term_shared",
        taxonomyType: "post_tag",
        description: "Engineering tag",
        parentId: null,
        count: 1,
        seoTitle: null,
        seoDescription: null,
      },
      {
        id: "tt_tag_ai",
        wpTermTaxonomyId: null,
        taxonomyId: "tax_tag",
        termId: "term_ai",
        taxonomyType: "post_tag",
        description: null,
        parentId: null,
        count: 2,
        seoTitle: null,
        seoDescription: null,
      },
      {
        id: "tt_tag_ml",
        wpTermTaxonomyId: null,
        taxonomyId: "tax_tag",
        termId: "term_ml",
        taxonomyType: "post_tag",
        description: null,
        parentId: null,
        count: 1,
        seoTitle: null,
        seoDescription: null,
      },
    ],
    blogPosts: [
      {
        id: "post_1",
        postType: "post",
        status: BlogPostStatus.PUBLISHED,
        slug: "btech-ai-2026",
        title: "BTech AI 2026",
        contentHtml: "<p>Body</p>",
        authorId: "author_wp",
        featuredMediaId: "bm_wp",
      },
      {
        id: "post_2",
        postType: "post",
        status: BlogPostStatus.PUBLISHED,
        slug: "research-labs",
        title: "Research Labs",
        contentHtml: '<p><img src="/blog/wp-content/uploads/cms/2026/12/inuse-content.webp" alt="Lab" /></p>',
        authorId: "author_wp",
        featuredMediaId: null,
      },
      {
        id: "post_3",
        postType: "post",
        status: BlogPostStatus.DRAFT,
        slug: "draft-post",
        title: "Draft Post",
        contentHtml: "<p>Draft</p>",
        authorId: null,
        featuredMediaId: null,
      },
    ],
    blogPostTaxonomies: [
      { postId: "post_1", termTaxonomyId: "tt_tag_ai", termOrder: 0, isPrimary: false },
      { postId: "post_1", termTaxonomyId: "tt_tag_ml", termOrder: 1, isPrimary: false },
      { postId: "post_2", termTaxonomyId: "tt_tag_ai", termOrder: 0, isPrimary: false },
      { postId: "post_3", termTaxonomyId: "tt_tag_ai", termOrder: 0, isPrimary: false },
    ],
    blogPostRevisions: [],
    blogAuthors: [
      {
        id: "author_wp",
        wpUserId: 7,
        wpUserLogin: "gu_editor",
        wpUserNicename: "gu-editor",
        wpRoleRaw: "editor",
        slug: "gu-editorial",
        displayName: "GU Editorial Team",
        firstName: "GU",
        lastName: "Editorial",
        email: "wp-author@geetauniversity.edu.in",
        bio: "Official blog team",
        avatarUrl: null,
        websiteUrl: null,
        adminUserId: "u_admin",
        isLegacyOnly: true,
      },
    ],
    adminUsers: [
      { id: "u_admin", name: "Admin User", email: "admin@geetauniversity.edu.in", role: AdminRole.ADMIN, status: AdminUserStatus.ACTIVE },
      { id: "u_super", name: "Super User", email: "super@geetauniversity.edu.in", role: AdminRole.SUPER_ADMIN, status: AdminUserStatus.ACTIVE },
    ],
    mediaAssets: [
      { id: "ma_unused", storageKey: "blog-uploads/cms/2026/12/unused.webp", externalRefs: 0 },
      { id: "ma_shared", storageKey: "blog-uploads/cms/2026/12/shared-dept.webp", externalRefs: 1 },
    ],
    blogMedia: [
      {
        id: "bm_wp",
        fileName: "legacy-hero.webp",
        publicPath: "/blog/wp-content/uploads/2025/05/legacy-hero.webp",
        originalRelativePath: "2025/05/legacy-hero.webp",
        storageKey: "blog-uploads/2025/05/legacy-hero.webp",
        altText: "Legacy campus",
        caption: null,
        description: null,
        copyStatus: BlogMediaCopyStatus.VERIFIED,
        wpAttachmentId: 901,
        mediaAssetId: null,
      },
      {
        id: "bm_missing",
        fileName: "broken.jpg",
        publicPath: "/blog/wp-content/uploads/2024/01/broken.jpg",
        originalRelativePath: "2024/01/broken.jpg",
        storageKey: null,
        altText: null,
        caption: null,
        description: null,
        copyStatus: BlogMediaCopyStatus.MISSING_SOURCE,
        wpAttachmentId: 902,
        mediaAssetId: null,
      },
      {
        id: "bm_inuse_inline",
        fileName: "inuse-content.webp",
        publicPath: "/blog/wp-content/uploads/cms/2026/12/inuse-content.webp",
        originalRelativePath: "cms/2026/12/inuse-content.webp",
        storageKey: "blog-uploads/cms/2026/12/inuse-content.webp",
        altText: "Research lab",
        caption: null,
        description: null,
        copyStatus: BlogMediaCopyStatus.VERIFIED,
        wpAttachmentId: null,
        mediaAssetId: null,
      },
      {
        id: "bm_unused_cms",
        fileName: "unused.webp",
        publicPath: "/blog/wp-content/uploads/cms/2026/12/unused.webp",
        originalRelativePath: "cms/2026/12/unused.webp",
        storageKey: "blog-uploads/cms/2026/12/unused.webp",
        altText: "Unused image",
        caption: null,
        description: null,
        copyStatus: BlogMediaCopyStatus.VERIFIED,
        wpAttachmentId: null,
        mediaAssetId: "ma_unused",
      },
      {
        id: "bm_shared_dept",
        fileName: "shared-dept.webp",
        publicPath: "/blog/wp-content/uploads/cms/2026/12/shared-dept.webp",
        originalRelativePath: "cms/2026/12/shared-dept.webp",
        storageKey: "blog-uploads/cms/2026/12/shared-dept.webp",
        altText: "Department shared",
        caption: null,
        description: null,
        copyStatus: BlogMediaCopyStatus.VERIFIED,
        wpAttachmentId: null,
        mediaAssetId: "ma_shared",
      },
    ],
    blogSettings: [
      {
        id: "default",
        blogTitle: "Geeta University Blog",
        blogDescription: "Official editorial portal",
        postsPerPage: 12,
        heroMediaId: "bm_wp",
        featuredPostId: "post_1",
        featuredCategoryId: "tt_cat_shared",
        seoTitle: null,
        seoDescription: null,
        ogImageUrl: null,
        legacySiteUrl: "https://blog.geetauniversity.edu.in",
      },
    ],
    auditLogs: [],
  };

  const db = createMemoryDb(store);

  // 1. Sidebar navigation & RBAC
  const assetsGroup = navigationGroups.find((g) => g.id === "assets-publishing");
  assert.ok(assetsGroup);
  assert.deepEqual(
    assetsGroup.children.find((c) => c.href === "/admin/blogs"),
    { label: "Blogs", href: "/admin/blogs", permission: "manageContent" }
  );
  const blogSub = assetsGroup.subgroups?.find((s) => s.id === "blog-workspace");
  assert.ok(blogSub);
  for (const href of [
    "/admin/blogs/categories",
    "/admin/blogs/tags",
    "/admin/blogs/authors",
    "/admin/blogs/media",
    "/admin/blogs/settings",
  ]) {
    assert.ok(
      blogSub.children.some((c) => c.href === href),
      `Missing CMS-3 sidebar link: ${href}`
    );
  }
  assert.equal(
    blogSub.children.find((c) => c.href === "/admin/blogs/settings")?.permission,
    "manageSettings"
  );
  console.log("[PASS] 1. Sidebar navigation preserves CMS-1 check and registers all 5 CMS-3 sections");

  // 2. Category create, hierarchy cycle prevention, shared WP term split & delete guards
  const createParent = await executeSaveBlogTaxonomyTerm(db, editor, "category", {
    name: "Admissions",
    slug: "admissions",
    description: "Admissions guides",
    parentId: null,
    seoTitle: "Admissions Blog",
    seoDescription: "Read admission updates",
  });
  assert.equal(createParent.success, true);

  const createChild = await executeSaveBlogTaxonomyTerm(db, editor, "category", {
    name: "BTech Admissions",
    slug: "btech-admissions",
    description: null,
    parentId: createParent.id!,
    seoTitle: null,
    seoDescription: null,
  });
  assert.equal(createChild.success, true);

  // Cycle attempt (setting parent's parent to its child)
  const cycleRes = await executeSaveBlogTaxonomyTerm(db, editor, "category", {
    id: createParent.id!,
    name: "Admissions",
    slug: "admissions",
    description: "Admissions guides",
    parentId: createChild.id!,
    seoTitle: null,
    seoDescription: null,
  });
  assert.equal(cycleRes.success, false);
  assert.ok(cycleRes.error?.includes("circular parent"));

  // Duplicate slug rejected
  const dupCat = await executeSaveBlogTaxonomyTerm(db, editor, "category", {
    name: "Duplicate",
    slug: "admissions",
    description: null,
    parentId: null,
    seoTitle: null,
    seoDescription: null,
  });
  assert.equal(dupCat.success, false);
  assert.ok(dupCat.error?.includes("slug is already in use"));

  // Rename WP category sharing `term_shared` with `tt_tag_shared` -> splits term instead of mutating tag!
  const splitRes = await executeSaveBlogTaxonomyTerm(db, editor, "category", {
    id: "tt_cat_shared",
    name: "Engineering & Tech",
    slug: "engineering-tech",
    description: "Engineering cat",
    parentId: null,
    seoTitle: null,
    seoDescription: null,
  });
  assert.equal(splitRes.success, true);
  const untouchedSharedTerm = store.blogTerms.find((t) => t.id === "term_shared");
  assert.equal(untouchedSharedTerm?.slug, "engineering");
  assert.equal(store.blogTermMeta.length, 1);

  // Delete guards
  const editorDelCat = await executeDeleteBlogTaxonomyTerm(db, editor, "category", createChild.id!);
  assert.equal(editorDelCat.success, false);
  const adminDelParent = await executeDeleteBlogTaxonomyTerm(db, admin, "category", createParent.id!);
  assert.equal(adminDelParent.success, false);
  assert.ok(adminDelParent.error?.includes("child categories"));
  const adminDelChild = await executeDeleteBlogTaxonomyTerm(db, admin, "category", createChild.id!);
  assert.equal(adminDelChild.success, true);
  console.log("[PASS] 2. Category hierarchy, cycle prevention, WP shared-term splitting & delete guards");

  // 3. Tag CRUD + Tag Merge (dedup overlapping post link & update published count)
  const mergeRes = await executeMergeBlogTags(db, admin, {
    sourceId: "tt_tag_ai",
    targetId: "tt_tag_ml",
  });
  assert.equal(mergeRes.success, true);
  assert.equal(store.blogTermTaxonomies.some((t) => t.id === "tt_tag_ai"), false);
  const targetTagRow = store.blogTermTaxonomies.find((t) => t.id === "tt_tag_ml");
  // post_1 + post_2 are PUBLISHED (post_3 is DRAFT so published count = 2, total links = 3)
  assert.equal(targetTagRow?.count, 2);
  const mlLinks = store.blogPostTaxonomies.filter((pt) => pt.termTaxonomyId === "tt_tag_ml");
  assert.equal(mlLinks.length, 3);
  console.log("[PASS] 3. Tag merge deduplicates post links cleanly and updates published post counts");

  // 4. Author management: RBAC PII protection, WP field preservation & delete guard
  const editorPiiCreate = await executeSaveBlogAuthor(db, editor, {
    displayName: "Unauthorized Email",
    slug: "unauth-author",
    firstName: null,
    lastName: null,
    email: "leak@evil.example",
    bio: null,
    avatarUrl: null,
    websiteUrl: null,
    adminUserId: "u_admin",
    isLegacyOnly: false,
  });
  assert.equal(editorPiiCreate.success, false);

  // Editor updates WP author bio -> keeps existing email, adminUserId & wpUserId untouched!
  const editorBioUpdate = await executeSaveBlogAuthor(db, editor, {
    id: "author_wp",
    displayName: "GU Editorial Board",
    slug: "gu-editorial",
    firstName: "GU",
    lastName: "Editorial",
    email: null,
    bio: "Updated bio",
    avatarUrl: "/blog/wp-content/uploads/2025/05/legacy-hero.webp",
    websiteUrl: "https://geetauniversity.edu.in",
    adminUserId: null,
    isLegacyOnly: true,
  });
  assert.equal(editorBioUpdate.success, true);
  assert.deepEqual(editorBioUpdate.affectedSlugs, ["btech-ai-2026", "research-labs"]);
  const wpAuthor = store.blogAuthors.find((a) => a.id === "author_wp");
  assert.equal(wpAuthor?.email, "wp-author@geetauniversity.edu.in");
  assert.equal(wpAuthor?.adminUserId, "u_admin");
  assert.equal(wpAuthor?.wpUserId, 7);

  // Delete WP author blocked
  const delWpAuthor = await executeDeleteBlogAuthor(db, admin, "author_wp");
  assert.equal(delWpAuthor.success, false);
  assert.ok(delWpAuthor.error?.includes("Migrated WordPress authors"));

  // Admin creates & deletes clean CMS author
  const newAuthor = await executeSaveBlogAuthor(db, admin, {
    displayName: "Dr. Ritu Verma",
    slug: "dr-ritu-verma",
    firstName: "Ritu",
    lastName: "Verma",
    email: "ritu@geetauniversity.edu.in",
    bio: "Dean Research",
    avatarUrl: null,
    websiteUrl: null,
    adminUserId: "u_admin",
    isLegacyOnly: false,
  });
  assert.equal(newAuthor.success, true);
  const delNewAuthor = await executeDeleteBlogAuthor(db, admin, newAuthor.id!);
  assert.equal(delNewAuthor.success, true);
  console.log("[PASS] 4. Author RBAC PII guard, WP preservation & safe deletion verified");

  // 5. Blog Media: metadata update, usage inspector, WP/in-use/shared-asset delete protection
  const metaUpdate = await executeUpdateBlogMediaMetadata(db, editor, {
    id: "bm_wp",
    altText: "Updated campus cover alt",
    caption: "Geeta University campus",
    description: "Main campus photo",
  });
  assert.equal(metaUpdate.success, true);
  assert.deepEqual(metaUpdate.affectedSlugs, ["btech-ai-2026"]);
  assert.equal(store.blogMedia.find((m) => m.id === "bm_wp")?.wpAttachmentId, 901);

  const inlineUsage = await inspectBlogMediaUsage("bm_inuse_inline", db as unknown as PrismaClient);
  assert.equal(inlineUsage.inlineContentPosts.length, 1);
  assert.equal(inlineUsage.inlineContentPosts[0].slug, "research-labs");

  const deletedStorageKeys: string[] = [];
  const delMockStorage = async (key: string) => {
    deletedStorageKeys.push(key);
  };

  // WP media blocked
  const delWpMedia = await executeDeleteBlogMedia(db, admin, "bm_wp", delMockStorage);
  assert.equal(delWpMedia.success, false);

  // Inline content referenced media blocked
  const delInlineMedia = await executeDeleteBlogMedia(db, admin, "bm_inuse_inline", delMockStorage);
  assert.equal(delInlineMedia.success, false);
  assert.ok(delInlineMedia.error?.includes("in use"));

  // Shared non-blog MediaAsset deletes BlogMedia row ONLY without deleting shared file/MediaAsset
  const delSharedDept = await executeDeleteBlogMedia(db, admin, "bm_shared_dept", delMockStorage);
  assert.equal(delSharedDept.success, true);
  assert.equal(deletedStorageKeys.length, 0);
  assert.equal(store.mediaAssets.some((m) => m.id === "ma_shared"), true);

  // Truly unused CMS upload deletes BlogMedia + orphan MediaAsset + storage key
  const delUnusedCms = await executeDeleteBlogMedia(db, admin, "bm_unused_cms", delMockStorage);
  assert.equal(delUnusedCms.success, true);
  assert.deepEqual(deletedStorageKeys, ["blog-uploads/cms/2026/12/unused.webp"]);
  assert.equal(store.mediaAssets.some((m) => m.id === "ma_unused"), false);
  console.log("[PASS] 5. Blog media metadata update, inline usage check & multi-layer delete safety");

  // 6. Blog Settings: SUPER_ADMIN-only RBAC, hero/post/category validation, legacySiteUrl preservation
  const adminSettingsAttempt = await executeUpdateBlogSettings(db, admin, {
    blogTitle: "Hacked by Admin",
    blogDescription: null,
    postsPerPage: 10,
    heroMediaId: null,
    featuredPostId: null,
    featuredCategoryId: null,
    seoTitle: null,
    seoDescription: null,
    ogImageUrl: null,
  });
  assert.equal(adminSettingsAttempt.success, false);
  assert.ok(adminSettingsAttempt.error?.includes("SUPER_ADMIN"));

  const draftFeaturedAttempt = await executeUpdateBlogSettings(db, superAdmin, {
    blogTitle: "Geeta University Blog",
    blogDescription: null,
    postsPerPage: 12,
    heroMediaId: "bm_wp",
    featuredPostId: "post_3",
    featuredCategoryId: "tt_cat_shared",
    seoTitle: null,
    seoDescription: null,
    ogImageUrl: null,
  });
  assert.equal(draftFeaturedAttempt.success, false);

  const missingHeroAttempt = await executeUpdateBlogSettings(db, superAdmin, {
    blogTitle: "Geeta University Blog",
    blogDescription: null,
    postsPerPage: 12,
    heroMediaId: "bm_missing",
    featuredPostId: "post_1",
    featuredCategoryId: "tt_cat_shared",
    seoTitle: null,
    seoDescription: null,
    ogImageUrl: null,
  });
  assert.equal(missingHeroAttempt.success, false);

  const validSettingsSave = await executeUpdateBlogSettings(db, superAdmin, {
    blogTitle: "Geeta University Editorial",
    blogDescription: "Insights across Engineering, Law, Management and Research.",
    postsPerPage: 15,
    heroMediaId: "bm_wp",
    featuredPostId: "post_1",
    featuredCategoryId: "tt_cat_shared",
    seoTitle: "Geeta University Blog & Research Hub",
    seoDescription: "Official admissions, placements and faculty perspectives.",
    ogImageUrl: "/blog/wp-content/uploads/2025/05/legacy-hero.webp",
  });
  assert.equal(validSettingsSave.success, true);
  const savedSettings = store.blogSettings[0];
  assert.equal(savedSettings.postsPerPage, 15);
  assert.equal(savedSettings.legacySiteUrl, "https://blog.geetauniversity.edu.in");
  assert.equal(hasPermission(AdminRole.SUPER_ADMIN, "manageSettings"), true);
  assert.equal(hasPermission(AdminRole.ADMIN, "manageSettings"), false);
  assert.ok(store.auditLogs.length >= 6);
  console.log("[PASS] 6. Blog settings SUPER_ADMIN RBAC, referential validation, audit trail & legacySiteUrl preservation");

  console.log("\nAll 6 CMS-3 verification suites passed.");
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
