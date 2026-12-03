# Phase 6G.3 — Geeta University Blog Production Preflight, Backup Security & Restore Readiness Runbook

**Phase:** 6G.3 — Production Preflight, Backup Security & Restore Readiness  
**Execution Policy:** Read-only preparation and manual operator preflight specification. **Do NOT execute production SQL, production backups, `--apply`, `--copy-media`, WordPress freeze, or Hostinger filesystem writes from this runbook without completing prerequisite gates and obtaining explicit owner approval.**  
**Audit & Implementation Baselines:**  
- [docs/blog-production-readiness-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-readiness-audit.md) (Phase 6G.1 — authoritative risk IDs)  
- [docs/blog-production-hardening-implementation.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-hardening-implementation.md) (Phase 6G.2)  
- [docs/blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md) (TLS-hardened Hostinger backup commands)  
- [docs/blog-importer-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-runbook.md) (Controlled dry-run, DDL & apply steps)

---

## 1. Reconciled Production Risk Register (Original Phase 6G.1 IDs)

All finding IDs are preserved verbatim from [blog-production-readiness-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-readiness-audit.md). Completed code fixes from Phase 6G.2 are marked **RESOLVED** without changing IDs; operational, host-verification, and visual QA items remain open until manually completed and approved.

| ID | Original Phase 6G.1 Scope | Current Status | Verification Basis & Remaining Requirement |
| --- | --- | --- | --- |
| **BLK-01** | Importer source-media path security (`lstatSync` segment/leaf checks, `realpathSync` containment, descriptor `O_NOFOLLOW`, SHA-256) | **PARTIALLY FIXED (Code Hardened; Windows OS Caveat Remains)** | `resolveContainedSourceFile()`, `readBytesFromValidatedDescriptor()`, and `BlogMediaCopier.copySingleFile()` pass `33/33` offline tests (`0` OS skips) in `importer.test.ts`. Residual OS limitation: Windows lacks `fs.constants.O_NOFOLLOW`, leaving a sub-millisecond OS-level TOCTOU race between `lstatSync` and `openSync` if run on Windows (mitigated on Linux — see Section 6). |
| **BLK-02** | Production DB identity (`82.25.121.78` vs `srv1996.hstgr.io`), TLS identity/CA, `MEDIA_STORAGE_ROOT=/home/u232028417/media_storage`, runtime env vars, permissions & Hostinger quota | **NOT FIXED (Manual Hostinger Verification Required)** | Checklist prepared in Sections 2 and 3. Requires owner inspection in Hostinger hPanel and read-only SSH checks. |
| **BLK-03** | Fresh off-host production backups (Next.js DB + `media_storage` + frozen WP) and tested restore drill | **NOT FIXED (Preflight Procedure + Non-Prod Rehearsal Complete)** | Authenticated TLS dump commands updated in `blog-migration-runbook.md`. Non-production restore rehearsal verified on copies of local rehearsal backups (Section 5); **fresh production backup + restore verification remains open** prior to production DDL/apply. |
| **BLK-04** | Prisma interactive `$transaction` timeouts (`30s`/`10s`), `batchSize <= 20` on remote targets, and bounded parent linking | **RESOLVED (Phase 6G.2)** | `IMPORT_TRANSACTION_OPTIONS = { timeout: 30000, maxWait: 10000 }` verified on all `14` `$transaction` blocks; `MAX_REMOTE_BATCH_SIZE = 20`; `linkTermTaxonomyParents` & `linkCommentParents` batched through `runBatchedPhase`. |
| **HIGH-01** | Interactive Chrome responsive browser QA (`375px`, `430px`, `768px`, `1024px`, `1440px`) + `768px–1024px` `BlogArticleHeader` vs `FloatingSocialBar` spacing | **NOT FIXED (`NOT TESTED`)** | Chrome remote debugging was unavailable in Phases 6F.3/6G.1; checklist prepared in Section 9. Must be executed interactively before public cutover. |
| **HIGH-02** | Explicit `--confirm-target <host>:<port>/<database>`, parsed `(host, port, database)` isolation check & loopback rehearsal DB lock | **RESOLVED (Phase 6G.2)** | Implemented in `importer-config.ts` / `importer-core.ts` before DB connection opens (`importer.test.ts` #03, #31). |
| **HIGH-03** | Read-only archive-member security inspector rejecting traversal, absolute/UNC/drive paths, symlinks, hardlinks, duplicates & malformed headers | **RESOLVED (Tooling Implemented); Operational Scan Mandatory** | `scripts/wordpress-migration/inspect-upload-archive.ts` (`14/14` unit tests pass + verified `"SAFE"` on `wp_a_uploads` & `wp_b_uploads` copies). Must still be run on every future frozen archive before extraction. |
| **HIGH-04** | Manual production schema deployment (banning `prisma migrate deploy` due to `18` out-of-band tables + orphan `20261101`) & least-privilege DB grant provisioning | **NOT FIXED (DDL & Grant Checklists Prepared)** | Both additive migrations reviewed (`Section 7`); production SQL application and writer/reader account setup await maintenance window & owner approval. |
| **MED-01** | `--resume-run` accumulation of prior `counts` and historical `errors` without false `PARTIAL` status | **RESOLVED (Phase 6G.2)** | Implemented in `importer-destination.ts` & `importer-core.ts` (`importer.test.ts` #25, #33). |
| **MED-02** | `startRun()` executed before `BlogMediaCopier.copyPlans()`, persisting media copy failures cleanly & incrementing `skipped` for missing parent taxonomy links | **RESOLVED (Phase 6G.2)** | Implemented in `importer-core.ts` & `importer-destination.ts` (`importer.test.ts` #32, #33). |
| **LOW-01** | Editorial review of `#682` (stripped iframe), `#2324`/`#2346` (`[VERIFY]` markers) & deployment verification that `public/blog-uploads/` does not exist | **NOT FIXED (Editorial / Deploy Gate)** | Carried forward from Phase 6F.3; confirm before or alongside public launch. |

---

## 2. Production Database Identity Verification Checklist (`BLK-02` — Hostinger hPanel)

> **Distinction Rule:** Never assume local `.env` / `.env.local` values match live Hostinger runtime state until verified in hPanel by the account owner. Record confirmed values explicitly before executing any production dump, DDL, or `--dry-run`.

### Observed Local Configuration Values vs. Unconfirmed Hosting State

| Field | Value Observed in Local Env / Repo Code | Confirmed by Hosting Provider? | Hostinger hPanel Verification Path |
| --- | --- | :---: | --- |
| **Next.js `DATABASE_URL` Host** | `82.25.121.78` *(IPv4 literal in `.env`/`.env.local`)* | **UNCONFIRMED** | `hPanel -> Databases -> MySQL Databases` & `hPanel -> Websites -> Node.js / Environment Variables` |
| **Next.js DB Port & Name** | `3306` / `u232028417_Geeta_Next` | **UNCONFIRMED** | `hPanel -> Websites -> Node.js / Environment Variables` (`DATABASE_URL`) |
| **WordPress `WP_DATABASE_URL` Host / Name** | `srv1996.hstgr.io:3306` / `u232028417_geetablog` | **UNCONFIRMED** | `hPanel -> Databases -> MySQL Databases` & live `wp-config.php` (`DB_HOST`, `DB_NAME`) |
| **Are `82.25.121.78` and `srv1996.hstgr.io` distinct services?** | IP literal vs hostname observed locally (`WP_DATABASE_URL` vs `DATABASE_URL`) | **UNCONFIRMED** | DNS lookup + Hostinger hPanel DB host assignment |
| **Remote MySQL Access / Operator IP Allowlist** | Unknown locally | **UNCONFIRMED** | `hPanel -> Databases -> Remote MySQL` |
| **TLS CA Certificate & Cert SAN Identity** | Env URLs have **no** SSL query params (`ssl=none`); `importer-config.ts` enforces `rejectUnauthorized: true` without SNI on IP literals | **UNCONFIRMED** | Provider TLS docs / `openssl s_client` certificate SAN inspection |
| **Live Node.js Runtime Storage Env** | **Omitted** from local `.env` / `.env.local` | **UNCONFIRMED** | `hPanel -> Websites -> Node.js / Environment Variables` (`MEDIA_STORAGE_DRIVER`, `MEDIA_STORAGE_ROOT`) |

### Manual Owner Verification Steps (Complete & Sign Before Any Production Command)

- [ ] **2.1 Confirm live Next.js database endpoint:** In **Hostinger hPanel -> Websites -> Node.js / Environment Variables**, verify the exact `DATABASE_URL` host, port, and database name used by the deployed production Next.js server (`u232028417_Geeta_Next` on port `3306`?).
- [ ] **2.2 Resolve `82.25.121.78` vs. `srv1996.hstgr.io`:** Confirm whether `82.25.121.78` resolves to `srv1996.hstgr.io` or is a separate Next.js database host/cluster, and confirm `u232028417_Geeta_Next` and `u232028417_geetablog` are completely isolated logical databases.
- [ ] **2.3 Verify Hostinger Remote MySQL & IP allowlisting:** In **Hostinger hPanel -> Databases -> Remote MySQL**, verify whether remote TCP access is enabled and add **only** the approved migration operator's static egress IPv4 address for the maintenance window (remove temporary allowlist entries after cutover).
- [ ] **2.4 Verify TLS CA certificate & server certificate SAN identity:** Check whether Hostinger supplies a custom CA PEM or relies on a public system CA, and confirm whether TLS connections to the IP literal `82.25.121.78` carry an `IP Address:82.25.121.78` SAN. If the leaf cert carries only a DNS SAN (e.g., `*.hstgr.io` or `srv1996.hstgr.io`), **use the verified provider hostname** for TLS identity verification instead of connecting to the raw IP literal.
- [ ] **2.5 Confirm live Node.js runtime media environment:** Verify the running Next.js service has:
  - `MEDIA_STORAGE_DRIVER=local`
  - `MEDIA_STORAGE_ROOT=/home/u232028417/media_storage`

---

## 3. Production Media Storage Verification Checklist (`BLK-02` — Read-Only SSH Checks)

Expected production settings:
```text
MEDIA_STORAGE_DRIVER=local
MEDIA_STORAGE_ROOT=/home/u232028417/media_storage
```

> **Rule:** Run **read-only inspection only** during preflight. Do **not** create, chmod, chown, or write inside `/home/u232028417/media_storage` until backups, quota checks, and owner approval are complete.

### Manual Read-Only SSH Verification Commands

```bash
set -euo pipefail

MEDIA_ROOT="/home/u232028417/media_storage"
PUBLIC_A="/home/u232028417/domains/geetauniversity.edu.in/public_html"
PUBLIC_B="/home/u232028417/domains/blog.geetauniversity.edu.in/public_html"

# 1. Inspect path existence and symlink/reparse safety across EVERY ancestor component
for p in "/home" "/home/u232028417" "$MEDIA_ROOT" "$MEDIA_ROOT/blog-uploads"; do
  if [ -e "$p" ] || [ -L "$p" ]; then
    if [ -L "$p" ]; then
      echo "ERROR: Symlink detected at $p -> $(readlink -f "$p")" >&2
      exit 1
    fi
    stat -c "OK: %n | Type: %F | Owner: %U:%G (%u:%g) | Mode: %a" "$p"
  else
    echo "INFO: Path does not exist yet: $p"
  fi
done

# 2. Resolve canonical path if MEDIA_ROOT exists and ensure isolation from web roots & build dirs
if [ -d "$MEDIA_ROOT" ]; then
  CANON="$(realpath "$MEDIA_ROOT")"
  echo "Canonical MEDIA_ROOT: $CANON"
  case "$CANON" in
    "$PUBLIC_A"*|"$PUBLIC_B"*|*"/.next"*|*"/node_modules"*)
      echo "ERROR: MEDIA_ROOT sits inside a public web root or transient build directory!" >&2
      exit 1
      ;;
  esac
  # Check writability/ownership compatibility against current SSH/runtime user
  id
  test -r "$CANON" && test -w "$CANON" && echo "RW check by $(id -un): PASS" || echo "RW check by $(id -un): FAIL"
  # 3. Check whether any pre-existing blog-uploads/ files exist that could collide
  if [ -d "$CANON/blog-uploads" ]; then
    echo "WARNING: Existing blog-uploads directory count: $(find "$CANON/blog-uploads" -type f | wc -l)"
  else
    echo "OK: No pre-existing blog-uploads/ folder."
  fi
fi

# 4. Check OS disk space and inode availability (must be cross-checked against Hostinger hPanel)
df -h /home/u232028417
df -i /home/u232028417
```

### Storage Sign-Off Checklist

- [ ] `/home/u232028417/media_storage` exists (or provisioning owner/mode `0750`/`0755` plan approved).
- [ ] Zero symlinks exist at `/home`, `/home/u232028417`, `/home/u232028417/media_storage`, or `blog-uploads/`.
- [ ] Canonical path is strictly outside `public_html/`, `blog/`, `.next/`, and temporary release directories.
- [ ] Owner and group match both the Next.js Node.js runtime UID/GID and the migration execution user.
- [ ] Read/write permissions verified; zero unexpected pre-existing `blog-uploads/` files would be overwritten.
- [ ] `df -h`, `df -i`, and **Hostinger hPanel -> Resource Usage / Disk Usage & Inodes** confirm headroom for backups + `152.71 MB` (`2,076` files + growth margin).

---

## 4. Authenticated TLS Backup Policy & 12-Point Readiness Checklist (`BLK-03`)

Full shell procedures live in [docs/blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md) (updated in Phase 6G.3).

### Encrypted Transport vs. Authenticated TLS Verification

- **Prohibited (`--ssl`, `--ssl-mode=REQUIRED`, `--skip-ssl`, `--ssl-mode=DISABLED`):** `--ssl-mode=REQUIRED` encrypts traffic on the wire only; it does **not** verify the server CA certificate chain or server hostname/IP SAN identity and remains vulnerable to active interception.
- **Required Authenticated TLS:**
  - **MySQL 8.0+ `mysqldump`:** `--ssl-ca=<trusted_ca_pem> --ssl-mode=VERIFY_IDENTITY`
  - **MariaDB `mariadb-dump` (verified on `11.8.9-MariaDB` / `client 10.20`):** `--ssl-ca=<trusted_ca_pem> --ssl-verify-server-cert`
  - **Fail-closed rule:** Scripts inspect `--help` dynamically via `resolve_dump_tls_flags()` and **abort** if neither `VERIFY_IDENTITY` nor `--ssl-verify-server-cert` + a readable CA PEM is available. No silent fallback to unverified TLS is allowed.
  - **IP-literal endpoints:** Verify the server certificate contains a matching `IP Address SAN`, or switch to the **verified provider hostname**.
  - **Credential protection:** Keep all passwords strictly inside a `chmod 600` `--defaults-extra-file` inside a `chmod 700` `mktemp -d` directory removed automatically via `trap`. Never pass `--password=...` on CLI command lines.

### 12-Step Production Backup & Restore Checklist

1. [ ] **Hostinger quota verification:** Confirm free disk + inodes in Hostinger hPanel (~1.5–2.5 GB estimated backups + existing usage).
2. [ ] **Backup directory ownership & permissions:** Confirm `/home/u232028417/backups/geeta-blog-migration/` and `run_<TS>/` have `chmod 700`, non-symlink paths, and lie outside web/media roots.
3. [ ] **WordPress A/B installation archives:** Create `wp_a_full_<TS>.tar.gz`, `wp_a_uploads_<TS>.tar.gz`, `wp_b_full_<TS>.tar.gz`, `wp_b_uploads_<TS>.tar.gz` (`chmod 600`).
4. [ ] **Canonical WordPress SQL backup:** Verify `wp-config.php` shared DB check (`Section 2` of migration runbook) and dump canonical `wp_a_shared_db_<TS>.sql.gz` using `resolve_dump_tls_flags`.
5. [ ] **Next.js production database backup:** Dump `u232028417_Geeta_Next` (`nextjs_mysql_db_<TS>.sql.gz`) using authenticated TLS (`--ssl-mode=VERIFY_IDENTITY` or `--ssl-verify-server-cert` + trusted CA).
6. [ ] **Existing persistent media backup:** Archive `nextjs_media_storage_<TS>.tar.gz` (`chmod 600`).
7. [ ] **Frozen source snapshot:** Immediately before `--apply`, repeat frozen WP DB/uploads capture (or verify zero delta after WordPress freeze timestamp).
8. [ ] **Archive integrity:** Verify `gzip -t`, `tar -tzf`, source-vs-archive file counts, and run `npx tsx scripts/wordpress-migration/inspect-upload-archive.ts "<archive.tar.gz>"` expecting `verdict: "SAFE"` (`0` rejected entries).
9. [ ] **SHA-256 manifest:** Generate and verify `MANIFEST.sha256` and `backup-manifest.json` (`chmod 600`).
10. [ ] **Encrypted off-host download:** Download archives + `MANIFEST.sha256` off Hostinger onto an encrypted destination (or encrypt archives via `gpg` / `age`), then re-verify SHA-256 checksums locally.
11. [ ] **Restore verification:** Verify the **actual fresh production dump + media archive** restores cleanly into an isolated non-production test DB/directory (see Section 5 — **currently `NOT TESTED` for live production backups until taken**).
12. [ ] **Final backup manifest approval:** Owner records SHA-256 manifest approval before any production DDL or `--apply`.

---

## 5. Non-Production Restore Rehearsal Procedure & Observed Drill Results

### Reusable Safe Local Restore Rehearsal Procedure

1. **Copy staging backups cleanly:** Copy `.sql.gz` / `.tar.gz` backups into a temporary scratch directory (`$env:TEMP\gu-restore-drill-*`). Never modify, decompress in place, or overwrite original backups in `D:\Geeta Edu\staging\`.
2. **Never use `.env` credentials or touch rehearsal port `3307`:** Spin up a brand-new, disposable `mariadb:11.8.9` container with an isolated name, throwaway container-local root password, unique port (e.g., `127.0.0.1:3309`), and unique database names (`u232028417_Geeta_Restore_Drill_*`).
3. **Avoid `USE <original_db>` dump header hijacking:** When restoring a `--databases` dump (such as `blog-before-media-copy-20261203.sql.gz`) into a drill DB with a unique name, strip/replace the `CREATE DATABASE ...` and ``USE `u232028417_Geeta_Next`;`` header lines on the temporary copy stream so tables load strictly into the isolated drill schema.
4. **Verify archive inspection BEFORE media extract:** Always run `npx tsx scripts/wordpress-migration/inspect-upload-archive.ts "<copy.tar.gz>"` and proceed to extract into a brand-new temp folder **only** when `verdict === "SAFE"`. Never extract into `D:\Geeta Edu\staging\db-rehearsal\media-storage`.
5. **Tear down container & temp folder cleanly:** Remove the temporary container (`docker rm -f -v`) and scratch directory immediately after collecting verification counts.

### Observed Phase 6G.3 Non-Production Restore Rehearsal Results (Executed on Copies Only)

All checks below ran cleanly against **copies** of `D:\Geeta Edu\staging\` backups inside throwaway container `geeta-restore-drill-temp` (`127.0.0.1:3309`) with zero modifications to `geeta-blog-rehearsal-20261203` (`127.0.0.1:3307`), `.env`, or staging files:

1. **Archive Inspection Gate (`inspect-upload-archive.ts`, zero extraction):**
   - `copy_wp_a_uploads.tar.gz`: `entryCount = 3417`, `regularFileCount = 3384`, `directoryCount = 33`, `rejectedEntryCount = 0`, `verdict = "SAFE"`.
   - `copy_wp_b_uploads.tar.gz`: `entryCount = 624`, `regularFileCount = 594`, `directoryCount = 30`, `rejectedEntryCount = 0`, `verdict = "SAFE"`.
2. **Isolated Temp Media Extraction (`%TEMP%\gu-phase6g3-drill`):**
   - Extracted `3384 / 3384` WP-A files and `594 / 594` WP-B files cleanly into isolated temp directories; verified `uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` (`94,502` bytes, SHA-256 `8f16e4b813c072029510bca15786567f37d699e4113bf9e63e3eb555498ca1f6`).
3. **Database Restore #1 — Baseline Copy + Reviewed Additive Migrations (`u232028417_Geeta_Restore_Drill_Base`):**
   - Restored copy of `nextjs_mysql_db_from_phpmyadmin.sql.gz` (`44` tables), then applied `20261202103000_add_blog_models/migration.sql` and `20261203120000_blog_media_shared_storage_key/migration.sql` in sequence.
   - Verified `BASE_DDL_TOTAL_TABLES = 58`, `BASE_DDL_BLOG_TABLES = 14`, `BlogMedia_wpAttachmentId_key` (`NON_UNIQUE = 0`), `BlogMedia_storageKey_idx` (`NON_UNIQUE = 1`), and `BlogMedia_storageKey_key` absent.
4. **Database Restore #2 — Full Blog Snapshot Verification (`u232028417_Geeta_Restore_Drill_Blog`):**
   - Restored copy of `blog-before-media-copy-20261203.sql.gz` into isolated schema (`BLOG_RESTORE_TOTAL_TABLES = 58`, `BLOG_RESTORE_BLOG_TABLES = 14`).
   - Verified restored table counts and index integrity: `AdminUser = 2`, `Page = 36`, `Program = 62`, `BlogAuthor = 1`, `BlogMedia = 439`, `BlogPost = 411`, `BlogComment = 9`, `BlogTermTaxonomy = 123`, plus readable sample rows (`wpPostId` `87`, `95`, `98`; `wpAttachmentId` `8`, `9`, `10`).
5. **Fresh Production Backup Restore Status:** **`NOT TESTED`** (live production backup has not yet been taken — `BLK-03` remains open until executed and restore-tested before production cutover).

---

## 6. Importer Execution Environment Decision (Option A vs. Option B)

| Dimension | Option A — Controlled Windows Workstation | Option B — Controlled Linux Execution Environment |
| --- | --- | --- |
| **Filesystem Symlink / TOCTOU Security (`BLK-01`)** | `lstatSync` + `realpathSync` + `fstatSync` + SHA-256 enforced, **but kernel `O_NOFOLLOW` is unavailable on Windows** (`SUPPORTS_O_NOFOLLOW === false`). Sub-millisecond race between `lstatSync` and `openSync` cannot be prevented at Win32 syscall boundary. | **Kernel `O_RDONLY \| O_NOFOLLOW` active (`SUPPORTS_O_NOFOLLOW === true`)**, eliminating symlink swaps atomically during descriptor open alongside `lstatSync`, `realpathSync`, `fstatSync`, and SHA-256. |
| **Media Placement into `MEDIA_STORAGE_ROOT`** | `LocalStorageProvider` writes into a **local** disk path; copying media from Windows requires writing into a staging output dir and performing a second `tar`/`sftp`/`rsync` upload step onto Hostinger `/home/u232028417/media_storage` (increasing transfer surface and dual-verification steps). | When executed on a verified Linux host (or directly on the Hostinger SSH Linux environment if Node 22 + resource limits permit, or a controlled Linux host with direct staged sync), writes target verified POSIX storage directly or stage cleanly without Windows case-sensitivity edge cases. |
| **Remote DB Connectivity & Latency** | Requires operator IP allowlisted in Hostinger Remote MySQL over public internet + TLS CA/hostname check; higher RTT (`30–100ms+`) raises transient network reset exposure even with `batchSize 15` and `30s` tx timeout. | Lower network RTT when executed on-host/same-region Linux host (or comparable if from an off-host Linux VM), while keeping production DB credentials restricted to the runtime window (`chmod 600` temp env / `--confirm-target`). |
| **Operational Complexity & Credential Surface** | Lower initial setup (Node + source disk already present on operator PC), **but** requires remote MySQL exposure + manual off-host upload of `blog-uploads/` to `/home/u232028417/media_storage`. | Requires verifying Node >= 20/22 + disk/process quotas on the Linux host (or verifying Hostinger SSH shell memory/CPU limits won't kill `tsx` / `prisma` processes) and ensuring source uploads stay read-only (`chmod u-w` / non-symlinked dir) with tight `.env` permissions. |
| **Resume & Recovery (`--resume-run`)** | Cleanly supported via `BlogMigrationRun` + `BlogMediaCopier` `VERIFIED` checks. | Cleanly supported; if run on Hostinger directly, SSH `tmux`/`screen` (or background log) avoids terminal disconnect interruption; `verify-media-storage` validates directly against `/home/u232028417/media_storage`. |

### Recommendation

**Recommend Option B — Controlled Linux Execution Environment**, subject to verifying Linux host preconditions first:

1. **Primary choice:** Execute `--dry-run` / `--apply --copy-media --batch-size 15` from a **controlled Linux environment** (either a verified Linux host/container/WSL2 host or directly over SSH on Hostinger if Node >= 20, RAM/CPU ulimits, and safe non-symlink staging extraction of verified archives into a `chmod 700` read-protected directory are confirmed). On Linux, `SUPPORTS_O_NOFOLLOW === true`, case-sensitive paths match `/home/u232028417/media_storage` 1:1, and if run on-host with verified local staging extraction, `BlogMediaCopier` writes directly into `/home/u232028417/media_storage/blog-uploads/` with atomic POSIX rename semantics.
2. **Assumptions & limitations:**
   - Source `uploads-a` / `uploads-b` archives must pass `inspect-upload-archive.ts` (`SAFE`) and unpack into a dedicated `chmod 700` Linux directory protected against concurrent writes before running the importer.
   - Hostinger shared SSH plans sometimes impose low memory (`RLIMIT_AS`) or process runtime caps that can terminate Node/Prisma mid-run; test `npx tsx --version` + `--dry-run` memory footprint on Linux before choosing on-host SSH vs. dedicated Linux jump VM.
   - Production DB credentials (`DATABASE_URL` writer, `WP_DATABASE_URL` reader) must be scoped exclusively to the maintenance shell/session and unset immediately afterward (never left in persistent `.env` on shared hosts).
3. **Contingency (Option A fallback):** Only fall back to Option A (locked-down single-operator Windows workstation) if Linux/Hostinger shell ulimits block Node/Prisma execution. If Option A is used, enforce single-operator disk isolation, pack `blog-uploads/` after verification (`tar`), run `inspect-upload-archive.ts` (`SAFE`) before unpacking onto `/home/u232028417/media_storage`, and execute `verify-media-storage` against the final Hostinger directory.

---

## 7. Production DDL Review & Least-Privilege Permission Preparation (`HIGH-04`)

> **CRITICAL MIGRATION-DRIFT RULE:** Production `u232028417_Geeta_Next` (`44` existing baseline tables: `25` from `20260929000000_mysql_init` + `18` out-of-band CMS/Scholarship/Search tables + `_prisma_migrations`) has historical migration drift and an unapplied orphan (`20261101_add_cms_section_visibility`). **NEVER run `prisma migrate deploy` or `prisma migrate dev` on production** — doing so risks applying unrelated `CmsSectionVisibility` or failing mid-run.

### 7.1 Additive DDL Review Checklist (Apply Manually Only After Owner Approval)

Inspect both files line by line before execution:
1. [prisma/migrations/20261202103000_add_blog_models/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql) (`420` lines):
   - [ ] Confirms strictly `14` `CREATE TABLE` statements + `20` `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` statements.
   - [ ] Zero `DROP`, `TRUNCATE`, `UPDATE`, `DELETE`, or `ALTER TABLE` on any of the `44` existing tables; `0` `ON DELETE CASCADE` rules (`SET NULL` or `RESTRICT` only).
   - [ ] All tables enforce `utf8mb4` / `utf8mb4_unicode_ci` (`InnoDB`) and max identifier length `41` chars (`<= 64`).
2. [prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql) (`8` lines):
   - [ ] Drops `BlogMedia_storageKey_key` (`DROP INDEX`) and creates non-unique `BlogMedia_storageKey_idx` (`CREATE INDEX`), supporting shared media keys cleanly.

### 7.2 Prepared Verification Queries (Do NOT Execute Until Approved Maintenance Window)

**Pre-DDL safety check (confirm zero pre-existing `Blog*` tables & baseline count `44`):**
```sql
SELECT COUNT(*) AS existing_table_count
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'u232028417_Geeta_Next';

SHOW TABLES FROM `u232028417_Geeta_Next` LIKE 'Blog%';
```

**Query 1 — Verify all 14 `Blog*` tables post-DDL:**
```sql
SELECT TABLE_NAME, ENGINE, TABLE_COLLATION
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'u232028417_Geeta_Next'
  AND TABLE_NAME IN (
    'BlogAuthor', 'BlogMedia', 'BlogPost', 'BlogTaxonomy',
    'BlogTerm', 'BlogTermMeta', 'BlogTermTaxonomy', 'BlogPostTaxonomy',
    'BlogPostMeta', 'BlogPostRevision', 'BlogComment', 'BlogCommentMeta',
    'BlogSettings', 'BlogMigrationRun'
  )
ORDER BY TABLE_NAME;
-- Expect exactly 14 rows, ENGINE = 'InnoDB', TABLE_COLLATION = 'utf8mb4_unicode_ci'.
```

**Query 2 — Verify unique vs. non-unique `BlogMedia` indexes:**
```sql
SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME, SEQ_IN_INDEX
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = 'u232028417_Geeta_Next'
  AND TABLE_NAME = 'BlogMedia'
  AND INDEX_NAME IN (
    'BlogMedia_wpAttachmentId_key',
    'BlogMedia_storageKey_idx',
    'BlogMedia_storageKey_key'
  )
ORDER BY INDEX_NAME, SEQ_IN_INDEX;
-- Expect:
--   BlogMedia_storageKey_idx     -> NON_UNIQUE = 1 (present)
--   BlogMedia_wpAttachmentId_key -> NON_UNIQUE = 0 (present)
--   BlogMedia_storageKey_key     -> 0 rows (must be ABSENT)
```

**Query 3 — Baseline 44-table integrity comparison (run pre-DDL and post-DDL/post-apply and diff):**
```sql
SELECT TABLE_NAME, TABLE_TYPE, ENGINE, TABLE_COLLATION, CREATE_TIME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'u232028417_Geeta_Next'
  AND TABLE_NAME NOT LIKE 'Blog%'
ORDER BY TABLE_NAME;
-- Expect exact 44 non-Blog tables unchanged before vs. after DDL & import.

-- Spot-check authoritative row counts on key core application tables pre- vs. post-DDL/apply:
SELECT 'AdminUser' AS tbl, COUNT(*) AS row_count FROM `u232028417_Geeta_Next`.`AdminUser`
UNION ALL SELECT 'AdminSession', COUNT(*) FROM `u232028417_Geeta_Next`.`AdminSession`
UNION ALL SELECT 'Page', COUNT(*) FROM `u232028417_Geeta_Next`.`Page`
UNION ALL SELECT 'PageSection', COUNT(*) FROM `u232028417_Geeta_Next`.`PageSection`
UNION ALL SELECT 'Program', COUNT(*) FROM `u232028417_Geeta_Next`.`Program`
UNION ALL SELECT 'MediaAsset', COUNT(*) FROM `u232028417_Geeta_Next`.`MediaAsset`
UNION ALL SELECT 'SeoMetadata', COUNT(*) FROM `u232028417_Geeta_Next`.`SeoMetadata`
UNION ALL SELECT '_prisma_migrations', COUNT(*) FROM `u232028417_Geeta_Next`.`_prisma_migrations`;
```

### 7.3 Least-Privilege Database Permission Checklists (Do NOT Create Users or Execute Grants Now)

**Restricted Writer Account Checklist (used ONLY for `--apply` window):**
- [ ] Separate database user from WordPress source DB and general admin root account.
- [ ] Host constraint locked strictly to approved operator IP / local host (never `'%'` open globally).
- [ ] **TLS required** (`REQUIRE SSL` / `REQUIRE X509` where supported by Hostinger MySQL privileges).
- [ ] Granted **only** `SELECT, INSERT, UPDATE` on the **14 `Blog*` tables** (and `SELECT` on `information_schema` already implicit).
- [ ] **Prohibited grants:** Zero `DELETE`, `DROP`, `ALTER`, `CREATE`, `INDEX`, `TRUNCATE`, `GRANT OPTION`, `ALL PRIVILEGES`, and **zero** privileges (`SELECT`/`INSERT`/`UPDATE`/`DELETE`) on any of the `44` core non-Blog tables (`AdminUser`, `MediaAsset`, `Page`, etc.).
- [ ] Verify whether Hostinger hPanel allows per-table grants or requires temporary SSH admin grant/revoke during the maintenance window; revoke or disable writer account post-cutover.

**Audit Reader Account Checklist (used for `inventory.ts`, `--dry-run`, `verify-media-storage`):**
- [ ] **WordPress source reader (`WP_DATABASE_URL`):** `SELECT` only on `jnub_*` WordPress tables (`jnub_posts`, `jnub_postmeta`, `jnub_users`, `jnub_terms`, `jnub_term_taxonomy`, `jnub_term_relationships`, `jnub_termmeta`, `jnub_comments`, `jnub_commentmeta`, `jnub_options`) + `INFORMATION_SCHEMA`; zero write privileges.
- [ ] **Next.js destination audit reader (`verify-media-storage` / `--dry-run`):** `SELECT` only on the **14 `Blog*` tables** + `information_schema`; zero `INSERT`, `UPDATE`, `DELETE`, `DROP`, or DDL privileges.

---

## 8. Final WordPress Source-Freeze Checklist (Manual — Do Not Execute Now)

Baseline local snapshot reference (`2026-12-02` / `2026-12-03`): `411` posts (`405` published, `6` draft), `439` media items (`2,076` files + `3` missing primary refs `#2386`, `#2387`, `#2388`), `42` categories, `81` tags.

- [ ] **8.1 Stop publishing:** Suspend all scheduled/manual publishing in WordPress `wp-admin`.
- [ ] **8.2 Stop editing posts and pages:** Lock editorial logins / disable post and page edits.
- [ ] **8.3 Stop media uploads:** Disable media library uploads (`wp-content/uploads/` frozen).
- [ ] **8.4 Stop comment submissions:** Disable public comment submissions / moderation edits (`comment_status = closed` / maintenance rule).
- [ ] **8.5 Record UTC freeze timestamp:** Log exact freeze time (`date -u +'%Y-%m-%dT%H:%M:%SZ'`) in cutover notes.
- [ ] **8.6 Re-run read-only source inventory:** Run `inventory.ts` (read-only `WP_DATABASE_URL`) and `media-inventory.ts`.
- [ ] **8.7 Compare against imported snapshot:** Diff post counts, published slugs, draft statuses, and modified timestamps against the `2026-12-02` inventory baseline.
- [ ] **8.8 Reconcile comments and taxonomy changes:** Identify any newly approved/trashed comments or edited category/tag assignments *(critical: the importer is additive upsert-only with zero `DELETE` statements; unpublished or unlinked taxonomies since an earlier snapshot require intentional clean empty-table import or explicit reconciliation)*.
- [ ] **8.9 Verify newly uploaded media:** Inspect any post-`2026-12-02` media archives with `inspect-upload-archive.ts` (`SAFE` required), verify SHA-256 checksums, and confirm zero `.php`/`.htaccess`/symlink hazards.
- [ ] **8.10 Review final `--dry-run` results:** Run `importer.ts --dry-run` against the confirmed production DB (`14/14` deployed `Blog*` tables) and review the generated JSON report.
- [ ] **8.11 Obtain explicit owner approval before `--apply`:** Present dry-run report counts, confirmed target host/database, backup manifest, and batch size (`--batch-size 15`) for signed owner authorization prior to running `--apply`.

---

## 9. Manual Interactive Chrome Browser QA Checklist (`HIGH-01`)

> **Status:** **`NOT TESTED`** (Interactive Chrome DevTools inspection failed during Phase 6F.3 because remote debugging was not active). Visual QA **must not** be marked complete until inspected manually in Chrome across all 5 viewports below.

Test routes on staging/rehearsal (`http://localhost:3000` or verified pre-cutover preview URL): `/blog`, `/blog/page/2`, `/blog/what-does-llm-degree-stand-for`, `/blog/civil-engineering-specializations-after-btech`, `/blog/mba-supply-chain-management-syllabus`, `/blog/category/law`, `/blog/tag/uncategorized`.

| Viewport Width | Target Device Class | Required Visual Inspection Checks | Status |
| :---: | --- | --- | :---: |
| **`375px`** | Compact mobile | Zero horizontal overflow; mobile hamburger nav clean; single-column blog card stack balanced; `.prose` tables (`mba-supply-chain-management-syllabus`) scroll inside container without widening page; buttons/pagination tap targets uncrowded. | `NOT TESTED` |
| **`430px`** | Large mobile | Consistent horizontal padding; article hero image `aspect-[16/9]` crisp; breadcrumbs & category pills wrap naturally without clipping. | `NOT TESTED` |
| **`768px`** | Tablet portrait | **CRITICAL (`768px–1024px` CSS audit finding):** Inspect `BlogArticleHeader` (`<header>`) left padding vs fixed `28px` `FloatingSocialBar` (`globals.css` enforces `padding-left: 48px !important` only on `main section > [class*="max-w-"]`, whereas `BlogArticleHeader` uses `px-4 sm:px-6 lg:px-8` = `24px` at `sm`/`md`); verify breadcrumbs, `<h1>`, and meta badges do **not** touch or collide with `FloatingSocialBar`. | `NOT TESTED` |
| **`1024px`** | Tablet landscape / small laptop | Re-check `BlogArticleHeader` vs `FloatingSocialBar` clearance (`lg:px-8` = `32px` vs `28px` rail); verify ToC sidebar (`lg:sticky lg:top-32`) aligns cleanly with `~118px` fixed `Navbar` spacer and doesn't overlap article prose. | `NOT TESTED` |
| **`1440px`** | Desktop | Balanced multi-column archive grid; centered readable article container; sticky ToC highlights & anchor jumps clear fixed header (`scroll-margin-top: 136px`); zero broken images or malformed embeds. | `NOT TESTED` |

---

## 10. Explicit Owner Approval Gates

No step below may execute autonomously without prior explicit owner authorization:

1. **Gate 1 — Infrastructure & TLS Sign-Off:** Owner completes Sections 2 and 3 (confirming live DB hostname/port/DB, `82.25.121.78` vs `srv1996.hstgr.io`, CA/SAN verification, `MEDIA_STORAGE_ROOT`, and hPanel disk/inode headroom).
2. **Gate 2 — Fresh Off-Host Backups & Production Restore Test (`BLK-03`):** Owner runs [blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md), moves encrypted copies off Hostinger, verifies `MANIFEST.sha256`, and approves backup manifest.
3. **Gate 3 — Controlled Production DDL Maintenance Window (`HIGH-04`):** Owner reviews both additive migration SQL files, provisions/confirms writer & reader accounts, and authorizes applying **only** those 2 SQL scripts + verification queries.
4. **Gate 4 — Source Freeze & Production `--apply` Execution:** Owner freezes WordPress (Section 8), reviews final `--dry-run` output, and explicitly authorizes `--apply --confirm-target <verified_host>:<port>/<db> --batch-size 15 --copy-media`.
5. **Gate 5 — Public Cutover (`HIGH-01`, `LOW-01`):** Owner completes Chrome responsive QA (Section 9), verifies `verify-media-storage`, reviews editorial items (`#682`, `#2324`, `#2346`), confirms `public/blog-uploads/` is absent, and authorizes switching `/blog/*` routing to Next.js.
