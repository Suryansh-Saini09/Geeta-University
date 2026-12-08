# Pre-Cutover Deep-Dive Audit Report: Geeta University

**Generated:** 2026-12-08  
**Old Production Site:** `https://geetauniversity.edu.in`  
**New Staging Site:** `https://mediumspringgreen-buffalo-633359.hostingersite.com`  
**Mode:** Strictly Read-Only Audit (Zero source code, database, or file modifications)

---

## Executive Verdict: **CONDITIONAL GO (Fix 11 Targeted Cutover Items First)**

All core pages—including all **9 newly migrated institutional pages**, all **11 Ph.D. root URLs**, all **7 SCBM MBA specializations**, all **80 SDG pages/topics**, and **GU Incubator**—return `HTTP 200` on staging, with **0 canonical/OG/sitemap staging-domain leaks**.  
Before flipping DNS (`geetauniversity.edu.in` → new server), resolve the **Critical Blockers** below (most notably broken case-sensitive / missing images, **45+4+22** rendered body legacy hotlinks, 2 broken SCBM program links, 4 missing statutory/brochure PDFs, and `/gu-incubator` `<title>` mismatch).

---

## 1. Dashboard Summary Metrics

| Audit Dimension | Count / Metric | Status |
| --- | :---: | --- |
| **Union Slugs Discovered (Old + New)** | `877` (`657` Old, `851` New) | Complete |
| **New Sitemap URLs (`/sitemap.xml`)** | `682` (`0` broken/3xx, `0` staging leaks) | PASS |
| **HTML Pages Leaking Staging Domain / `localhost`** | `0` (`0` canonical, `0` `og:url`, `0` HTML body) | PASS |
| **`TITLE_MISMATCH` Pages** | `1` (`/gu-incubator`: Old `"Geeta"` vs New `"GU Incubator..."`) | Action Required |
| **New-Only Duplicate / Extra Routes (`200`)** | `108` total (`11` `/departments/*`, `26` `/faculty/*`, BBA/B.Com shorthand aliases, blog pagination) | Review |
| **Broken Local Body Assets on Staging (`404`)** | `3` unique body URLs (`poonam.jpeg` ×11 pages, `default-banner.jpg` ×5 pages, `yashika-full.webp` ×1 page) + `2` BlogPost DB 404s | **CRITICAL** |
| **Broken Internal Page Links on Staging (`404`)** | `2` (`/programs/.../bba-entrepreneurship`, `/programs/.../bcom-advance-accounting`) | **CRITICAL** |
| **Rendered Body Legacy `<img>` Hotlinks (`geetauniversity.edu.in`)** | `45` non-blog images + `22` blog posts referencing `blog.geetauniversity.edu.in/.../placeholder.png` | **CRITICAL** |
| **Rendered Body Legacy Document Hotlinks (`<a>`)** | `5` (`GU-Brochure-2026-27.pdf`, `Campus_Food_Waste.docx`, `03-Soft-Copies...pdf`, `Admission-Guidelines-2025.pdf`) | **CRITICAL** |
| **Old-Site Documents Parity (`109` PDFs/XLSX)** | `101` OK, `4` Missing on New, `4` Hotlinked to Old | **CRITICAL** |
| **`/admin/media` "In Use" Bug** | Shows `27` vs Actual `2,176` (`98.76%` undercount) | High Risk |
| **Disk Files Missing From `publicMediaManifest.json`** | `81` files (`2,584` on `public/` vs `2,447` in manifest + `90` DB rows) | Medium |
| **Unused Disk Files / Oversized Images (>500 KB)** | `375` unused files (`96.26 MB`), `148` images `>500 KB` (up to `9.27 MB`) | Optimization |

---

## 2. Pillar 1 Findings: URL, Title, Redirect & SEO Cutover Hygiene

### 2.1 Verification of Recently Migrated Sections
- **9 Non-SDG Institutional Pages (`9/9 EXACT_MATCH`):** `/about-geeta-university`, `/admissions`, `/institutional-social-responsibility`, `/leadership`, `/map`, `/national-and-international-conferences`, `/skill-centre`, `/technical-events`, and `/vision-and-mission` all return **HTTP 200**, match `Old_Title` **character-for-character**, and declare clean `https://geetauniversity.edu.in/<slug>` canonicals.
- **80 SDG Pages (`/sdg` & `/sdg/*`):** `80/80` return **HTTP 200** on staging (`73 EXACT_MATCH`, plus `7` pages that matched `/sdg/*` on staging while `geetauniversity.edu.in` intermittently returned HTTP `500` during the crawl).
- **GU Incubator (`/gu-incubator`):** Old and new both return **HTTP 200** with matching `H1` (`"Where ideas begin. Where startups grow."`).
  - **Only `TITLE_MISMATCH` on the entire site:** Old `<title>` is `"Geeta"` (unfinished on old site) vs New `<title>` `"GU Incubator | Entrepreneurship & Innovation | Geeta University"`. **Decision needed:** keep the richer SEO `<title>` or revert to `"Geeta"`.
  - Alternative slugs (`/incubator`, `/incubation`, `/iedc`) return `404` on both Old and New.
- **Ph.D. Root URLs (`/phd` & 11 active `/phd-*`):** All `12` return **HTTP 200 `EXACT_MATCH`**. (`/phd-admissions-2025` is `200` on New; Old returned `500` during crawl).
- **SCBM MBA Specializations:** All 7 SCBM MBA specializations match **HTTP 200 `EXACT_MATCH`** under `/programs/school-of-commerce-and-business-management/*`.

### 2.2 Remaining Redirects, Robots & Duplicate Routes
- **`robots.txt` on Staging (Expected Pre-Cutover, Must Flip at Launch):** Staging serves `User-agent: Googlebot Disallow: /`. **Cutover Reminder:** Ensure production domain config enables `Allow: /` + `Sitemap: https://geetauniversity.edu.in/sitemap.xml` when DNS points to production.
- **Redirects (`REDIRECTED_ON_NEW` / `UNKNOWN`):**
  - `/programs/school-of-computer-science-and-engineering/niat-upskilling` -> `308` redirect on New to parent school (`/programs/school-of-computer-science-and-engineering`) while Old still serves `200` (`Old_Title: "B.Tech CSE with NIAT Upskilling | Industry-Ready Tech Program"`).
  - `/programs/geeta-institute-of-pharmacy/m-pharmacy-in-pharmaceutical-chemistry`, `.../m-pharmacy-in-pharmacology`, and `.../mba-executive` intentionally `308` redirect on New (`404` on Old).
- **`REDIRECTED_ON_OLD` (`531` rows):** `523` are benign trailing-slash self-redirects on WordPress `/blog/.../` URLs; **`530/531` have `Title_Exact_Match = YES`** (the remaining `1` was `Database Error` on Old `/blog/career-opportunities-after-b-com`).
- **`NEW_ONLY` Duplicate / Alias Routes (`108`):** Includes `11` `/departments/*` routes (alongside `/programs/<school>`), `26` `/faculty/*` routes, shorthand BBA/B.Com/law aliases (`/programs/.../bba-hrm`, `.../ba-llb`, `.../bba-llb`, `/programs/.../bsc-psychology`), `/programs/school-of-commerce-and-business-management/mba`, `/programs/sp-bansal-school-of-business`, and blog author/category/pagination archives. Verify intended canonical tags on `/departments/*` vs `/programs/*`.

---

## 3. Critical Blockers (Must Fix Before DNS Cutover)

### Blocker 1 — Broken Images (`HTTP 404`) Currently Rendering on Staging
1. **`/programs/commerce/scbm faculty/poonam.jpeg` (`404` on 11 Commerce/MBA/Ph.D. pages):**
   - **Root Cause:** Linux Hostinger is case-sensitive; the file in `public/programs/commerce/scbm faculty/` is named `Poonam.jpeg` (capital `P`), while DB/code requests lowercase `poonam.jpeg`.
2. **`/programs/default-banner.jpg` (`404` on 5 Program pages):**
   - Appears on `/programs/geeta-global-law-school/ba-llb`, `bba-llb`, `/programs/school-of-commerce-and-business-management/mba`, `mcom`, `/programs/sp-bansal-school-of-business/mba`.
3. **`/programs/hotel-management/yashika-full.webp` (`404`):**
   - Appears on `/programs/school-of-hospitality-and-hotel-management/diploma-in-hotel-management`.
4. **DB / Blog Broken References (`40` non-blog DB URLs + `2` BlogPost URLs returning `404`):**
   - `Program:bsc-nursing` references non-existent `/images/programs/default-hero.webp` (`404`).
   - `Department:school-of-agricultural-studies` references `/programs/agriculture/testimonial-deepanshu.webp` (`404`).
   - `PageSection:placements.student_stories` + `Testimonial` records still reference missing `/home/manik.jpg`, `/home/monty.jpg`, `/home/parikshit.jpg`, `/home/rahul.jpg`, `/home/riya.jpg`, `/home/shantanu.jpg`, `/home/vaibhav.jpg`, `/home/yakshup.jpeg` (`404`).
   - `PageSection:cuet.testimonials` references missing `/uploads/all/1897..1903/conversions/*.jpg` (`404`).
   - `BlogPost:jee-advanced-2026-result` references missing `/documents/result2026pressrelease.pdf` (`404`).
   - `BlogPost:what-marvel-superheroes-study-in-top-10-engineering-colleges-in-delhi-ncr` references missing `/blog/wp-content/uploads/2026/04/1920px-marvels_the_avengers_logo.svg` (`404`).

### Blocker 2 — Broken Internal Page Links (`HTTP 404`)
Two active links on `/programs/school-of-commerce-and-business-management` (and `/school-of-commerce-and-business-management`) lead to `404` routes:
- `/programs/school-of-commerce-and-business-management/bba-entrepreneurship` (`404`)
- `/programs/school-of-commerce-and-business-management/bcom-advance-accounting` (`404`)

### Blocker 3 — Rendered Body Legacy Hotlinks Still Pointing to `geetauniversity.edu.in`
Even though `<meta og:image>` tags properly resolve via `metadataBase` to `https://geetauniversity.edu.in/...`, **actual rendered `<body>` `<img>` and `<a href>` elements** on staging still pull from the old Laravel server (or old `blog.geetauniversity.edu.in`):
- **`/edge/gth` (17 `<img>` URLs):** `2877`, `2904`, `2905`, `2908` mentor photos (which actually already exist locally under `/edge/gth/...`!) plus `3043..3056` hackathon/gallery JPGs.
- **`/programs/school-of-agricultural-studies` (10 partner logos):** `2157..2167` (`Bayer.png`, `syngenta.png`, `patanjali.png`, etc.).
- **`/programs/sp-bansal-school-of-business` & `/spbsb` (9 images):** `sp1..sp5.webp`, `Manik.jpg-full.webp`, `rahul.jpg-full.webp`, `srishti.webp`, `arvind.webp`.
- **`/programs/school-of-computer-science-and-engineering` (5 images):** `cr-1/2/4/6/8-full.webp`.
- **`/phd-management` (4 student images):** `2493..2496/conversions/*-full.webp`.
- **Published `BlogPost` HTML (`22` posts):** Reference `https://blog.geetauniversity.edu.in/wp-content/plugins/elementor/assets/images/placeholder.png`, plus `/blog/phd-university-in-delhi` linking `https://geetauniversity.edu.in/uploads/all/1229/Admission-Guidelines-2025.pdf`.
- **4 Body Document Links (`<a>`) Hotlinking Old Site:**
  - `/ugc` -> `https://geetauniversity.edu.in/public/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf` (Note: `PageSection:ugc.documents` has `/public/` prefix bug).
  - `/sdg/zero-hunger/campus-food-waste` -> `https://geetauniversity.edu.in/uploads/all/3078/Geeta_University_Campus_Food_Waste.docx`.
  - `/programs/school-of-commerce-and-business-management` & `/spbsb` -> `https://geetauniversity.edu.in/uploads/all/1892/GU-Brochure-2026-27.pdf` (this PDF is already in `public/uploads/all/1892/GU-Brochure-2026-27.pdf` — just switch the URL to relative!).
  - `/blog/phd-university-in-delhi` -> `https://geetauniversity.edu.in/uploads/all/1229/Admission-Guidelines-2025.pdf`.

### Blocker 4 — 4 Missing Old-Site Statutory & Brochure PDFs
Out of **109** unique documents linked on `geetauniversity.edu.in`, **101** are live (`200`) on staging and **4** are hotlinked, while **4 are missing (`404`) from staging**:
1. `GEETA_UNIVERSITY_UGC_APPROVAL.pdf` (linked in old footer across site)
2. `Notification--finance-committee.pdf` (note double hyphen vs `/uploads/cms/media/library/notification-finance-committee.pdf` single hyphen — verify alias/link)
3. `Geeta-University-Sports-Policy.pdf` (linked on `/about-us`)
4. `GU-Brochure-25-26.pdf` (linked on old School of CSE pages)

---

## 4. Pillar 3 Findings: 4-Way Media & Storage Inventory

- **Layer A (`public/` disk):** `2,584` files
- **Layer A2 (`publicMediaManifest.json`):** `2,447` files (**81** `public/` files missing from both manifest and `MediaAsset`, including SDG PDFs `/uploads/all/3027..3037/*`, `/uploads/all/1203/ICC_Report.xlsx`, and `/edge/gth/*` mentor images)
- **Layer B (Hostinger `MEDIA_STORAGE_ROOT` vs Local `storage/media`):** Local dev `storage/media` holds `14` test/dev files, whereas production Hostinger `$MEDIA_STORAGE_ROOT` (`/home/u232028417/media_storage`) actively serves **`367`** `/blog/wp-content/uploads/*` files and CMS uploads at HTTP `200`. Run `bash scripts/cutover-audit/inventory-hostinger-storage.sh` over Hostinger SSH before cutover to snapshot `$MEDIA_STORAGE_ROOT`.
- **Layer C (MariaDB):** `90` `MediaAsset` rows (`0` ghost rows), `439` `BlogMedia` rows, **`2,505`** unique asset URLs referenced across all DB tables/JSON columns.
- **Layer D (`src/` code):** `2,137` unique asset URLs referenced across `src/`.
- **Waste & Performance:** `375` files (`96.26 MB`) on disk are completely unreferenced anywhere in DB or `src/`, and `148` images exceed `500 KB` (largest: `9.27 MB`, `6.11 MB`, `3.23 MB`).

---

## 5. Pillar 4 Summary (`IN USE: 27` Root Cause)

Full technical analysis is documented in [05-media-picker-and-library-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/05-media-picker-and-library-audit.md). Briefly: `getUnifiedMediaCatalog()` computes `usageCount` **exclusively** from 6 Prisma foreign-key relations (`MediaAsset._count`), completely ignoring JSON blobs (`PageSection`, `Page`, `Program`, `Department`), string URL models (`Recruiter`, `AwardRanking`, `LeadershipMember`, `Testimonial`, `GovernanceDocument`), `BlogPost`, and `src/` code references — turning **2,176** genuinely active catalog assets into **"In Use: 27"**.

---

## 6. Deliverable Index (`audit-reports/full-cutover-audit/`)

- [00-EXECUTIVE-CUTOVER-REPORT.md](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/00-EXECUTIVE-CUTOVER-REPORT.md)
- [01-url-title-parity.csv](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/01-url-title-parity.csv) (`877` union URLs with HTTP status, redirect chains, `<title>`, H1, descriptions, canonical & staging-leak flags)
- [02-broken-and-legacy-assets.csv](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/02-broken-and-legacy-assets.csv) (Cleaned body `<img>`/`<a>` hotlinks, staging `404` assets, and broken internal links)
- [03-old-vs-new-documents-parity.csv](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/03-old-vs-new-documents-parity.csv) (`109` old-site PDF/XLSX/DOCX parity checks)
- [04-media-4way-reconciliation.csv](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/04-media-4way-reconciliation.csv) (`3,131` entries reconciled across `public/`, `publicMediaManifest.json`, `storage/media`, `MediaAsset`, `BlogMedia`, DB tables/JSON, `src/`, and staging HTTP status)
- [05-media-picker-and-library-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/full-cutover-audit/05-media-picker-and-library-audit.md)
- Hostinger SSH helper: [inventory-hostinger-storage.sh](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/cutover-audit/inventory-hostinger-storage.sh)
