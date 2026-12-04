# Phase 6G.2 — Production Hardening Implementation Report

**Phase:** 6G.2 — Importer Security, Transaction Reliability & Production Safety Hardening  
**Mode:** Offline Source Code Implementation & Verification Only  
**Architecture / Audit Baseline:** [blog-production-readiness-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-readiness-audit.md)  
**Date:** 2026-12-03

---

## 1. Executive Summary

Phase 6G.2 resolves all code-level production blockers and reliability gaps identified during the Phase 6G.1 readiness audit before any production database connection, SQL DDL execution, or `--apply` import run occurs. Hardening changes span source-media containment and descriptor-level verification, Prisma interactive transaction timeouts and bounded remote batching, explicit `--confirm-target` destination protection, a read-only pre-extraction archive security inspector, accurate `--resume-run` accumulation without count inflation or false `PARTIAL` statuses, and pre-media-copy `BlogMigrationRun` initialization.

All 10 offline validation, typecheck, and regression test suites executed cleanly after final edits (`0` failures across all 10 commands; `33/33` importer tests with `0` OS-restricted symlink skips; `14/14` archive inspector tests). Zero live WordPress, rehearsal, or production databases were contacted, and zero `--apply`, `--copy-media`, or archive-extraction operations ran.

---

## 2. Scope, Safety Boundary & Prohibitions Compliance

During Phase 6G.2, execution remained strictly confined to application/migration scripts, synthetic offline fixtures, unit/security tests, and operator documentation:

- **Zero live/remote DB activity:** No connections opened to production MySQL, live WordPress MySQL, or local rehearsal MySQL.
- **Zero schema or database mutations:** No Prisma migrations executed, no `prisma db push`, and no additive SQL run; `prisma/schema.prisma` and `prisma/migrations/**` remain untouched.
- **Zero write importer runs:** No `--apply`, `--copy-media`, `--resume-run`, or live archive extraction executed.
- **Zero environment/secret modifications:** `.env`, `.env.local`, and host configuration files remain unmodified; no credentials, tokens, or real production hostnames appear in source or docs.

---

## 3. Blocker & Finding Status Matrix

Status classifications follow strict definitions (`FIXED`, `PARTIALLY FIXED`, `NOT FIXED`):

| Audit ID | Finding | Final Status | Scope / Notes |
| --- | --- | --- | --- |
| `BLK-01` | Source media symlink/junction escape, uncontained reads & TOCTOU risk | **PARTIALLY FIXED** | Code containment, segment/leaf `lstatSync`, `realpathSync`, `fstatSync` size/inode matching, SHA-256 verification, and `SUPPORTS_O_NOFOLLOW` open flag implemented (`33/33` tests pass, `0` skipped). Classified **PARTIALLY FIXED** because Windows Node/OS lacks `fs.constants.O_NOFOLLOW`, leaving a narrow OS-level TOCTOU race between `lstatSync` and `openSync` solely on Windows hosts. |
| `BLK-02` | Production DB identity (`82.25.121.78` vs `srv1996.hstgr.io`), TLS identity, `MEDIA_STORAGE_ROOT`, permissions & quota verification | **NOT FIXED** | Manual Hostinger hPanel / SSH verification prerequisite outside Phase 6G.2 code scope (procedure in `docs/blog-production-preflight-runbook.md`). |
| `BLK-03` | Fresh **off-host** production backups (Next.js DB + `media_storage` + frozen WP) and tested restore drill | **NOT FIXED** | Manual production backup & off-host archival prerequisite outside Phase 6G.2 code scope (TLS backup & non-prod restore drill prepared in Phase 6G.3). |
| `BLK-04` | Missing interactive Prisma `$transaction` timeouts & unbounded batch/parent linking | **FIXED** | `IMPORT_TRANSACTION_OPTIONS = { timeout: 30000, maxWait: 10000 }` applied to all 14 `$transaction` calls; `DEFAULT_BATCH_SIZE = 20`; `MAX_REMOTE_BATCH_SIZE = 20`; `linkTermTaxonomyParents` & `linkCommentParents` run via bounded, checkpointed `runBatchedPhase`. |
| `HIGH-01` | Interactive responsive Chrome browser QA (`375px–1440px`) + tablet `768px–1024px` `BlogArticleHeader`/`FloatingSocialBar` spacing check | **NOT FIXED** | Manual visual browser QA prerequisite before public cutover (checklist in `docs/blog-production-preflight-runbook.md`). |
| `HIGH-02` | Ambiguous target DB authorization & substring-only endpoint checks | **FIXED** | Mandatory `--confirm-target <host>:<port>/<database>` for non-loopback `--apply`; `validateApplyAuthorization()` parses `(host, port, database)` upfront before DB connect; loopback rehearsal restricted to `u232028417_Geeta_Next`. |
| `HIGH-03` | Unsafe archive extraction exposure (`../`, symlinks, hardlinks, collisions) | **FIXED** | Implemented standalone zero-extraction `inspect-upload-archive.ts` validating TAR/PAX/GNU headers in memory (`14/14` offline tests pass). |
| `HIGH-04` | Production migration drift manual DDL deployment & least-privilege DB grant setup | **NOT FIXED** | Manual DBA/operator deployment & grant provisioning task outside Phase 6G.2 code scope (`never run prisma migrate deploy`). |
| `MED-01` | `--resume-run` count/error loss & false `PARTIAL` status | **FIXED** | `startRun()` preserves/accumulates prior `counts` and historical `errors`; `finalStatus` tracks session errors & incomplete phases accurately without double-counting. |
| `MED-02` | Media copy failures untracked in `BlogMigrationRun` & missing parent `skipped` count | **FIXED** | `startRun()` runs before `BlogMediaCopier.copyPlans()`; media copy errors log to `BlogMigrationRun` + `saveCheckpoint()`; `upsertTermTaxonomiesBatch()` increments `skipped`. |
| `LOW-01` | Editorial review (`#682` stripped iframe, `#2324`/`#2346` `[VERIFY]` markers) & deployment check that `public/blog-uploads/` is absent | **NOT FIXED** | Editorial & deployment hygiene task outside Phase 6G.2 code scope. |

---

## 4. `BLK-01` — Source Media Containment, Symlink/Junction Rejection & Descriptor Reads

Implemented in [importer-media.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts):

- **`SUPPORTS_O_NOFOLLOW`**: Dynamically detects `typeof fs.constants.O_NOFOLLOW === "number" && fs.constants.O_NOFOLLOW !== 0`.
- **Segment & leaf inspection (`resolveContainedSourceFile`)**:
  - Validates relative source paths strictly via `validateStrictSourceRelativePath()` (rejecting absolute paths, drive letters, backslashes, null bytes, empty segments, and `.` / `..`).
  - Validates the base uploads root with `fs.lstatSync` (rejecting symlinks/junctions or non-directories) and resolves `realpathSync(baseDir)`.
  - Walks **every** intermediate directory segment and the leaf file using `fs.lstatSync`: intermediate symlinks/junctions/non-directories and non-regular leaf files (`!leafStat.isFile()` or `leafStat.isSymbolicLink()`) are rejected immediately.
  - Confirms `realpathSync(leafPath)` remains strictly inside the canonical base directory before returning `{ canonicalPath, sizeBytes, ino }`.
- **Descriptor-verified hashing & reading (`readBytesFromValidatedDescriptor`)**:
  - Opens the validated path using `fs.constants.O_RDONLY | (SUPPORTS_O_NOFOLLOW ? fs.constants.O_NOFOLLOW : 0)`.
  - Verifies via `fs.fstatSync(fd)` that the opened handle is a regular file and matches expected `sizeBytes` and `ino` (when non-zero), rejecting mid-read file swaps or truncations.
  - Reads bytes via bounded `fs.readSync` loops and verifies SHA-256 integrity.
- **Copier re-validation (`BlogMediaCopier.copySingleFile`)**:
  - Propagates variant `securityError` values cleanly without reading blocked files.
  - Re-validates canonical path containment via `resolveContainedSourceFile(sourceBaseDir, relativePath)`, re-reads via `readBytesFromValidatedDescriptor()`, and asserts live SHA-256 matches planned metadata (`variant.sha256` / `plan.sha256`) before invoking destination storage writes.

---

## 5. `BLK-04` — Prisma Interactive Transaction Timeouts & Remote Batching Reliability

Implemented across [importer-destination.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts), [importer-config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts), and [importer-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts):

- **Explicit transaction timeouts (`IMPORT_TRANSACTION_OPTIONS`)**:
  - Exported `IMPORT_TRANSACTION_OPTIONS = { timeout: 30000, maxWait: 10000 } as const`.
  - Passed to **all 14** interactive `prisma.$transaction(...)` invocations (`authors`, `media`, `taxonomies`, `terms`, `termMeta`, `termTaxonomies`, `linkTermTaxonomyParents`, `posts`, `postTaxonomies`, `postMeta`, `revisions`, `comments`, `linkCommentParents`, `commentMeta`).
- **Remote-safe batch sizing**:
  - Reduced `DEFAULT_BATCH_SIZE` from legacy higher defaults to `20`.
  - Enforced `MAX_REMOTE_BATCH_SIZE = 20` on non-loopback `--apply` runs inside `validateApplyAuthorization()`, while documenting `RECOMMENDED_REMOTE_BATCH_SIZE = 15`.
- **Bounded parent linking (`runBatchedPhase`)**:
  - Refactored `linkTermTaxonomyParents()` and `linkCommentParents()` into deterministic sorted batches executed through `runBatchedPhase` (`termTaxonomyParents` and `commentParents`), saving checkpoints per batch and preventing single monolithic transactions over parent relations.

---

## 6. `HIGH-02` — Explicit Target Host Confirmation, Endpoint Isolation & Rehearsal Lock

Implemented in [importer-config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts), [importer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.ts), and [importer-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts):

- **Structured endpoint parsing**: Added `parseMysqlEndpointFromUrl()`, `parseTargetConfirmationString()`, `isLoopbackHostname()`, and `normalizeTargetHost()`.
- **Pre-connection authorization gate (`validateApplyAuthorization`)**:
  - Called at the top of `runBlogImport()` (and `assertApplyPreconditions()`) **before** any WordPress or Prisma database connection opens when `--apply` is active.
  - Parses both `WP_DATABASE_URL` and `DATABASE_URL` into `(host, port, database)` tuples and blocks execution if both endpoints resolve to the same target database instance.
  - Requires `--confirm-target <host>:<port>/<database>` whenever `--apply` targets a non-loopback host, matching host, port (default `3306`), and database case-sensitively for database name.
  - Restricts loopback `--apply` (`127.0.0.1`, `localhost`, `::1`) strictly to `EXPECTED_REHEARSAL_DB_NAME` (`"u232028417_Geeta_Next"`).
  - Never includes raw URLs, usernames, or passwords in error messages or CLI reports.

---

## 7. `HIGH-03` — Read-Only Archive Member Security Inspector

Created [inspect-upload-archive.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inspect-upload-archive.ts) and [inspect-upload-archive.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inspect-upload-archive.test.ts):

- **Zero extraction guarantee**: Streams/buffers compressed (`.tar.gz` / `.tgz`) or uncompressed (`.tar`) archives purely in memory (`inspectTarBuffer`, `inspectUploadArchiveFile`); never invokes `tar` subprocesses or writes unpacked members to disk.
- **Path & member validation (`validateArchiveMemberPath`)**:
  - Rejects `..` traversal, leading `/`, Windows drive prefixes (`C:...`), UNC prefixes, backslashes, NUL/control characters, empty or trailing-slash ambiguity errors.
  - Inspects standard USTAR headers, PAX extended headers (`'x'` / `'g'`, inspecting both `path` and `linkpath` overrides), and GNU longname/longlink headers (`'L'` / `'K'`).
  - Rejects symlinks (`'2'`), hardlinks (`'1'`), special device/FIFO entries (`'3'`, `'4'`, `'6'`), unsupported/unknown type flags, invalid TAR header checksums, truncated blocks, exact duplicate member paths, and Windows case-insensitive path collisions.
  - Produces structured JSON summary (`archiveIdentity`, `entryCount`, `regularFileCount`, `directoryCount`, `rejectedEntryCount`, `rejectedEntries`, `verdict: "SAFE" | "UNSAFE"`) and exits non-zero whenever `verdict === "UNSAFE"`.

---

## 8. `MED-01` — Clean `--resume-run` Count & Error Accumulation

Implemented in [importer-destination.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts) and [importer-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts):

- `startRun()` now returns `StartRunResult` containing validated existing `counts` and historical `errors` from `BlogMigrationRun` when resuming via `--resume-run <runId>`.
- `saveCheckpoint()` preserves error arrays up to a capped window (500 entries) cleanly across checkpoints.
- `runBlogImport()` seeds working counters and error history from `startedRun`, advances `runBatchedPhase` strictly from persisted phase offsets without re-executing or double-counting already completed batches, tracks `sessionErrorsCount` and `anyPhaseIncomplete` independently, and completes with `"COMPLETED"` when a repaired resume finishes all phases cleanly instead of misreporting `"PARTIAL"` due solely to pre-resume historical errors.

---

## 9. `MED-02` — Media-Copy Run Tracking & Parent Taxonomy `skipped` Accounting

Implemented in [importer-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts) and [importer-destination.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts):

- **Pre-media-copy `startRun()` ordering**: Moved `destination.startRun()` **above** `BlogMediaCopier.copyPlans()` in `runBlogImport()`. When `--copy-media` is active on `--apply`, failed file reads/copies or SHA-256 mismatches during `mediaCopy` are recorded directly into `BlogMigrationRun.errors` and `counts.recordsFailed` via `saveCheckpoint()`, rather than failing outside any tracked run record.
- **Parent taxonomy `skipped` accuracy**: Updated `upsertTermTaxonomiesBatch()` so missing `taxonomyId` or `termId` lookups increment `skipped++` accurately.

---

## 10. Shared `storageKey` & Installation B Allowlist Compatibility Preserved

Existing WordPress compatibility guarantees remain intact and regression-tested:

- Shared primary `storageKey` deduplication pairs (`2376`/`2460` and `3107`/`3125`) continue creating separate `BlogMedia` rows while deduplicating physical files via SHA-256 collision guards (`importer.test.ts` tests `#26` and `#27`).
- Installation B recovery remains strictly scoped to the 8 exact relative paths in `ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS` (`importer-config.ts`), with source reads now subject to the same `resolveContainedSourceFile()` and `readBytesFromValidatedDescriptor()` checks as Installation A (`importer.test.ts` test `#29`).

---

## 11. Documentation & Operator Runbook Updates

Updated runbooks with placeholder values only (no live credentials or production hostnames):

- [blog-importer-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-runbook.md): Documented Step 1 pre-extraction archive inspection (`inspect-upload-archive.ts`), strict source containment + descriptor validation, distinct `(host, port, database)` URL checks, Step 4 `--confirm-target <host>:<port>/<database>`, `IMPORT_TRANSACTION_OPTIONS` (`timeout: 30000`, `maxWait: 10000`), `--batch-size <= 20` cap (recommending `15` remotely), bounded parent linking, `startRun()` before `--copy-media`, clean `--resume-run` recovery, and explicit manual-approval/placeholder banners.
- [blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md): Added mandatory pre-extraction `inspect-upload-archive.ts` gate in Section 6 before unpacking `.tar`/`.tar.gz` archives and cross-linked the hardened Phase 6G.2 importer controls.

---

## 12. Offline Verification & Regression Test Results

All 10 offline validation, typecheck, and regression checks executed sequentially after all code, test, and runbook edits completed:

| # | Command | Result | Exact Observed Outcome |
| --- | --- | --- | --- |
| 1 | `npx prisma validate` | **PASS** (`exit 0`) | `prisma\schema.prisma` valid |
| 2 | `npx tsc --noEmit` | **PASS** (`exit 0`) | Clean TypeScript check across project & migration scripts |
| 3 | `npx tsx scripts/wordpress-migration/importer.test.ts` | **PASS** (`exit 0`) | `33/33` tests passed (`0` OS-restricted symlink check(s) skipped) |
| 4 | `npx tsx scripts/wordpress-migration/inspect-upload-archive.test.ts` | **PASS** (`exit 0`) | `14/14` archive inspection tests passed |
| 5 | `npx tsx scripts/wordpress-migration/blog-rendering.test.ts` | **PASS** (`exit 0`) | `11/11` blog rendering, sanitizer & SEO tests passed |
| 6 | `npx tsx scripts/wordpress-migration/blog-media-route.test.ts` | **PASS** (`exit 0`) | `18/18` legacy media compatibility route tests passed |
| 7 | `npx tsx scripts/wordpress-migration/verify-media-storage.test.ts` | **PASS** (`exit 0`) | `4/4` media storage verification unit tests passed |
| 8 | `npx tsx scripts/wordpress-migration/inventory.test.ts` | **PASS** (`exit 0`) | All Phase 4 WordPress inventory & media scanner offline tests passed |
| 9 | `npx tsx scripts/testStorageAndManifest.ts` | **PASS** (`exit 0`) | `19/19` media storage & manifest tests passed |
| 10 | `npx tsx scripts/testHtmlSanitization.ts` | **PASS** (`exit 0`) | `11/11` CMS HTML sanitization & XSS regression tests passed |

Total failed checks: **`0 / 10`**.

---

## 13. Modified & Created Files Inventory

### Modified Source & Test Files
- [scripts/wordpress-migration/importer-media.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts)
- [scripts/wordpress-migration/importer-config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-config.ts)
- [scripts/wordpress-migration/importer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.ts)
- [scripts/wordpress-migration/importer-destination.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-destination.ts)
- [scripts/wordpress-migration/importer-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-core.ts)
- [scripts/wordpress-migration/fixtures/importerFixtures.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/fixtures/importerFixtures.ts)
- [scripts/wordpress-migration/importer.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer.test.ts)

### Created Archive Inspector & Tests
- [scripts/wordpress-migration/inspect-upload-archive.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inspect-upload-archive.ts)
- [scripts/wordpress-migration/inspect-upload-archive.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inspect-upload-archive.test.ts)

### Updated & Created Documentation
- [docs/blog-importer-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-runbook.md)
- [docs/blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md)
- [docs/blog-production-hardening-implementation.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-hardening-implementation.md) (this report)

---

## 14. Residual Risks & OS-Specific Limitations

- **Windows `O_NOFOLLOW` unavailability (`BLK-01` caveat):** On Linux/macOS POSIX hosts where Node exposes `fs.constants.O_NOFOLLOW`, `readBytesFromValidatedDescriptor()` passes `O_NOFOLLOW` directly to the OS kernel open call. On Windows, `fs.constants.O_NOFOLLOW` is `undefined` (`SUPPORTS_O_NOFOLLOW === false`). While `resolveContainedSourceFile()` walks every directory segment and leaf with `lstatSync` (rejecting junctions and symlinks), enforces canonical `realpathSync` containment, and `readBytesFromValidatedDescriptor()` validates `fstatSync` (`isFile()`, `size`, `ino`) plus SHA-256 digests, a sub-millisecond local attacker race between `lstatSync` and `openSync` cannot be eliminated atomically at the Win32 syscall boundary without kernel `O_NOFOLLOW`. Operators should run staging/production extractions on dedicated, single-operator workstations or POSIX hosts after passing `inspect-upload-archive.ts`.
- **Static & mock test boundary:** Phase 6G.2 verified transaction timeout wiring, batching mechanics, resume count logic, and archive security against deterministic offline mocks and synthetic filesystem/TAR fixtures (`0` live database writes tested in this phase). Live remote MySQL latency behavior must still be observed with `--dry-run` before approved `--apply`.

---

## 15. Remaining Manual Hostinger, Database & Operational Pre-Cutover Tasks

Phase 6G.2 stops prior to any live environment mutation. Using the original Phase 6G.1 audit IDs ([blog-production-readiness-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-readiness-audit.md)), the following operational tasks remain open for controlled execution only upon explicit owner approval (detailed in [blog-production-preflight-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-preflight-runbook.md)):

1. **`BLK-02` — Hostinger Production DB Identity, TLS, `MEDIA_STORAGE_ROOT`, Permissions & Quota Verification:** Verify exact live Next.js MySQL host/port/DB (`82.25.121.78` vs `srv1996.hstgr.io`), TLS CA/hostname certificate identity, `MEDIA_STORAGE_DRIVER=local` + `MEDIA_STORAGE_ROOT=/home/u232028417/media_storage`, non-symlink parent paths, ownership/permissions, and hPanel disk/inode headroom.
2. **`BLK-03` — Fresh Off-Host Production Backups & Restore Verification:** Capture verified off-host backups (Next.js DB, `media_storage`, frozen WordPress DB/uploads) using authenticated TLS dumps, verify `MANIFEST.sha256`, and complete non-production restore checks.
3. **`HIGH-01` — Interactive Responsive Browser QA (`375px–1440px`):** Execute manual Chrome responsive inspection across `375px`, `430px`, `768px`, `1024px`, and `1440px`, paying particular attention to tablet `768px–1024px` `BlogArticleHeader` vs. `FloatingSocialBar` left spacing.
4. **`HIGH-03` (Operational Usage) — Archive Pre-Scan:** Run `npx tsx scripts/wordpress-migration/inspect-upload-archive.ts "<path>"` on every actual `.tar` / `.tar.gz` WordPress upload archive before extracting or copying files.
5. **`HIGH-04` — Controlled Additive DDL Deployment & Least-Privilege Accounts:** Apply **only** [20261202103000_add_blog_models/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261202103000_add_blog_models/migration.sql) and [20261203120000_blog_media_shared_storage_key/migration.sql](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql) manually (never `prisma migrate deploy`), verify all 14 `Blog*` tables + `BlogMedia` indexes + 44 baseline tables, and provision least-privilege writer/reader accounts.
6. **Pre-Cutover Source Freeze & Owner Sign-Off (`LOW-01` & Operational Cutover):** Freeze WordPress publishing/comments, re-run read-only source inventory, review final `--dry-run`, obtain owner approval for `--apply --confirm-target <host>:<port>/<database> --batch-size 15 --copy-media`, verify `verify-media-storage`, confirm `public/blog-uploads/` absence, and review `#682`/`#2324`/`#2346` editorial flags (`LOW-01`).

---

## 16. Sign-Off & Environment Non-Modification Statement

All Phase 6G.2 code-hardening items are implemented, documented, and verified offline with zero test failures. Throughout this phase, `.env`, `.env.local`, `prisma/schema.prisma`, `prisma/migrations/**`, live WordPress databases, local rehearsal databases, production databases, and staging/production media directories were neither queried nor modified.
