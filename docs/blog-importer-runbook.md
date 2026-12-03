# WordPress-to-Next.js Blog Importer Operator Runbook

This runbook governs Phase 5C (live-source dry-run), additive Blog SQL deployment, and future controlled cutover execution.

> **Important Schema Drift Warning:** The Next.js database (`u232028417_Geeta_Next`) currently exhibits historical non-Blog schema drift (including unapplied `20261101_add_cms_section_visibility` and out-of-band tables missing from `20260929000000_mysql_init`). **Do NOT run `prisma migrate deploy` or `prisma migrate dev` blindly.**

---

## Step 1 — Preconditions Before Running Against Live Databases

1. Confirm offline security/regression tests and typecheck pass cleanly:
   ```powershell
   npx tsx scripts/wordpress-migration/importer.test.ts
   npx tsx scripts/wordpress-migration/inspect-upload-archive.test.ts
   npx tsx scripts/wordpress-migration/inventory.test.ts
   npx tsc --noEmit
   ```
2. Inspect any WordPress uploads archive (`.tar` / `.tar.gz`) **before** extraction using the read-only archive inspector:
   ```powershell
   npx tsx scripts/wordpress-migration/inspect-upload-archive.ts "<path-to-uploads-archive.tar.gz>"
   ```
   Proceed only if `verdict` is `"SAFE"` (`rejectedEntryCount === 0`). Do not extract an `UNSAFE` archive onto staging or production hosts.
3. Verify local staging uploads directories exist on the execution workstation:
   - Installation A (`--uploads-a`): `D:\Geeta Edu\staging\wp-a-uploads\uploads`
   - Installation B (`--uploads-b`): `D:\Geeta Edu\staging\wp-b-uploads\uploads` (used **only** for the 8 allowlisted recovery files)
   Source reads validate every path segment (`lstatSync`), canonical root containment (`realpathSync`), non-symlink descriptor reads (`O_RDONLY | O_NOFOLLOW` where OS-supported, plus `fstatSync` size/inode verification), and SHA-256 verification before copying to destination storage. See [blog-production-preflight-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-preflight-runbook.md) for the Windows vs. Linux execution comparison (`BLK-01`).
4. Ensure `WP_DATABASE_URL` (read-only WordPress source) and `DATABASE_URL` (Next.js MySQL target) point to **distinct `(host, port, database)` endpoints**. The importer parses both URLs before opening any connection and refuses loopback rehearsal writes unless `database === "u232028417_Geeta_Next"`. Confirm `BLOG_IMPORT_ALLOW_WRITE` is **unset** during dry-run.
5. Before any remote production operation, complete the full manual Hostinger verification, backup/restore, SQL permission, source-freeze, and responsive browser QA gates in [blog-production-preflight-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-preflight-runbook.md).

---

## Step 2 — Phase 5C Live-Source Dry-Run (Read-Only)

Run the importer in its default read-only `--dry-run` mode:

```powershell
npx tsx scripts/wordpress-migration/importer.ts `
  --dry-run `
  --source wordpress-blog-a `
  --uploads-a "D:\Geeta Edu\staging\wp-a-uploads\uploads" `
  --uploads-b "D:\Geeta Edu\staging\wp-b-uploads\uploads" `
  --report "reports/blog-import-dry-run.json"
```

### Dry-Run Verification Checklist

Inspect [`reports/blog-import-dry-run.json`](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-import-dry-run.json) and verify:

- `expectedCounts.blogPosts === 411` (`405` published + `6` draft; excluding `#3225` `auto-draft`, `4` pages, `25` CPTs)
- `mediaResolution.totalAttachments === 439` (`428` Disk A + `8` allowlisted Disk B + `3` missing: `2386`, `2387`, `2388`; `securityBlocked === 0`)
- `dataQualityAndFallbacks.zeroDatePostIds` matches the 4 zero-date drafts (`2062`, `2611`, `2661`, `2688`)
- `dataQualityAndFallbacks.fallbackPostsGenerated` matches the 4 empty-slug drafts (`2062`, `2661`, `2812`, `2970`)
- `dataQualityAndFallbacks.faqPostsCount === 196` and `rejectedPhpObjectCount === 0`
- `expectedCounts.blogComments === 8` (`7` approved + `1` pending; excluding `1,435` trashed + pingbacks + trackbacks)
- `destinationSchema.destinationBlogTablesDeployed === false` (expected until Step 3 DDL is applied)

---

## Step 3 — Controlled Additive Blog SQL Deployment (When Approved)

When ready to create the 14 `Blog*` tables on verified target `u232028417_Geeta_Next`:

1. Take a verified fresh off-host backup/snapshot of `u232028417_Geeta_Next` first (per [blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md) using authenticated TLS).
2. Review **both** additive SQL files line by line (additive `CREATE TABLE` + `ADD CONSTRAINT` + non-unique `BlogMedia_storageKey_idx` index update only):
   - [`prisma/migrations/20261202103000_add_blog_models/migration.sql`](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql)
   - [`prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql`](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql)
3. Apply **only** those two migration SQL files through a controlled TLS-verified MySQL/MariaDB client session (never `prisma migrate deploy`), execute the DDL, index, and 44-table baseline verification queries from [blog-production-preflight-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-preflight-runbook.md), then verify `destinationBlogTablesDeployed === true` by re-running the Step 2 `--dry-run` command against the deployed target.

---

## Step 4 — Controlled Apply Execution (After Step 3 + Explicit Approval)

> **Approval & Target Gate:** All production/remote `--apply` and `--resume-run` commands below use **placeholder host/database targets** (`db-host.example.com:3306/u232028417_Geeta_Next`). They require manual target verification and explicit owner approval before execution.

Ensure persistent media storage (`MEDIA_STORAGE_ROOT` / `MEDIA_STORAGE_DRIVER`) is configured and backed up, then execute apply mode with explicit confirmation gates:

- `--confirm-target <host>:<port>/<database>` is **mandatory** for every non-loopback `--apply` run and must match the parsed `DATABASE_URL` endpoint (`127.0.0.1` / `localhost` loopback rehearsal writes additionally require `database === "u232028417_Geeta_Next"`).
- `--batch-size` defaults to `20`, is capped at `<= 20` for non-loopback `--apply` targets (`--batch-size 15` recommended on remote MySQL), and every Prisma interactive `$transaction` enforces `IMPORT_TRANSACTION_OPTIONS` (`timeout: 30000`, `maxWait: 10000`).
- `termTaxonomyParents` and `commentParents` link in deterministic bounded batches via `runBatchedPhase` (`parent linking`).
- `startRun()` initializes/resumes `BlogMigrationRun` **before** `--copy-media`, so media-copy errors are persisted cleanly inside `BlogMigrationRun.errors` and `counts.recordsFailed`.

```powershell
# Placeholder target example — requires manual target verification & owner approval before running
$env:BLOG_IMPORT_ALLOW_WRITE = "YES"
npx tsx scripts/wordpress-migration/importer.ts `
  --apply `
  --source wordpress-blog-a `
  --confirm-source wordpress-blog-a `
  --confirm-target "db-host.example.com:3306/u232028417_Geeta_Next" `
  --copy-media `
  --batch-size 15 `
  --uploads-a "D:\Geeta Edu\staging\wp-a-uploads\uploads" `
  --uploads-b "D:\Geeta Edu\staging\wp-b-uploads\uploads" `
  --report "reports/blog-import-apply.json"
Remove-Item Env:BLOG_IMPORT_ALLOW_WRITE -ErrorAction SilentlyContinue
```

### Resuming an Interrupted Apply Run

If an apply run finishes with status `PARTIAL` or `FAILED`, locate `applyResult.runId` in `reports/blog-import-apply.json` and resume safely without duplicating rows. `--resume-run` preserves prior completed `counts` and historical `errors` cleanly, skips already completed phases/offsets, and marks `COMPLETED` if all remaining work succeeds:

```powershell
# Placeholder target example — requires manual target verification & owner approval before running
$env:BLOG_IMPORT_ALLOW_WRITE = "YES"
npx tsx scripts/wordpress-migration/importer.ts `
  --apply `
  --source wordpress-blog-a `
  --confirm-source wordpress-blog-a `
  --confirm-target "db-host.example.com:3306/u232028417_Geeta_Next" `
  --copy-media `
  --batch-size 15 `
  --resume-run "<RUN_ID>" `
  --report "reports/blog-import-resume.json"
Remove-Item Env:BLOG_IMPORT_ALLOW_WRITE -ErrorAction SilentlyContinue
```

---

## Pre-Cutover Application Dependencies (Not Part of Importer)

- **Legacy Upload URL Route (Implemented — Phase 6E.3):** WordPress posts retain legacy `/blog/wp-content/uploads/...` paths (`BlogMedia.publicPath`). Implemented via [src/app/blog/wp-content/uploads/[...path]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/wp-content/uploads/%5B...path%5D/route.ts) and [blogMediaResolver.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/blogMediaResolver.ts); see [blog-media-url-compatibility-implementation.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-media-url-compatibility-implementation.md).
- **Missing Legacy Media (`2386`, `2387`, `2388`):** These 3 attachments have no source files in Installation A or B and will remain `MISSING_SOURCE` until replaced or removed editorially.
- **HTML Render Sanitization:** Posts flagged in `htmlSecurityFindings` preserve original WordPress HTML and rely on Next.js render-time HTML sanitization before public rendering.
