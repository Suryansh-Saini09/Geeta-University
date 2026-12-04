import assert from "node:assert/strict";
import { AdminRole, BlogMediaCopyStatus, BlogPostStatus } from "@prisma/client";
import {
  ADMIN_BLOG_RECENT_DAYS,
  buildAdminBlogOrderBy,
  buildAdminBlogWhere,
  buildAdminBlogsUrl,
  isMissingBlogSchemaError,
  mapAdminBlogPostRow,
  parseAdminBlogFilters,
  resolveEffectiveBlogUpdatedAt,
  type RawAdminBlogPostRow,
} from "../src/server/services/adminBlogs";
import { assertPermission, hasPermission } from "../src/server/auth/permissions";
import { navigationGroups } from "../src/components/admin/AdminSidebarNav";

function runTests() {
  console.log("=== CMS-1 Admin Blog Dashboard & Listing Tests ===\n");

  // 1. Filter parser defaults and sanitization
  const defaults = parseAdminBlogFilters({});
  assert.deepEqual(defaults, {
    query: "",
    status: "ALL",
    category: "",
    tag: "",
    recentOnly: false,
    sort: "published_desc",
    page: 1,
  });

  const noisy = parseAdminBlogFilters({
    q: ["  " + "x".repeat(200) + "  "],
    status: "invalid_status",
    category: "../etc/passwd",
    tag: "valid-tag-1",
    recent: "1",
    sort: "drop_table",
    page: "999999",
  });
  assert.equal(noisy.query.length, 120);
  assert.equal(noisy.status, "ALL");
  assert.equal(noisy.category, "", "Unsafe category slug must be stripped");
  assert.equal(noisy.tag, "valid-tag-1");
  assert.equal(noisy.recentOnly, true);
  assert.equal(noisy.sort, "published_desc");
  assert.equal(noisy.page, 1, "Out-of-bounds page must fall back to 1");

  const valid = parseAdminBlogFilters({
    q: "btech cse",
    status: "scheduled",
    category: "engineering",
    tag: "ai-ml",
    sort: "title_asc",
    page: "3",
  });
  assert.equal(valid.status, BlogPostStatus.SCHEDULED);
  assert.equal(valid.category, "engineering");
  assert.equal(valid.tag, "ai-ml");
  assert.equal(valid.sort, "title_asc");
  assert.equal(valid.page, 3);
  console.log("[PASS] 1. parseAdminBlogFilters validation & bounds");

  // 2. URL builder
  assert.equal(buildAdminBlogsUrl(defaults), "/admin/blogs");
  assert.equal(
    buildAdminBlogsUrl(valid, { status: BlogPostStatus.PUBLISHED, page: 1 }),
    "/admin/blogs?q=btech+cse&status=PUBLISHED&category=engineering&tag=ai-ml&sort=title_asc"
  );
  console.log("[PASS] 2. buildAdminBlogsUrl query preservation");

  // 3. Prisma where & orderBy builders
  const now = new Date("2026-12-03T12:00:00.000Z");
  const where = buildAdminBlogWhere(
    {
      query: "admission",
      status: BlogPostStatus.DRAFT,
      category: "admissions",
      tag: "cuet",
      recentOnly: true,
      sort: "updated_desc",
      page: 2,
    },
    now
  );
  assert.ok(Array.isArray(where.AND), "Combined filters should build AND array");
  const whereJson = JSON.stringify(where);
  assert.ok(whereJson.includes('"postType":"post"'));
  assert.ok(whereJson.includes('"status":"DRAFT"'));
  assert.ok(whereJson.includes('"taxonomyType":"category"'));
  assert.ok(whereJson.includes('"taxonomyType":"post_tag"'));
  assert.ok(whereJson.includes('"displayName":{"contains":"admission"}'));
  const expectedCutoff = new Date(
    now.getTime() - ADMIN_BLOG_RECENT_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  assert.ok(whereJson.includes(expectedCutoff));

  assert.deepEqual(buildAdminBlogOrderBy("title_asc"), [
    { title: "asc" },
    { id: "asc" },
  ]);
  assert.deepEqual(buildAdminBlogOrderBy("published_desc"), [
    { publishedAt: "desc" },
    { updatedAt: "desc" },
    { id: "desc" },
  ]);
  assert.deepEqual(buildAdminBlogOrderBy("updated_desc"), [
    { updatedAt: "desc" },
    { wpModifiedAt: "desc" },
    { id: "desc" },
  ]);
  console.log("[PASS] 3. Prisma where & orderBy builders");

  // 4. Effective updated timestamp resolution
  const importTime = new Date("2026-12-03T03:14:00.000Z");
  const wpModTime = new Date("2026-11-28T09:19:59.000Z");
  assert.equal(
    resolveEffectiveBlogUpdatedAt({
      createdAt: importTime,
      updatedAt: new Date("2026-12-03T03:14:01.000Z"),
      wpModifiedAt: wpModTime,
    }).toISOString(),
    wpModTime.toISOString(),
    "Untouched imported post must surface historical wpModifiedAt"
  );
  const cmsEditTime = new Date("2026-12-03T15:30:00.000Z");
  assert.equal(
    resolveEffectiveBlogUpdatedAt({
      createdAt: importTime,
      updatedAt: cmsEditTime,
      wpModifiedAt: wpModTime,
    }).toISOString(),
    cmsEditTime.toISOString(),
    "Post edited in CMS after import must surface CMS updatedAt"
  );
  console.log("[PASS] 4. Effective updated timestamp resolution");

  // 5. Row mapping: entity decoding, MISSING_SOURCE media guard, visibility guard
  const samplePublishedRow: RawAdminBlogPostRow = {
    id: "post-1",
    wpPostId: 2324,
    slug: "civil-engineering-specializations",
    title: "B.Tech Civil Engineering &amp; Specializations &#8211; 2026",
    status: BlogPostStatus.PUBLISHED,
    hasShortcodes: true,
    publishedAt: new Date("2026-10-01T10:00:00.000Z"),
    scheduledFor: null,
    wpModifiedAt: wpModTime,
    createdAt: importTime,
    updatedAt: importTime,
    author: {
      id: "auth-1",
      displayName: "Geeta &amp; Editorial Team",
      slug: "geeta-editorial",
    },
    featuredMedia: {
      id: "med-missing",
      fileName: "missing.webp",
      publicPath: "/blog/wp-content/uploads/2026/06/missing.webp",
      storageKey: "blog-uploads/2026/06/missing.webp",
      copyStatus: BlogMediaCopyStatus.MISSING_SOURCE,
      altText: "Missing alt",
      caption: null,
      width: 1200,
      height: 630,
      derivatives: null,
    },
    taxonomies: [
      {
        isPrimary: true,
        termTaxonomy: {
          id: "tt-cat-1",
          taxonomyType: "category",
          term: {
            name: "School of Hospitality &amp; Hotel Management",
            slug: "hotel-management",
          },
        },
      },
      {
        isPrimary: false,
        termTaxonomy: {
          id: "tt-tag-1",
          taxonomyType: "post_tag",
          term: { name: "Career &amp; Scope", slug: "career-scope" },
        },
      },
    ],
  };

  const mappedPublished = mapAdminBlogPostRow(samplePublishedRow, now);
  assert.equal(mappedPublished.title, "B.Tech Civil Engineering & Specializations – 2026");
  assert.equal(mappedPublished.author?.displayName, "Geeta & Editorial Team");
  assert.equal(mappedPublished.categories[0]?.name, "School of Hospitality & Hotel Management");
  assert.equal(mappedPublished.tags[0]?.name, "Career & Scope");
  assert.equal(mappedPublished.thumbnail, null, "MISSING_SOURCE media must never yield a thumbnail");
  assert.equal(mappedPublished.hasMissingMediaSource, true);
  assert.equal(mappedPublished.isPubliclyVisible, true);

  const mappedDraft = mapAdminBlogPostRow(
    {
      ...samplePublishedRow,
      id: "post-2",
      status: BlogPostStatus.DRAFT,
      featuredMedia: {
        ...samplePublishedRow.featuredMedia!,
        copyStatus: BlogMediaCopyStatus.VERIFIED,
        publicPath: "/blog/wp-content/uploads/2026/06/valid.webp",
      },
    },
    now
  );
  assert.equal(mappedDraft.isPubliclyVisible, false, "DRAFT must never be publicly visible");
  assert.equal(
    mappedDraft.thumbnail?.src,
    "/blog/wp-content/uploads/2026/06/valid.webp"
  );

  const mappedFuture = mapAdminBlogPostRow(
    {
      ...samplePublishedRow,
      id: "post-3",
      status: BlogPostStatus.PUBLISHED,
      publishedAt: new Date("2027-01-01T00:00:00.000Z"),
    },
    now
  );
  assert.equal(mappedFuture.isPubliclyVisible, false, "Future publishedAt must not be publicly visible");
  console.log("[PASS] 5. Row mapping, entity decoding, media guard & visibility");

  // 6. Missing schema error detection
  assert.equal(isMissingBlogSchemaError({ code: "P2021" }), true);
  assert.equal(
    isMissingBlogSchemaError(new Error("Table 'u232028417_Geeta_Next.BlogPost' doesn't exist")),
    true
  );
  assert.equal(isMissingBlogSchemaError(new Error("Connection refused")), false);
  console.log("[PASS] 6. Missing schema detection");

  // 7. RBAC permissions & sidebar navigation registration
  assert.equal(hasPermission(AdminRole.EDITOR, "manageContent"), true);
  assert.equal(hasPermission(AdminRole.EDITOR, "publishContent"), false);
  assert.equal(hasPermission(AdminRole.EDITOR, "deleteContent"), false);
  assert.equal(hasPermission(AdminRole.ADMIN, "publishContent"), true);
  assert.equal(hasPermission(AdminRole.SUPER_ADMIN, "manageSettings"), true);
  assert.throws(() => assertPermission(AdminRole.EDITOR, "publishContent"), /Forbidden/);

  const assetsGroup = navigationGroups.find((g) => g.id === "assets-publishing");
  assert.ok(assetsGroup, "assets-publishing group must exist");
  const blogsNav = assetsGroup.children.find((c) => c.href === "/admin/blogs");
  assert.deepEqual(blogsNav, {
    label: "Blogs",
    href: "/admin/blogs",
    permission: "manageContent",
  });
  console.log("[PASS] 7. RBAC permissions & sidebar navigation");

  console.log("\nAll 7 CMS-1 test groups passed.");
}

runTests();
