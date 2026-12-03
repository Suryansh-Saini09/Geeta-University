# Phase 6C.1 — BlogMedia `storageKey` Uniqueness Failure Investigation

**Investigation Date:** 2026-12-03  
**Rehearsal Run Audited:** `cmx6kj8t40000ursk8eh0ibd9` (`status: "PARTIAL"`, `recordsExamined: 12,371`, `recordsImported: 12,369`, `recordsUpdated: 0`, `recordsSkipped: 0`, `recordsFailed: 2`)  
**Apply Report Inspected:** [blog-import-local-apply-20261203.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-import-local-apply-20261203.json) (`generatedAt: 2026-12-02T20:20:45.501Z`, `BlogMedia` imported `437 / 439`)  
**Scope & Read-Only Compliance:** No `--apply` or `--resume-run` executed; no database rows modified; no schema, migration, importer code, `.env`, or media files altered. WordPress reconstruction queried `WP_DATABASE_URL` strictly via `SET SESSION TRANSACTION READ ONLY` and `assertReadOnlySql()`.  
**Environment Boundary Note:** `.env`'s `DATABASE_URL` points to remote `82.25.121.78:3306` (skipped after TLS self-signed error), while the Docker rehearsal container (`geeta-blog-rehearsal-20261203`, `127.0.0.1:3307->3306/tcp`) uses session-only `$env:REHEARSAL_DB_ROOT_PASSWORD` outside agent env. Destination DDL and index collation were verified from [migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql#L38-L74) and the pre-captured rehearsal row counts/status in `reports/blog-import-local-apply-20261203.json`; inferred first-inserted row identity (`2376`, `3107`) follows deterministically from `ORDER BY ID ASC` (`importer-source.ts:210`) and the remaining `437` `BlogMedia` rows.

---

## 1. Failed Records Extracted from `reports/blog-import-local-apply-20261203.json`

Both failures occurred in phase `"media"` inside `tx.blogMedia.upsert()` at [`importer-destination.ts:527:42`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts#L527) with Prisma/MariaDB error:
`Unique constraint failed on the constraint: BlogMedia_storageKey_key`

| # | `wpAttachmentId` | Parent `wpPostId` | Active `_thumbnail_id` Owner? | `_wp_attached_file` / `originalRelativePath` | Assigned `storageKey` | Phase / Location |
| ---: | ---: | ---: | :---: | :--- | :--- | :--- |
| 1 | **`2460`** | `2375` | **Yes** (`post #2375`, `publish`) | `2026/06/jobs-for-journalism-and-mass-communication.webp` | `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` | `media` / `importer-destination.ts:527` |
| 2 | **`3125`** | `3101` | **Yes** (`post #3101`, `publish`) | `2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` | `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` | `media` / `importer-destination.ts:527` |

**Secondary Downstream Impact Identified:** Because `2460` and `3125` failed during `"media"` batch execution (while remaining `49` rows in each batch succeeded on single-record retry), `mediaIdMap` in [`importer-core.ts`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts#L326-L341) never received entries for `2460` or `3125`. Consequently, during `"posts"` (`importer-destination.ts:771`), published posts **`#2375`** (`jobs-for-journalism-and-mass-communication`) and **`#3101`** (`top-hotel-management-colleges-in-delhi-haryana`) were written with **`featuredMediaId = NULL`** even though both images exist on Disk A.

---

## 2. `BlogMedia.storageKey` Generation Algorithm

From [`importer-media.ts:111–177, 361–367, 444–629`](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts#L149-L177):

1. Resolves relative path preference order: `_wp_attached_file` → `_wp_attachment_metadata.file` → URL path after `/wp-content/uploads/` in `guid`.
2. Normalizes slashes (`\` → `/`, trims leading/repeated `/`) into `originalRelativePath`.
3. Validates safety via `assertSafeMediaRelativePath()` (blocks `..`, `://`, `\0`, drive letters, `terbyf3s2dvl.php`, `.htaccess`, `.user.ini`, `wp-config.php`, script extensions).
4. Computes `storageKey = buildSafeBlogStorageKey(originalRelativePath)`:
   - Prefix `"blog-uploads/" + originalRelativePath`, validated by `sanitizeStorageKey()` (`[a-zA-Z0-9_\-./]+` in [`provider.ts:59–76`](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts#L59-L76)).
   - Only if `sanitizeStorageKey()` rejects illegal characters does it sanitize per-segment characters and append an 8-char SHA-256 suffix of `originalRelativePath`. **None** of the `439` attachments triggered fallback character sanitization.
   - Notably, **`wpAttachmentId` is never incorporated into `storageKey`**, so two WordPress attachments sharing `_wp_attached_file` map to the **exact same `storageKey` string**.

---

## 3. Full `439`-Record Planned Media Reconstruction & Collision Scan

Reconstructing all `439` attachments read-only via `fetchWordPressSourceDataset()` + `resolveBlogMediaPlans()` across `uploadsA` (`D:\Geeta Edu\staging\wp-a-uploads\uploads`) and allowlisted `uploadsB` (`D:\Geeta Edu\staging\wp-b-uploads\uploads`):

- Total planned `BlogMedia` records: **`439`** (`nullStorageKeys: 0`)
- Distinct exact `storageKey` values: **`437`**
- Distinct lowercase `storageKey.toLowerCase()` values: **`437`**
- Distinct exact `originalRelativePath` values: **`437`**
- Distinct lowercase `_wp_attached_file` values: **`437`**
- **Total collision groups across the entire dataset: Exact `2` (`0` other exact, case-only, or normalization collisions)**

---

## 4. Duplicate Collision Groups & Full Metadata Comparison

### Collision Group 1: `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp`

| Attribute | Record A (`2376` — Superseded) | Record B (`2460` — Active Featured Image, Failed) |
| :--- | :--- | :--- |
| **`wpAttachmentId`** | `2376` | **`2460`** |
| **`wpParentPostId`** | `2375` | `2375` |
| **Post Slug (`_wp_attached_file` owner)** | `jobs-for-journalism-and-mass-communication-2` (`_wp_old_slug`: `jobs-for-journalism-and-mass-communication`) | `jobs-for-journalism-and-mass-communication-3` |
| **Upload Timestamp (`post_date_gmt`)** | `2026-06-12 09:19:43` | `2026-06-22 10:34:55` |
| **Used by Post `_thumbnail_id`?** | No | **Yes — Post `#2375` (`publish`)** |
| **Used in `post_content` HTML?** | No | No |
| **Raw `_wp_attached_file` / `originalRelativePath`** | `2026/06/jobs-for-journalism-and-mass-communication.webp` | `2026/06/jobs-for-journalism-and-mass-communication.webp` *(100% identical)* |
| **Computed `storageKey`** | `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` | `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` *(100% identical)* |
| **DB `_wp_attachment_metadata` Dimensions / Filesize** | `1500 × 757` · DB `filesize: 95,960` B · `4` sizes (`300x151`, `1024x517`, `150x150`, `768x388`) | `1774 × 887` · DB `filesize: 94,502` B · `6` sizes (`300x150`, `1024x512`, `150x150`, `768x384`, `1536x768`, `1568x784`) |
| **Resolved Disk Origin / Size / SHA-256** | `installation_a` · **`94,502` B** · `8f16e4b813c072029510bca15786567f37d699e4113bf9e63e3eb555498ca1f6` | `installation_a` · **`94,502` B** · `8f16e4b813c072029510bca15786567f37d699e4113bf9e63e3eb555498ca1f6` |

### Collision Group 2: `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp`

| Attribute | Record A (`3107` — Earlier Duplicate) | Record B (`3125` — Active Featured Image, Failed) |
| :--- | :--- | :--- |
| **`wpAttachmentId`** | `3107` | **`3125`** |
| **`wpParentPostId`** | `3101` | `3101` |
| **Post Slug** | `top-hotel-management-colleges-in-delhi-ncr-haryana` | `top-hotel-management-colleges-in-delhi-ncr-haryana-2` |
| **Upload Timestamp (`post_date_gmt`)** | `2026-09-11 05:50:25` | `2026-09-29 11:12:27` |
| **Used by Post `_thumbnail_id`?** | No | **Yes — Post `#3101` (`publish`)** |
| **Used in `post_content` HTML?** | No | No |
| **Raw `_wp_attached_file` / `originalRelativePath`** | `2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` | `2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` *(100% identical)* |
| **Computed `storageKey`** | `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` | `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` *(100% identical)* |
| **DB `_wp_attachment_metadata` Dimensions / Filesize** | `1200 × 628` · DB `filesize: 74,530` B · `4` sizes (`300x157`, `1024x536`, `150x150`, `768x402`) | `1200 × 628` · DB `filesize: 74,530` B · `4` sizes (`300x157`, `1024x536`, `150x150`, `768x402`) |
| **Resolved Disk Origin / Size / SHA-256** | `installation_a` · **`74,530` B** · `087eafcaafd6e6fbef5d167b00b21a2efae4529133006badeff897ff99f09a7e` | `installation_a` · **`74,530` B** · `087eafcaafd6e6fbef5d167b00b21a2efae4529133006badeff897ff99f09a7e` |

---

## 5. Comparison Against Imported Local `BlogMedia` Rows

- `importer-source.ts:210` fetches `WHERE post_type = 'attachment' ORDER BY ID ASC`.
- During Phase 6B, `437` out of `439` `BlogMedia` rows succeeded (`recordsFailed: 2` strictly on `2460` and `3125`).
- Because IDs execute in ascending numeric order, **`2376`** inserted first and occupied `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp`, and **`3107`** inserted first and occupied `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp`.
- *(Verification command if operator wishes to inspect those 2 winning rows directly inside Docker rehearsal container: `SELECT wpAttachmentId, storageKey, width, height, sizeBytes FROM BlogMedia WHERE wpAttachmentId IN (2376, 2460, 3107, 3125);` and `SELECT wpPostId, slug, featuredMediaId FROM BlogPost WHERE wpPostId IN (2375, 3101);`)*

---

## 6. MariaDB Index & Collation Inspection (`BlogMedia_storageKey_key`)

Verified from [`prisma/migrations/20261202103000_add_blog_models/migration.sql:38–74`](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql#L38-L74) (deployed untouched in Phase 5D):
- Column definition: `` `storageKey` VARCHAR(512) NULL ``
- Table charset/collation: `DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci` (case-insensitive)
- Constraint: `` UNIQUE INDEX `BlogMedia_storageKey_key`(`storageKey`) ``
- **Did collation cause the failure?** **No.** Although `utf8mb4_unicode_ci` would also reject case-only collisions, both pairs have **exact byte-for-byte identical strings (`exactKeyDistinctCount: 1`)**, so even a binary (`utf8mb4_bin`) unique constraint would reject them identically.

---

## 7. Root Cause Classification

- **Same physical file on Disk A referenced by two separate WordPress attachment DB rows (`wp_posts` `post_type = 'attachment'`)** — specifically:
  - In Group 1, `2376` was uploaded on `2026-06-12` (`1500x757`, `95,960` B), and on `2026-06-22` `2460` replaced the file at the exact same `_wp_attached_file` path (`1774x887`, `94,502` B) without deleting the older attachment row `2376`. Post `#2375` uses `#2460` as `_thumbnail_id`.
  - In Group 2, `3107` (`2026-09-11`) and `3125` (`2026-09-29`) point to the exact same `74,530`-byte WebP file with identical metadata; post `#3101` uses `#3125` as `_thumbnail_id`.
- **Schema/importer design mismatch:** [`schema.prisma:897`](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma#L897) declared `storageKey String? @unique`, assuming a 1:1 relationship between WordPress `wpAttachmentId` rows and storage object keys, whereas WordPress allows N:1 attachment rows pointing to one `_wp_attached_file` path.

---

## 8. Assessment of Safe Correction Options (Without Implementing Yet)

| Option | Design Summary | Legacy URL & `_thumbnail_id` Impact | Schema / Migration Change? | Partial Rehearsal Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Option A (Recommended Best Practice): Remove `@unique` on `BlogMedia.storageKey`** | Change `BlogMedia.storageKey` from `@unique` to a non-unique `@@index([storageKey])` in `schema.prisma` + additive index swap migration (`DROP INDEX BlogMedia_storageKey_key`, `ADD INDEX BlogMedia_storageKey_idx`). Both rows keep their canonical `storageKey` (`blog-uploads/...`) and `publicPath`. | **100% lossless:** Both pairs share the single physical file cleanly, `BlogMediaCopier` copies once and marks **all** rows `COPIED`/`VERIFIED` (second sees matching SHA-256 → `VERIFIED`), zero duplicate bytes stored, and `#2375`/`#3101` link cleanly on `--apply` / `--resume-run`. | **Yes** (1 safe non-destructive index DDL change, zero data loss). | `--resume-run cmx6kj8t40000ursk8eh0ibd9` or re-run `--apply` immediately imports `2460`/`3125` AND populates `featuredMediaId` on `#2375`/`#3101`. *(Wait: check `importer-destination.ts` `preFlight` `EXPECTED_UNIQUE_COLUMNS` if dropping unique constraint!)* |
| **Option B: Deterministic `storageKey` Disambiguation in `importer-media.ts` (Canonical Winner + Suffixed Duplicate OR First-Seen Suffixed)** | Keep `@unique` untouched; detect duplicate normalized `storageKey`s in `resolveBlogMediaPlans()`: keep canonical `blog-uploads/<rel>` on **referenced winner** (`2460`, `3125` — preferring `_thumbnail_id`-referenced / highest ID), and assign `blog-uploads/<dir>/<name>-wp-<id>.<ext>` (or `storageKey = null`) to unreferenced older duplicates (`2376`, `3107`). Keep `publicPath` canonical `/blog/wp-content/uploads/...` on all rows. | Canonical URL `/blog/wp-content/uploads/...` preserved on all rows; `#2375` (`2460`) and `#3101` (`3125`) get canonical `storageKey` + `featuredMediaId`. Minor catch: on an **already-partially-populated DB** where `2376` already holds the canonical `storageKey`, `2376` must be updated *first* (which already happens because `ORDER BY wpAttachmentId ASC`) to release the canonical key before `2460` inserts—WAIT: within one `db.$transaction` batch (`batchSize = 50`), updating `2376` frees it immediately before `2460` (`84` IDs later, or batch 2) runs! If assigned suffixed key (`-wp-2376`), `--copy-media` stores 2 small extra files (`~169 KB` total). | **No schema/DDL change.** | Re-running `--apply` updates `2376` & `3107` to suffixed/null keys first, then inserts `2460` & `3125` cleanly and repairs `featuredMediaId` on `#2375` & `#3101`. |
| **Option C: Set `storageKey = null` for Superseded Duplicates (`2376`, `3107`)** | Keep canonical `storageKey` on active winners (`2460`, `3125`), set `storageKey = null` on unreferenced duplicates (`2376`, `3107`) since `NULL` is allowed multiple times in MariaDB `UNIQUE INDEX`. Keep `publicPath` intact. | Zero duplicate bytes copied in storage! However, `BlogMediaCopier` currently treats `!plan.storageKey` as `MISSING_SOURCE` (`importer-media.ts:791`) instead of `VERIFIED`/`COPIED`, creating misleading `MISSING_SOURCE` warnings for `2376` and `3107`. | **No schema/DDL change.** | Clean in MariaDB, slightly noisy copy status on the 2 superseded rows unless `BlogMediaCopier` skips null-key duplicates intentionally. |

### Recommended Correction
- **For cleanest data architecture:** **Option A** (`@@index([storageKey])` replacing `@unique` on `BlogMedia.storageKey`, plus removing `BlogMedia.storageKey` from any `@unique` assumptions — note `EXPECTED_UNIQUE_COLUMNS` in `importer-destination.ts:144` checks `BlogMedia.wpAttachmentId`, NOT `storageKey`, so `importer-destination.ts` requires **zero** change!).
- **If keeping existing frozen `migration.sql` untouched (`0` DDL edits):** **Option B (Canonical Winner + Suffixed Duplicate `storageKey`)** where `_thumbnail_id`-referenced / highest-ID attachment (`2460`, `3125`) keeps the exact canonical `blog-uploads/...` key, while unreferenced older duplicates (`2376`, `3107`) receive deterministic `-wp-<id>` suffixed `storageKey`s alongside unchanged canonical `publicPath`.

---

## 9. Investigation Integrity Confirmation

- **`reports/blog-import-local-apply-20261203.json`:** Unchanged (`11,234` bytes / `360` lines; `LastWriteTimeUtc: 2026-12-02 20:20:45`).
- **Local DB & WordPress Source:** Zero mutations performed (`PARTIAL` run `cmx6kj8t40000ursk8eh0ibd9` and its `437` `BlogMedia` rows / checkpoints remain untouched).
- **Repository Files:** Zero source, schema, migration, or `.env` modifications (`git status --short` unchanged except this new report file).

---

## 10. Phase 6C.2 Resolution Implemented — Option A (Shared `storageKey` Support)

**Status:** **RESOLVED (Code & Migration Prepared — Ready for Controlled Database Execution After Review)**

### 10.1 Prisma Schema & Migration Changes
1. **`prisma/schema.prisma` (`model BlogMedia`):**
   - Changed `storageKey String? @unique @db.VarChar(512)` → `storageKey String? @db.VarChar(512)`.
   - Added non-unique index `@@index([storageKey], map: "BlogMedia_storageKey_idx")`.
   - Kept `wpAttachmentId Int? @unique`, all other indexes/relations (`featuredInPosts`, `settingsAsHero`, `mediaAsset`), and all unrelated models untouched.
2. **New Additive Index Migration:** [prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql)
   ```sql
   -- DropIndex
   DROP INDEX `BlogMedia_storageKey_key` ON `BlogMedia`;

   -- CreateIndex
   CREATE INDEX `BlogMedia_storageKey_idx` ON `BlogMedia`(`storageKey`);
   ```
   - Preserves all `437` existing `BlogMedia` rows; original `20261202103000_add_blog_models/migration.sql` was **not** modified.

### 10.2 Repository Audit & Media-Copy Deduplication
- **Repository Audit:** Confirmed zero `prisma.blogMedia.findUnique`/`upsert` calls use `storageKey` (`importer-destination.ts:523–574` keys strictly on `wpAttachmentId`; `EXPECTED_UNIQUE_COLUMNS` checks `BlogMedia.wpAttachmentId`; `/api/media/[...key]` serves directly from physical storage / `MediaAsset`).
- **Media-Copy Deduplication ([importer-media.ts:671–856](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts#L671-L856)):** Added `seenInBatch` tracking inside `BlogMediaCopier.copyPlans()` alongside `provider.exists()` / `provider.verifyIntegrity()` so duplicate primary and derivative keys with identical SHA-256 copy once (`COPIED`) and verify cleanly (`VERIFIED`) without duplicate writes or overwrites, while conflicting SHA-256 content fails closed (`FAILED`).

### 10.3 Offline Validations Executed (All Passed)
- `npx prisma validate` — **PASS**
- `npx prisma generate` — **PASS** (`v6.19.3`)
- `npx tsc --noEmit` — **PASS** (exit code `0`)
- `npx tsx scripts/wordpress-migration/importer.test.ts` — **PASS (`28/28`)**, including regression tests `#26`–`#28` for shared pairs `2376`/`2460` and `3107`/`3125`, `featuredMediaId` linking on posts `#2375` and `#3101`, single physical file deduplication, conflicting derivative/primary SHA-256 refusal, and migration/schema assertions.
- `npx tsx scripts/wordpress-migration/inventory.test.ts` — **PASS**

### 10.4 Remaining Pre-Execution Risks & Next Actions
1. **Manual Migration Deployment Required First:** Before re-running `--apply` / `--resume-run` on local Docker MariaDB (`u232028417_Geeta_Next`), apply only `20261203120000_blog_media_shared_storage_key/migration.sql` cleanly (no `prisma migrate dev` / `prisma migrate deploy`).
2. **Note on `--resume-run` vs Full `--apply` for `featuredMediaId` Repair:** On the interrupted partial run `cmx6kj8t40000ursk8eh0ibd9`, `"posts"` already completed earlier (`featuredMediaId = NULL` on `#2375` and `#3101`), so a full idempotent `--apply` (not just `--resume-run`, unless `"posts"` is re-run) is recommended after dropping `BlogMedia_storageKey_key` so `2460`/`3125` insert AND `#2375`/`#3101` update `featuredMediaId`.
3. **Production-Only Pre-Requisites (Unchanged from Phase 6A):** Enforce symlink `lstatSync` hardening in `importer-media.ts` / `provider.ts` and tune transaction timeout/batch size before any remote production import.

