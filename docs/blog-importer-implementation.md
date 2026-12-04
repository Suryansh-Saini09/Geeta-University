# WordPress-to-Next.js Blog Importer Architecture & Implementation (Phase 5B)

This document describes the modular implementation of the repeatable, resumable WordPress-to-Next.js MySQL blog importer located in `scripts/wordpress-migration/`.

## Safety & Security Architecture

The importer enforces a strict fail-closed security model across source extraction, transformation, storage handling, and destination persistence:

1. **Read-only Default (`--dry-run`)**: Running [`importer.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.ts) without mode flags always executes in `--dry-run` mode, which performs zero writes to WordPress, zero writes to the Next.js database, and zero file copies into storage. Passing `--dry-run` and `--apply` together throws immediately.
2. **Double Apply Authorization Gate**: Entering write mode (`--apply`) requires all gates in `validateApplyAuthorization()` ([`importer-config.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts)):
   - Explicit `--apply` CLI flag
   - `BLOG_IMPORT_ALLOW_WRITE=YES` environment variable
   - `--confirm-source wordpress-blog-a` matching `--source`
   - Configured `DATABASE_URL` distinct from `WP_DATABASE_URL`
   - Clean read-only destination schema preflight verifying all 14 `Blog*` tables and required unique constraints (`assertApplyPreconditions()` in [`importer-destination.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts))
   - Zero security-blocked media attachments (`securityBlocked === 0`)
3. **Database Isolation & Read-Only Source Access**: [`importer-source.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-source.ts) reuses `loadWordPressDbConfigFromEnv()` and `assertReadOnlySql()`, forces `SET SESSION TRANSACTION READ ONLY`, keeps `multipleStatements: false`, redacts secrets via `redactSensitiveText()`, and projects only non-PII columns from `users` and `comments` (never `user_pass`, `user_email`, `user_activation_key`, `comment_author_email`, `comment_author_IP`, or `comment_agent`).
4. **Media & PHP Payload Safety**:
   - [`importer-media.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts) rejects path traversal (`..`, protocol prefixes, drive letters) and blocks `terbyf3s2dvl.php`, `.htaccess`, `.user.ini`, `wp-config.php`, and all `HIGH_RISK_SCRIPT_EXTENSIONS`.
   - Installation B (`uploads-b`) is never scanned recursively; only the 8 paths in `ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS` (and their verified `_wp_attachment_metadata.sizes` derivatives within the same directory) are permitted when missing from Installation A (`uploads-a`).
   - Serialized PHP metadata (`_wp_attachment_metadata`, `_post_faqs`, `rank_math_robots`, `jnub_capabilities`) is parsed strictly through the non-executing `safeParsePhpSerialized()` parser, explicitly rejecting any `O:`/`C:` PHP serialized object payloads.
5. **Non-Destructive HTML Hazard Reporting**: [`importer-transform.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-transform.ts) detects `<script`, inline event handlers (`on*=`), `javascript:` URIs, `<object>`/`<embed>`/`<applet>`, and `<iframe>` inside `post_content`, logging non-fatal security findings in `htmlSecurityFindings` while preserving verbatim HTML for controlled Next.js render-time sanitization.

## Module Layout

| File | Responsibility |
| :--- | :--- |
| [`importer-config.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts) | CLI parsing (`--dry-run`, `--apply`, `--confirm-source`, `--uploads-a`, `--uploads-b`, `--report`, `--posts-per-page`, `--batch-size`, `--copy-media`, `--resume-run`), allowlisted Disk B paths, 14 required table constants, apply authorization, URL password normalization, and Next.js connection parser. |
| [`importer-source.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-source.ts) | Read-only WordPress fetcher loading editorial `post` (`publish`, `draft`), `attachment`, revisions parented to editorial posts, related `postmeta`, public taxonomies (`category`, `post_tag`), non-PII users/comments, and allowlisted options, plus exclusion summary projections. |
| [`importer-media.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts) | Resolves primary attachments, `-scaled` `original_image`, and `sizes` derivatives across Disk A and allowlisted Disk B; computes SHA-256 and byte sizes; exposes `BlogMediaCopier` backed by `StorageProvider` (`sanitizeStorageKey`, no silent overwrite on SHA-256 mismatch). |
| [`importer-transform.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-transform.ts) | Transforms source records into strongly typed structures for all 14 Prisma `Blog*` models, reconciles excluded content (`auto-draft`, pages, CPTs, trashed/pingback/trackback comments), generates deterministic draft fallbacks and `FAQPage` JSON-LD, validates `rank_math_primary_category`, and strips author/comment PII. |
| [`importer-destination.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts) | Executes read-only `information_schema` preflight checks (`inspectDestinationSchemaReadOnly`), enforces `assertApplyPreconditions()`, and implements `PrismaBlogImportDestination` with FK-ordered transactional upserts and `BlogMigrationRun` checkpointing. |
| [`importer-report.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-report.ts) | Generates and writes PII-free JSON dry-run/apply reports (`reports/blog-import-dry-run.json`). |
| [`importer-core.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts) | Orchestrates extraction, media resolution, transformation, preflight/apply preconditions, optional `BlogMediaCopier`, batched resumable writes with per-record fallback isolation, and report output. |
| [`importer.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.ts) | CLI entry point with `--help` and redacted status logging. |
| [`fixtures/importerFixtures.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/fixtures/importerFixtures.ts) | Offline fixture builders, temporary uploads directories, `MockStorageProvider`, and `MockBlogImportDestination`. |
| [`importer.test.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.test.ts) | 25 automated offline tests verifying every transformation, security, media, preflight, resume, and collision-refusal rule. |

## Expected Target Table Mapping (Canonical Source `wordpress-blog-a`)

- **`BlogTaxonomy`**: 2 public taxonomies (`category`, `post_tag`); excludes non-public plugin schemas.
- **`BlogTerm` / `BlogTermMeta` / `BlogTermTaxonomy`**: Only terms belonging to `category` and `post_tag`, preserving hierarchical `parentId` links via two-pass resolution.
- **`BlogAuthor`**: Preserves WordPress authorship metadata (`wpUserId`, `displayName`, `wpRoleRaw`, `isLegacyOnly = true`) with `email = null` and `localhost` `websiteUrl` cleared to `null`.
- **`BlogMedia`**: Maps attachments into `storageKey` (`blog-uploads/<relativePath>`) and `publicPath` (`/blog/wp-content/uploads/<relativePath>`), storing `-scaled` `originalImage` and `sizes` inside `derivatives` JSON. Missing staging files mark `copyStatus = "MISSING_SOURCE"` with non-fatal warnings.
- **`BlogPost`**: Strictly imports `post_type = 'post'` with `post_status IN ('publish', 'draft')`. Empty slugs/titles receive deterministic `-wp-<id>` / `Untitled Draft (WP #<id>)` fallbacks; `0000-00-00` dates become `publishedAt = null`. `_post_faqs` generates `FAQPage` JSON-LD in `structuredData`. Rank Math fields map without copying `rank_math_og_content_image` into `ogImageUrl`.
- **`BlogPostTaxonomy`**: Assigns `category` and `post_tag` links and sets `isPrimary = true` only when `rank_math_primary_category` matches an assigned category.
- **`BlogPostMeta`**: Preserves all meta rows belonging to imported `BlogPost`s with `isMapped` and `isSerializedPhp` indicators.
- **`BlogPostRevision`**: Preserves revisions parented to imported `BlogPost`s, numbered sequentially with `isAutosave` detection.
- **`BlogComment` / `BlogCommentMeta`**: Imports only active/pending ordinary comments (`comment_type` empty/`comment`, `comment_approved IN ('1','0')`) with threaded `parentId` linking and all PII (`authorEmail`, `authorIp`, `userAgent`) omitted (`null`).
- **`BlogSettings`**: Populates `id = "default"` using safe `postsPerPage = 12` (overriding legacy WordPress `posts_per_page = 120` while recording the WP value in diagnostics).
- **`BlogMigrationRun`**: Records batched execution counts, checkpoints (`completedPhases`, `phaseCursors`), warnings, and errors in apply mode.
