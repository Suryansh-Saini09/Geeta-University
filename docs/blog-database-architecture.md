# Blog Database Architecture — Geeta University

**Document Version:** 1.0.0  
**Target ORM / Engine:** Prisma ORM `6.19.3` on MySQL (`utf8mb4_unicode_ci`)  
**Scope:** Target database schema, WordPress source-to-target mapping, foreign-key deletion safety, media storage integration, and additive migration strategy.

---

## 1. Architectural Alignment & Guardrails

The blog database layer extends the existing Geeta University Next.js + MySQL architecture without duplicating infrastructure or modifying existing production tables:

- **Single Application Database & ORM:** Uses the existing MySQL database and `PrismaClient` singleton in [src/server/db/client.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/db/client.ts).
- **Zero Alteration to Existing Tables:**
  - `AdminUser` and `MediaAsset` receive **only virtual Prisma back-relation arrays** (`blogAuthorProfiles`, `blogPostRevisions`, `blogMediaAssets`). Zero SQL `ALTER TABLE` statements touch `AdminUser`, `MediaAsset`, `SeoMetadata`, `NewsArticle`, or any other existing table.
  - `SeoMetadata` is left untouched because blog posts require `noFollow`, `ogDescription`, `twitter*`, `structuredData`, and `VARCHAR(512)`/`TEXT` column widths.
  - `MediaAsset` is left untouched because its `storageKey`, `url`, `altText`, and `caption` columns are `VARCHAR(191)` and `sanitizeStorageKey()` rejects legacy WordPress filenames containing spaces or parentheses.
- **Single-Language Design:** No `translations` columns are included on blog models.
- **Additive SQL Migration:** Because historical models in [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma) and `CmsSectionVisibility` ([20261101_add_cms_section_visibility/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261101_add_cms_section_visibility/migration.sql)) predate full migration tracking, the blog migration uses explicit, standard `CREATE TABLE` statements (never `CREATE TABLE IF NOT EXISTS`, and never `prisma migrate dev` or `prisma db push --force-reset`).

---

## 2. WordPress `wp_posts` Source-to-Target Mapping

WordPress stores posts, pages, attachments, revisions, and custom post types in a single `{prefix}posts` table. The migration strictly separates these entity types:

| WordPress Source (`post_type` / `post_status`) | Destination Model | Notes |
| :--- | :--- | :--- |
| `post` (`publish`, `draft`, `pending`, `future`, `private`, `trash`, `auto-draft`) | `BlogPost` | Primary blog articles served at `/blog/{slug}/` when `PUBLISHED`. |
| `page` | `BlogPost` (`postType = "page"`) | Preserved with `postType = "page"` and `menuOrder`; scoped unique key `[postType, slug]`. |
| Custom post types (e.g., `elementor_library`, `acf-field`, etc.) | `BlogPost` (`postType = <wp_post_type>`) | Preserved losslessly with original `postType` and `wpStatusRaw`. |
| `attachment` | `BlogMedia` | Stored with full attachment metadata, derivative sizes, relative paths, and optional `MediaAsset` link. |
| `revision` / autosaves (`inherit`) | `BlogPostRevision` | Linked to parent `BlogPost` via `postId` (resolved from `post_parent`). |
| Unrecognized / orphan rows (e.g., revision whose parent post no longer exists) | Documented in `BlogMigrationRun.warnings` / validation report | Never silently dropped; logged with `wpPostId` and `post_type` for manual review. |

### Publishing Status Mapping (`BlogPostStatus`)

| WordPress `post_status` | `BlogPost.status` | `wpStatusRaw` | Publicly Visible? |
| :--- | :--- | :--- | :--- |
| `publish` | `PUBLISHED` | `"publish"` | Yes (at `/blog/{slug}/`) |
| `draft` | `DRAFT` | `"draft"` | No |
| `auto-draft` | `DRAFT` | `"auto-draft"` | No |
| `pending` | `PENDING_REVIEW` | `"pending"` | No |
| `future` | `SCHEDULED` | `"future"` | No (until `scheduledFor` / `publishedAt` passes and status becomes `PUBLISHED`) |
| `private` | `PRIVATE` | `"private"` | No |
| `trash` | `TRASHED` | `"trash"` | No |
| `inherit` (non-revision/non-attachment edge case) | `ARCHIVED` | `"inherit"` | No |
| Any other custom status | `DRAFT` (or `ARCHIVED` if inactive) | exact WP string | No |

---

## 3. Entity-Relationship Overview

```mermaid
erDiagram
  AdminUser ||--o{ BlogAuthor : "optional link (SetNull)"
  AdminUser ||--o{ BlogPostRevision : "CMS edits (SetNull)"
  MediaAsset ||--o{ BlogMedia : "optional link (SetNull)"

  BlogAuthor ||--o{ BlogPost : "author (SetNull)"
  BlogAuthor ||--o{ BlogPostRevision : "revision author (SetNull)"
  BlogMedia ||--o{ BlogPost : "featuredMedia (SetNull)"

  BlogPost ||--o{ BlogPostMeta : "raw wp_postmeta (Restrict)"
  BlogPost ||--o{ BlogPostRevision : "revisions (Restrict)"
  BlogPost ||--o{ BlogComment : "comments (Restrict)"
  BlogPost ||--o{ BlogPostTaxonomy : "term assignments (Restrict)"

  BlogTaxonomy ||--o{ BlogTermTaxonomy : "taxonomy defs (Restrict)"
  BlogTerm ||--o{ BlogTermTaxonomy : "terms (Restrict)"
  BlogTerm ||--o{ BlogTermMeta : "raw wp_termmeta (Restrict)"
  BlogTermTaxonomy ||--o{ BlogTermTaxonomy : "parent/children (SetNull)"
  BlogTermTaxonomy ||--o{ BlogPostTaxonomy : "post links (Restrict)"

  BlogComment ||--o{ BlogComment : "replies (SetNull)"
  BlogComment ||--o{ BlogCommentMeta : "raw wp_commentmeta (Restrict)"

  BlogMedia ||--o{ BlogSettings : "heroMedia (SetNull)"
  BlogPost ||--o{ BlogSettings : "featuredPost (SetNull)"
  BlogTermTaxonomy ||--o{ BlogSettings : "featuredCategory (SetNull)"
```

---

## 4. Foreign-Key Deletion Rules (Historical Data Protection)

To ensure historical imported WordPress records cannot be wiped by accidental cascading deletes:

- **`ON DELETE RESTRICT`** is enforced on all historical child-to-parent preservation tables:
  - `BlogPostMeta.postId -> BlogPost.id`
  - `BlogPostRevision.postId -> BlogPost.id`
  - `BlogComment.postId -> BlogPost.id`
  - `BlogCommentMeta.commentId -> BlogComment.id`
  - `BlogPostTaxonomy.postId -> BlogPost.id` and `termTaxonomyId -> BlogTermTaxonomy.id`
  - `BlogTermTaxonomy.taxonomyId -> BlogTaxonomy.id` and `termId -> BlogTerm.id`
  - `BlogTermMeta.termId -> BlogTerm.id`
- **`ON DELETE SET NULL`** is enforced on optional references and tree parent links:
  - `BlogPost.authorId -> BlogAuthor.id`
  - `BlogPost.featuredMediaId -> BlogMedia.id`
  - `BlogAuthor.adminUserId -> AdminUser.id`
  - `BlogMedia.mediaAssetId -> MediaAsset.id`
  - `BlogPostRevision.authorId -> BlogAuthor.id` and `createdByAdminId -> AdminUser.id`
  - `BlogTermTaxonomy.parentId -> BlogTermTaxonomy.id`
  - `BlogComment.parentId -> BlogComment.id`
  - `BlogSettings.heroMediaId`, `featuredPostId`, `featuredCategoryId`

Posts in the CMS should use status transitions (`ARCHIVED` or `TRASHED`) rather than hard SQL `DELETE` statements.

---

## 5. Media Storage Compatibility Architecture

- **Existing Next.js Media Root:** `MEDIA_STORAGE_ROOT=/home/u232028417/media_storage` (`MEDIA_STORAGE_DRIVER=local`).
- **Dedicated Blog Uploads Namespace:** WordPress `wp-content/uploads/` files will be copied (when Phase 5 runs) to:
  `/home/u232028417/media_storage/blog-uploads/`
  preserving the exact `YYYY/MM/filename` relative hierarchy.
- **Compatibility Path Mapping:**
  - Legacy HTML inside `BlogPost.contentHtml` may reference `https://geetauniversity.edu.in/blog/wp-content/uploads/2026/11/example.webp`.
  - `BlogMedia` records both `originalRelativePath` (`2026/11/example.webp`), `storageKey` (`blog-uploads/2026/11/example.webp`), `originalUrl`, and `publicPath` (`/blog/wp-content/uploads/2026/11/example.webp`).
  - A future read-only route handler or reverse-proxy rule can serve `/blog/wp-content/uploads/[...path]` directly from `MEDIA_STORAGE_ROOT/blog-uploads/` without altering original HTML or copying files into `.next/`.
