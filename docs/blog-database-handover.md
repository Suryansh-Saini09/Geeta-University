# Blog Database Handover for CMS Development (Suryansh)

**Document Version:** 1.0.0  
**Target Stack:** Next.js 16 (App Router) · Prisma ORM `6.19.3` · MySQL (`utf8mb4_unicode_ci`)  
**Prisma Schema:** [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma)  
**SQL Migration:** [prisma/migrations/20261202103000_add_blog_models/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql)  
**Architecture Companion:** [docs/blog-database-architecture.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-database-architecture.md)

> **Scope Note:** This database contract supports full lossless import of the Geeta University WordPress blog (`/blog/`) and provides all tables required for the future Blog CMS and public `/blog/` + `/blog/[slug]/` routes without redesigning any tables. This project is intentionally **single-language** (no `translations` columns exist on blog tables).

---

## 1. Model Inventory & Purpose

| # | Prisma Model | Purpose |
| :--- | :--- | :--- |
| 1 | `BlogPost` | Core blog posts, imported pages (`postType = "page"`), and custom post types with full SEO, Open Graph, Twitter, and raw WordPress HTML preservation. |
| 2 | `BlogAuthor` | Legacy and CMS author profiles, optionally linked to `AdminUser` (`adminUserId`) without ever auto-creating admin logins. |
| 3 | `BlogMedia` | WordPress media attachments (`wp_posts` where `post_type = 'attachment'`), persistent storage keys under `blog-uploads/`, checksums, derivatives, and optional link to `MediaAsset`. |
| 4 | `BlogTaxonomy` | Taxonomy definitions (`category`, `post_tag`, and any custom WordPress taxonomies). |
| 5 | `BlogTerm` | Canonical term names and slugs (`wp_terms`). |
| 6 | `BlogTermMeta` | Lossless preservation of `wp_termmeta` (including PHP-serialized strings). |
| 7 | `BlogTermTaxonomy` | Taxonomy-scoped terms (`wp_term_taxonomy`) with hierarchy (`parentId` self-relation), post counts, and term SEO fields. |
| 8 | `BlogPostTaxonomy` | Many-to-many assignment between `BlogPost` and `BlogTermTaxonomy` (`termOrder`, `isPrimary`). |
| 9 | `BlogPostMeta` | Lossless preservation of all `wp_postmeta` rows (supports duplicate `metaKey` entries, `LongText`, and PHP-serialized payloads). |
| 10 | `BlogPostRevision` | Imported WordPress revisions/autosaves plus future CMS edit snapshots (`snapshot` JSON). |
| 11 | `BlogComment` | Threaded WordPress comments (`parentId` self-relation) with moderation states and protected PII fields. |
| 12 | `BlogCommentMeta` | Lossless preservation of `wp_commentmeta`. |
| 13 | `BlogSettings` | Singleton configuration (`id = "default"`) for the `/blog/` landing page (title, hero media, featured post, featured category, pagination, SEO). |
| 14 | `BlogMigrationRun` | Execution audit trail, counters, warnings/errors, and resumability checkpoints for migration scripts. |

---

## 2. Enums & Publishing Status Definitions

### `BlogPostStatus`

| Enum Value | Meaning | Typical WP Source `post_status` | Public Visibility |
| :--- | :--- | :--- | :--- |
| `DRAFT` | Work-in-progress post | `draft`, `auto-draft` | Hidden (CMS only) |
| `PENDING_REVIEW` | Submitted by author/editor awaiting approval | `pending` | Hidden (CMS only) |
| `SCHEDULED` | Approved for future publication at `scheduledFor` | `future` | Hidden until `scheduledFor <= now` (or transition to `PUBLISHED`) |
| `PUBLISHED` | Live public article at `/blog/{slug}/` | `publish` | **Public** (`postType = "post"` and `publishedAt <= now`) |
| `PRIVATE` | Authenticated/internal visibility only | `private` | Hidden from public `/blog/` |
| `ARCHIVED` | Retired from public blog without deleting history | `inherit` (non-attachment/non-revision edge cases) | Hidden from public `/blog/` |
| `TRASHED` | Soft-deleted post retaining historical relations | `trash` | Hidden from public `/blog/` |

#### Allowed CMS Status Transitions

```text
DRAFT            -> PENDING_REVIEW | SCHEDULED | PUBLISHED | PRIVATE | ARCHIVED | TRASHED
PENDING_REVIEW   -> DRAFT | SCHEDULED | PUBLISHED | ARCHIVED | TRASHED
SCHEDULED        -> DRAFT | PUBLISHED | ARCHIVED | TRASHED
PUBLISHED        -> DRAFT (unpublish) | ARCHIVED | TRASHED
PRIVATE          -> DRAFT | PUBLISHED | ARCHIVED | TRASHED
ARCHIVED         -> DRAFT (restore) | TRASHED
TRASHED          -> DRAFT (restore) | ARCHIVED
```

- Enforce `publishContent` RBAC permission ([src/server/auth/permissions.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/auth/permissions.ts)) when transitioning to `PUBLISHED` or `SCHEDULED`, and `deleteContent` when moving to `ARCHIVED` or `TRASHED`.
- **Never hard-delete** imported `BlogPost` rows: `BlogPostMeta`, `BlogPostRevision`, `BlogComment`, and `BlogPostTaxonomy` enforce `ON DELETE RESTRICT`.

### `BlogCommentStatus`
`APPROVED` (`1`) · `PENDING` (`0`) · `SPAM` (`spam`) · `TRASHED` (`trash` / `post-trashed`)

### `BlogMediaCopyStatus`
`PENDING` · `COPIED` · `VERIFIED` · `MISSING_SOURCE` · `FAILED`

### `BlogMigrationStatus`
`RUNNING` · `DRY_RUN_COMPLETED` · `COMPLETED` · `PARTIAL` · `FAILED`

---

## 3. Detailed Field Descriptions, Foreign Keys & Indexes

### 3.1 `BlogPost`
- **Identity & WP Provenance:** `id` (`cuid`), `wpPostId` (`Int?`, `@unique`), `wpParentId` (`Int?`), `wpGuid` (`VarChar(512)?`), `legacySource` (`VarChar(64)`, default `"wordpress-blog-a"`).
- **Routing & Content:**
  - `postType` (`VarChar(64)`, default `"post"`): `"post"` for standard blog articles served at `/blog/{slug}/`; `"page"` or custom post types preserved separately.
  - `slug` (`VarChar(255)`): Public URL slug. Unique per `postType` via `@@unique([postType, slug])`.
  - `wpOriginalSlug` (`VarChar(255)?`): Original WP `post_name` prior to any collision disambiguation.
  - `title` (`VarChar(512)`), `excerpt` (`Text?`), `contentHtml` (`LongText`).
  - `contentFormat` (`VarChar(32)`, default `"wordpress-html"`): Distinguishes legacy WordPress HTML from future CMS-authored HTML.
  - `hasShortcodes` (`Boolean`), `detectedShortcodes` (`Json?`), `detectedBlocks` (`Json?`): Flags posts containing `[shortcodes]` or `<!-- wp:... -->` blocks so public rendering can handle or inspect them safely.
- **Status & Scheduling:** `status` (`BlogPostStatus`), `wpStatusRaw` (`VarChar(64)?`), `publishedAt` (`DateTime?`), `wpModifiedAt` (`DateTime?`), `scheduledFor` (`DateTime?`), `commentStatus` (`VarChar(32)?`), `pingStatus` (`VarChar(32)?`), `menuOrder` (`Int`, default `0`).
- **Relations:**
  - `authorId -> BlogAuthor.id` (`ON DELETE SET NULL`)
  - `featuredMediaId -> BlogMedia.id` (`ON DELETE SET NULL`)
- **SEO, Open Graph, Twitter & Schema:**
  - `seoTitle` (`VarChar(512)?`), `seoDescription` (`Text?`), `canonicalUrl` (`VarChar(512)?`)
  - `noIndex` (`Boolean`, default `false`), `noFollow` (`Boolean`, default `false`)
  - `ogTitle` (`VarChar(512)?`), `ogDescription` (`Text?`), `ogImageUrl` (`VarChar(512)?`), `ogType` (`VarChar(64)?`)
  - `twitterTitle` (`VarChar(512)?`), `twitterDescription` (`Text?`), `twitterImageUrl` (`VarChar(512)?`), `twitterCard` (`VarChar(64)?`)
  - `structuredData` (`Json?`): Preserved JSON-LD / FAQ schema when present.
  - `seoPluginSource` (`VarChar(64)?`): e.g. `"rank_math"`, `"yoast"`, `"aioseo"`, `"manual"`.
- **Indexes:** `@@unique([postType, slug])`, `@@index([slug])`, `@@index([status, publishedAt])`, `@@index([postType, status, publishedAt])`, `@@index([authorId])`, `@@index([featuredMediaId])`, `@@index([wpParentId])`.

### 3.2 `BlogAuthor`
- **Fields:** `id`, `wpUserId` (`Int?`, `@unique`), `wpUserLogin` (`VarChar(191)?`), `wpUserNicename` (`VarChar(191)?`), `slug` (`VarChar(191)`, `@unique`), `displayName` (`VarChar(255)`), `firstName`, `lastName`, `email` (`VarChar(255)?`), `bio` (`Text?`), `avatarUrl` (`VarChar(512)?`), `websiteUrl` (`VarChar(512)?`), `socialLinks` (`Json?`), `wpRoleRaw` (`VarChar(128)?`), `adminUserId` (`String?`), `isLegacyOnly` (`Boolean`, default `true`).
- **Relation:** `adminUserId -> AdminUser.id` (`ON DELETE SET NULL`).
- **Security Rule:** `email`, `wpUserLogin`, and `wpRoleRaw` are **internal/protected**. Never select or serialize `email` in public blog API/SSR payloads. Never auto-provision `AdminUser` rows from `BlogAuthor`.

### 3.3 `BlogMedia`
- **Fields:** `id`, `wpAttachmentId` (`Int?`, `@unique`), `wpParentPostId` (`Int?`), `wpGuid` (`VarChar(512)?`), `fileName` (`VarChar(255)`), `originalRelativePath` (`VarChar(512)?`), `originalUrl` (`VarChar(512)?`), `storageKey` (`VarChar(512)?`, `@unique`), `publicPath` (`VarChar(512)?`), `mimeType` (`VarChar(128)`), `sizeBytes` (`Int?`), `width` (`Int?`), `height` (`Int?`), `sha256` (`VarChar(64)?`), `altText` (`Text?`), `caption` (`Text?`), `description` (`Text?`), `wpAttachmentMetaRaw` (`LongText?`), `derivatives` (`Json?`), `copyStatus` (`BlogMediaCopyStatus`), `mediaAssetId` (`String?`), `uploadedAt` (`DateTime?`).
- **Relation:** `mediaAssetId -> MediaAsset.id` (`ON DELETE SET NULL`).
- **Media Storage Conventions:**
  - Persistent root in production: `/home/u232028417/media_storage` (`MEDIA_STORAGE_ROOT`).
  - Migrated WordPress uploads live under `blog-uploads/` inside `MEDIA_STORAGE_ROOT` (e.g., `storageKey = "blog-uploads/2026/11/example.webp"`), preserving exact year/month directory nesting.
  - `publicPath` stores the compatibility path `/blog/wp-content/uploads/2026/11/example.webp`.
  - New uploads created later in the Blog CMS should either save via [cmsUploadService.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/cmsUploadService.ts) (`contentArea: "blog"`) and optionally link `mediaAssetId`, or store directly in `blog-uploads/` and create a `BlogMedia` record.
  - Note: Legacy filenames in `BlogMedia.originalRelativePath` / `storageKey` may contain spaces or parentheses that `sanitizeStorageKey()` in [provider.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts#L59-L76) rejects. When implementing the public `/blog/wp-content/uploads/[...path]` handler, validate against `..`, null bytes, and path-escape via `path.resolve(baseDir, ...)` rather than mutating legacy filenames.

### 3.4 Generic Taxonomy System (`BlogTaxonomy`, `BlogTerm`, `BlogTermMeta`, `BlogTermTaxonomy`, `BlogPostTaxonomy`)
- `BlogTaxonomy` registers taxonomy types by `key` (`"category"`, `"post_tag"`, or any custom WordPress taxonomy) with `hierarchical` (`true` for categories, `false` for tags).
- `BlogTerm` holds the shared term identity (`wpTermId`, `name`, `slug`, `termGroup`).
- `BlogTermMeta` holds raw `wp_termmeta` key/value pairs (`LongText`, `isSerializedPhp`).
- `BlogTermTaxonomy` scopes a term to a taxonomy (`taxonomyType` + `termId` unique, `wpTermTaxonomyId` unique), stores `description`, `count`, `seoTitle`, `seoDescription`, and supports parent-child hierarchy via `parentId -> BlogTermTaxonomy.id` (`ON DELETE SET NULL`).
- `BlogPostTaxonomy` links `BlogPost` and `BlogTermTaxonomy` (`@@id([postId, termTaxonomyId])`, `termOrder`, `isPrimary`).
- **To query categories for a post:** filter `taxonomies` where `termTaxonomy.taxonomyType === "category"`.
- **To query tags for a post:** filter `taxonomies` where `termTaxonomy.taxonomyType === "post_tag"`.
- **To detach a category/tag from a post in CMS:** delete the `BlogPostTaxonomy` join row directly (since `postId` and `termTaxonomyId` use `ON DELETE RESTRICT`).

### 3.5 Raw WordPress Metadata (`BlogPostMeta`, `BlogCommentMeta`, `BlogTermMeta`)
- Every original row from `wp_postmeta`, `wp_commentmeta`, and `wp_termmeta` is preserved with `wpMetaId` (`@unique` for idempotent upserts), `metaKey`, `metaValue` (`LongText`), and `isSerializedPhp` (`Boolean`).
- `BlogPostMeta.isMapped` indicates whether the importer also extracted that key into a structured `BlogPost` column (e.g., `_thumbnail_id` -> `featuredMediaId`, Rank Math / Yoast SEO keys -> `seoTitle`, etc.).
- **Rule:** Never overwrite or delete unmapped `BlogPostMeta` rows when editing a post in the CMS, and never run `JSON.parse`/`JSON.stringify` over `isSerializedPhp = true` values.

### 3.6 Revisions (`BlogPostRevision`)
- Stores both imported WordPress revisions/autosaves (`wpRevisionId`, `wpParentPostId`, `wpPostType`, `isAutosave`, `wpCreatedAt`) and future CMS snapshots (`snapshot` JSON, `createdByAdminId -> AdminUser.id`, `note`).
- When Suryansh implements `updatePost` in the CMS, append a `BlogPostRevision` row (`revisionNumber = max + 1`, `createdByAdminId = session.user.id`, `snapshot = { title, slug, excerpt, contentHtml, status, seoTitle, ... }`) inside the update transaction.

### 3.7 Comments (`BlogComment`, `BlogCommentMeta`)
- Stores threaded comments (`parentId -> BlogComment.id`), `status` (`BlogCommentStatus`), `wpApprovedRaw`, `commentType`, `commentedAt`, and `BlogCommentMeta`.
- **Privacy / PII Rule:** `authorEmail`, `authorIp`, and `userAgent` are stored strictly for archival/moderation fidelity and **must never** be returned by public blog pages or public API endpoints.

### 3.8 `BlogSettings`
- Singleton row (`id = "default"`) powering `/blog/`:
  - `blogTitle`, `blogDescription`, `postsPerPage` (default `12`)
  - `heroMediaId -> BlogMedia` (`ON DELETE SET NULL`)
  - `featuredPostId -> BlogPost` (`ON DELETE SET NULL`)
  - `featuredCategoryId -> BlogTermTaxonomy` (`ON DELETE SET NULL`)
  - `seoTitle`, `seoDescription`, `ogImageUrl`, `legacySiteUrl`

---

## 4. Public Rendering & HTML Sanitization Rules

1. `BlogPost.contentHtml` stores **raw preserved WordPress HTML** (including Gutenberg comments `<!-- wp:... -->` and `[shortcodes]`).
2. **Never mutate `contentHtml` destructively** during migration.
3. At **render time** in Next.js public pages (`/blog/[slug]/`), pass `contentHtml` through a dedicated blog HTML sanitization/rendering layer extending [src/lib/security/htmlSanitizer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/security/htmlSanitizer.ts) (allowing safe blog media tags like `img`, `figure`, `figcaption`, `picture`, `source`, and whitelisted `iframe` embeds if needed while stripping `<script>`, `on*` handlers, and `javascript:` URLs).
4. Canonical URLs for published posts should resolve via [src/lib/seo/urlSafety.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/seo/urlSafety.ts) to `https://geetauniversity.edu.in/blog/${post.slug}/` unless overridden by a valid `post.canonicalUrl`.

---

## 5. Required CMS CRUD Operations & Service Contracts

Suryansh should implement server services under `src/server/services/blog*.ts`, Zod validators under `src/validations/blog.ts`, and admin Server Actions / routes under `src/features/admin/blog/*` following the existing patterns in [src/server/services/news.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/services/news.ts) and [src/features/admin/news/actions.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/features/admin/news/actions.ts).

### Required CRUD & Workflow Matrix

| Operation | Permission (`ADMIN_PERMISSIONS`) | Core Prisma Calls | Cache / Audit Hooks |
| :--- | :--- | :--- | :--- |
| **Create Post** | `manageContent` | `prisma.blogPost.create` + `blogPostTaxonomy.createMany` + initial `blogPostRevision.create` | `recordAuditLog` (`CREATE`) |
| **Read Post (Admin / Public)** | Admin: `manageContent`; Public: none | `prisma.blogPost.findUnique` / `findMany` with explicit `select` excluding author `email` & comment PII | `unstable_cache` + `CACHE_TAGS` |
| **Update Post** | `manageContent` (plus `publishContent` if already `PUBLISHED`) | `$transaction`: snapshot current state to `blogPostRevision.create`, update `blogPost`, sync `blogPostTaxonomy` | `recordAuditLog` (`UPDATE`) + `invalidateCacheTag` |
| **Save Draft** | `manageContent` | Update `status = DRAFT` (keep `publishedAt` untouched if previously published, or `null` if never published) | `recordAuditLog` (`UPDATE`) |
| **Submit for Review** | `manageContent` | Transition `DRAFT -> PENDING_REVIEW` | `recordAuditLog` (`UPDATE`) |
| **Schedule Publication** | `publishContent` | Transition `-> SCHEDULED`, set `scheduledFor` (future UTC timestamp) | `recordAuditLog` (`UPDATE`) |
| **Publish** | `publishContent` | Transition `-> PUBLISHED`, set `publishedAt = existing.publishedAt ?? new Date()`, clear `scheduledFor` | `recordAuditLog` (`PUBLISH`) + `revalidatePath("/blog")` |
| **Unpublish** | `publishContent` | Transition `PUBLISHED -> DRAFT` | `recordAuditLog` (`UNPUBLISH`) + `revalidatePath` |
| **Archive / Restore** | `deleteContent` | Transition `-> ARCHIVED` or `TRASHED`; restore `-> DRAFT` (never hard-delete) | `recordAuditLog` (`DELETE` / `UPDATE`) |
| **Manage Categories / Tags** | `manageContent` | Upsert `blogTerm` + `blogTermTaxonomy`; check `blogPostTaxonomy.count` before removing unused terms | `recordAuditLog` + `invalidateCacheTag` |
| **Manage Authors** | `manageUsers` / `manageContent` | Create/update `blogAuthor`; optional link `adminUserId` to existing `AdminUser` | `recordAuditLog` |
| **Upload / Select Media** | `manageContent` | Upload via `saveCmsAsset(..., { contentArea: "blog" })` and create/select `blogMedia` | `recordAuditLog` |
| **Edit SEO Metadata** | `manageContent` | Update `seoTitle`, `seoDescription`, `canonicalUrl`, `noIndex`, `noFollow`, `og*`, `twitter*`, `structuredData` | `recordAuditLog` (`UPDATE`) + `invalidateCacheTag` |
| **Manage Revisions** | `manageContent` | List `blogPostRevision` ordered by `createdAt desc`; restore creates a new revision before overwriting `blogPost` | `recordAuditLog` (`UPDATE`) |
| **Update Blog Settings** | `manageSettings` | `prisma.blogSettings.upsert({ where: { id: "default" }, ... })` | `recordAuditLog` (`UPDATE`) + `revalidatePath("/blog")` |

---

## 6. Example Prisma Queries & Sample Records

### 6.1 Public Blog Post Query (Safe Projection — Zero Author Email or Comment PII)

```ts
const post = await prisma.blogPost.findFirst({
  where: {
    postType: "post",
    slug,
    status: "PUBLISHED",
    publishedAt: { not: null, lte: new Date() },
  },
  select: {
    id: true,
    wpPostId: true,
    title: true,
    slug: true,
    excerpt: true,
    contentHtml: true,
    publishedAt: true,
    wpModifiedAt: true,
    seoTitle: true,
    seoDescription: true,
    canonicalUrl: true,
    noIndex: true,
    noFollow: true,
    ogTitle: true,
    ogDescription: true,
    ogImageUrl: true,
    twitterTitle: true,
    twitterDescription: true,
    twitterImageUrl: true,
    structuredData: true,
    author: {
      select: {
        id: true,
        slug: true,
        displayName: true,
        bio: true,
        avatarUrl: true,
        websiteUrl: true,
        // NEVER select `email` for public responses
      },
    },
    featuredMedia: {
      select: {
        id: true,
        publicPath: true,
        originalUrl: true,
        altText: true,
        caption: true,
        width: true,
        height: true,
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
```

### 6.2 Sample Migrated Record Shapes

```json
{
  "BlogPost": {
    "id": "clx9blogpost0001",
    "wpPostId": 4821,
    "postType": "post",
    "title": "Why AI & Data Science Careers Are Booming in 2026",
    "slug": "why-ai-data-science-careers-are-booming-2026",
    "wpOriginalSlug": "why-ai-data-science-careers-are-booming-2026",
    "status": "PUBLISHED",
    "wpStatusRaw": "publish",
    "publishedAt": "2026-08-14T09:30:00.000Z",
    "seoTitle": "AI & Data Science Careers in 2026 | Geeta University Blog",
    "seoPluginSource": "rank_math",
    "noIndex": false,
    "noFollow": false,
    "legacySource": "wordpress-blog-a"
  },
  "BlogMedia": {
    "id": "clx9blogmedia0001",
    "wpAttachmentId": 4822,
    "fileName": "ai-lab-panipat.webp",
    "originalRelativePath": "2026/08/ai-lab-panipat.webp",
    "originalUrl": "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/08/ai-lab-panipat.webp",
    "storageKey": "blog-uploads/2026/08/ai-lab-panipat.webp",
    "publicPath": "/blog/wp-content/uploads/2026/08/ai-lab-panipat.webp",
    "mimeType": "image/webp",
    "copyStatus": "VERIFIED"
  },
  "BlogPostMeta": {
    "wpMetaId": 91822,
    "metaKey": "rank_math_focus_keyword",
    "metaValue": "AI and Data Science careers",
    "isSerializedPhp": false,
    "isMapped": false
  }
}
```

---

## 7. Integration Checklist for Future Public Cutover (Not Yet Implemented)

When Suryansh builds the CMS and public `/blog/` routes later:
1. Add `/blog` and published `BlogPost` entries (`postType = "post"`, `status = "PUBLISHED"`, `noIndex = false`) to [src/app/sitemap.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/sitemap.ts).
2. Add `/blog/` route resolution to [src/lib/search/urlResolver.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/search/urlResolver.ts) and index published posts in `search_documents`.
3. Add a read-only static/media route at `src/app/blog/wp-content/uploads/[...path]/route.ts` (or web-server alias) backed by `MEDIA_STORAGE_ROOT/blog-uploads/` so legacy in-article image URLs resolve seamlessly after cutover.
4. Remove the WordPress coexistence comment in [src/app/robots.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/robots.ts) once `/blog/` is served natively by Next.js.
