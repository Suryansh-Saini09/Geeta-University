# Phase 6A — WordPress Importer Apply-Path Safety Audit

**Audit Date:** 2026-12-03  
**Scope:** Strictly read-only security, idempotency, transaction, media-copy, and test-coverage audit of the `--apply` execution path before authorizing any local apply rehearsal or production migration.  
**Target Local Rehearsal DB:** `u232028417_Geeta_Next` (`0` rows verified across all `14` Blog tables; `44` existing app/migration tables)  
**Source WordPress DB:** `u232028417_geetablog` (`wordpress-blog-a`, prefix `jnub_`, `9` active/pending comments including `#1596`)  
**Files Audited:**
- [importer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.ts)
- [importer-config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts)
- [importer-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts)
- [importer-source.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-source.ts)
- [importer-media.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts)
- [importer-transform.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-transform.ts)
- [importer-destination.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts)
- [importer-report.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-report.ts)
- [config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/config.ts)
- [provider.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts)
- [client.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/db/client.ts)
- [importer.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.test.ts) & [importerFixtures.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/fixtures/importerFixtures.ts)

---

## 1. Complete `--apply` Execution Trace

1. **Bootstrap & CLI Parsing (`importer.ts:1–41`, `importer-config.ts:107–176`):**
   - `import "dotenv/config"` loads environment variables (`importer.ts:1`).
   - `parseImporterCliArgs(argv)` parses CLI flags, defaulting `mode` to `"dry-run"`. Passing both `--dry-run` and `--apply` throws immediately (`importer-config.ts:157–159`). `--copy-media` is clamped to `false` unless `mode === "apply"` (`importer-config.ts:173`). Unknown flags and malformed integer bounds throw fail-closed (`importer-config.ts:140–154`).
2. **Early Authorization Fail-Fast (`importer-core.ts:157–162`, `importer-config.ts:178–207`):**
   - When `cliOptions.mode === "apply"`, `validateApplyAuthorization(cliOptions)` runs **before any DB connection, file scan, or transform**. Missing gates abort execution immediately.
3. **Read-Only WordPress Source Extraction (`importer-core.ts:164–169`, `importer-source.ts:107–372`):**
   - `loadValidatedWordPressSourceConfig("wordpress-blog-a")` (`importer-config.ts:209–237`) normalizes raw `@` in `WP_DATABASE_URL` password in-memory (`lines 69–105`), invokes `loadWordPressDbConfigFromEnv()` (`config.ts:166–294`), and requires prefix `"jnub_"`.
   - Connects with `multipleStatements: false`, executes `SET SESSION TRANSACTION READ ONLY`, checks every SQL statement through `assertReadOnlySql()` (`config.ts:134–160`), projects non-PII columns only (`importer-source.ts:280–330`), and closes the source connection in `finally` (`lines 368–370`).
4. **Media Plan Resolution (`importer-core.ts:171–176`, `importer-media.ts:310–651`):**
   - Resolves attachments read-only against `uploadsADir` first and strictly allowlisted `ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS` on `uploadsBDir`, computing SHA-256 digests and enforcing path/extension security checks (`terbyf3s2dvl.php`, `.htaccess`, `..`, script extensions).
5. **Deterministic Dataset Transformation (`importer-core.ts:178–182`, `importer-transform.ts`):**
   - Maps source entities into strongly typed structures for all `14` Blog models without executing PHP objects (`safeParsePhpSerialized()` + `containsSerializedPhpObject()`) or HTML, scrubbing author/comment PII and localhost URLs.
6. **Read-Only Destination Schema Preflight (`importer-core.ts:184–185`, `importer-destination.ts:158–307`):**
   - `inspectDestinationSchemaReadOnly()` opens a separate read-only `mariadb` connection to `DATABASE_URL` (`SET SESSION TRANSACTION READ ONLY`, `multipleStatements: false`), queries `information_schema.TABLES` and `information_schema.STATISTICS`, verifies all `14` `REQUIRED_BLOG_TABLES` and `11` unique columns exist, notes unrelated drift without running `prisma migrate deploy`, and closes the connection.
7. **Full Apply Precondition Enforcement (`importer-core.ts:210–218`, `importer-destination.ts:309–345`):**
   - `assertApplyPreconditions()` re-validates authorization, requires `preflight.checkedSuccessfully === true`, `destinationBlogTablesDeployed === true`, `uniqueConstraintsVerified === true`, and `mediaSecurityBlockedCount === 0`. Throws before any storage copy or DB write if any precondition fails.
8. **Optional Physical Media Copy (`importer-core.ts:220–243`, `importer-media.ts:653–856`):**
   - Only if `cliOptions.copyMedia === true` (requires `--copy-media`), `BlogMediaCopier.copyPlans()` copies resolved primary, `original_image`, and derivative files into active `StorageProvider` (`src/server/media/provider.ts:671–688`) under `blog-uploads/...` and updates `copyStatus` in memory prior to DB writes.
9. **Destination Write Orchestration (`importer-core.ts:245–549`, `importer-destination.ts:347–1206`):**
   - Initializes `PrismaBlogImportDestination` (`src/server/db/client.ts`), creates or resumes a `BlogMigrationRun` row (`startRun()`), preloads existing WP→CUID maps (`loadExistingIdMaps()`), executes phases in strict FK order (`authors` → `media` → `taxonomies` → `terms` → `termMeta` → `termTaxonomies` → `linkTermTaxonomyParents` → `posts` → `postTaxonomies` → `postMeta` → `revisions` → `comments` → `linkCommentParents` → `commentMeta` → `settings`), saving checkpoints after every batch (`saveCheckpoint()`), and closes via `finalizeRun()` + `close()` in `finally`.
10. **Apply Report Emission (`importer-core.ts:551–577`, `importer-report.ts`):**
    - Builds redacted JSON report (including `applyResult`) and writes to `--report` path.

---

## 2. Write Authorization & Environment Safety

### Mandatory Authorization Combination
Writes **only** occur when **every one** of the following conditions is simultaneously satisfied:

| Gate | Requirement | Enforced At | Fail-Closed Behavior |
| :--- | :--- | :--- | :--- |
| 1 | Explicit `--apply` CLI flag (`--dry-run` absent) | `importer-config.ts:157–161, 181–183` | Defaults to `dry-run`; conflicting flags throw. |
| 2 | Env var `BLOG_IMPORT_ALLOW_WRITE === "YES"` (exact case) | `importer-config.ts:184–186` | Rejects unset, `"true"`, `"yes"`, `"1"`. |
| 3 | CLI `--confirm-source <label>` strictly equals `--source` (`wordpress-blog-a`) | `importer-config.ts:187–191, 214–218` | Throws/blocks if omitted, empty, or mismatched. |
| 4 | `DATABASE_URL` non-empty and valid `mysql://`/`mariadb://` | `importer-config.ts:192–194, 250–264` | Blocks write mode immediately if missing/malformed. |
| 5 | `WP_DATABASE_URL` configured, `WP_TABLE_PREFIX` empty or `"jnub_"`, distinct from `DATABASE_URL` | `importer-config.ts:195–201, 222–230`; `config.ts:171–223` | `loadWordPressDbConfigFromEnv()` compares both exact string AND parsed `(host.toLowerCase(), port, database)`. |
| 6 | Read-only preflight confirms `14/14` `Blog*` tables + unique indexes & `securityBlocked === 0` | `importer-destination.ts:321–339` | Blocks `--apply` before any storage copy or Prisma write. |

### Specific Safety Verifications
- **Dry-run default:** `parseImporterCliArgs()` sets `mode = explicitApplyFlag ? "apply" : "dry-run"` (`importer-config.ts:161`). `runBlogImport()` returns at `importer-core.ts:187–207` before instantiating `BlogMediaCopier` or `PrismaBlogImportDestination`.
- **`--copy-media` isolation:** In `--dry-run`, `parseImporterCliArgs()` forces `copyMedia = false` (`importer-config.ts:173`), and `runBlogImport()` never reaches `importer-core.ts:220–243`. Passing `--copy-media` alone does **not** trigger apply or media writes.
- **No env fallback between DBs:** `config.ts:171` reads strictly `WP_DATABASE_URL`; `importer-config.ts:250` and `prisma/schema.prisma:7` read strictly `DATABASE_URL`. Neither falls back to the other.
- **WordPress source write impossibility:** Source queries pass through `assertReadOnlySql()` (`config.ts:134–160`), `SET SESSION TRANSACTION READ ONLY` (`importer-source.ts:140`), and `multipleStatements: false` (`importer-source.ts:133`). Even with valid write credentials in `WP_DATABASE_URL`, MariaDB rejects mutations at session level.
- **Minor Finding (`MED-03`):** `validateApplyAuthorization()` (`importer-config.ts:195–201`) checks raw string equality `WP_DATABASE_URL === DATABASE_URL`, while parsed `(host, port, database)` comparison occurs immediately afterward in `loadWordPressDbConfigFromEnv()` (`config.ts:207–223`). Moving parsed host/port/db comparison directly into `validateApplyAuthorization()` eliminates dependency on `fetchWordPressSourceDataset` call order.

---

## 3. Destination Write Safety (All 14 Blog Models & Existing 44 Tables)

### Zero Impact on Original 44 Tables
Inspection of every query in `importer-destination.ts:466–1205` confirms **zero** Prisma calls or SQL statements read from, update, insert into, or delete from any of the `44` non-Blog tables (`AdminUser`, `MediaAsset`, `Page`, `Program`, `SeoMetadata`, etc.). Cross-table FKs (`BlogAuthor.adminUserId`, `BlogPostRevision.createdByAdminId`, `BlogMedia.mediaAssetId`) remain `null`.

### Model-by-Model Write Matrix (Exact Order of Execution)

| Order | Phase / Model | Idempotency / Upsert Key | Write Ops & Overwrite Scope | Parent FK Dependencies | Tx / Batch Boundary | Partial Failure / Retry Safety |
| ---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | `BlogMigrationRun` (`startRun`) | `id` (cuid) or `--resume-run` `id` | `create` new row or `update` `status="RUNNING"` | None | Auto-commit single call | Safe (`create` vs `resumeRunId` guard `lines 376–414`). |
| 1 | `authors` / `BlogAuthor` | `wpUserId` *(2nd `@unique`: `slug`)* | `upsert`: updates login/nicename/name/bio/`websiteUrl`/`wpRoleRaw`, forces `email: null`; preserves `id`, `slug`, `adminUserId`, `isLegacyOnly` | Optional `adminUserId` (`null`) | `batchSize` (`50`) per `$transaction` | Single-row retry on batch fail; P2002 possible only if `slug` collides with non-WP author (`lines 471–513`). |
| 2 | `media` / `BlogMedia` | `wpAttachmentId` *(2nd `@unique`: `storageKey`)* | `upsert`: updates file metadata, paths, `storageKey`, `sha256`, `derivatives`, `copyStatus`; preserves `mediaAssetId` | Optional `mediaAssetId` (`null`) | `batchSize` per `$transaction` | Idempotent retry; overwrites `copyStatus` cleanly from `mediaSummary` (`lines 521–578`). |
| 3 | `taxonomies` / `BlogTaxonomy` | `key` (`category`, `post_tag`) | `upsert`: updates `label`, `description`, `hierarchical`, `isPublic` | None | `batchSize` per `$transaction` | Safe idempotent retry (`lines 587–609`). |
| 4 | `terms` / `BlogTerm` | `wpTermId` | `upsert`: updates `name`, `slug`, `termGroup` | None | `batchSize` per `$transaction` | Safe (`lines 617–634`). |
| 5 | `termMeta` / `BlogTermMeta` | `wpMetaId` | `upsert`: updates `termId`, `metaKey`, `metaValue`, `isSerializedPhp` | `termId -> BlogTerm` (`RESTRICT`) | `batchSize` per `$transaction` | Skips if parent `termId` absent (`skipped++`), preventing FK crash (`lines 642–673`). |
| 6a | `termTaxonomies` / `BlogTermTaxonomy` | `wpTermTaxonomyId` *(2nd: `taxonomyType_termId`)* | `upsert`: creates with `parentId: null`; updates metadata/counts (preserves existing `parentId`) | `taxonomyId`, `termId` (`RESTRICT`); `parentId` pass 2 | `batchSize` per `$transaction` | Skips row if missing map (`continue`, wait: **not** counted in `skipped`, `line 690`). |
| 6b | `linkTermTaxonomyParents` | `id` (resolved in 6a) | `update` `parentId` where `wpParentTermId != null` | Self `parentId -> BlogTermTaxonomy` (`SET NULL`) | Single `$transaction` across all hierarchical terms | Not checkpointed separately; idempotent re-run (`lines 738–751`). Note: does not clear `parentId` if parent removed later. |
| 7 | `posts` / `BlogPost` | `wpPostId` *(2nd `@@unique`: `[postType, slug]`)* | `upsert`: updates title, slug, `contentHtml`, status, SEO/OG/Twitter/`structuredData`, `authorId`, `featuredMediaId`; preserves `id`, `postType`, `legacySource` | `authorId -> BlogAuthor`, `featuredMediaId -> BlogMedia` (`SET NULL`) | `batchSize` per `$transaction` | Single-row fallback isolates failures. Note P2002 if `(postType, slug)` collides across distinct `wpPostId` (`lines 763–859`). |
| 8 | `postTaxonomies` / `BlogPostTaxonomy` | Composite PK `(postId, termTaxonomyId)` | `upsert`: updates `termOrder`, `isPrimary` | `postId -> BlogPost`, `termTaxonomyId -> BlogTermTaxonomy` (`RESTRICT`) | `batchSize` per `$transaction` | Skips if parent missing (`skipped++`). Additive only: does not delete removed categories (`lines 871–892`). |
| 9 | `postMeta` / `BlogPostMeta` | `wpMetaId` | `upsert`: updates `postId`, `metaKey`, `metaValue`, `isSerializedPhp`, `isMapped` | `postId -> BlogPost` (`RESTRICT`) | `batchSize` per `$transaction` | Skips if `postId` missing (`skipped++`); preserves duplicate WP keys cleanly (`lines 900–934`). |
| 10 | `revisions` / `BlogPostRevision` | `wpRevisionId` | `upsert`: updates `postId`, `revisionNumber`, `isAutosave`, content, timestamps, `authorId` | `postId -> BlogPost` (`RESTRICT`), `authorId -> BlogAuthor` (`SET NULL`) | `batchSize` per `$transaction` | Skips if `postId` missing (`skipped++`). **No `snapshot` user PII.** (`lines 946–996`). |
| 11a | `comments` / `BlogComment` | `wpCommentId` | `upsert`: creates with `parentId: null`; forces `authorEmail: null`, `authorIp: null`, `userAgent: null` | `postId -> BlogPost` (`RESTRICT`) | `batchSize` per `$transaction` | Skips if `postId` missing (`skipped++`) (`lines 1005–1057`). |
| 11b | `linkCommentParents` | `id` (resolved in 11a) | `update` `parentId` where `wpParentCommentId != null` | Self `parentId -> BlogComment` (`SET NULL`) | Single `$transaction` for all threaded comments | Safe idempotent re-run (`lines 1064–1075`). |
| 12 | `commentMeta` / `BlogCommentMeta` | `wpMetaId` | `upsert`: updates `commentId`, `metaKey`, `metaValue`, `isSerializedPhp` | `commentId -> BlogComment` (`RESTRICT`) | `batchSize` per `$transaction` | Skips if `commentId` missing (`skipped++`) (`lines 1086–1118`). |
| 13 | `settings` / `BlogSettings` | `id: "default"` | `upsert`: updates `blogTitle`, `blogDescription`, `postsPerPage`, `legacySiteUrl`; leaves SEO/hero pointers untouched | Optional FKs untouched (`null`) | Single call outside `runBatchedPhase` | Safe (`lines 1121–1144`). |

*(Explicitly verified: **zero** `delete` or `deleteMany` calls exist anywhere in `importer-destination.ts`.)*

---

## 4. Idempotency & Resume Behavior

### Can a Completed Import Be Safely Re-Run?
- **Yes (for records):** Every table uses deterministic natural WordPress keys (`wpUserId`, `wpAttachmentId`, `key`, `wpTermId`, `wpMetaId`, `wpTermTaxonomyId`, `wpPostId`, `postId+termTaxonomyId`, `wpRevisionId`, `wpCommentId`, `"default"`). Re-running `--apply` against an unchanged source produces `0` new rows (`recordsImported = 0`), updates fields identically, and verifies copied media files by SHA-256 (`VERIFIED`) without overwriting (`importer-media.ts:710–735`).
- **Source Change Caveat:** Because `upsert*` never deletes rows omitted from a later WP snapshot (e.g., if a post in WP changes category or is unpublished/trashed after import), unlinking a category in WordPress does not remove the old `BlogPostTaxonomy` row in Next.js, and changing a post's slug to match an existing slug held by a *different* `wpPostId` will trigger `P2002` on `(postType, slug)`.

### Can a Partially Failed Import Safely Resume (`--resume-run <runId>`)?
- **Data Integrity:** **Yes** — on `--resume-run`, `startRun()` verifies the run exists and `sourceIdentifier` matches (`importer-destination.ts:376–386`), `loadExistingIdMaps()` reloads all previously committed `Blog*` CUIDs from DB (`lines 1146–1199`), phases already in `checkpoint.completedPhases` are skipped (`importer-core.ts:71–73`), incomplete phases resume from `phaseCursors[phase]` (`line 75`), and failed phases are **not** pushed into `completedPhases` (`lines 139–143`).
- **Two Accounting / Edge Findings Identified:**
  1. **`MED-04` (Run Telemetry Reset on Resume):** `importer-core.ts:264–270` initializes `counts` (`recordsImported: 0`, `recordsUpdated: 0`, `recordsFailed: 0`, `recordsSkipped: 0`) and `errors = []` to zero even when `resumeRunId` is provided, and `saveCheckpoint()` / `finalizeRun()` (`importer-destination.ts:424–463`) overwrite those columns on the existing `BlogMigrationRun` row. Thus `BlogMigrationRun` reflects only the resumed session's delta rather than cumulative totals, and prior error entries are cleared.
  2. **`LOW-03` (`termTaxonomies` silent continue):** Unlike `termMeta`/`postMeta`/`postTaxonomies`, `upsertTermTaxonomiesBatch()` (`importer-destination.ts:690`) silently `continue`s if `!taxonomyId || !termId` without incrementing `skipped++`, meaning an unexpected missing parent wouldn't keep `phaseIncomplete = true`. (In practice `taxonomies` + `terms` fail-loudly beforehand if broken.)

---

## 5. Transaction & Rollback Analysis

### Transaction Architecture
- **Does NOT use one single giant transaction.** Each batch of up to `batchSize` records (`50`) inside a phase commits in its own interactive `db.$transaction(async (tx) => { ... })`.
- **What commits before what:** Physical media files (`--copy-media`) write to disk/S3 *first* (`importer-core.ts:220–243`), then `BlogMigrationRun` (`startRun`), then batches in strict order `authors` → `media` → `taxonomies` → `terms` → `termMeta` → `termTaxonomies` → `linkTermTaxonomyParents` → `posts` → `postTaxonomies` → `postMeta` → `revisions` → `comments` → `linkCommentParents` → `commentMeta` → `settings` → `finalizeRun`.
- **Automatic rollback scope:** Only **within an individual batch** (`50` rows or `1` row on fallback). Previously committed batches and previously copied media remain committed; there is **no automatic cross-phase or global rollback**.
- **Interactive Transaction Timeout Risk (`MED-01`):** Inside each batch `$transaction`, `PrismaBlogImportDestination` executes `2 × batchSize` sequential queries (`findUnique` + `upsert` = `100` round-trips at `batchSize=50`) with Prisma's default `5000ms` interactive transaction timeout. Safe for local Docker MariaDB (`<1ms` RTT), **risky for remote Hostinger MySQL** (`20–60ms` RTT → `2–6s` per batch → `P2028` timeouts).

### Recovery Procedures for Failure Scenarios

1. **Failure before first data batch** *(auth gate, source error, preflight missing tables, or `startRun` crash)*:
   - *State:* `0` DB rows written (`0` media files copied *unless* `--copy-media` ran—note `copyPlans()` happens right before `startRun()`!).
   - *Action:* Fix `.env` / DB connectivity / DDL, verify `SELECT COUNT(*) FROM BlogPost` is `0`, and re-run `--apply` cleanly. (Any pre-copied files on storage remain harmless and will verify via SHA-256 as `VERIFIED` on re-run.)
2. **Failure halfway through `BlogPost` import** *(batch error triggers single-row fallback or process crash mid-phase)*:
   - *State:* Committed batches + non-failing rows in fallback batch are saved; `BlogMigrationRun` holds checkpoint with `posts` omitted from `completedPhases` and `phaseCursors["posts"]` set to `firstIncompleteOffset` (if `finalizeRun` ran; or previous saved cursor if hard-killed).
   - *Action:* Resolve offending post/constraint/connection issue, inspect `applyResult.errors` in report/DB, and run `--apply --confirm-source wordpress-blog-a --resume-run <runId>`. (`loadExistingIdMaps()` reloads committed post IDs and resumes `posts` + downstream phases without duplicating earlier posts.)
3. **Failure during media copying (`--copy-media`)**:
   - *Case A (mid-copy crash before DB phase):* Files already written under `MEDIA_STORAGE_ROOT/blog-uploads/...` remain on disk (staging `.tmp.*` files unlinked by `finally` in `LocalStorageProvider.save()`, or truncated if hard `SIGKILL`). Fix disk/storage issue and re-run `--apply --copy-media`; verify/clean any leftover `*.tmp.*` files first.
   - *Case B (SHA-256 collision / `FAILED` item returned):* `BlogMediaCopier` refuses silent overwrite (`importer-media.ts:743`), marks `BlogMedia.copyStatus = "FAILED"`, marks run `PARTIAL`. Inspect differing file at `storageKey`, resolve manually, delete/replace wrong destination object, and re-run `--apply --copy-media`.
4. **Failure during `BlogComment` or `BlogPostRevision` import**:
   - *State:* `authors`, `media`, `taxonomies`, `terms`, `posts`, and earlier batches are already committed. Failed comment/revision rows either record into `errors[]` (`status = "PARTIAL"`) or abort downstream phases (`"FAILED"`).
   - *Action:* Fix the failed comment/revision record or DB issue and run `--apply --confirm-source wordpress-blog-a --resume-run <runId>`. Note if parent comment failed in `comments`, reply comments clear `parentId` only at transform time, whereas DB FK links in `linkCommentParents()` safely skip absent parent IDs.
5. **Failure discovered *after* importer marks a run `COMPLETED`**:
   - *Important:* Because WP→Next.js rollback is **unsupported** automatically, recovery from an unwanted completed import requires **restoring the pre-apply database backup** taken immediately before `--apply` (plus removing newly created `MEDIA_STORAGE_ROOT/blog-uploads/` folder if desired), **or** executing an explicit cleanup against ONLY the 14 `Blog*` tables in reverse FK order (`BlogCommentMeta` → `BlogComment` → `BlogPostRevision` → `BlogPostMeta` → `BlogPostTaxonomy` → `BlogPost` → `BlogTermTaxonomy` → `BlogTermMeta` → `BlogTerm` → `BlogTaxonomy` → `BlogMedia` → `BlogAuthor` → `BlogSettings` → `BlogMigrationRun`). Never truncate/modify the original 44 tables.

---

## 6. Media-Copy Safety (`--copy-media`)

- **Dry-run guarantee:** `parseImporterCliArgs()` sets `copyMedia = false` when `mode !== "apply"` (`importer-config.ts:173`), and `runBlogImport()` exits at `importer-core.ts:187–207` before importing/constructing `BlogMediaCopier` or `StorageProvider`.
- **Source validation & allowlist (`importer-media.ts:126–147, 257–287`):** Rejects `..`, `://`, `\0`, drive letters, `terbyf3s2dvl.php`, `.htaccess`, `.user.ini`, `wp-config.php`, and all `HIGH_RISK_SCRIPT_EXTENSIONS`. Installation B (`uploadsBDir`) is checked **only** when `originalRelativePath` is an exact member of the `8`-item `ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS` set (`importer-media.ts:444`).
- **Symlink handling gap (`HIGH-01`):** `resolveSingleVariantFile()` (`importer-media.ts:260, 276`) uses `fs.statSync()`, which **follows symlinks**, rather than checking `fs.lstatSync().isSymbolicLink()`. Same in `LocalStorageProvider.resolvePath()` (`provider.ts:148–158`). Rehearsing against clean extracted staging dirs is safe once verified free of symlinks, but hardening with `lstatSync` is advised before production.
- **File types & hashing:** `validateMimeCompatibility()` checks `EXPECTED_SAFE_MEDIA_MIME_MAP`; SHA-256 is computed over file bytes both during resolution (`importer-media.ts:202–206`) and again before & after copying (`lines 695–758`).
- **Destination & collision refusal (`importer-media.ts:710–758`):** Uses `buildSafeBlogStorageKey()` (`blog-uploads/<relativePath>`) verified through `sanitizeStorageKey()`. If destination exists, verifies size + SHA-256 (`VERIFIED`); if content differs, **refuses silent overwrite** and returns `FAILED`. Repeated identical runs never overwrite valid media.
- **Copy ordering vs `BlogMedia` commit (`MED-02`):** Files copy **before** `startRun()` and **before** `BlogMedia` DB rows commit (`importer-core.ts:221 vs 326`). A DB failure during `authors`/`media` leaves orphaned files on storage until re-run or manual removal; conversely, `BlogMedia.copyStatus` accurately reflects copy outcomes (`COPIED`, `VERIFIED`, `MISSING_SOURCE`, `FAILED`) when DB writes succeed.
- **`public/` fallback edge case (`LOW-02`):** `LocalStorageProvider.exists()` and `verifyIntegrity()` (`provider.ts:290–300, 359–393`) fall back to `public/blog-uploads/...` if present in the repo directory. Ensure no `public/blog-uploads/` folder exists in the repo.
- **Cross-device `rename` & disappearing source (`provider.ts:211–215`, `importer-media.ts:683–693`):** If source disappears between resolution and copy, `copySingleFile()` safely returns `MISSING_SOURCE` (or `FAILED` on hash change) without crashing other files. Partial writes use `.tmp.*` staging cleaned in `finally` (except cross-device fallback `writeFile(..., { flag: "w" })`).

---

## 7. Reporting & Privacy Audit

- **Credentials:** Redacted via `redactSensitiveText()` in `importer-config.ts:284`, `importer-source.ts:366`, `importer-core.ts:121, 519`, `importer-report.ts:100, 142, 153`, and `importer.ts:76`. Note: database errors inside `PrismaBlogImportDestination` methods bubble to `runBatchedPhase` (`importer-core.ts:121`) or top-level `catch` (`line 519`), both of which redact URIs/passwords via `redactSensitiveText()`.
- **PII Protection:**
  - `BlogAuthor`: SQL never queries `user_pass`, `user_email`, `user_activation_key`; transform hardcodes `email: null`, `avatarUrl: null`, `websiteUrl = null` for localhost.
  - `BlogComment`: SQL never queries `comment_author_email`, `comment_author_IP`, `comment_agent`; transform hardcodes `authorEmail: null`, `authorIp: null`, `userAgent: null`.
  - Reports contain aggregate counts, slugs/IDs, missing relative paths, and redacted codes/messages — **no** article HTML, FAQ prose, emails, IPs, user agents, or connection strings.
- **Count & Status Distinction:** `expectedCounts` reports planned source entities; `applyResult.counts` reports `recordsExamined`, `recordsImported`, `recordsUpdated`, `recordsSkipped`, and `recordsFailed`; `applyResult.mediaCopy` reports `attemptedFiles`, `copiedFiles`, `verifiedExistingFiles`, `missingSourceFiles`, `failedFiles`, and `failedOrMissingItems`. *(Limitation noted under Section 4: `applyResult.counts` resets to `0` on `--resume-run`, so it reports resumed-session counts rather than lifetime cumulative counts.)*

---

## 8. Test Coverage & Identified Gaps (`importer.test.ts` & `importerFixtures.ts`)

Current tests (`25 / 25` offline passing) validate CLI defaults, authorization flags, mock preflight, SQL read-only projection, all 14-model transforms, FAQ safety, `-scaled` resolution, allowlisted B recovery, `terbyf3s2dvl.php` blocking, `BlogMediaCopier` collision refusal, and mock `--resume-run` / idempotent re-run.

### Coverage Gaps
1. **Real MySQL/Prisma Constraint & Transaction Rollback Semantics:** `MockBlogImportDestination` uses in-memory `Map`s without secondary `@unique` enforcement (`BlogPost(postType, slug)`, `BlogAuthor.slug`, `BlogMedia.storageKey`), `VarChar` bounds, or rollback of item #1 inside a failing multi-item batch (`importerFixtures.ts:702–718`).
2. **Telemetry Preservation Across `--resume-run`:** Test #25 (`importer.test.ts:588–633`) checks `status === "COMPLETED"` and `dest.posts.size === 4`, but does **not** assert `applyResResume.report.applyResult.counts` preservation across resumes (which currently resets to zero).
3. **`--resume-run` Error Guards:** Missing unit test for invalid `--resume-run <unknownId>` and cross-source mismatch rejection (`importer-destination.ts:379–386`).
4. **Parsed Host/Port/DB Isolation in `validateApplyAuthorization()`:** Only tested via `loadWordPressDbConfigFromEnv()`, not with differing query parameters on identical host/port/db passed straight to `validateApplyAuthorization()`.
5. **Symlink Rejection in Staging Uploads:** No test creates a symlink inside temp staging to confirm `resolveSingleVariantFile()` rejects/blocks symlink escapes.
6. **Multi-Batch Failure Inside Same Phase (`batchSize=2` with 5+ posts across batch 1 and batch 2):** Verifying exact cursor advancement + partial rollback within a failing batch.

### Proposed Offline Test Cases (Do Not Execute Against Real DB)
1. *Transactional Batch Rollback Mock Test:* Snapshot `MockBlogImportDestination` maps at entry to `upsertPostsBatch` and restore on throw before fallback retry, verifying partial-batch atomicity.
2. *Secondary Unique Constraint Collision Test:* Seed mock `BlogPost` with `wpPostId = 10` slug `"foo"` and attempt upsert `wpPostId = 20` slug `"foo"`, asserting `P2002`-style failure isolation into `recordsFailed` / `PARTIAL`.
3. *Resume Guard Negative Tests:* Call `runBlogImport` with `--resume-run nonexistent-id` and mismatched `--source`, verifying immediate fail-closed throw.
4. *Symlink Rejection Test:* Create symlink `uploadsA/2026/01/link.jpg -> /etc/passwd` (or outside temp dir) in `importer.test.ts`, asserting rejection once symlink check is added.

---

## 9. Final Deployment Risk Assessment

| # | Finding | Severity | File & Line Range | Evidence | Required Correction | Blocks Production Import? |
| ---: | :--- | :---: | :--- | :--- | :--- | :---: |
| 1 | No `lstatSync` symlink rejection in media resolver or `LocalStorageProvider` | **High** | [importer-media.ts:257–286](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts#L257-L286), [provider.ts:148–158](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts#L148-L158) | `fs.statSync` / lexical `path.resolve` follow symlinks inside staging or storage roots. | Reject symlinks via `lstatSync` / `realpathSync` containment checks before hashing/copying. *(Note: staging tar archives from Phase 4D already verified free of symlinks for local rehearsal.)* | **Yes (before production `--apply`)** |
| 2 | `PrismaBlogImportDestination` uses default `5000ms` interactive `$transaction` timeout with `100` sequential queries per batch (`batchSize=50`) | **Medium** | [importer-destination.ts:471–1118](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts#L471-L1118) | Every batch performs `batchSize` `findUnique` + `batchSize` `upsert` sequentially inside `$transaction` without explicit `{ timeout }`. | Add `{ timeout: 30000, maxWait: 10000 }` (or batch `link*Parents`) and run remote applies with `--batch-size 10..20`. Local Docker DB latency (`<1ms`) is unaffected. | **Conditional (tunable via `--batch-size 10` or explicit timeout before remote apply)** |
| 3 | Physical media copies execute *before* `startRun()` and *before* `BlogMedia` DB rows commit | **Medium** | [importer-core.ts:220–294](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts#L220-L294) | `copier.copyPlans()` runs at line `223` before DB connection/checkpoint creation (`line 282`). | Run `startRun()` first, or copy media right before/alongside `media` phase so pre-DB failures never leave unrecorded files in storage. | **No** *(re-runs safely `VERIFIED` identical SHA-256 without overwriting)* |
| 4 | `validateApplyAuthorization()` compares raw `WP_DATABASE_URL === DATABASE_URL` strings rather than parsed `(host, port, database)` | **Medium** | [importer-config.ts:195–201](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts#L195-L201) | Parsed host/port/db check lives in `config.ts:207–223` (`loadWordPressDbConfigFromEnv`), not `validateApplyAuthorization()`. | Duplicate parsed `(host, port, database)` check inside `validateApplyAuthorization()` for defense-in-depth. | **No** *(production runs always call `loadWordPressDbConfigFromEnv()` before apply writes)* |
| 5 | `BlogMigrationRun` counts & errors reset on `--resume-run` | **Medium** | [importer-core.ts:264–270](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts#L264-L270), [importer-destination.ts:424–463](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts#L424-L463) | Resumed run overwrites `recordsImported`, `recordsUpdated`, `recordsFailed`, and `errors` instead of accumulating/merging. | Seed `counts` and `errors` from the existing `BlogMigrationRun` record in `startRun()` or store `resumedDelta` separately. | **No** *(data consistency & checkpoints remain intact)* |
| 6 | Additive upserts do not prune removed `BlogPostTaxonomy` links or resolve secondary `P2002` slug changes across WP IDs | **Medium** | [importer-destination.ts:773–892](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts#L773-L892) | Upserts match by `wpPostId` only; changing a post's assigned categories in WP leaves old `BlogPostTaxonomy` row intact. | Freeze WP content before final cutover (recommended) and/or sync post taxonomies per post on re-import. | **No** *(with WP editorial freeze before cutover)* |
| 7 | `LocalStorageProvider.exists()` / `getMetadata()` fall back to `public/` repo directory & cross-device `rename` lacks tmp target atomicity | **Low** | [provider.ts:164–179, 211–215, 290–300](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts#L164-L179) | `resolveFallbackPaths()` checks `public/...`; cross-device fallback writes target directly. | Ensure `public/blog-uploads` does not exist in repo and staging `.tmp` stays on same filesystem as `MEDIA_STORAGE_ROOT`. | **No** |
| 8 | Offline test suite lacks real Prisma `P2002`/`P2003` & transaction rollback coverage | **Low** | [importer.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.test.ts), [importerFixtures.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/fixtures/importerFixtures.ts) | `MockBlogImportDestination` uses in-memory `Map`s without secondary `@unique` checks or rollback on batch throw. | Covered practically by controlled local MariaDB `--apply` rehearsal + proposed mock/DB tests. | **No** |

---

### Final Classification: **PASS — Safe to proceed to controlled local apply rehearsal**

**Rationale:**
1. **Strict isolation & fail-closed gates hold:** `--dry-run` remains default, `--copy-media` cannot trigger apply, write mode requires `--apply` + `BLOG_IMPORT_ALLOW_WRITE=YES` + `--confirm-source wordpress-blog-a` + isolated DB + `14/14` deployed Blog tables + `11` verified unique keys + `securityBlocked === 0`, and zero code touches the original `44` Next.js tables.
2. **WordPress source & privacy integrity hold:** `WP_DATABASE_URL` uses `SET SESSION TRANSACTION READ ONLY`, `assertReadOnlySql()`, `multipleStatements: false`, non-PII `users`/`comments` projections, and secret redaction across logs and reports.
3. **Local rehearsal environment is clean & low-latency:** `u232028417_Geeta_Next` currently has `0` rows across all `14` Blog tables, local staging uploads (`uploadsA` / `uploadsB`) already passed Phase 4D & 5E verification (`0` security-blocked files), and local MariaDB avoids remote RTT transaction timeouts.
4. **Pre-production condition:** Before ever running `--apply` against **production**, apply the symlink `lstatSync` guard (`Finding #1`) and increase/tune batch transaction timeout (`Finding #2`), take a fresh pre-apply database backup, and freeze WordPress edits/comments (`Finding #6`) right before final import.
