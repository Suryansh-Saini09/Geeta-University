# Phase 6E.1 — Blog Media Storage Integrity Audit Report

- **Generated:** `2026-12-03T04:12:12.985Z`
- **Verdict:** **CONDITIONAL**
- **Summary:** CONDITIONAL: All 2076 physical files across 2076 unique COPIED/VERIFIED storage keys verified cleanly with 0 SHA-256/size/path/security failures; 3 unreferenced source attachment(s) (17 files) and 3 stale replaced derivative(s) account for all 20 source absences.
- **Database Target (Read-Only):** `127.0.0.1:3307/u232028417_Geeta_Next`
- **Media Storage Root:** `D:\Geeta Edu\staging\db-rehearsal\media-storage`

## 1. Latest Local Migration Run

- Run ID: `cmx6zwvpa0000ureg3j2iq0dv`
- Status: `COMPLETED`
- Records Examined: `12371` | Imported: `0` | Updated: `12371` | Skipped: `0` | Failed: `0`

## 2. Database `BlogMedia` vs Physical Storage Summary

| Metric | Observed Value | Status |
| --- | --- | --- |
| Total `BlogMedia` rows | 439 | PASS |
| `BlogMedia.copyStatus = COPIED` | 434 | — |
| `BlogMedia.copyStatus = MISSING_SOURCE` | 3 | — |
| `BlogMedia.copyStatus = VERIFIED` | 2 | — |
| Total variant refs in DB (primary + originalImage + sizes) | 2103 (2096 unique keys) | — |
| Unique present keys expected on disk | 2076 | — |
| Physical files on disk | 2076 across 24 dirs (152.71 MB / 160129429 bytes) | PASS |
| Unexpected unreferenced files on disk | 0 | PASS |
| Missing `COPIED`/`VERIFIED` files on disk | 0 | PASS |
| SHA-256 mismatches | 0 | PASS |
| File size mismatches | 0 | PASS |
| Zero-byte physical files | 0 | PASS |
| Metadata conflicts across shared keys | 0 | PASS |
| Path safety violations | 0 | PASS |
| Symlinks / reparse points | 0 | PASS |
| Containment escapes | 0 | PASS |
| High-risk script / forbidden files | 0 | PASS |

## 3. Shared `storageKey` Collision Groups

- Shared keys verified: **7** (0 conflicts)

| Storage Key | Attachments | Row Statuses | Physical Present | SHA-256 & Size Match | Conflict |
| --- | --- | --- | --- | --- | --- |
| `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication-150x150.webp` | #2376, #2460 | COPIED, VERIFIED | Yes | Yes | None |
| `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` | #2376, #2460 | COPIED, VERIFIED | Yes | Yes | None |
| `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana-1024x536.webp` | #3107, #3125 | COPIED, VERIFIED | Yes | Yes | None |
| `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana-150x150.webp` | #3107, #3125 | COPIED, VERIFIED | Yes | Yes | None |
| `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana-300x157.webp` | #3107, #3125 | COPIED, VERIFIED | Yes | Yes | None |
| `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana-768x402.webp` | #3107, #3125 | COPIED, VERIFIED | Yes | Yes | None |
| `blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` | #3107, #3125 | COPIED, VERIFIED | Yes | Yes | None |

## 4. Post Featured Media Reference Spot Check

- Posts in `BlogPost`: 411 (406 with `featuredMediaId`)
- WP Post #2375 (`jobs-for-journalism-and-mass-communication`): `featuredMediaId=cmx6zbibl009gur8ofvpn2gmo` -> WP Attachment #2460 (`blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp`)
- WP Post #3101 (`top-hotel-management-colleges-in-delhi-haryana`): `featuredMediaId=cmx6zbj1l00byur8o0lpe0d2r` -> WP Attachment #3125 (`blog-uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp`)

## 5. Reconciliation of Missing Source Files

- Total missing DB file references: **20** across **20** unique storage keys
  1. **Whole-attachment missing sources (`MISSING_SOURCE`):** 17 files across attachments #2386, #2387, #2388.
  2. **Stale pre-replacement derivative metadata:** 3 files.

- Attachment **#2376** (`copyStatus=COPIED`, shares primary `storageKey` with **#2460**): 3 pre-replacement dimension file(s) absent on source disk (`blog-uploads/2026/06/jobs-for-journalism-and-mass-communication-1024x517.webp`, `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication-300x151.webp`, `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication-768x388.webp`).

## 6. Cross-Check Against Local Media Apply Report

- Apply report: `D:\Geeta Edu\projects\Geeta-University\reports\blog-import-local-media-copy-20261203.json`
- Apply copied + verified claimed: `2083` (Matches physical files: **true**)
- Apply missing source claimed: `20` (Matches DB missing refs: **true**)
- Apply failed claimed: `0`
- Note: Reconciled 2083 per-reference apply operations against 2076 unique physical files (7 shared-key deduplicated references).

## 7. Warnings & Expected Source Gaps

- **[EXPECTED_MISSING_SOURCE_ATTACHMENTS]** 3 attachment(s) (#2386, #2387, #2388) accounting for 17 files remain MISSING_SOURCE from WordPress source disks.
- **[STALE_REPLACED_ATTACHMENT_DERIVATIVES]** 3 historical derivative file(s) on attachment(s) #2376 are absent on disk because a later shared-path attachment replaced the underlying file dimensions.

## Final Assessment: **CONDITIONAL**

CONDITIONAL: All 2076 physical files across 2076 unique COPIED/VERIFIED storage keys verified cleanly with 0 SHA-256/size/path/security failures; 3 unreferenced source attachment(s) (17 files) and 3 stale replaced derivative(s) account for all 20 source absences.
