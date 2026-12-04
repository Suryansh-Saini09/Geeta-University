# Phase 6F.3 — Local Blog End-to-End QA & Stabilization Report

**Date:** December 3, 2026  
**Scope:** Local end-to-end verification and stabilization of the Next.js Geeta University blog against the isolated local rehearsal database (`127.0.0.1:3307/u232028417_Geeta_Next`) and rehearsal media root (`D:\Geeta Edu\staging\db-rehearsal\media-storage`).  
**Server Verified:** `http://localhost:3000` (local rehearsal Next.js dev server started by the user with Docker-backed rehearsal database and media storage).  
**Production / WordPress Impact:** Zero access or modifications to production databases, WordPress databases, `.env`, `.env.local`, Prisma schema/migrations, or rehearsal media files.

---

## 1. Executive Summary

| Area | Status | Notes |
| --- | --- | --- |
| Blog Homepage & Pagination (`/blog`, `/blog/page/*`) | **PASS** | `34` pages (`12` posts/page), `/blog/page/1` -> `308` `/blog`, non-overlapping Page 1/Page 2, `page/0`, `page/35`, `page/999`, `page/bad` -> `404`. |
| Core & Editorial Article Rendering | **PASS** | `#682`, `#2324`, `#2346`, `#2375`, `#3101`, `#2612`, plus `120+` sampled articles returned `200`; `<iframe>` stripped; `[VERIFY]` intact (`4` in `#2324`, `1` in `#2346`). |
| Categories & Tag Archives | **PASS** | All `37` public categories returned `200` (`index, follow`); `/blog/category/law/page/2` non-overlapping; tags `noindex, follow`; nonexistent category/tag -> `404`. |
| Draft & Scheduled Post Exclusion | **PASS** | All `6` imported draft slugs returned `404` and were absent from `/sitemap.xml`. |
| Media Delivery & Compatibility Route | **PASS** | `33/33` rendered `<img>` URLs and all direct `/blog/wp-content/uploads/...` compatibility routes (incl. `-scaled`, derivatives, shared-key pairs) returned `200`; `#2386` -> `404`; conditional `ETag` -> `304`. |
| SEO, Metadata, Sitemap & Structured Data | **PASS** | Entity double-escaping bug (`&amp;amp;`) discovered & fixed; canonicals, `robots`, `BlogPosting`/`BreadcrumbList`/`FAQPage` JSON-LD, `/sitemap.xml` (`589` URLs; `443` blog URLs), `/robots.txt` verified. |
| Visual Viewport & Interactive Chrome Inspection (`375px`–`1440px`) | **NOT TESTED** | Automated browser subagent failed to attach to Chrome (`DevToolsActivePort` missing / Chrome remote debugging disabled). Structural & CSS rules verified via HTML/CSS code inspection and DOM HTML checks. |
| Offline & Unit Regression Suites (9 checks) | **PASS** | Re-run after final edit: `prisma validate`, `tsc --noEmit`, and all `7` test suites passed (`0` failures). |

**Known Content Limitations (Pre-Cutover Editorial Action Required):**
- Post `#682` (`/blog/what-does-llm-degree-stand-for`): legacy `<iframe>` embed safely stripped; review/replace video link or editorial block post-cutover (`KNOWN CONTENT LIMITATION`).
- Post `#2324` (`/blog/civil-engineering-specializations-after-btech`): `4` editorial `[VERIFY]` markers preserved verbatim (`KNOWN CONTENT LIMITATION`).
- Post `#2346` (`/blog/construction-technology-and-management-career-options`): `1` editorial `[VERIFY]` marker preserved verbatim (`KNOWN CONTENT LIMITATION`).
- Attachment `#2386` (`2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp`): `MISSING_SOURCE` on rehearsal disk (`404`); associated article `/blog/best-quantum-computing-degree-in-delhi-ncr` renders `200` with `0` broken images (`KNOWN CONTENT LIMITATION`).

---

## 2. Environment & Safety Verification

- **Database isolation:** Agent shell had no `DATABASE_URL` or `REHEARSAL_*` environment variables pointing to remote hosts; `.env` and `.env.local` were left untouched. All live HTTP requests targeted `http://localhost:3000` running against the local Docker rehearsal MariaDB (`u232028417_Geeta_Next`).
- **Disk media verification (read-only):** Checked `D:\Geeta Edu\staging\db-rehearsal\media-storage\blog-uploads` directly:
  - `2025\09\photo-1448932223592-d1fc686e76ea-scaled.jpg` (`370,224` bytes) — **FOUND**
  - `2025\09\photo-1448932223592-d1fc686e76ea-300x200.jpg` (`15,671` bytes) — **FOUND**
  - `2026\06\jobs-for-journalism-and-mass-communication.webp` (`94,502` bytes) — **FOUND**
  - `2026\09\Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` (`74,530` bytes) — **FOUND**
  - `2026\06\Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp` (`#2386`) — **MISSING** (expected `MISSING_SOURCE`).
- **Scope compliance:** No Prisma schema changes, no DB migrations, no `--apply` or `--copy-media` runs, and no unrelated files altered.

---

## 3. Defects Found & Fixes Applied During Phase 6F.3

### Defect 1 — WordPress HTML Entities Double-Escaped (`&amp;amp;`) in Titles, Categories & SEO Metadata (`FIXED -> PASS`)
- **Discovery:** Initial live HTML audit across `37` categories and `120` sampled articles revealed WordPress stores HTML entities (`&amp;`, `&#038;`, `&#8217;`, etc.) in plain-text database columns (`wp_terms.name`, `wp_posts.post_title`, Rank Math `seoTitle`, `ogTitle`, etc.). React and Next.js Metadata API automatically HTML-escape plain strings, causing `&amp;` in the database to render as `&amp;amp;` in `<title>`, `<meta property="og:title">`, and `<h1>` / category pills (observed on **3 of 37 categories** — `/blog/category/hotel-management`, `/blog/category/humanities-social-science`, `/blog/category/nutrition-dietetics` — and **30 of 120 sampled articles**, including `/blog/what-does-llm-degree-stand-for` and `/blog/bca-in-cyber-security`).
- **Fix applied:**
  1. Replaced the private `decodeBasicHtmlEntities` helper in `src/lib/security/blogHtmlSanitizer.ts` with a single-pass, lookup-table `decodeBlogHtmlEntities()` export covering `&nbsp;`, `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&lsquo;`, `&rsquo;`, `&ldquo;`, `&rdquo;`, `&ndash;`, `&mdash;`, `&hellip;`, decimal `&#NNN;`, and hex `&#xHHH;` (without double-decoding sequences like `&amp;lt;` and without decoding sanitized HTML body markup).
  2. Re-exported `decodeBlogHtmlEntities` and added `decodeOptionalBlogText()` in `src/lib/blog/blogContent.ts`, reusing it inside `stripHtmlToPlainText()`.
  3. Applied `decodeBlogHtmlEntities` / `decodeOptionalBlogText` / `stripHtmlToPlainText` at mapping boundaries in `src/server/services/blog.ts`, `src/server/services/blogTaxonomy.ts`, and `src/lib/blog/blogMedia.ts` (`altText`, `caption`).
  4. Added automated regression test `#11` in `scripts/wordpress-migration/blog-rendering.test.ts`.
- **Re-verification after fix:**
  - Re-scanned all `37` categories and `120` articles plus `14` flagship routes via `post_edit_e2e.mjs`: **0** occurrences of `&amp;amp;` remain (e.g., `/blog/category/hotel-management` now emits `School of Hospitality &amp; Hotel Management`, `/blog/what-does-llm-degree-stand-for` emits `Course, Duration &amp; Careers`).

---

## 4. Blog Homepage & Pagination Verification

| Route / Check | Result | Status | Observed Details |
| --- | --- | --- | --- |
| `GET /blog` | `200` | **PASS** | Renders `12` article cards, `37` category pills, pagination links up to `/blog/page/34`, `mainCount: 1`. |
| `GET /blog/page/1` | `308` | **PASS** | Redirects cleanly to `/blog` (`Location: /blog`). |
| `GET /blog/page/2` | `200` | **PASS** | Renders `12` posts; `"Page 2 of 34"`; **0 overlapping post slugs** with Page 1. |
| `GET /blog/page/34` | `200` | **PASS** | Last valid archive page renders `200`. |
| `GET /blog/page/35` | `404` | **PASS** | Out-of-range page beyond total pages (`34`) returns `404`. |
| `GET /blog/page/0`, `/blog/page/999`, `/blog/page/bad` | `404` | **PASS** | Invalid / out-of-range pagination routes all fail closed with `404`. |

---

## 5. Individual Article Rendering & Editorial Content Verification

| Article URL | WP ID / Purpose | HTTP Status | Findings & Classification |
| --- | --- | --- | --- |
| `/blog/what-does-llm-degree-stand-for` | `#682` (`<iframe>` embed + ToC) | `200` | **PASS** (`KNOWN CONTENT LIMITATION` for stripped embed): `0` `<iframe>` tags in DOM, ToC heading section present, `0` `[VERIFY]`, `0` broken images, `0` non-JSON-LD `<script>` tags. |
| `/blog/civil-engineering-specializations-after-btech` | `#2324` (`[VERIFY]` x4) | `200` | **PASS** (`KNOWN CONTENT LIMITATION` for `[VERIFY]` markers): All `4` `[VERIFY]` markers preserved intact in article prose (`proseVerifyCount: 4`), ToC + FAQ + `FAQPage` JSON-LD present, `0` broken images. |
| `/blog/construction-technology-and-management-career-options` | `#2346` (`[VERIFY]` x1) | `200` | **PASS** (`KNOWN CONTENT LIMITATION` for `[VERIFY]` marker): `1` `[VERIFY]` marker preserved intact in article prose (`proseVerifyCount: 1`), ToC + FAQ + `FAQPage` JSON-LD present, `0` broken images. |
| `/blog/jobs-for-journalism-and-mass-communication` | `#2375` (shared key `2376/2460`) | `200` | **PASS**: Hero & OG reference `/blog/wp-content/uploads/2026/06/jobs-for-journalism-and-mass-communication.webp`, loads `200`, `FAQPage` JSON-LD present. |
| `/blog/top-hotel-management-colleges-in-delhi-haryana` | `#3101` (shared key `3107/3125`) | `200` | **PASS**: Hero & OG reference `/blog/wp-content/uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp`, loads `200`, `&amp;amp;` fixed. |
| `/blog/best-quantum-computing-degree-in-delhi-ncr` | Missing attachment `#2386` post | `200` | **PASS**: Renders clean featured hero WebP (`brokenImgCount: 0`), `0` failed images. |
| `/blog/mba-supply-chain-management-syllabus` | Wide curriculum table + ToC + FAQ | `200` | **PASS** (DOM/CSS): Table rendered inside `.prose` (`display: block; max-width: 100%; overflow-x: auto;`), ToC + FAQ present, `0` broken images. |
| `/blog/private-colleges-with-highest-placement` | Recent published post + FAQ + ToC | `200` | **PASS**: Renders clean hero, related posts, ToC, `Organization` + `BlogPosting` + `BreadcrumbList` + `FAQPage` JSON-LD. |
| Additional published sample batch (`120+` sitemap slugs inspected) | Cross-check `[ez-toc]`, scripts, `onerror=`, entities, inline `<img>` | `200` | **PASS**: `0` raw `[ez-toc` shortcodes leaked, `0` `onerror=` handlers, `0` non-JSON-LD `<script>` tags inside `<article>`, `0` remote `blog.geetauniversity.edu.in` `<img>` or `og:image` leaks. |

*Note on inline body `<img>` tags:* A scan across all `405` published article pages found `0` inline `<img>` tags inside the `.prose` body HTML (`inlinePostsCount: 0`); blog imagery in the imported corpus is attached via `featuredMedia` (verified working across hero, card derivatives, and OG tags).

---

## 6. Category & Tag Archives Verification

- **Category archives:** All `37` non-empty categories linked on `/blog` returned `200` with `robots="index, follow"`; `/blog/category/hotel-management` / `nutrition-dietetics` / `humanities-social-science` ampersands fixed; `/blog/category/law/page/1` -> `308` `/blog/category/law`; `/blog/category/law/page/2` -> `200` with `12` posts and **0 overlapping slugs** with Page 1.
- **Empty category check:** All `37` public categories returned in navigation and `/sitemap.xml` have at least 1 published post (`_count.posts > 0`). No empty public category existed in the rehearsal corpus; `noindex, follow` behavior for empty categories (`hasPublishedPosts: false`) is enforced in `src/lib/blog/blogMetadata.ts` and verified offline in `blog-rendering.test.ts`.
- **Invalid category (`GET /blog/category/nonexistent-category-xyz`):** Returned `404` (**PASS**).
- **Tag archives (`GET /blog/tag/civil-engineering-specializations-after-b-tech`, `GET /blog/tag/uncategorized`):** Returned `200` with `robots="noindex, follow"` (`page/1` -> `308`, out-of-range `page/2` -> `404`) (**PASS**).
- **Multi-page tag pagination live route:** None of the discovered live tags exceeded `12` posts (`uncategorized` held `7` among scanned posts -> `page/2` returned `404`). Category `page/2` pagination and `parseBlogPageNumber` logic were verified live (`law/page/2`) and via offline tests.
- **Invalid tag (`GET /blog/tag/nonexistent-tag-xyz`):** Returned `404` (**PASS**).

---

## 7. Draft & Scheduled Post Exclusion Verification

All `6` draft posts imported with `DRAFT` status were tested both by direct HTTP request and by `/sitemap.xml` search:

| Draft Slug | Direct HTTP Status | Present in `/sitemap.xml` | Result |
| --- | --- | --- | --- |
| `/blog/draft-wp-2062` | `404` | `false` | **PASS** |
| `/blog/best-university-for-b-pharmacy-india` | `404` | `false` | **PASS** |
| `/blog/cybersecurity-courses-in-delhi-your-path-to-a-high-paying-it-career-wp-2661` | `404` | `false` | **PASS** |
| `/blog/bsc-agriculture-colleges` | `404` | `false` | **PASS** |
| `/blog/phd-in-hr-management-the-complete-guide-to-phd-in-human-resource-management-at-geeta-university-wp-2812` | `404` | `false` | **PASS** |
| `/blog/bsc-agriculture-top-colleges-how-to-choose-the-right-university-for-your-farming-career-wp-2970` | `404` | `false` | **PASS** |

---

## 8. Legacy Media Compatibility & Image Delivery Verification

| Target URL | `GET` / `HEAD` | Content-Type | Cache-Control & Security Headers | `If-None-Match` (`304`) | Result |
| --- | --- | --- | --- | --- | --- |
| `/blog/wp-content/uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` | `200` / `200` (`94,502` B) | `image/webp` | `public, max-age=86400, stale-while-revalidate=604800`, `ETag`, `Last-Modified`, `X-Content-Type-Options: nosniff` | `304` | **PASS** |
| `/blog/wp-content/uploads/2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` | `200` / `200` (`74,530` B) | `image/webp` | Same as above (`ETag` + `Last-Modified` + `nosniff`) | `304` | **PASS** |
| `/blog/wp-content/uploads/2025/09/photo-1448932223592-d1fc686e76ea-scaled.jpg` | `200` / `200` (`370,224` B) | `image/jpeg` | Same as above (`ETag` + `Last-Modified` + `nosniff`) | `304` | **PASS** |
| `/blog/wp-content/uploads/2025/09/photo-1448932223592-d1fc686e76ea-300x200.jpg` | `200` / `200` (`15,671` B) | `image/jpeg` | Same as above (`ETag` + `Last-Modified` + `nosniff`) | `304` | **PASS** |
| `/blog/wp-content/uploads/2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp` (`#2386`) | `404` / `404` (`9` B) | `text/plain; charset=utf-8` | `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` | N/A | **PASS** |
| `/blog/wp-content/uploads/2026/06/does-not-exist-12345.webp` | `404` / `404` (`9` B) | `text/plain; charset=utf-8` | `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` | N/A | **PASS** |
| `/blog/wp-content/uploads/../../etc/passwd` | `404` / `404` | `text/html; charset=utf-8` | Normalized cleanly before matching route (`404`; direct handler traversal `400` covered in unit suite `blog-media-route.test.ts`). | N/A | **PASS** |
| `33` unique rendered `_next/image` URLs sampled across `/blog` + articles | `33/33` HTTP `200` | image/* | Decoded URL parameters loaded without failure. | N/A | **PASS** |

---

## 9. SEO, Sitemap, Robots & Structured Data Verification

- **Metadata & Canonicals:** Verified unique `<title>`, `<meta name="description">`, `<link rel="canonical">` (`https://geetauniversity.edu.in/blog...`), OpenGraph, and Twitter cards across homepage, paginated pages, articles, categories, and tags. Zero `blog.geetauniversity.edu.in` `og:image` leaks detected.
- **Structured Data (`application/ld+json`):** Validated parseable JSON-LD graphs on articles (`Organization`, `BlogPosting`, `BreadcrumbList`, plus `FAQPage` where `_post_faqs` is populated) and archive `BreadcrumbList`.
- **`GET /sitemap.xml` (`200`, `application/xml`):**
  - `589` total URLs = `146` existing non-blog site routes + `443` blog URLs (`1` `/blog` root + `37` non-empty categories + `405` published posts).
  - Strictly excludes `6` drafts, all tag archives (`0` tag URLs), and all paginated `/page/*` URLs (`0` pagination URLs).
- **`GET /robots.txt` (`200`):** Allows `/` (including `/blog` and `/blog/wp-content/uploads/`), disallows `/admin`, `/admin/`, `/api/`, declares `Host: geetauniversity.edu.in` and `Sitemap: https://geetauniversity.edu.in/sitemap.xml`.

---

## 10. Responsive Layout, Chrome & Visual Browser QA (`375px` – `1440px`)

- **Live Chrome DevTools Browser Inspection:** **NOT TESTED** — Invoking the `browser` subagent failed because Chrome remote debugging was unavailable on the local machine (`Could not find DevToolsActivePort at C:\Users\Dell\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`).
- **Automated HTML/CSS Structural Verification Performed (`PASS` on structural checks):**
  - Single `<main>` confirmed across `/blog`, paginated pages, articles, categories, and tags (`mainCount === 1`, zero nested `<main>`).
  - ToC anchor offset (`scroll-margin-top: 136px` in `src/components/blog/BlogArticleContent.module.css`) and sticky desktop sidebar (`lg:sticky lg:top-32` in `src/components/blog/BlogTableOfContents.tsx`) verified in CSS relative to the `~118px` fixed `Navbar` spacer (`.gu-navbar-spacer`).
  - Table overflow containment (`display: block; width: 100%; max-width: 100%; overflow-x: auto;`) verified in `BlogArticleContent.module.css`.
  - Responsive image constraints (`aspect-[16/9]` + `object-cover` or `h-auto max-w-full`) verified in `BlogFeaturedImage.tsx` and `BlogArticleContent.module.css`.
- **Observation from CSS Audit (`globals.css`):** At tablet/laptop widths (`768px–1380px`), `src/app/globals.css` applies `padding-left: 48px !important` to `main section > [class*="max-w-"]` for the `28px` fixed `FloatingSocialBar`. `BlogArticleHeader` renders `<header>` rather than `<section>`, so its `px-4 sm:px-6 lg:px-8` inner container has `24px`/`32px` left padding rather than `48px`; visual inspection at `768px` and `1024px` should confirm whether `FloatingSocialBar` sits close to the breadcrumb edge in `BlogArticleHeader` (**NOT TESTED visually due to Chrome DevTools unavailability**).

---

## 11. Regression Test Suite Results (Re-Run After Final Edit)

All 9 commands passed with exit code `0` after the final Phase 6F.3 code changes:

| # | Command | Result | Summary |
| --- | --- | --- | --- |
| 1 | `npx prisma validate` | **PASS** (`EXIT=0`) | Schema at `prisma\schema.prisma` valid. |
| 2 | `npx tsc --noEmit` | **PASS** (`EXIT=0`) | Zero TypeScript errors. |
| 3 | `npx tsx scripts/wordpress-migration/blog-rendering.test.ts` | **PASS** (`11/11`) | Includes new test `#11` for single-pass WP HTML entity decoding. |
| 4 | `npx tsx scripts/wordpress-migration/blog-media-route.test.ts` | **PASS** (`18/18`) | Media resolution, MIME/CSP, symlink security, ETag/Last-Modified/Range, DB 500 opacity. |
| 5 | `npx tsx scripts/wordpress-migration/importer.test.ts` | **PASS** (`28/28`) | Safety guards, taxonomy/SEO/FAQ mapping, shared `storageKey` handling. |
| 6 | `npx tsx scripts/wordpress-migration/verify-media-storage.test.ts` | **PASS** (`4/4`) | Rehearsal storage integrity checks. |
| 7 | `npx tsx scripts/wordpress-migration/inventory.test.ts` | **PASS** (`EXIT=0`) | WordPress inventory & media scanner suite. |
| 8 | `npx tsx scripts/testStorageAndManifest.ts` | **PASS** (`19/19`) | Storage key sanitization & manifest integrity. |
| 9 | `npx tsx scripts/testHtmlSanitization.ts` | **PASS** (`11/11`) | General CMS XSS sanitization unchanged. |

---

## 12. Modified Application & Test Files (Phase 6F.3)

- `src/lib/security/blogHtmlSanitizer.ts` — Exported single-pass `decodeBlogHtmlEntities()` with extended named + numeric entity support and reused it in heading extraction.
- `src/lib/blog/blogContent.ts` — Re-exported `decodeBlogHtmlEntities()`, added `decodeOptionalBlogText()`, and refactored `stripHtmlToPlainText()` to share the single helper.
- `src/lib/blog/blogMedia.ts` — Decoded `altText` and `caption` entities via `decodeBlogHtmlEntities()`.
- `src/server/services/blog.ts` — Decoded post titles, stripped/decoded excerpts, author names, term badges, SEO/social metadata, and `BlogSettings` text fields.
- `src/server/services/blogTaxonomy.ts` — Decoded category/tag names, descriptions, `seoTitle`, and `seoDescription`.
- `scripts/wordpress-migration/blog-rendering.test.ts` — Added test `#11` covering single-pass HTML entity decoding across plain text and post metadata.
