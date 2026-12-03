# Phase 4D — Media Matcher Correction and Recovery Audit

**Audit Date:** 2026-12-02  
**JSON Deliverable:** [reports/wordpress-media-resolution-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-media-resolution-audit.json)  
**Preserved Prior Reports:** [reports/wordpress-source-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-inventory.json) · [reports/wordpress-media-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-media-inventory.json) · [docs/wordpress-media-discrepancy-review.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-media-discrepancy-review.md)  
**Safety Compliance:** Strictly read-only DB queries (`WP_DATABASE_URL` via `assertReadOnlySql()` + `SET SESSION TRANSACTION READ ONLY`, never `DATABASE_URL`) and read-only SHA-256/stat inspection on `D:\Geeta Edu\staging\wp-a-uploads\uploads` and `D:\Geeta Edu\staging\wp-b-uploads\uploads`. Zero modifications to WordPress/Next.js databases, Prisma schema, migrations, existing audit reports, or media files; zero execution of PHP, HTML, XML, or `.htaccess` files.

---

## 1. Corrected `-scaled` Media Matcher (`65`, `710`, `2975`)

### Root Cause & Source Metadata Confirmed (`jnub_postmeta`)
A read-only query of all `jnub_postmeta` rows (`_wp_attached_file` + `_wp_attachment_metadata`) confirmed **`65`, `710`, and `2975` are the only `3` `-scaled` attachments in the entire WordPress database**:

| `wpAttachmentId` | Parent | `_wp_attached_file` | `metadata.original_image` | `metadata.sizes` Entries | Disk A Files | Previously Orphaned | Now Resolved |
| ---: | ---: | :--- | :--- | :--- | ---: | ---: | :---: |
| `65` | `0` | `2025/09/photo-1448932223592-d1fc686e76ea-scaled.jpg` | `photo-1448932223592-d1fc686e76ea.jpg` (`522,242` B) | `7` (`300x200`..`2048x1368`) | `9` | `8` (`1` original + `7` sizes) | **8 -> 0** (`matched_original` + `matched_derivative`) |
| `710` | `709` | `2026/01/medium-shot-colleagues-learning-together-scaled.jpg` | `medium-shot-colleagues-learning-together.jpg` (`21,782,125` B) | `7` (`300x200`..`2048x1365`) + `3` `-scaled-WxH` on disk | `12` | `11` (`1` original + `7` normal + `3` `-scaled-WxH`) | **11 -> 0** (`matched_original` + `matched_derivative`) |
| `2975` | `2974` | `2026/07/working-hothouse-scaled.jpg` | `working-hothouse.jpg` (`12,161,673` B) | `7` (`300x200`..`2048x1365`) + `3` `-scaled-WxH` on disk | `12` | `11` (`1` original + `7` normal + `3` `-scaled-WxH`) | **11 -> 0** (`matched_original` + `matched_derivative`) |
| **Total** | | **`3` `-scaled` primaries** | **`3` unscaled originals** | **`21` metadata sizes + `6` `-scaled-WxH`** | **`33`** | **`30` false orphans** | **All `30` resolved** |

### Matching Logic Fix
1. **Source inventory enrichment ([scripts/wordpress-migration/inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inventory-core.ts)):** Extracted `originalImageFileName` (`metadata.original_image`) and `derivativeFiles` (`metadata.sizes[*].file`) onto attachment items (as optional fields to stay backward compatible with preserved JSON reports) and registered `original_image` in `knownRelativePaths`.
2. **Strict `-scaled` & metadata matcher ([scripts/wordpress-migration/media-inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/media-inventory-core.ts)):**
   - Added `dbMatchStatus: "matched_original"` for exact pre-scaled originals confirmed by `originalImageFileName` (or, for legacy JSONs without that field, only when `_wp_attached_file` literally ends in `-scaled.<ext>` and `originalUrl`/metadata confirms the exact unscaled filename).
   - Stopped stripping `-scaled` when normalizing `-scaled-WxH.<ext>` thumbnails — strip **only** a single trailing `-\d+x\d+(?:-c)?` before comparing against `primaryDbPaths` and `metadataOriginalPaths`.
   - Zero broad stem or `-1`/`-2`/`-3` substitution: similar filenames like `2026/07/PhD-in-Management-3-*.webp` and `working-hothouse-extra.jpg` remain strictly `unreferenced_orphan`.

**Verified Scan Reconciliation on `D:\Geeta Edu\staging\wp-a-uploads\uploads`:**
- Previous orphan count: **`47`**
- Updated orphan count (both legacy `wordpress-source-inventory.json` and enriched metadata): **`17`**
- **All `30` false orphan classifications were corrected (`47 - 17 = 30`).**

---

## 2. Verification of the `11` Missing Attachments (`592..670`, `2386..2388`)

A read-only SQL check across `jnub_posts` (`post_type <> 'revision'`) and `jnub_postmeta` (`_thumbnail_id`) verified:
- **`_thumbnail_id` references on any post (`publish` or `draft`):** **`0 / 11`**!
- **References inside any non-revision `post_content` HTML:** **`0 / 11`**!
- **All `8` parent published posts** now point to valid replacement featured images already present on **Installation A's disk (`wp-a-uploads`)**:

| Missing ID | Parent Post (`publish`) | Parent Slug | Parent's Active Replacement `_thumbnail_id` on Disk A | HTML / Thumb Ref? | Resolution Status |
| ---: | ---: | :--- | :--- | :---: | :--- |
| `592` | `591` | `which-field-is-best-in-mba-specialisations-to-choose` | `#1063` (`2026/01/WhatsApp-Image-2026-02-14-at-9.56.15-AM.jpeg`) | No | Recoverable from B (unused) |
| `624` | `623` | `how-many-courses-are-there-in-mba` | `#1061` (`2026/01/WhatsApp-Image-2026-02-14-at-10.00.00-AM.jpeg`) | No | Recoverable from B (unused) |
| `638` | `631` | `how-to-do-phd-in-law` | `#1064` (`2026/01/WhatsApp-Image-2026-02-14-at-9.55.24-AM.jpeg`) | No | Recoverable from B (unused) |
| `644` | `639` | `one-year-llm-vs-two-year-llm` | `#2087` (`2026/01/Switch-Career-After-NEET-Exam-Leak-1.webp`) | No | Recoverable from B (unused) |
| `651` | `650` | `how-do-doctoral-students-study-corporate-debt-in-high-interest-markets` | `#1062` (`2026/01/WhatsApp-Image-2026-02-14-at-9.58.12-AM.jpeg`) | No | Recoverable from B (unused) |
| `654` | `653` | `how-can-mba-students-explore-resilient-supply-chains-post-pandemic` | `#786` (`2026/01/young-serious-man-jacket-holding-laptop-computer-while-standing-1.jpg`) | No | Recoverable from B (unused) |
| `665` | `660` | `mba-in-supply-chain-management` | `#2925` (`2026/01/MBA-in-Supply-Chain-Management.webp`) | No | Recoverable from B (unused) |
| `670` | `660` | `mba-in-supply-chain-management` | `#2925` (`2026/01/MBA-in-Supply-Chain-Management.webp`) | No | Recoverable from B + identical SHA on Disk A (`#753`) |
| `2386` | `2370` | `top-political-science-colleges-india` | `#2561` (`2026/06/Top-Political-Science-Colleges-in-India-Fees-Courses-Placements.webp`) | No | Unrecoverable on A & B (unused; unrelated non-`-1` `.webp` exists for Quantum Computing article) |
| `2387` | `2370` | `top-political-science-colleges-india` | `#2561` (`2026/06/Top-Political-Science-Colleges-in-India-Fees-Courses-Placements.webp`) | No | Unrecoverable on A & B (unused) |
| `2388` | `2370` | `top-political-science-colleges-india` | `#2561` (`2026/06/Top-Political-Science-Colleges-in-India-Fees-Courses-Placements.webp`) | No | Unrecoverable on A & B (unused) |

*(Note: `2386`, `2387`, `2388` do not point to alternative filenames via `original_image` (`null`); Disk A does contain `2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options.webp` without `-1`, which is a separate matched attachment for a different post and must NOT be treated as interchangeable with `2386`/`2387`.)*

---

## 3. Installation B Comparison (`D:\Geeta Edu\staging\wp-b-uploads\uploads`)

**All `8 / 8` expected `2026/01/` files exist on Installation B** with byte sizes matching `_wp_attachment_metadata.filesize` **100%**, along with all **`34`** of their generated thumbnail derivatives:

| `wpAttachmentId` | Relative Path | In A? | In B? | B Size (Matches DB?) | SHA-256 in Installation B | Identical SHA-256 in Installation A? | B Derivatives |
| ---: | :--- | :---: | :---: | ---: | :--- | :--- | :---: |
| `592` | `2026/01/MBA.webp.webp` | No | **Yes** | `96,724` (Exact) | `181d4d209db13b984a4eb429e78e7484f634588e28cb2642491e01c456b6c1ad` | None (`[]`) | `4` |
| `624` | `2026/01/WhatsApp-Image-2026-01-09-at-12.53.52-PM.jpeg` | No | **Yes** | `99,117` (Exact) | `49af75f5e14d2c39c1c27e8b73e6228c694b965c406311c8d3b583b8038614b7` | None (`[]`) | `4` |
| `638` | `2026/01/WhatsApp-Image-2026-01-10-at-12.36.21-PM.jpeg` | No | **Yes** | `71,033` (Exact) | `6b18a56c9a672424cd83acbe29df99a339a4fafff709bc145927b5e2aed5cc72` | None (`[]`) | `4` |
| `644` | `2026/01/WhatsApp-Image-2026-01-10-at-2.38.13-PM.jpeg` | No | **Yes** | `79,642` (Exact) | `9b5803a0753c9a938370772f80d41d58f7ac958de63162a6db166aa29faff3af` | None (`[]`) | `4` |
| `651` | `2026/01/indian-graduate-graduation-robe-with-diploma-university-campus-copy-space-1.jpg` | No | **Yes** | `45,279` (Exact) | `371368bf616eafe4e6e80c271d967d20b353238bc121f66d2b574d6739089048` | None (`[]`) | `4` |
| `654` | `2026/01/businesswomen-with-laptop-outdoor-cafe-1.jpg` | No | **Yes** | `90,425` (Exact) | `8807b9026812826b841d075e5bfe5136cb5c5d7e3241e8e928b10c4f5c995f25` | None (`[]`) | `6` |
| `665` | `2026/01/WhatsApp-Image-2026-01-12-at-4.08.54-PM.jpeg` | No | **Yes** | `89,253` (Exact) | `50731657e6e643d41d4a6860e94d1433399478595b2d672c969c5c64dd46dafe` | None (`[]`) | `4` |
| `670` | `2026/01/WhatsApp-Image-2026-01-12-at-4.18.05-PM.jpeg` | No | **Yes** | `86,716` (Exact) | `7f5495fc1f8cfba8705c74c9c20a2a34b18f43cc55afe1df5a01bd0cd4922e5f` | **`2026/01/WhatsApp-Image-2026-01-19-at-4.45.08-PM.jpeg`** (`#753`, same parent `#660`) | `4` |

**Non-recovery check on `2386`, `2387`, `2388`:** Confirmed `existsInB = false` for all 3 `2026/06/` files.  
**Security note on Installation B:** The tar listing for `wp_b_uploads` showed an unexpected PHP file (`uploads/terbyf3s2dvl.php`) at Installation B's uploads root; never execute or blindly bulk-copy Installation B's directory — recover **only** allowlisted attachment paths by exact relative path!

---

## 4. Remaining Genuine Orphans (`17` Files on Installation A)

After correcting the `30` false orphans (`65`: `8`, `710`: `11`, `2975`: `11`), only **`17`** files remain `unreferenced_orphan` on Disk A:
1. **`3` orphaned WordPress derivatives (missing primary `PhD-in-Management-3.webp`, `0` HTML references):**
   - `2026/07/PhD-in-Management-3-1200x675.webp` (`90,144` B)
   - `2026/07/PhD-in-Management-3-1200x900.webp` (`94,848` B)
   - `2026/07/PhD-in-Management-3-844x844.webp` (`63,496` B)
2. **`14` plugin / server artifacts (preserve in backup, exclude from `BlogMedia`):**
   - `cfdb7_uploads/index.php` (`30` B), `wpcf7_captcha/.htaccess` (`344` B), `wpcf7_uploads/.htaccess` (`152` B), `rank-math/*.xml` (`6` files), `wpcode/**` (`5` files).

---

## 5. Unresolved Cases & Recommended Importer Behavior

1. **Missing `2026/01/` (`592`..`670`):** Copy those exact `8` allowlisted files (plus their `34` derivatives if desired, never copying `terbyf3s2dvl.php`) from Installation B staging into the importer's media staging root so all `8` DB attachments import cleanly with `copyStatus = COPIED`.
2. **Missing `2026/06/` (`2386`, `2387`, `2388`):** Import their DB `BlogMedia` rows with `copyStatus = FAILED` (or `SKIPPED_MISSING_SOURCE`) and log an explicit warning — `0` posts reference them, so `0` broken images occur on the live blog.
3. **`-scaled` attachments (`65`, `710`, `2975`):** Copy both the `-scaled` primary file (`storageKey` / `publicPath`) and its sibling `original_image` / derivatives (`matched_original` + `matched_derivative`) cleanly into media storage.
4. **Orphan `PhD-in-Management-3-*.webp` (`3` files):** Preserve in backup archive; exclude from `BlogMedia` (`0` DB attachments, `0` HTML references).

---

## 6. Deliverables & Safety Verification Checklist

- **Files changed in migration tooling:**
  - [scripts/wordpress-migration/inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inventory-core.ts)
  - [scripts/wordpress-migration/media-inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/media-inventory-core.ts)
  - [scripts/wordpress-migration/inventory.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inventory.test.ts)
- **Tests executed:** `npx tsx scripts/wordpress-migration/inventory.test.ts` -> `[✓] All Phase 4 WordPress inventory & media scanner offline tests passed.` (exit code `0`, including full regression suite for `#65`, `#710`, `#2975` and anti-false-stem checks across both full metadata and legacy inventory shapes).
- **TypeScript validation:** `npx tsc --noEmit` -> Passed with exit code `0` and `0` errors.
- **All `30` false orphan classifications corrected?** **Yes** (`orphanedFilesCount` dropped from `47` to `17` on live `D:\Geeta Edu\staging\wp-a-uploads\uploads`).
- **Any database or media files modified?** **No** (`databaseAndMediaFilesModified: false`; all existing audit reports preserved).
