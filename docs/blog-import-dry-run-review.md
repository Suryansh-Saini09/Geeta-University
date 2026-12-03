# Phase 5C Dry-Run Review — WordPress-to-Next.js Blog Importer

**Review Date:** 2026-12-02  
**Dry-Run Report Inspected:** [blog-import-dry-run.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-import-dry-run.json) (`generatedAt: 2026-12-02T13:38:16.342Z`, `mode: "dry-run"`, `source: "wordpress-blog-a"`, `tablePrefix: "jnub_"`)  
**Audits Compared Against:**
- [wordpress-content-mapping-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-content-mapping-audit.md)
- [wordpress-source-detail-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-source-detail-audit.md)
- [wordpress-media-resolution-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-media-resolution-audit.md)
- [blog-schema-readiness-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-schema-readiness-audit.md)

---

## 1. Expected vs. Actual Record Counts for Every Blog Model

All `14` target Prisma `Blog*` models match the Phase 4B–5A audit expectations **100%**:

| # | Prisma Model | Expected from Audits | Dry-Run Actual (`expectedCounts`) | Variance | Notes & Reconciliation |
| ---: | :--- | ---: | ---: | :---: | :--- |
| 1 | `BlogAuthor` | `1` | `1` | `0` | Legacy user `wpUserId=1` (`GU`, `isLegacyOnly=true`, PII email & localhost URL stripped to `null`). |
| 2 | `BlogMedia` | `439` | `439` | `0` | `428` Disk A + `8` allowlisted Disk B + `3` missing (`2386`, `2387`, `2388`). |
| 3 | `BlogPost` | `411` | `411` | `0` | `405` `PUBLISHED` (`publish`) + `6` `DRAFT` (`draft`). Zero published rows omitted. |
| 4 | `BlogTaxonomy` | `2` | `2` | `0` | Public blog taxonomies only: `category` and `post_tag`. |
| 5 | `BlogTerm` | `123` | `123` | `0` | `42` category terms + `81` tag terms (after excluding `119` non-public plugin terms). |
| 6 | `BlogTermMeta` | `36` | `36` | `0` | `18` `category_items` + `18` `_category_items` ACF term metadata rows. |
| 7 | `BlogTermTaxonomy` | `123` | `123` | `0` | Matches all `42` categories + `81` tags (`0` missing). |
| 8 | `BlogPostTaxonomy` | `545` | `545` | `0` | `448` category links (`442` publish + `6` draft) + `97` tag links (`95` publish + `2` draft); `342` `isPrimary = true`. |
| 9 | `BlogPostMeta` | Filtered from `10,006` total `postmeta` | `8,531` | Reconciled | Strictly scoped to the `411` editorial `BlogPost` rows (excludes attachment meta mapped to `BlogMedia`, CPT meta, page meta, and `auto-draft` meta). |
| 10 | `BlogPostRevision` | Filtered from `2,164` total revisions | `2,150` | Reconciled | Strictly parented to the `411` included `post` rows (`14` revisions parented to excluded `page`/`auto-draft`/CPT records omitted cleanly). |
| 11 | `BlogComment` | `8` | `8` | `0` | `7` `APPROVED` + `1` `PENDING` ordinary comments (`wpCommentId` `1588`–`1595`). |
| 12 | `BlogCommentMeta` | `0` (for active/pending comments) | `0` | `0` | All `2,870` WP `commentmeta` rows (`_wp_trash_meta_*`) belong strictly to the `1,435` excluded trashed comments. |
| 13 | `BlogSettings` | `1` | `1` | `0` | Singleton `id = "default"` with `postsPerPage = 12` (overriding legacy `120`). |
| 14 | `BlogMigrationRun` | `0` in `--dry-run` | `0` | `0` | Dry-run performs zero destination writes (`blogMigrationRun: 0`); `--apply` creates/updates run tracking rows. |

---

## 2. Source Reconciliation & Exclusions

Total WordPress `jnub_posts` source rows (`3,044`) and `jnub_comments` rows (`1,443`) reconcile with **zero unaccounted records**:

### `jnub_posts` Reconciliation (`3,044` Rows)
- **Imported as `BlogPost`:** `411` (`405` `publish` + `6` `draft`)
- **Imported as `BlogMedia`:** `439` (`attachment`)
- **Imported as `BlogPostRevision`:** `2,150` (`revision` parented to the `411` blog `post` rows)
- **Explicitly Excluded (`44` rows):**
  - `1` `auto-draft` (`wpPostId=3225`) — `autoDraftsExcluded: 1`
  - `4` static `page` rows (`wpPostId` `2`, `3`, `32`, `727` — WordPress boilerplate/newsletter/empty archive stub) — `pagesExcluded: 4`
  - `25` plugin/system CPTs — `customPostTypesExcluded: 25`:
    - `nav_menu_item`: `10`
    - `is_search_form`: `4`
    - `wpcode`: `3` (`548`, `549`, plus `1` published snippet)
    - `saswp`: `2` (`2571`, `2572`)
    - `wp_navigation`: `1`
    - `acf-field-group`: `1`
    - `acf-field`: `1`
    - `wpcf7_contact_form`: `1`
    - `custom_css`: `1`
    - `wp_global_styles`: `1`
  - `14` revisions parented to excluded non-blog records (`2,164 - 2,150 = 14`)
- **Total:** `411 + 439 + 2,150 + 1 + 4 + 25 + 14 = 3,044` (**100% reconciled**; `nonEditorialPostStatusesExcluded: {}`).

### `jnub_comments` & `jnub_term_taxonomy` Exclusions
- **Comments (`1,443` total):** `8` active/pending ordinary comments included; **`1,435` excluded** (`status:trash`: `1,142`, `type:pingback`: `291`, `type:trackback`: `2`).
- **Taxonomies:** Only `category` (`42`) and `post_tag` (`81`) are fetched (`123` total). The `119` non-public WordPress terms (`platform`: `105`, `wpcode_location`: `4`, `wpcode_tags`: `4`, `wpcode_type`: `3`, `nav_menu`: `2`, `wp_theme`: `1`) are filtered out directly in the source SQL query (`WHERE taxonomy IN ('category', 'post_tag')`), which is why `exclusions.nonPublicTaxonomiesExcluded` reports `{}` at the transform stage.

---

## 3. Media Availability (`uploadsA` vs. Allowlisted `uploadsB` & Missing Attachments)

- **Staging directories present:** `uploadsADirExists: true`, `uploadsBDirExists: true`.
- **Attachments (`439` total):**
  - **Resolved on Installation A (`wp-a-uploads`):** **`428`** (`resolvedInstallationA: 428`)
  - **Recovered from allowlisted Installation B (`wp-b-uploads`):** **`8`** (`recoveredInstallationB: 8`)
  - **Missing on both A and B:** **`3`** (`missingAttachments: 3`, IDs: **`2386`**, **`2387`**, **`2388`**)
  - **Security blocked (`.php`, `.htaccess`, traversal):** **`0`** (`securityBlocked: 0`)
- **`-scaled` attachments (`#65`, `#710`, `#2975`):** `scaledPrimaryCount: 3`, `originalImageCount: 3` — all `3` `-scaled` primaries and `3` unscaled `original_image` siblings resolved cleanly.
- **Thumbnail derivatives:** `1,661` expected in `_wp_attachment_metadata.sizes`, **`1,644` resolved**, **`17` missing**. Based on [wordpress-media-resolution-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-media-resolution-audit.json), attachments `2386`–`2388` are unrecoverable on both disks, and missing attachment primary/derivative counts do not affect any published post's active `_thumbnail_id` or inline HTML (`0` broken post references).
- **Storage footprint calculated:** `48,164,291` bytes (~`45.93` MiB) across resolved primary files; `160,461,819` bytes (~`153.03` MiB) across all resolved primaries + `original_image` + derivatives.

### All 8 Recovered Allowlisted Installation B Paths
All 8 exact paths from Phase 4D resolved cleanly from `uploadsBDir` (without copying `uploads/terbyf3s2dvl.php` or any non-allowlisted B file):
1. `2026/01/MBA.webp.webp`
2. `2026/01/WhatsApp-Image-2026-01-09-at-12.53.52-PM.jpeg`
3. `2026/01/WhatsApp-Image-2026-01-10-at-12.36.21-PM.jpeg`
4. `2026/01/WhatsApp-Image-2026-01-10-at-2.38.13-PM.jpeg`
5. `2026/01/indian-graduate-graduation-robe-with-diploma-university-campus-copy-space-1.jpg`
6. `2026/01/businesswomen-with-laptop-outdoor-cafe-1.jpg`
7. `2026/01/WhatsApp-Image-2026-01-12-at-4.08.54-PM.jpeg`
8. `2026/01/WhatsApp-Image-2026-01-12-at-4.18.05-PM.jpeg`

### All 3 Missing Attachments (Non-Fatal Warnings, Unused by Any Post)
1. **`#2386`** — `2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp`
2. **`#2387`** — `2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.png`
3. **`#2388`** — `2026/06/ChatGPT-Image-Jun-13-2026-09_49_13-AM.png`

*(Note: Phase 4D docs loosely wrote `FAILED (or SKIPPED_MISSING_SOURCE)`; in the Phase 5A/5B Prisma schema enum `BlogMediaCopyStatus`, the importer assigns `MISSING_SOURCE` cleanly.)*

---

## 4. Revision, Autosave & Metadata Counts

- **Blog Post Revisions:** `blogPostRevisions: 2,150` parented exclusively to the `411` imported `BlogPost` rows (filtering out `14` revisions belonging to excluded `page`/`auto-draft`/CPT rows out of the `2,164` raw WP revisions). Sequential `revisionNumber` and `isAutosave` flags are generated per post without PII or zero-date issues (`0` revision zero dates in Phase 4B).
- **Blog Post Meta:** `blogPostMeta: 8,531` rows preserved for the `411` imported `BlogPost` rows (excluding attachment metadata already folded into `BlogMedia` and metadata on excluded pages/CPTs/`#3225`). Duplicate historical `_wp_old_date` (`8` dup pairs) and `_wp_old_slug` (`3` dup pairs) are safely keyed on `BlogPostMeta.wpMetaId @unique`.
- **Blog Term Meta:** `blogTermMeta: 36` rows (`18` `category_items` + `18` `_category_items`).
- **Blog Comment Meta:** `blogCommentMeta: 0` (the `2,870` trash metadata rows were attached exclusively to the `1,435` excluded trashed comments).

---

## 5. FAQ Parsing Success & Failure (`_post_faqs`)

- **Posts with `_post_faqs` decoded:** **`196`** (`faqPostsCount: 196` — exact `196 / 196` match against Phase 4B).
- **Total FAQ items extracted:** **`1,153`** (`faqItemsCount: 1153` — exact `1,153 / 1,153` match against Phase 4B).
- **Parse failures / rejected PHP objects:** **`0`** (`rejectedPhpObjectCount: 0`; `0` `POST_FAQS_PARSE_ERROR` or `POST_FAQS_NOT_SERIALIZED_PHP` warnings).
- **Security verification:** Zero `O:`/`C:` serialized PHP object gadgets; pure JSON-LD `FAQPage` output stored in `BlogPost.structuredData` alongside verbatim serialized source in `BlogPostMeta`.

---

## 6. Taxonomy & Primary-Category Integrity

- **Public Taxonomies:** Exact `2` (`category`: `42`, `post_tag`: `81`), `123` `BlogTerm` + `123` `BlogTermTaxonomy` rows.
- **Post-to-Taxonomy Links:** `blogPostTaxonomies: 545` (`405/405` published posts + `6/6` draft posts retain category assignments).
- **Primary Categories:** **`342`** assigned `BlogPostTaxonomy` links flagged `isPrimary: true`.
- **Stale `rank_math_primary_category` Warnings (`11 / 353` exact match with Phase 4B):**
  - Posts referencing unassigned `term_id=24` (`Uncategorized`): `186` `[33]`, `215` `[34]`, `266` `[36]`, `284` `[42]`, `294` `[40]`, `344` `[39]`, `352` `[38]`, `421` `[37]`.
  - Posts referencing unassigned `term_id=1` (`Law`): `1360` `[7]`, `1370` `[7]`.
  - Post referencing unassigned `term_id=34` while assigned `term_id=35`: `213`.
  - **Integrity Outcome:** The importer leaves `isPrimary: false` on these `11` posts rather than inserting orphan/unassigned `BlogPostTaxonomy` links, while preserving the raw `rank_math_primary_category` row in `BlogPostMeta`.

---

## 7. Slug & Date Normalization

- **Fallback Slugs & Titles (`fallbackPostsGenerated: 4`):** Exact match with the `4` empty-slug `post` drafts identified in Phase 4A/4B (`wpcode` `#548` & `#549` excluded as CPTs):
  1. `#2062`: `wpOriginalSlug: ""` -> title `"Untitled Draft (WP #2062)"`, slug `"draft-wp-2062"` (`empty_title_and_slug`)
  2. `#2661`: `wpOriginalSlug: ""` -> `"cybersecurity-courses-in-delhi-your-path-to-a-high-paying-it-career-wp-2661"` (`empty_slug`)
  3. `#2812`: `wpOriginalSlug: ""` -> `"phd-in-hr-management-the-complete-guide-to-phd-in-human-resource-management-at-geeta-university-wp-2812"` (`empty_slug`)
  4. `#2970`: `wpOriginalSlug: ""` -> `"bsc-agriculture-top-colleges-how-to-choose-the-right-university-for-your-farming-career-wp-2970"` (`empty_slug`)
- **Zero-Date Normalization (`zeroDatePostIds: 4`):** Exact match with Phase 4B once `wpcode` (`548`, `549`) and `auto-draft` (`3225`) are excluded: **`2062`**, **`2611`**, **`2661`**, **`2688`**. All `4` are drafts and normalize `publishedAt = null`. **Zero** published posts have empty slugs or zero dates.

---

## 8. Security Findings in Imported HTML

- **Findings detected (`htmlSecurityFindingsCount: 1`):**
  - **Post `#682`** (`slug: "what-does-llm-degree-stand-for"`): `1` `<iframe>` tag (`flags: ["iframe_tag"]`, `matchesCount: 1`).
  - **Zero** `<script>` tags, inline `on*=` event handlers, `javascript:` URIs, or `<object>`/`<embed>`/`<applet>` tags across all `411` imported posts.
- **Handling:** `contentHtml` is preserved non-destructively with explicit warning `HTML_SECURITY_HAZARD_DETECTED` so the future Next.js blog renderer can sanitize/allowlist the `<iframe>` embed on post `#682` before public rendering.

---

## 9. Foreign-Key & Integrity Validation

- **`BlogPost.authorId` → `BlogAuthor`:** All `411` posts resolve to valid `wpUserId=1` (`0` orphan authors; `BlogAuthor.adminUserId = null`).
- **`BlogPost.featuredMediaId` → `BlogMedia`:** `missingThumbnailTargets: []` (`0` broken `_thumbnail_id` references across all `406` featured-image assignments; none of the `3` missing media files `#2386–#2388` are referenced).
- **`BlogPostTaxonomy` → `(BlogPost, BlogTermTaxonomy)`:** All `545` links resolve cleanly within imported `BlogPost` and `BlogTermTaxonomy` sets (`0` orphan links).
- **`BlogPostMeta` / `BlogPostRevision` → `BlogPost`:** Filtered strictly to included parent `BlogPost` IDs (`8,531` meta rows + `2,150` revisions).
- **`BlogComment` → `BlogPost` / `BlogComment.parentId`:** All `8` active/pending comments map to included published `BlogPost`s (`0` broken parents, `0` threaded replies).
- **Existing Application Tables (`AdminUser`, `MediaAsset`):** Unaltered; `BlogAuthor.adminUserId`, `BlogPostRevision.createdByAdminId`, and `BlogMedia.mediaAssetId` remain nullable (`ON DELETE SET NULL`).

---

## 10. Destination Table Deployment Status

Read-only `information_schema` preflight on target database `u232028417_Geeta_Next`:
- **`checkedSuccessfully: true`**, `databaseConfigured: true`
- **`destinationBlogTablesDeployed: false`** (`0` / `14` Blog tables currently exist; all `14` listed in `missingBlogTables`)
- **`nonBlogTableCount: 44`** (unchanged live application tables + `_prisma_migrations`)
- **Unrelated schema drift detected (informational):** `"Notice: CmsSectionVisibility (unrelated migration 20261101) is absent; Blog importer will not run prisma migrate deploy."`
- **Apply Safeguard:** As designed, running `--apply` will fail closed until the additive SQL migration [20261202103000_add_blog_models/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql) is deployed cleanly.

---

## 11. Errors, Warnings & Unresolved Issues

- **Fatal Errors:** **`0`** (zero database, PHP-parse, FK, or security-block errors).
- **Dry-Run Warnings (`16` logged items):**
  - `3` × `MEDIA_WARNING`: missing primaries `#2386`, `#2387`, `#2388` (unused by any post; will write `copyStatus = "MISSING_SOURCE"`).
  - `1` × `HTML_SECURITY_HAZARD_DETECTED`: `<iframe>` in post `#682` (`what-does-llm-degree-stand-for`) — requires render-time sanitization/allowlisting in Phase 6.
  - `11` × `STALE_RANK_MATH_PRIMARY_CATEGORY`: post IDs `186`, `213`, `215`, `266`, `284`, `294`, `344`, `352`, `421`, `1360`, `1370` (`isPrimary` safely kept `false`).
  - `1` × `POSTS_PER_PAGE_OVERRIDDEN`: WordPress `posts_per_page=120` overridden to `postsPerPage=12`.
- **Minor Operational Notes / Unresolved Cutover Items:**
  1. **Destination DDL Not Yet Deployed:** Expected prior to database rehearsal (`destinationBlogTablesDeployed: false`). Deploy [migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql) via controlled MySQL execution (or isolated staging restore first) — **never** run `prisma migrate deploy` or `prisma migrate dev` blindly due to the `18` out-of-band tables and unrelated `20261101_add_cms_section_visibility` migration directory.
  2. **Legacy `/blog/wp-content/uploads/...` Route Gap:** Needed in Next.js (`src/app/`) before public cutover so `BlogMedia.publicPath` resolves from `blog-uploads/...` in persistent storage.
  3. **Post `#682` & `[VERIFY]` Editorial Markers:** Review the `<iframe>` embed on post `#682` during HTML sanitizer design and flag posts `2324` and `2346` (`[VERIFY]` literal markers) for editorial cleanup.
  4. **`BlogSettings` Global Rank Math Copy:** `importer-source.ts` fetches core WP options (`blogname`, `blogdescription`, `posts_per_page`, `siteurl`, `home`), leaving `BlogSettings.seoTitle` and `seoDescription` `null` unless seeded from Rank Math global options (`homepage_title` / `homepage_description`) or configured in Admin UI post-import.
  5. **Minor Observation (`nonPublicTaxonomiesExcluded: {}`):** Because SQL already filters `taxonomy IN ('category', 'post_tag')` at extract time, excluded plugin taxonomy counts (`119` rows) are omitted upstream rather than counted in transform exclusions.

---

## Final Assessment for Proceeding to Database Deployment Rehearsal

### Verdict: **PASS (with Non-Blocking Warnings)**

- **Justification:** Every record across all `14` Blog models (`411` posts, `439` media, `2,150` revisions, `8,531` postmeta, `2` taxonomies, `123` terms, `36` termmeta, `545` post-taxonomy links with `342` primary markers, `196`/`1,153` FAQs, `8` comments, `1` author, `1` settings) matches the Phase 4B–5A baseline audits with **zero blockers**, **zero broken foreign keys**, **zero security-blocked media files**, **zero serialized PHP object payloads**, and **100% recovery of all `8` Installation B assets** plus all **`3` `-scaled` attachments**.
- **Cleared Next Action:** Proceed safely to the **database deployment rehearsal** (restoring `nextjs_mysql_db_from_phpmyadmin.sql.gz` into an isolated staging DB if rehearsing locally first, then applying [20261202103000_add_blog_models/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql) through controlled MySQL SQL execution without `prisma migrate deploy` or `prisma migrate dev`), followed by re-running `--dry-run` to confirm `destinationBlogTablesDeployed: true` and `uniqueConstraintsVerified: true`.
