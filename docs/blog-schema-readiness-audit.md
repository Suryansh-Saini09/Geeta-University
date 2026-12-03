# Phase 5A — Next.js Blog Database Schema Readiness Audit

**Audit Date:** 2026-12-02  
**JSON Deliverable:** [reports/blog-schema-readiness-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-schema-readiness-audit.json)  
**Target Architecture Audited:** [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma) · [prisma/migrations/20261202103000_add_blog_models/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql)  
**Safety Compliance:** Strictly read-only inspection (`npx prisma validate`, `SELECT` on `information_schema` / `_prisma_migrations` under `SET SESSION TRANSACTION READ ONLY`, and static source/media storage inspection). No `prisma migrate`/`db push`, no mutating SQL, no WordPress DB connection, no credentials/URLs exposed, and zero modifications to application code, schema, migration SQL, or database.

---

## 1. Current Prisma Schema Audit (14 Blog Models + 4 Enums)

### Schema Validation Result (`npx prisma validate`)
- **Command:** `npx prisma validate`
- **Result:** **PASS** — `The schema at prisma\schema.prisma is valid 🚀` (`57` models total: `43` existing + `14` Blog; `9` enums including `4` Blog enums: `BlogPostStatus`, `BlogCommentStatus`, `BlogMediaCopyStatus`, `BlogMigrationStatus`).
- **`@map` and `@@map` Conventions:** None of the `14` Blog models use `@@map` or field-level `@map`; every model maps 1:1 to its exact PascalCase table name and camelCase columns in MySQL/MariaDB. *(The full field-by-field MySQL type/default listing for all 14 models is recorded verbatim in [reports/blog-schema-readiness-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-schema-readiness-audit.json).)*

### Complete 14-Model Structural Mapping (Verified from `schema.prisma` + `migration.sql`)

| # | Prisma Model (`@@map`) | Physical Table | PK | Unique Constraints | Indexes | Foreign Keys (`ON DELETE` / `ON UPDATE`) | Key Fields & Nullability Summary |
| ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `BlogAuthor` *(none)* | `BlogAuthor` | `id` (`VARCHAR(191)`) | `wpUserId`, `slug` (`VARCHAR(191)`) | `adminUserId`, `displayName` | `adminUserId` -> `AdminUser(id)` (`SET NULL` / `CASCADE`) | `18` cols; required: `id`, `slug`, `displayName`, `isLegacyOnly` (`DEFAULT true`), `createdAt` (`CURRENT_TIMESTAMP(3)`), `updatedAt`; nullable: `wpUserId`, `wpUserLogin`, `wpUserNicename`, `firstName`, `lastName`, `email`, `bio` (`TEXT`), `avatarUrl`/`websiteUrl` (`VARCHAR(512)`), `socialLinks` (`JSON`), `wpRoleRaw`, `adminUserId` |
| 2 | `BlogMedia` *(none)* | `BlogMedia` | `id` (`VARCHAR(191)`) | `wpAttachmentId`, `storageKey` (`VARCHAR(512)`) | `wpParentPostId`, `mimeType`, `copyStatus`, `sha256`, `mediaAssetId`, `originalRelativePath` | `mediaAssetId` -> `MediaAsset(id)` (`SET NULL` / `CASCADE`) | `24` cols; required: `id`, `fileName` (`VARCHAR(255)`), `mimeType` (`VARCHAR(128)`), `copyStatus` (`ENUM` `DEFAULT 'PENDING'`), `createdAt`, `updatedAt`; `wpAttachmentMetaRaw` (`LONGTEXT`), `derivatives` (`JSON`), `sha256` (`VARCHAR(64)`) |
| 3 | `BlogPost` *(none)* | `BlogPost` | `id` (`VARCHAR(191)`) | `wpPostId`, `(postType, slug)` | `slug`, `(status, publishedAt)`, `(postType, status, publishedAt)`, `authorId`, `featuredMediaId`, `wpParentId` | `authorId` -> `BlogAuthor(id)` (`SET NULL` / `CASCADE`); `featuredMediaId` -> `BlogMedia(id)` (`SET NULL` / `CASCADE`) | `42` cols; required: `id`, `slug` (`VARCHAR(255)`), `postType` (`DEFAULT 'post'`), `title` (`VARCHAR(512)`), `contentHtml` (`LONGTEXT`), `contentFormat` (`DEFAULT 'wordpress-html'`), `hasShortcodes` (`DEFAULT false`), `status` (`ENUM` `DEFAULT 'DRAFT'`), `menuOrder` (`DEFAULT 0`), `noIndex`/`noFollow` (`DEFAULT false`), `legacySource` (`DEFAULT 'wordpress-blog-a'`), `createdAt`, `updatedAt`; optional JSON (`detectedShortcodes`, `detectedBlocks`, `structuredData`) & SEO/OG/Twitter cols |
| 4 | `BlogTaxonomy` *(none)* | `BlogTaxonomy` | `id` (`VARCHAR(191)`) | `key` (`VARCHAR(64)`) | `—` | `—` | `8` cols; required: `id`, `key`, `label` (`VARCHAR(191)`), `hierarchical` (`DEFAULT false`), `isPublic` (`DEFAULT true`), `createdAt`, `updatedAt`; nullable: `description` (`TEXT`) |
| 5 | `BlogTerm` *(none)* | `BlogTerm` | `id` (`VARCHAR(191)`) | `wpTermId` | `slug`, `name` | `—` | `7` cols; required: `id`, `name`/`slug` (`VARCHAR(255)`), `termGroup` (`DEFAULT 0`), `createdAt`, `updatedAt`; nullable: `wpTermId` |
| 6 | `BlogTermMeta` *(none)* | `BlogTermMeta` | `id` (`VARCHAR(191)`) | `wpMetaId` | `(termId, metaKey)`, `metaKey` | `termId` -> `BlogTerm(id)` (`RESTRICT` / `CASCADE`) | `8` cols; required: `id`, `termId`, `metaKey` (`VARCHAR(255)`), `isSerializedPhp` (`DEFAULT false`), `createdAt`, `updatedAt`; nullable: `wpMetaId`, `metaValue` (`LONGTEXT`) |
| 7 | `BlogTermTaxonomy` *(none)* | `BlogTermTaxonomy` | `id` (`VARCHAR(191)`) | `wpTermTaxonomyId`, `(taxonomyType, termId)` | `taxonomyId`, `termId`, `taxonomyType`, `parentId` | `taxonomyId` -> `BlogTaxonomy(id)` (`RESTRICT` / `CASCADE`); `termId` -> `BlogTerm(id)` (`RESTRICT` / `CASCADE`); `parentId` -> `BlogTermTaxonomy(id)` (`SET NULL` / `CASCADE`) | `14` cols; required: `id`, `taxonomyId`, `termId`, `taxonomyType` (`VARCHAR(64)`), `count` (`DEFAULT 0`), `createdAt`, `updatedAt`; nullable: `wpTermTaxonomyId`, `description`, `parentId`, `wpParentTermId`, `seoTitle`, `seoDescription` |
| 8 | `BlogPostTaxonomy` *(none)* | `BlogPostTaxonomy` | `(postId, termTaxonomyId)` | `—` | `termTaxonomyId` | `postId` -> `BlogPost(id)` (`RESTRICT` / `CASCADE`); `termTaxonomyId` -> `BlogTermTaxonomy(id)` (`RESTRICT` / `CASCADE`) | `5` cols; required: `postId`, `termTaxonomyId`, `termOrder` (`DEFAULT 0`), `isPrimary` (`DEFAULT false`), `createdAt` |
| 9 | `BlogPostMeta` *(none)* | `BlogPostMeta` | `id` (`VARCHAR(191)`) | `wpMetaId` | `(postId, metaKey)`, `metaKey` | `postId` -> `BlogPost(id)` (`RESTRICT` / `CASCADE`) | `10` cols; required: `id`, `postId`, `metaKey` (`VARCHAR(255)`), `isSerializedPhp`/`isMapped` (`DEFAULT false`), `createdAt`, `updatedAt`; nullable: `wpMetaId`, `wpPostId`, `metaValue` (`LONGTEXT`) |
| 10 | `BlogPostRevision` *(none)* | `BlogPostRevision` | `id` (`VARCHAR(191)`) | `wpRevisionId` | `(postId, createdAt)`, `wpParentPostId`, `authorId`, `createdByAdminId` | `postId` -> `BlogPost(id)` (`RESTRICT` / `CASCADE`); `authorId` -> `BlogAuthor(id)` (`SET NULL` / `CASCADE`); `createdByAdminId` -> `AdminUser(id)` (`SET NULL` / `CASCADE`) | `19` cols; required: `id`, `postId`, `revisionNumber` (`DEFAULT 1`), `isAutosave` (`DEFAULT false`), `title`, `contentHtml` (`LONGTEXT`), `createdAt`; nullable: `wpRevisionId`, `wpParentPostId`, `wpPostType`, `wpStatusRaw`, `slug`, `excerpt`, `snapshot` (`JSON`), `note`, `authorId`, `createdByAdminId`, `wpCreatedAt`, `wpModifiedAt` |
| 11 | `BlogComment` *(none)* | `BlogComment` | `id` (`VARCHAR(191)`) | `wpCommentId` | `(postId, status, commentedAt)`, `parentId`, `wpPostId` | `postId` -> `BlogPost(id)` (`RESTRICT` / `CASCADE`); `parentId` -> `BlogComment(id)` (`SET NULL` / `CASCADE`) | `19` cols; required: `id`, `postId`, `authorName` (`VARCHAR(255)`), `content` (`TEXT`), `status` (`ENUM` `DEFAULT 'PENDING'`), `commentType` (`DEFAULT 'comment'`), `commentedAt` (`DATETIME(3)`), `createdAt`, `updatedAt`; nullable: `wpCommentId`, `wpPostId`, `parentId`, `wpParentId`, `authorEmail`, `authorUrl`, `authorIp`, `userAgent`, `wpUserId`, `wpApprovedRaw` |
| 12 | `BlogCommentMeta` *(none)* | `BlogCommentMeta` | `id` (`VARCHAR(191)`) | `wpMetaId` | `(commentId, metaKey)`, `metaKey` | `commentId` -> `BlogComment(id)` (`RESTRICT` / `CASCADE`) | `9` cols; required: `id`, `commentId`, `metaKey` (`VARCHAR(255)`), `isSerializedPhp` (`DEFAULT false`), `createdAt`, `updatedAt`; nullable: `wpMetaId`, `wpCommentId`, `metaValue` (`LONGTEXT`) |
| 13 | `BlogSettings` *(none)* | `BlogSettings` | `id` (`VARCHAR(191)` `DEFAULT 'default'`) | `—` | `heroMediaId`, `featuredPostId`, `featuredCategoryId` | `heroMediaId` -> `BlogMedia(id)` (`SET NULL` / `CASCADE`); `featuredPostId` -> `BlogPost(id)` (`SET NULL` / `CASCADE`); `featuredCategoryId` -> `BlogTermTaxonomy(id)` (`SET NULL` / `CASCADE`) | `13` cols; required: `id` (`DEFAULT 'default'`), `blogTitle` (`DEFAULT 'Geeta University Blog'`), `postsPerPage` (`DEFAULT 12`), `createdAt`, `updatedAt`; nullable: `blogDescription`, `heroMediaId`, `featuredPostId`, `featuredCategoryId`, `seoTitle`, `seoDescription`, `ogImageUrl`, `legacySiteUrl` |
| 14 | `BlogMigrationRun` *(none)* | `BlogMigrationRun` | `id` (`VARCHAR(191)`) | `—` | `(mode, status)`, `startedAt` | `—` | `17` cols; required: `id`, `mode` (`VARCHAR(32)`), `status` (`ENUM` `DEFAULT 'RUNNING'`), `sourceIdentifier` (`VARCHAR(128)`), numeric counters (`DEFAULT 0`), `startedAt`, `createdAt`, `updatedAt`; nullable: `wpTablePrefix`, `summary`/`warnings`/`errors`/`checkpoint` (`JSON`), `completedAt` |

---

## 2. Existing Next.js Database Inspection (`u232028417_Geeta_Next`)

- **Database Engine & Server:** `11.8.9-MariaDB-log` · Engine: `InnoDB` (all `44 / 44` tables) · Default Charset/Collation: `utf8mb4` / `utf8mb4_unicode_ci` (all `44 / 44` tables) · `lower_case_table_names = 0` (case-sensitive Linux identifiers).
- **Existing `Blog*` tables:** **`0`** (none of the 14 Blog tables exist yet).
- **Applied `_prisma_migrations` rows (`1` total):**
  - `20260929000000_mysql_init` · `started_at: 2026-09-29 08:55:54.281` · `finished_at: 2026-09-29 08:55:54.281` · `rolled_back_at: null` · `applied_steps_count: 0` (clean baseline).

### All `44` Existing Tables Inventory

| # | Table | Cols | Indexes | FKs | Est. Rows | # | Table | Cols | Indexes | FKs | Est. Rows |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | :--- | ---: | ---: | ---: | ---: |
| 1 | `AdminSession` | 8 | 4 | 1 | 50 | 23 | `NewsArticle` | 10 | 4 | 1 | 1 |
| 2 | `AdminUser` | 9 | 2 | 0 | 2 | 24 | `Notice` | 11 | 4 | 1 | 1 |
| 3 | `AdmissionCycle` | 8 | 3 | 0 | 0 | 25 | `Page` | 12 | 7 | 3 | 36 |
| 4 | `AuditLog` | 10 | 4 | 1 | 634 | 26 | `PageSection` | 10 | 3 | 0 | 196 |
| 5 | `AwardRanking` | 12 | 2 | 0 | 6 | 27 | `PlacementRecord` | 8 | 2 | 0 | 0 |
| 6 | `ContactSubmission` | 14 | 3 | 0 | 0 | 28 | `Program` | 17 | 6 | 3 | 58 |
| 7 | `ContentRevision` | 6 | 4 | 2 | 0 | 29 | `ProgramAlias` | 4 | 3 | 1 | 1 |
| 8 | `Department` | 14 | 5 | 2 | 11 | 30 | `ProgramFee` | 21 | 6 | 3 | 142 |
| 9 | `Download` | 11 | 4 | 1 | 0 | 31 | `Recognition` | 10 | 2 | 0 | 4 |
| 10 | `Event` | 13 | 4 | 1 | 2 | 32 | `Recruiter` | 8 | 2 | 0 | 28 |
| 11 | `FacultyMember` | 14 | 5 | 2 | 26 | 33 | `ScholarshipAdditionalCharge` | 11 | 2 | 0 | 8 |
| 12 | `FacultyProgram` | 2 | 2 | 2 | 0 | 34 | `ScholarshipFAQ` | 9 | 2 | 0 | 4 |
| 13 | `FeeSchedule` | 9 | 3 | 0 | 2 | 35 | `ScholarshipPredictorSetting` | 28 | 1 | 0 | 1 |
| 14 | `GalleryAlbum` | 9 | 3 | 0 | 2 | 36 | `ScholarshipRule` | 13 | 3 | 0 | 8 |
| 15 | `GalleryImage` | 6 | 3 | 2 | 14 | 37 | `ScholarshipSlab` | 10 | 2 | 1 | 48 |
| 16 | `GovernanceDocument` | 11 | 2 | 0 | 9 | 38 | `ScholarshipSubcategory` | 10 | 2 | 1 | 23 |
| 17 | `HeroBanner` | 12 | 3 | 1 | 0 | 39 | `search_documents` | 11 | 4 | 0 | 112 |
| 18 | `IndustryPartner` | 8 | 2 | 0 | 10 | 40 | `SeoMetadata` | 11 | 1 | 0 | 100 |
| 19 | `LeadershipMember` | 12 | 2 | 0 | 6 | 41 | `SiteSetting` | 7 | 2 | 0 | 10 |
| 20 | `MediaAsset` | 13 | 5 | 1 | 36 | 42 | `StarPerformance` | 8 | 2 | 0 | 8 |
| 21 | `NavigationItem` | 14 | 3 | 2 | 47 | 43 | `Testimonial` | 10 | 2 | 0 | 12 |
| 22 | `NavigationMenu` | 6 | 2 | 0 | 2 | 44 | `_prisma_migrations` | 8 | 1 | 0 | 1 |

---

## 3. Migration History & Schema Drift Audit

- **Initial migration coverage:** `20260929000000_mysql_init/migration.sql` defines **`25`** tables.
- **Out-of-band / raw-script tables (`18` tables):** `AwardRanking`, `FeeSchedule`, `GovernanceDocument`, `IndustryPartner`, `LeadershipMember`, `PageSection`, `ProgramFee`, `Recognition`, `Recruiter`, `ScholarshipAdditionalCharge`, `ScholarshipFAQ`, `ScholarshipPredictorSetting`, `ScholarshipRule`, `ScholarshipSlab`, `ScholarshipSubcategory`, `search_documents`, `StarPerformance`, and `Testimonial` exist in **both** the live database AND [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma) (`0` column drift across all `43` non-Blog tables!). They were created outside `prisma/migrations` (`db push` / scripts).
- **Orphaned unapplied migration on disk:** `prisma/migrations/20261101_add_cms_section_visibility/migration.sql` (`CREATE TABLE IF NOT EXISTS CmsSectionVisibility`) exists in the migrations folder, is **not** in `_prisma_migrations`, **not** in the live DB, and **not** a model in `prisma/schema.prisma`.
- **Deployment Risk:** Because of those `18` out-of-band tables + `20261101_add_cms_section_visibility`, running `prisma migrate dev` would fail/prompt to reset, and running **`prisma migrate deploy` blindly would also execute `20261101_add_cms_section_visibility`** alongside `20261202103000_add_blog_models`. Applying `20261202103000_add_blog_models/migration.sql` directly as a controlled additive SQL deployment (and resolving/recording `_prisma_migrations` intentionally) completely avoids touching drifted tables.

---

## 4. Audit of `20261202103000_add_blog_models/migration.sql`

- **Statements verified:** Exactly **`14`** `CREATE TABLE` statements and **`20`** `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` statements targeting exclusively the `14` new `Blog*` tables (`0` unexpected statements).
- **Zero existing mutations:** No existing table is modified; no existing column is added, dropped, or altered; no existing row can be overwritten or deleted.
- **Engine, Charset & Identifier Limits:** All `14` tables use `DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci` (matching the live DB 100%). Longest identifier is **`41` characters** (`BlogComment_postId_status_commentedAt_idx`) — zero identifiers exceed MySQL's `64`-char limit.
- **FK Compatibility (`20 / 20` compatible):** Every FK target exists (inside the migration or on live `AdminUser.id` / `MediaAsset.id`) with identical `varchar(191)`, `utf8mb4_unicode_ci`, and `InnoDB`. All `ON DELETE` rules are safe (`SET NULL` for optional pointers; `RESTRICT` for required children; **`0` `CASCADE` deletes**).

---

## 5. Existing Application Relations (`AdminUser`, `AdminSession`, `MediaAsset`, `SeoMetadata`)

| Table | Live Rows | Altered by Migration? | Relationship Impact & Safety Verification |
| :--- | ---: | :---: | :--- |
| `AdminUser` | `2` | **No** | `BlogAuthor.adminUserId` & `BlogPostRevision.createdByAdminId` add nullable `SET NULL` FKs referencing `AdminUser.id` (`varchar(191)`). WP authors import as `isLegacyOnly = true` without creating `AdminUser` accounts. |
| `AdminSession` | `50` | **No** | Completely isolated from Blog models (`AdminSession_userId_fkey -> AdminUser` unchanged). |
| `MediaAsset` | `36` | **No** | `BlogMedia.mediaAssetId` adds a nullable `SET NULL` FK referencing `MediaAsset.id` (`varchar(191)`). Legacy WP media preserves cleanly in `BlogMedia` without touching existing `MediaAsset` rows or constraints. |
| `SeoMetadata` | `100` | **No** | Unchanged; `BlogPost` / `BlogTermTaxonomy` / `BlogSettings` carry self-contained SEO fields. |

---

## 6. Media Storage Integration Review

- **`MEDIA_STORAGE_DRIVER` / `MEDIA_STORAGE_ROOT`:** Defined in [src/lib/env.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/env.ts) (`local` default, `s3` optional) and [src/server/media/provider.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts) (`LocalStorageProvider` requires an absolute `MEDIA_STORAGE_ROOT` / `MEDIA_STORAGE_DIR` in production, e.g. `/home/u232028417/media_storage`).
- **Storage-Key Validation (`sanitizeStorageKey`):** Enforces `/^[a-zA-Z0-9_\-\.\/]+$/` without `..`, `://`, or leading `/`. Testing **`450`** WordPress storage keys (`blog-uploads/<year>/<month>/<filename>` across all `439` `wp_a` + `11` missing/`wp_b` paths) yielded **`0` incompatible keys** (`100%` pass!).
- **Serving Routes & `/blog/wp-content/uploads/...`:**
  - `/api/media/[...key]` ([src/app/api/media/[...key]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/api/media/%5B...key%5D/route.ts)) queries `MediaAsset` and falls back to `serveMediaObject(request, decodedKey)` — meaning any file written at `blog-uploads/...` in `MEDIA_STORAGE_ROOT` **is immediately servable at `/api/media/blog-uploads/...`** without modifying `MediaAsset`.
  - `/uploads/[...path]` ([src/app/uploads/[...path]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/uploads/%5B...path%5D/route.ts)) maps `/uploads/...` to `uploads/...`.
  - **Gap (`WARN-02`):** No route exists under `src/app/blog/wp-content/uploads/[...path]/route.ts` (and `next.config.ts` `images.localPatterns` allows `/api/media/**` and `/uploads/**`, not `/blog/wp-content/uploads/**`). If legacy HTML references `/blog/wp-content/uploads/...`, a dedicated compatibility route (or rewrite to `/api/media/blog-uploads/...`) will be needed before Phase 6 public rendering.

---

## 7. Backup & Restore Advisory

- `nextjs_mysql_db_from_phpmyadmin.sql.gz` was verified prior to this audit. Before applying DDL to production `u232028417_Geeta_Next`, testing a restore of `nextjs_mysql_db_from_phpmyadmin.sql.gz` into an isolated staging DB and running `20261202103000_add_blog_models/migration.sql` against it is **strongly advised** as a low-effort rehearsal.

---

## 8. Final Readiness Classification & Explicit Decisions (A–F)

| Finding | Level | Area & Summary |
| :--- | :---: | :--- |
| `PASS-01` | **PASS** | `npx prisma validate` succeeds cleanly across all `57` models and `9` enums. |
| `PASS-02` | **PASS** | `20261202103000_add_blog_models/migration.sql` is purely additive (`14` tables, `20` FKs, `0` edits to existing tables/data). |
| `PASS-03` | **PASS** | `20 / 20` FK definitions match target `varchar(191) utf8mb4_unicode_ci InnoDB` keys; max identifier is `41` chars (`<= 64`). |
| `PASS-04` | **PASS** | Zero existing `Blog*` tables conflict in `u232028417_Geeta_Next`. |
| `PASS-05` | **PASS** | All `450 / 450` tested `blog-uploads/...` WordPress paths satisfy `sanitizeStorageKey` and work with `/api/media/[...key]`. |
| `WARN-01` | **WARNING** | `18` live tables exist outside `mysql_init`, and unrelated unapplied `20261101_add_cms_section_visibility` sits in `prisma/migrations/`. Do not run naive `prisma migrate deploy` or `prisma migrate dev`. |
| `WARN-02` | **WARNING** | `/blog/wp-content/uploads/...` lacks a compatibility route (`src/app/blog/wp-content/uploads/[...path]/route.ts`) for inline legacy HTML URLs unless rewritten at cutover. |
| `WARN-03` | **WARNING** | Rehearse restore of `nextjs_mysql_db_from_phpmyadmin.sql.gz` + Blog SQL in an isolated staging DB before production DDL. |

*(Zero `BLOCKER` issues identified.)*

### Explicit Answers (A–F)
- **A. Can the new Blog migration be safely applied to the existing database as written?** **Yes.**
- **B. Are modifications needed in the SQL migration?** **No.** All 14 `CREATE TABLE` and 20 `ADD CONSTRAINT` statements are valid and compatible as written.
- **C. Does the existing migration drift create any deployment risk?** **Only if `prisma migrate dev` or naive `prisma migrate deploy` is executed**, because `18` existing tables lack migration files and an unrelated folder (`20261101_add_cms_section_visibility`) sits unapplied on disk. Executing `20261202103000_add_blog_models/migration.sql` directly (without executing `20261101_add_cms_section_visibility`) carries zero risk.
- **D. Could existing authentication, CMS or `MediaAsset` data be affected?** **No.** `AdminUser`, `AdminSession`, `MediaAsset`, `SeoMetadata`, and all `39` other existing tables are neither altered nor written to, and zero cascading deletes point from Blog tables back to existing tables.
- **E. Is an isolated database restore test required before deployment?** **Strongly recommended** (classified as `WARNING`, not a technical schema blocker) before production DDL cutover.
- **F. Exact recommended deployment sequence:**
  1. Take/confirm fresh pre-DDL Next.js DB backup (`nextjs_mysql_db_from_phpmyadmin.sql.gz` or `mysqldump`).
  2. *(Recommended rehearsal)* Restore backup to isolated staging DB and execute `20261202103000_add_blog_models/migration.sql`.
  3. Cleanly resolve the `20261101_add_cms_section_visibility` orphan folder decision with the repo owner before ever using `prisma migrate deploy` (or apply `20261202103000_add_blog_models/migration.sql` explicitly and record only `20261202103000_add_blog_models` in `_prisma_migrations` if keeping baseline history).
  4. Generate Prisma client (`npx prisma generate`) when ready to build and run the Phase 5B importer (`dry-run` first, then `apply`).
  5. Add a `/blog/wp-content/uploads/[...path]` serving route (or CDN/Next rewrite to `/api/media/blog-uploads/...`) before public Blog UI cutover.

---

## Final Conclusion: Phase 5B Importer Readiness

**YES — Phase 5B WordPress-to-MySQL importer implementation (starting in `--dry-run` mode alongside final DDL application review) can safely begin.**
