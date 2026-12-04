# Phase 6G.1 — Production Readiness, Importer Security & Migration Safety Audit

**Audit Date:** December 3, 2026  
**Audit Mode:** Strictly Read-Only (No production DB connections, no WordPress DB connections, no SQL execution, no `--apply` or `--copy-media`, no archive extraction, no environment/source edits, and zero secrets printed).  
**Scope:** End-to-end production readiness review covering importer source-media security, archive extraction safety, destination media copy integrity, Prisma transaction/batch reliability, sanitized DB & storage configuration, additive schema migrations, minimum DB grants, backups/rollback, source freeze, and Phase 6F.3 editorial/visual carryovers.

---

## 1. Executive Summary

The Next.js blog frontend ([Phase 6F.2](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-rendering-implementation.md)), hardened legacy upload compatibility route ([Phase 6E.3](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-media-url-compatibility-implementation.md)), shared-storage-key schema fix (`20261203120000_blog_media_shared_storage_key`), and local HTTP/SEO QA ([Phase 6F.3](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-local-e2e-qa-report.md)) are technically sound on the local rehearsal environment (`127.0.0.1:3307`), and all `9` offline validation and regression test suites pass with zero failures.

However, **four hard production blockers** and **five high-priority pre-cutover items** prevent safe execution against the remote Hostinger production database (`82.25.121.78:3306/u232028417_Geeta_Next`) today:

1. **Importer source-media resolver still lacks symlink (`lstatSync`) and canonical `realpathSync` containment checks** (`scripts/wordpress-migration/importer-media.ts`), unlike the hardened `LocalStorageProvider`.
2. **Production DB connection target (`82.25.121.78:3306`), TLS certificate validation, and media root (`MEDIA_STORAGE_ROOT=/home/u232028417/media_storage`) are unverified on Hostinger** and omitted from `.env` / `.env.local` for storage.
3. **Interactive Prisma transactions (`14` batch/linking `$transaction` calls in `importer-destination.ts`) use Prisma's default `5000ms` timeout with `batchSize=50` (`100` sequential queries per batch) and unbatched parent linking**, creating high `P2028` timeout risk over remote Hostinger network latency.
4. **No verified, fresh, off-host production Next.js database + media backup with a tested restore drill exists**, and **visual responsive browser QA (`375px–1440px`)** remains `NOT TESTED` due to unavailable Chrome remote debugging.

---

## 2. Overall Readiness Verdict

> **VERDICT: NO-GO FOR IMMEDIATE PRODUCTION WRITES (CONDITIONAL HOLD)**  
> Safe on local rehearsal; **blocked for production DDL / `--apply` / cutover** until the **BLOCKER** items (source-media symlink hardening, Hostinger DB/TLS/storage/permission verification, and fresh off-host tested backups) and **HIGH** items (remote-safe transaction timeouts/batching, migration history SQL runbook, safe archive extraction check, and Chrome responsive QA) are resolved in Phase 6G.2 and pre-migration checks.

---

## 3. Importer Source-Media Path Security (`scripts/wordpress-migration/importer-media.ts`)

| Check | Status | Classification | Evidence Source |
| --- | --- | :---: | --- |
| Relative path validation (`..`, `://`, `\0`, drive letters, backslashes, forbidden names `terbyf3s2dvl.php`, `.htaccess`, `.user.ini`, `wp-config.php`, script extensions) | Verified | **PASS** | Source code (`src/server/media/blogMediaKey.ts:50-71`, `importer-media.ts:192,243-254,629`); `importer.test.ts` #24 |
| Lexical path containment (`resolveInsideBaseDir`) & Installation B 8-path allowlist (`ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS`) | Verified | **PASS** | Source code (`importer-config.ts:19-28`, `importer-media.ts:116,135-146`); `importer.test.ts` #22 |
| MIME compatibility cross-check against `EXPECTED_SAFE_MEDIA_MIME_MAP` | Verified | **PASS** | Source code (`importer-media.ts:243-254`) |
| Regular-file check (`stat.isFile()`) | Partial | **HIGH** | Source code (`importer-media.ts:206-207,222-223`) — uses `fs.statSync()`, which follows symlinks before checking `isFile()` |
| **Symlink / Windows reparse-point detection (`lstatSync`) across root, intermediate dirs & leaf file** | **MISSING** | **BLOCKER** | Source code (`importer-media.ts:135-146,177-241,632-645`): **no** `fs.lstatSync` or `O_NOFOLLOW` check anywhere in source resolution or `BlogMediaCopier.copySingleFile()` |
| **Canonical `realpathSync` containment inside canonical `uploadsADir` / `uploadsBDir`** | **MISSING** | **BLOCKER** | Source code (`importer-media.ts:135-146`): checks lexical `path.relative(absBase, target)` only; a symlink/junction inside `uploads/` pointing outside the upload root passes `resolveInsideBaseDir` and reads arbitrary host files |

**Audit Conclusion:** Phase 6E.3 hardened `LocalStorageProvider` (`src/server/media/provider.ts:191-291`) against symlinks, but **`importer-media.ts` was not updated**. Reading directly via `fs.statSync()` and `fs.readFileSync()` violates Section 2 source containment rules and is classified as a **BLOCKER** (even though the already-scanned Disk A directory showed `0` symlinks in `docs/wordpress-media-inventory.md:7`, future Hostinger/staging extracts must be protected in code).

---

## 4. Archive Extraction Security

| Check | Status | Classification | Evidence Source |
| --- | --- | :---: | --- |
| Existing upload `.tar.gz` archive artifacts present in staging | Verified | **PASS** | Filesystem (`D:\Geeta Edu\staging\wp-a-uploads\wp_a_uploads_20261202_083027Z.tar.gz`, `277,298,677` B; `wp-b-uploads\wp_b_uploads_20261202_083027Z.tar.gz`, `20,034,219` B) |
| Repo-managed safe archive extraction script/validator blocking `../`, absolute paths, Windows drive letters, symlink/hardlink tar members, duplicate entries, and out-of-root overwrites | **NOT PRESENT** | **HIGH** | Code/docs search across `scripts/` and `docs/`: `docs/blog-migration-runbook.md:112-138` only documents safe *creation* of `.tar.gz` archives via SSH `tar -C`; extraction to Windows staging was performed out-of-band without a repo-tracked pre-extract verifier |
| Rehearsal extracted Disk A safety verification (`0` symlinks, `terbyf3s2dvl.php` excluded on B via 8-path allowlist) | Verified (rehearsal only) | **PASS** | Existing reports (`docs/wordpress-media-inventory.md:7`, `docs/wordpress-media-discrepancy-review.md:77`) |

**Audit Conclusion:** If fresh source archives must be extracted again after final WordPress source freeze (on Windows or Linux), there is currently **no automated extraction guard** rejecting malicious tar/zip members (`../`, symlinks, hardlinks, absolute paths, duplicate/overwrite entries). Classify as **HIGH** — document or script a read-only archive member preflight (`tar -tvf` / JS header validator rejecting `Link`/`SymLink`/`..`/leading `/`/drive prefixes/duplicates) before re-extracting fresh archives.

---

## 5. Destination Media Copy Security (`BlogMediaCopier` + `LocalStorageProvider`)

| Check | Status | Classification | Evidence Source |
| --- | --- | :---: | --- |
| Independent destination key validation (`sanitizeStorageKey`) + `blog-uploads/` prefix isolation | Verified | **PASS** | Source code (`src/server/media/blogMediaKey.ts:73-96`, `src/server/media/provider.ts:69-102`) |
| Destination symlink & reparse-point containment (`inspectContainedFile`, `assertExistingParentDirsNoSymlinks`, leaf `lstat`, `realpath`, `O_NOFOLLOW` reads) | Verified | **PASS** | Source code (`src/server/media/provider.ts:191-385`); `blog-media-route.test.ts` #13 |
| Pre-copy & post-write SHA-256 verification + intra-batch and existing-file collision refusal (never blindly overwrites differing bytes) | Verified | **PASS** | Source code (`importer-media.ts:644-759`); `importer.test.ts` #25–27 |
| Shared `storageKey` handling (`2376/2460`, `3107/3125`) across `COPIED`/`VERIFIED` deduplication | Verified | **PASS** | Source code (`importer-media.ts:660-722`); `docs/blog-media-storage-integrity-20261203.md:37-49` |
| Idempotent partial-copy resume (`provider.exists` + `verifyIntegrity` / SHA-256 verification returns `VERIFIED`) | Verified | **PASS** | Source code (`importer-media.ts:687-722`) |
| `blog-uploads/` skips `public/` fallback in `LocalStorageProvider` | Verified | **PASS** | Source code (`provider.ts:297-300`); `blog-media-route.test.ts` #17 |
| Copy ordering vs DB commits (`copyPlans` executes before `startRun()`) & cross-device `rename()` fallback | Observed caveat | **MEDIUM** | Source code (`importer-core.ts:220-294`, `provider.ts:402-406`): pre-DB failure leaves copied files in `MEDIA_STORAGE_ROOT` (safe on re-run via SHA-256 check); direct `writeFile` cross-device fallback lacks atomic target rename |
| Missing `copyPlans` destination source-mutation re-check | Inherited | **PASS** (after Blocker #1 fix) | Source code (`importer-media.ts:646-656` catches hash changes between resolution and read; source read itself still awaits `lstatSync`/`realpathSync`) |

---

## 6. Prisma Transaction and Batch Reliability (`importer-destination.ts` & `importer-core.ts`)

Inspection of all `$transaction` blocks and batch loops in `scripts/wordpress-migration/importer-destination.ts` (`lines 471–1118`) and `scripts/wordpress-migration/importer-core.ts` (`lines 59–502`) confirms the following:

1. **Operations inside interactive transactions:** All `12` phase batch writers (`upsertAuthorsBatch`, `upsertMediaBatch`, `upsertTaxonomiesBatch`, `upsertTermsBatch`, `upsertTermMetaBatch`, `upsertTermTaxonomiesBatch`, `upsertPostsBatch`, `upsertPostTaxonomiesBatch`, `upsertPostMetaBatch`, `upsertRevisionsBatch`, `upsertCommentsBatch`, `upsertCommentMetaBatch`) plus both parent-linking passes (`linkTermTaxonomyParents`, `linkCommentParents`) run inside `await db.$transaction(async (tx) => { ... })`. (`startRun`, `saveCheckpoint`, `finalizeRun`, `upsertSettings`, and `loadExistingIdMaps` run outside transactions.)
2. **Sequential writes inside transactions:** Every `upsert*Batch` loops sequentially (`for (const r of rows)`) and issues **two sequential queries per row** (`tx.*.findUnique(...)` to count `created` vs `updated`, followed by `tx.*.upsert(...)`). At default `batchSize = 50`, each transaction issues **100 sequential round-trips**.
3. **Batch sizes and unbatched operations:**
   - Default `--batch-size` is **`50`** (`importer-config.ts:17`).
   - `linkTermTaxonomyParents` (`importer-destination.ts:738`) and `linkCommentParents` (`line 1064`) are **unbatched** (one transaction across all parent-linked records) and bypass `runBatchedPhase` checkpointing.
4. **Effective timeout & configurability (`HIGH`):** **Zero** `$transaction` calls pass an options object (`{ timeout, maxWait }`). Every transaction inherits Prisma defaults (**`5000ms` timeout**, **`2000ms` maxWait**), and there are **no CLI flags or env knobs** in `importer-config.ts` / `importer-destination.ts` to configure safer timeouts. Over remote TLS latency to Hostinger (`~30–100ms` RTT), `100` sequential queries take `3,000–10,000ms`, making `P2028` transaction timeouts highly likely unless patched or `--batch-size` is tuned down drastically.
5. **Batch timeout failure & retry idempotency (`importer-core.ts:100-136`):** If a batch `$transaction` times out and rolls back cleanly, `runBatchedPhase` catches `batchErr` and falls back to **single-record `executeBatch([single])` loops** (`2` queries per tx), saving checkpoints after each record. Upserts are keyed by deterministic WP IDs so retries are idempotent; *however*, if a failure triggers on `postMeta` (`40+` KB HTML) or network drop, falling back row-by-row can itself repeat transient network failures unless errors isolate cleanly, and `linkTermTaxonomyParents` / `linkCommentParents` lack batching/fallback.
6. **Checkpoints & resume accounting (`MEDIUM`):**
   - Checkpoints (`saveCheckpoint`) commit **after** each successful batch or single-row fallback (`importer-core.ts:94-99,129-134`), and `completedPhases.push(phase)` runs only if zero records skipped/failed (`lines 139-149`).
   - On `--resume-run <runId>`, `startRun()` reloads `checkpoint` (`completedPhases` + `phaseCursors`) and `loadExistingIdMaps()` reloads committed IDs cleanly. **Defect (`MEDIUM`):** `importer-core.ts:264-271` initializes `counts` and `errors` to zero on every invocation, so `saveCheckpoint()` / `finalizeRun()` overwrite cumulative `BlogMigrationRun` telemetry with only the resumed session's delta.
   - Additional `MEDIUM` finding (`importer-config.ts:195-201`): `validateApplyAuthorization()` only checks exact string equality `WP_DATABASE_URL === DATABASE_URL`; parsed `(host.toLowerCase(), port, database)` collision detection happens later inside `loadWordPressDbConfigFromEnv()` (`config.ts:207-223`), which should be mirrored earlier for fail-fast authorization.

**Concrete Remote-Safe Recommendation:** Before remote production `--apply`, update `importer-destination.ts` to pass explicit interactive transaction options (`timeout: 30000`, `maxWait: 10000`) on every `$transaction`, batch `linkTermTaxonomyParents` / `linkCommentParents` through `runBatchedPhase` (or `batchSize` chunks), and invoke production runs with conservative `--batch-size 15` (10–20 range = `20–40` sequential queries per tx).

---

## 7. Sanitized Database & Connection Configuration Audit

*(Inspected `.env`, `.env.local`, `prisma/schema.prisma`, `src/lib/env.ts`, `src/server/db/client.ts`, `scripts/wordpress-migration/config.ts`, `scripts/wordpress-migration/importer-config.ts`; zero credentials, usernames, passwords, or full URLs printed.)*

| Role | Host | Port | Database Name | TLS Configuration in Env / Code | Separation & Validation |
| --- | --- | ---: | --- | --- | --- |
| **Production Next.js DB** (`.env` / `.env.local` `DATABASE_URL`) | `82.25.121.78` | `3306` | `u232028417_Geeta_Next` | URL has **no** SSL query params (`ssl=none`); `USE_PRISMA_MARIADB_ADAPTER` unset (Prisma native engine defaults). Importer preflight/source loader sets `ssl: { rejectUnauthorized: true }` for non-loopback hosts, with **no SNI hostname** because `82.25.121.78` is an IPv4 literal (`importer-config.ts:276,295-300`). | Requires non-empty `mysql://`/`mariadb://` URL (`importer-config.ts:250-264`). Rehearsal separation relies on operator overriding `DATABASE_URL` in shell; no built-in CLI flag prevents accidentally targeting `82.25.121.78` when `.env` is active if `BLOG_IMPORT_ALLOW_WRITE=YES` and `--apply --confirm-source wordpress-blog-a` are passed (**HIGH** safety footgun — see recommendation). |
| **Local Rehearsal DB** (operator shell override) | `127.0.0.1` | `3307` | `u232028417_Geeta_Next` | Loopback — no TLS required (`verify-media-storage.ts` strictly enforces loopback + port `3307` allowlist). | Verified isolated from `.env` remote hosts during local runs. |
| **WordPress Source DB** (`.env` / `.env.local` `WP_DATABASE_URL`) | `srv1996.hstgr.io` | `3306` | `u232028417_geetablog` | URL has **no** SSL query params; `config.ts:244-290` enables `ssl: { rejectUnauthorized: true, servername: "srv1996.hstgr.io" }` automatically for remote hostnames and rejects `ssl=false` / `ssl-mode=disabled`. | Enforces `SET SESSION TRANSACTION READ ONLY`, `multipleStatements: false`, `assertReadOnlySql()`, prefix `jnub_`, and `WP_DATABASE_URL !== DATABASE_URL` (exact string + parsed `(host, port, database)`). Note: `.env` raw password contains unencoded `@` handled in-memory by `normalizeWordPressUrlUserInfoInMemory()`. |

### Critical Configuration & Manual Verification Gaps
1. **Unintended Remote `.env` Auto-Load Hazard (`HIGH`):** `importer.ts:1` imports `"dotenv/config"`, which loads `.env` (`DATABASE_URL -> 82.25.121.78`, `WP_DATABASE_URL -> srv1996.hstgr.io`) automatically! While `--dry-run` is the safe default (`read-only`), if an operator exports `BLOG_IMPORT_ALLOW_WRITE=YES` in a terminal intending a rehearsal apply without verifying `DATABASE_URL` points to `127.0.0.1:3307`, `--apply --confirm-source wordpress-blog-a` could target `82.25.121.78` silently! Adding an explicit `--target rehearsal|production` / `--confirm-target-host` CLI guard is strongly recommended in Phase 6G.2.
2. **Manual Hostinger hPanel Verification Required (`BLOCKER`):** Configuration inspection alone does **not** prove `82.25.121.78` belongs to the active production Next.js deployment DB or whether `82.25.121.78` uses valid TLS certificates matching an IP SAN. **Owner must manually verify in Hostinger hPanel:**
   - Exact live production MySQL hostname/IP, port (`3306`), and database name bound to the Next.js Node.js runtime (`hPanel -> Databases` & `hPanel -> Websites -> Node.js / Environment Variables`).
   - Whether `82.25.121.78` and `srv1996.hstgr.io` are distinct Hostinger database servers and whether remote TLS connections from the operator's IP require a Hostinger CA bundle (`?sslcert=...`) or specific IP allowlisting (`Remote MySQL`).
   - **Never commit production credentials in `.env` for local devs** once remote cutover begins, or keep write credentials strictly scoped.

---

## 8. Production Schema Migration Readiness

Inspection of both SQL migrations and `prisma/schema.prisma` (`1,221` lines):

| Artifact | Verified Contents | Risk / Status |
| --- | --- | --- |
| `prisma/migrations/20261202103000_add_blog_models/migration.sql` (`420` lines) | Strictly additive: `14` `CREATE TABLE` (`BlogAuthor`, `BlogMedia`, `BlogPost`, `BlogTaxonomy`, `BlogTerm`, `BlogTermMeta`, `BlogTermTaxonomy`, `BlogPostTaxonomy`, `BlogPostMeta`, `BlogPostRevision`, `BlogComment`, `BlogCommentMeta`, `BlogSettings`, `BlogMigrationRun`) + `20` `ADD CONSTRAINT ... FOREIGN KEY` statements (`SET NULL` or `RESTRICT` on delete, `0` `CASCADE` deletes). `utf8mb4_unicode_ci` + `InnoDB`. Max identifier length `41` chars (`<= 64`). Zero edits to existing `44` tables. | **PASS** (verified from SQL + `docs/blog-schema-readiness-audit.md`) |
| `prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql` (`8` lines) | Purely drops `BlogMedia_storageKey_key` (`DROP INDEX`) and creates non-unique `BlogMedia_storageKey_idx` (`CREATE INDEX`), leaving `BlogMedia_wpAttachmentId_key` intact and keeping `20261202103000` unaltered. | **PASS** (verified from SQL + `importer.test.ts` #28) |
| **Historical Drift Reconciliation (`HIGH` operational rule)** | Live/production DB baseline (`20260929000000_mysql_init` = `25` tables + `18` out-of-band CMS/Scholarship/Search tables = `43` app tables + `_prisma_migrations` = **`44` tables**) diverges from `prisma/migrations/`, which also holds unapplied orphan `20261101_add_cms_section_visibility/migration.sql`. | **HIGH (Rule):** **NEVER run `prisma migrate deploy` or `prisma migrate dev`** on production; it would fail or apply unrelated `CmsSectionVisibility`. |

### Safe Manual DDL Application Sequence (Production — Do Not Run Yet)
1. Confirm fresh, verified off-host pre-DDL backup of `u232028417_Geeta_Next`.
2. Confirm `0` `Blog*` tables already exist on production (`SHOW TABLES LIKE 'Blog%';`).
3. Apply `prisma/migrations/20261202103000_add_blog_models/migration.sql` cleanly in a reviewed SQL session (`mysql` CLI with TLS option file or hPanel phpMyAdmin SQL import).
4. Apply `prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql` cleanly immediately afterward. *(Optional: only if maintaining `_prisma_migrations` parity, insert corresponding applied records for those 2 migrations without executing `20261101_add_cms_section_visibility`.)*
5. Verify via read-only SQL (or `importer.ts --dry-run`):
   - `14 / 14` `Blog*` tables present in `information_schema.TABLES`.
   - `BlogMedia_wpAttachmentId_key` has `NON_UNIQUE = 0`, `BlogMedia_storageKey_idx` has `NON_UNIQUE = 1`, `BlogMedia_storageKey_key` is absent.
   - Existing `44` table row counts (`AdminUser`, `Page`, `Program`, `MediaAsset`, etc.) remain unchanged.

---

## 9. Minimum Database Permissions Policy

Inspection of every query in `scripts/wordpress-migration/importer-destination.ts` and `importer-source.ts`:

- **Does the importer ever execute `DELETE`, `TRUNCATE`, `DROP`, or `ALTER`?** **No** (`0` delete or DDL calls in `importer-destination.ts`).
- **Does the importer ever read or write any of the existing `44` application tables (`AdminUser`, `MediaAsset`, `Page`, `SiteSetting`, etc.)?** **No** (`inspectDestinationSchemaReadOnly` reads `information_schema.TABLES` & `STATISTICS` only; `PrismaBlogImportDestination` sets `adminUserId: null`, `createdByAdminId: null`, `mediaAssetId: null`). *(Note: InnoDB FK constraints `BlogAuthor_adminUserId_fkey`, `BlogPostRevision_createdByAdminId_fkey`, `BlogMedia_mediaAssetId_fkey` are created once during schema DDL and remain `NULL` during import.)*

### Recommended Production Grant Architecture

| Account Role | Scope & Minimum Privileges Required | Notes |
| --- | --- | --- |
| **1. Schema DDL Admin (Temporary / Migration Window Only)** | `CREATE, ALTER, INDEX, REFERENCES` (or existing DB owner) during maintenance DDL window only | Used once to apply `20261202103000` + `20261203120000` SQL migrations cleanly (`REFERENCES` needed for `AdminUser`/`MediaAsset` FKs). |
| **2. Importer Writer Account (`DATABASE_URL` during `--apply`)** | `SELECT, INSERT, UPDATE` on **ONLY the `14` `Blog*` tables** (`BlogAuthor`, `BlogMedia`, `BlogPost`, `BlogTaxonomy`, `BlogTerm`, `BlogTermMeta`, `BlogTermTaxonomy`, `BlogPostTaxonomy`, `BlogPostMeta`, `BlogPostRevision`, `BlogComment`, `BlogCommentMeta`, `BlogSettings`, `BlogMigrationRun`) | **No** `DELETE`, `DROP`, `ALTER`, `CREATE`, `GRANT`, global privileges, or table privileges on the `44` existing app tables. |
| **3. Read-Only Preflight / Audit Account (WordPress & Next.js Verify)** | WordPress source (`WP_DATABASE_URL`): `SELECT` on `jnub_*` core tables + `INFORMATION_SCHEMA`. Next.js audit (`verify-media-storage`): `SELECT` on `14` `Blog*` tables + `information_schema`. | Recommended separate read-only account for `--dry-run`, inventory, and post-apply verification (`verify-media-storage`). |
| **4. Running Next.js Web Application** | Normal runtime privileges (existing app account already configured on Hostinger, which only executes `SELECT` queries on `Blog*` public routes) | Existing app runtime continues serving public CMS & new `/blog/*` routes (`SELECT`-only for blog frontend). |

*(Note: Verify in Hostinger hPanel -> MySQL Databases whether per-table `GRANT SELECT, INSERT, UPDATE ON db.Blog*` is supported by hPanel's UI/MySQL privileges or requires SSH MySQL admin SQL.)*

---

## 10. Production Media Storage & Permission Readiness

Planned production storage root: `/home/u232028417/media_storage`

| Check | Status | Classification | Evidence Source |
| --- | --- | :---: | --- |
| `resolveStorageRoot()` refuses ephemeral fallback when `NODE_ENV === "production"` (`MEDIA_STORAGE_ROOT` / `MEDIA_STORAGE_DIR` required to be an absolute path) | Verified | **PASS** | Source code (`src/server/media/provider.ts:128-149`, `src/lib/env.ts:34-45`) |
| Shared compatibility between importer & Next.js server (`BlogMediaCopier` uses `getStorageProvider()`, serving `/blog/wp-content/uploads/...` via `serveMediaObject`) | Verified | **PASS** | Source code (`importer-media.ts:607-615`, `src/server/media/blogMediaResolver.ts`, `provider.ts:856-873`) |
| Shared `storageKey` deduplication & non-destructive write checks | Verified | **PASS** | `importer-media.ts:660-745`, `docs/blog-media-storage-integrity-20261203.md` (`2,076` files = `152.71 MB`) |
| Does not overwrite existing `/uploads/` CMS assets (`blog-uploads/` namespace + `public/blog-uploads/` fallback blocked) | Verified | **PASS** | Source code (`blogMediaKey.ts:76`, `provider.ts:297-300`); `blog-media-route.test.ts` #17 |
| **Production `.env` / Hostinger Node.js runtime env vars** (`MEDIA_STORAGE_DRIVER=local`, `MEDIA_STORAGE_ROOT=/home/u232028417/media_storage`) | **UNVERIFIED ON HOST** (absent in local `.env`/`.env.local`) | **BLOCKER** | `.env` & `.env.local` inspection: neither sets `MEDIA_STORAGE_*`; must be verified/configured in Hostinger Node.js environment before cutover |
| **Hostinger filesystem ownership, `chmod` permissions, disk/inode quota (`+153 MB`), and non-symlink directory check on `/home/u232028417/media_storage`** | **UNVERIFIED ON HOST** | **BLOCKER** | Static audit only; cannot inspect production filesystem (`docs/blog-migration-runbook.md` commands verify space & symlinks over SSH) |
| Ensuring `public/blog-uploads/` does not exist in deployment bundle | Static check needed pre-deploy | **LOW** | `provider.ts:298-300` already bypasses `public/` for `blog-uploads/` cleanly |

---

## 11. Backup & Restoration Readiness

### Observed Local Rehearsal & Source Artifacts (`D:\Geeta Edu\staging\`)
- `db-rehearsal/nextjs_mysql_db_from_phpmyadmin.sql.gz` (`2,711,048` B) — pre-rehearsal Next.js DB snapshot
- `db-rehearsal/blog-preapply-empty-20261203.sql.gz` (`2,499,411` B) — post-DDL empty Blog tables rehearsal snapshot
- `db-rehearsal/blog-partial-before-shared-key-fix-20261203.sql.gz` (`8,303,149` B) & `blog-partial-after-shared-key-migration-20261203.sql.gz` (`8,303,154` B)
- `db-rehearsal/blog-before-media-copy-20261203.sql.gz` (`8,312,452` B)
- `wp-a-uploads/wp_a_uploads_20261202_083027Z.tar.gz` (`277,298,677` B) & `wp-b-uploads/wp_b_uploads_20261202_083027Z.tar.gz` (`20,034,219` B)

### 9-Point Audit Assessment
1. **Coverage of existing artifacts:** Local `.sql.gz` and `.tar.gz` artifacts cover an *earlier* snapshot of `u232028417_Geeta_Next` (`20261202`), rehearsal DB states, and WordPress uploads from `2026-12-02`.
2. **Production Next.js data currency (`BLOCKER`):** No verified **current** production backup (DB + `/home/u232028417/media_storage`) taken immediately before production DDL/apply exists yet.
3. **Off-host availability (`BLOCKER`):** Hostinger runbook backups (`/home/u232028417/backups/geeta-blog-migration/`) reside on the **same Hostinger account** and are **not independent off-host backups** until downloaded locally/to external object storage with `MANIFEST.sha256` verification.
4. **Tested restore proof (`BLOCKER`):** Rehearsal proved `nextjs_mysql_db_from_phpmyadmin.sql.gz` can seed Docker MariaDB, **but no end-to-end production full-DB + `media_storage` restore test or rollback drill has been executed**. A backup file's existence does not prove restoration works under production constraints.
5. **Encryption & access control:** Runbook backup files on Hostinger use `chmod 600` inside `chmod 700` dirs (`blog-migration-runbook.md:106,137,180,230`), without asymmetric/archive encryption at rest (`gpg`/`age`) if downloaded off-host; off-host copies must be encrypted at rest or stored on an encrypted volume.
6. **Disk & inode space headroom (`BLOCKER` / unverified on host):** Combined archives (~1.5–2.5 GB estimated in `blog-migration-runbook.md:11`) + new `blog-uploads/` (`152.71 MB`, `2,076` files) must be verified directly in **Hostinger hPanel -> Resource Usage / Disk Usage & Inodes** before creating backups or copying media.
7. **Rollback scope (app/media):** Application code (git commit/release), `14` `Blog*` tables (or pre-cutover `u232028417_Geeta_Next` dump), and `MEDIA_STORAGE_ROOT/blog-uploads/` (while preserving pre-existing `MEDIA_STORAGE_ROOT/uploads/`).
8. **Restoring WordPress `/blog/` routing on cutover failure:** Existing WordPress directory (`/home/u232028417/domains/geetauniversity.edu.in/public_html/blog`) and WordPress DB (`u232028417_geetablog`) remain untouched during migration; keeping the `/blog/` static/PHP directory archived/intact (or toggling reverse-proxy/hPanel route back) enables immediate routing rollback.
9. **Preserving new WordPress data received during/after cutover:** Freeze WordPress publishing & comments prior to final import, and if rollback temporarily sends visitors back to WordPress, re-run read-only WP inventory before any second cutover attempt to capture new comments/posts.

---

## 12. Rollback Plan (Production Cutover Safety)

1. **Stage A — Failure During/Before Schema DDL or `--apply` (Before Public Routing Cutover):**
   - Public traffic still hits legacy WordPress `/blog/` uninterrupted.
   - If only `Blog*` tables were written: restore the fresh pre-DDL/pre-apply `nextjs_mysql_db_<TS>.sql.gz` snapshot **or** drop/empty strictly the `14` `Blog*` tables in reverse FK order (`BlogCommentMeta` → `BlogComment` → `BlogPostRevision` → `BlogPostMeta` → `BlogPostTaxonomy` → `BlogPost` → `BlogTermTaxonomy` → `BlogTermMeta` → `BlogTerm` → `BlogTaxonomy` → `BlogMedia` → `BlogAuthor` → `BlogSettings` → `BlogMigrationRun`) — never altering the `44` core tables. Remove `MEDIA_STORAGE_ROOT/blog-uploads/` if resetting cleanly.
2. **Stage B — Failure Discovered Immediately After Public Routing Cutover:**
   - Revert reverse-proxy / Hostinger routing / `.htaccess` rule so `/blog/*` serves the intact WordPress installation under `/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/` again (or roll back Next.js deployment tag).
   - Keep `u232028417_Geeta_Next` core `44` tables untouched; capture any new Next.js admissions/contact leads normally, and audit any post-cutover `BlogComment`/`BlogPost` writes before retrying cutover.

---

## 13. Final WordPress Source-Freeze & Reconciliation Procedure (Do Not Execute Now)

Latest local imported snapshot baseline (`docs/blog-media-storage-integrity-20261203.md`, `docs/blog-importer-runbook.md`): `411` posts (`405` published + `6` draft), `439` media records (`2,076` physical files + `20` explained missing refs), `8` imported WP comments (`7` approved + `1` pending; earlier `9` noted in `blog-import-apply-safety-audit.md`), `42` categories (`37` non-empty published), `81` tags.

Before executing the production `--apply`:
1. **Freeze WordPress edits & comments:** Place a brief maintenance notice or disable new post publishing, edits, media uploads, and comment submissions on WordPress A (`wp-admin` / `comment_status` / freeze window).
2. **Record freeze timestamp:** Log exact UTC timestamp of source freeze.
3. **Re-run read-only WordPress DB & media inventory:** Execute `inventory.ts` (against `WP_DATABASE_URL`) and `media-inventory.ts` (against live Hostinger/archived `uploads/`).
4. **Compare against prior baseline (`reports/wordpress-source-inventory.json`):** Identify all added, edited, unpublished/trashed, or deleted posts, attachments, categories, tags, and comments since `2026-12-02`.
5. **Determine safe final strategy for deltas:** Because the importer is additive-only (`upsert`, zero `delete`), if any WP post was unpublished/re-categorized/deleted *after* an earlier run, handle taxonomy unlink or full clean re-import onto an empty `Blog*` state intentionally.
6. **Confirm media integrity:** Re-verify no new high-risk files, symlinks, or SHA-256 discrepancies appeared inside `uploads/` since the `2026-12-02` inventory; extract any newly uploaded files through a symlink-safe extractor.
7. **Take fresh off-host production backups** (Next.js DB + `media_storage` + frozen WP DB/uploads) and verify `MANIFEST.sha256`.
8. **Run final `--dry-run` against production target** (`DATABASE_URL` pointing to confirmed production DB with `14/14` deployed `Blog*` tables) and inspect the generated dry-run report.
9. **Obtain explicit owner approval** of exact dry-run counts and batch settings (`--batch-size 15`) before setting `BLOG_IMPORT_ALLOW_WRITE=YES` and running `--apply`.

---

## 14. Editorial & Visual QA Blockers Carried Forward from Phase 6F.3

| Item | Nature | Technical Migration Blocker? | Pre-Public-Launch Action |
| --- | --- | :---: | --- |
| **Interactive Chrome Browser QA (`375px`, `430px`, `768px`, `1024px`, `1440px`) `NOT TESTED`** (plus `globals.css` `768px–1024px` `BlogArticleHeader` vs `FloatingSocialBar` left-padding check) | Visual / Responsive Verification Gap | No (for DB/media import); **Yes (for public cutover)** | Must run live Chrome inspection at all `5` viewports (`chrome://inspect/#remote-debugging` active) before public launch (`HIGH`). |
| WP Post `#682` (`/blog/what-does-llm-degree-stand-for`) — unverified `<iframe>` embed stripped | Editorial Content Limitation | No | Verified `0` `<iframe>` tags remain (`PASS`); editorial team to replace/remove video reference before/after launch. |
| WP Post `#2324` (`/blog/civil-engineering-specializations-after-btech`) — `4` `[VERIFY]` markers | Editorial Content Limitation | No | Preserved verbatim (`PASS`); editorial sign-off required before public campaign promotion. |
| WP Post `#2346` (`/blog/construction-technology-and-management-career-options`) — `1` `[VERIFY]` marker | Editorial Content Limitation | No | Preserved verbatim (`PASS`); editorial sign-off required before public campaign promotion. |
| Attachment `#2386` (`Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp`) `MISSING_SOURCE` | Missing Source Media | No | Recorded `MISSING_SOURCE` (`404`); associated Quantum Computing post loads `200` with `0` broken images (`PASS`). |

---

## 15. Offline Automated Validation & Test Results (Executed in Phase 6G.1)

All `9` safe offline commands exited `0` (verified in this audit session with zero DB mutations):

| # | Command | Result | Verified Output Summary |
| --- | --- | :---: | --- |
| 1 | `npx prisma validate` | **PASS** | Schema at `prisma\schema.prisma` valid (`EXIT=0`). |
| 2 | `npx tsc --noEmit` | **PASS** | Zero TypeScript errors (`EXIT=0`). |
| 3 | `npx tsx scripts/wordpress-migration/blog-rendering.test.ts` | **PASS** | `11/11` passed (sanitization, ToC, FAQs, visibility, SEO, entity decoding). |
| 4 | `npx tsx scripts/wordpress-migration/blog-media-route.test.ts` | **PASS** | `18/18` passed (MIME, `-scaled`, shared keys, symlinks, `ETag`/`Range`/`Last-Modified`, DB `500` opacity). |
| 5 | `npx tsx scripts/wordpress-migration/importer.test.ts` | **PASS** | `28/28` passed (double gates, read-only SQL, transforms, collisions, shared `storageKey` & schema check). |
| 6 | `npx tsx scripts/wordpress-migration/verify-media-storage.test.ts` | **PASS** | `4/4` passed. |
| 7 | `npx tsx scripts/wordpress-migration/inventory.test.ts` | **PASS** | All Phase 4 offline inventory & media scanner tests passed. |
| 8 | `npx tsx scripts/testStorageAndManifest.ts` | **PASS** | `19/19` passed. |
| 9 | `npx tsx scripts/testHtmlSanitization.ts` | **PASS** | `11/11` passed. |

---

## 16. Prioritized Production Blockers & Risk Register

| ID | Finding | Severity | Verification Basis | When It Must Be Resolved |
| --- | --- | :---: | --- | --- |
| **BLK-01** | `importer-media.ts` (`resolveSingleVariantFile`, `copySingleFile`) lacks `lstatSync` symlink/reparse rejection and canonical `realpathSync` containment checks | **BLOCKER** | Verified from source code (`importer-media.ts:135-241,632-645`) | **Phase 6G.2 (Before production writes)** |
| **BLK-02** | Production DB identity (`82.25.121.78` vs `srv1996.hstgr.io`), TLS requirements (IP literal SNI/CA cert), and `MEDIA_STORAGE_ROOT=/home/u232028417/media_storage` runtime env/permissions/disk headroom unverified on Hostinger | **BLOCKER** | Verified from `.env`/`.env.local` & `importer-config.ts`; Hostinger host uninspected | **Before production DDL / `--apply`** |
| **BLK-03** | No fresh, verified **off-host** production backup (Next.js DB + `media_storage` + frozen WP) with a tested non-prod restore drill | **BLOCKER** | Verified from `D:\Geeta Edu\staging\` & `blog-migration-runbook.md` | **Before production DDL / `--apply`** |
| **BLK-04** | Interactive Prisma `$transaction` blocks inherit default `5000ms` timeout with `batchSize=50` (`100` sequential queries per batch) and unbatched `linkTermTaxonomyParents`/`linkCommentParents`, risking `P2028` failures over remote Hostinger latency | **BLOCKER** *(for remote `--apply`)* | Verified from source code (`importer-destination.ts:471-1118`) | **Phase 6G.2 (Before remote `--apply`)** |
| **HIGH-01** | Interactive Chrome responsive QA (`375px–1440px`) `NOT TESTED` (`DevToolsActivePort` missing) + tablet left-gutter `BlogArticleHeader` check needed | **HIGH** | Verified from Phase 6F.3 report & `globals.css:239-248` | **Before public cutover** |
| **HIGH-02** | `importer.ts` auto-loads `.env` (`82.25.121.78`) via `import "dotenv/config"` without an explicit target-host confirmation flag (`--confirm-target-host`), and `validateApplyAuthorization()` relies on raw string equality before `loadWordPressDbConfigFromEnv()` | **HIGH** | Verified from source code (`importer.ts:1`, `importer-config.ts:195-201`) | **Phase 6G.2 (Before remote `--apply`)** |
| **HIGH-03** | No repo-tracked safe archive extractor / member preflight checking `.tar.gz` archives for `../`, symlinks, hardlinks, drive letters, or duplicates prior to re-extraction | **HIGH** | Verified across `scripts/` & `docs/` | **Phase 6G.2 / Before fresh WP archive extract** |
| **HIGH-04** | Production migration drift (`18` out-of-band tables + orphan `20261101_add_cms_section_visibility`) requires explicit manual SQL deployment (never `prisma migrate deploy`) and minimal least-privilege DB writer user provisioning | **HIGH** | Verified from `migration.sql` & `docs/blog-schema-readiness-audit.md` | **Pre-DDL maintenance window** |
| **MED-01** | `--resume-run` resets `BlogMigrationRun` counts (`0`) and `errors` (`[]`) (`importer-core.ts:264-271`) instead of accumulating prior session totals | **MEDIUM** | Verified from source code (`importer-core.ts:264-271`, `importer-destination.ts:375-463`) | **Phase 6G.2 (Recommended)** |
| **MED-02** | `BlogMediaCopier.copyPlans()` copies files *before* `startRun()`, and `upsertTermTaxonomiesBatch()` silently skips absent parent IDs without incrementing `skipped` (`line 690`) | **MEDIUM** | Verified from source code (`importer-core.ts:221-289`, `importer-destination.ts:690`) | **Phase 6G.2 (Recommended)** |
| **LOW-01** | Editorial review pending for `#682` (stripped iframe), `#2324` (`[VERIFY]` x4), `#2346` (`[VERIFY]` x1), plus confirming `public/blog-uploads/` does not exist in deployment output | **LOW** | Verified from Phase 6F.3 QA & `provider.ts:298` | **Before / alongside public launch** |

---

## 17. Exact Fixes Required in Next Implementation Phase (Phase 6G.2)

Do **not** run production SQL or `--apply` until Phase 6G.2 implements and tests the following code changes (with accompanying unit tests in `importer.test.ts`):

1. **Harden `importer-media.ts` source-file resolution & copy (`BLK-01`):**
   - Implement a `resolveContainedSourceFile(baseDir, relativePath)` helper mirroring `LocalStorageProvider.inspectContainedFile`: verify `baseDir` with `lstatSync` + `realpathSync`, walk every intermediate path segment + target file with `lstatSync` rejecting any `isSymbolicLink()` (and non-directory parent / non-regular leaf file), verify `realpathSync(target)` stays inside `realpathSync(baseDir)`, and open with `O_RDONLY | (O_NOFOLLOW ?? 0)` inside `BlogMediaCopier.copySingleFile()` (re-checking `lstatSync` on `sourceDiskPath` right before reading bytes).
   - Add offline symlink/junction rejection tests against temp `uploadsA` / `uploadsB` directories in `importer.test.ts`.
2. **Harden Prisma batch transactions & resume reliability (`BLK-04`, `MED-01`, `MED-02`):**
   - Add configurable interactive transaction options (`timeout: 30000`, `maxWait: 10000`) to every `db.$transaction(...)` call in `importer-destination.ts` (and consider `--batch-size` default `20` or documented remote `10–20` enforcement for non-loopback `DATABASE_URL`).
   - Batch `linkTermTaxonomyParents` and `linkCommentParents` via `runBatchedPhase` instead of unbounded single transactions.
   - Preserve prior `counts` and `errors` from `existing` `BlogMigrationRun` inside `startRun()` on `--resume-run`, and increment `skipped++` at `importer-destination.ts:690`.
   - Move `BlogMediaCopier.copyPlans()` to run *after* `startRun()` / pre-DB run creation so failed pre-DB runs never leave untracked files without a run record.
3. **Target host confirmation & duplicate-DB fail-fast (`HIGH-02`):**
   - Add an explicit destination target guard (e.g., `--confirm-target <host>/<database>`) for non-loopback `--apply` execution so `.env` remote `82.25.121.78` cannot be mutated accidentally during rehearsal.
   - Move parsed `(host, port, database)` isolation check into `validateApplyAuthorization()`.
4. **Safe archive member inspection / extraction verifier (`HIGH-03`):**
   - Add a read-only tar/archive inspector helper (or verification step) that scans archive entry headers prior to extraction and blocks `../`, leading `/`, Windows drive letters, symlinks, hardlinks, and duplicate overwrite paths.
5. **Pre-cutover Hostinger & Browser Checklist (Operator + Browser QA):**
   - Complete manual Hostinger hPanel verification (`BLK-02`), take fresh off-host backups + restore drill (`BLK-03`), create least-privilege production DB writer & read-only accounts (`HIGH-04`), run source freeze reconciliation (Section 13), and execute live Chrome responsive QA (`375px`–`1440px`, `HIGH-01`).
