# Geeta University Pre-Cutover Security, Media & SEO Parity Audit Report

**Audit Date:** 2026-12-29  
**Target Codebase:** `d:\Geeta Edu\projects\Geeta-University` (Next.js `16.4.6` App Router + Prisma `6.19.3` / MariaDB)  
**Staging Target:** `https://mediumspringgreen-buffalo-633359.hostingersite.com`  
**Legacy Comparison Target:** `https://geetauniversity.edu.in`  
**Compliance Baseline:** OWASP Top 10:2025 & OWASP ASVS 5.0.0 Level 2  
**Mode:** 100% Read-Only (zero modifications to application code, config, `.env*`, or database)

---

## Executive Verdict: **CONDITIONAL NO-GO (Fix P0 Cutover Blockers Before DNS Cutover)**

The application exhibits strong core security engineering in several areas: Prisma tagged-template queries with zero `$queryRawUnsafe` calls, robust filesystem traversal and symlink confinement (`lstat` segment walk + `realpath` containment + `O_NOFOLLOW`) in `src/server/media/provider.ts`, consistent `requireAdminSession()` + `assertPermission()` enforcement across `129` Server Actions, clean `sanitize-html` sanitization in `htmlSanitizer.ts` and `blogHtmlSanitizer.ts`, and `0` broken local staging assets across `1,757` checked assets.

However, **6 critical/high pre-cutover issues** must be addressed prior to DNS cutover:
1. **Live staging `/robots.txt` blocks Googlebot (`Disallow: /`)**, overriding `src/app/robots.ts` (`server: hcdn`).
2. **Legacy hotlinks & staging-hostname leaks remain active** across live DOM (`cr-8-(1)-full.webp` on CSE / School of Engineering, 5 `blog.geetauniversity.edu.in` links), MariaDB (`scholarship.hero` & `SeoMetadata` storing `mediumspringgreen-buffalo-633359.hostingersite.com/...`; `Department.body`/`.translations` holding `geetauniversity.edu.in/uploads/...`), and `src/data/` fallback files (`76` URLs), plus **5 legacy sitemap PDFs returning `404`**.
3. **Node.js `v22.22.0` (observed locally)** sits below the `22.23.4` patch floor for CISA KEV `CVE-2026-111497` ("Node2Shell" Brotli RCE) — Hostinger production Node.js version must be verified and patched (`>= 22.23.4` / `24.22.1` + Dec 2026 security release).
4. **Edge DDoS & origin exposure (`server: hcdn` without Cloudflare proxy)** compounded by `src/proxy.ts` injecting a per-request CSP nonce that forces `Cache-Control: private, no-store` on **every** public HTML page (`/` confirmed uncacheable live) and missing Cloudflare Turnstile + `Sec-Fetch-Site` on public `POST /api/enquiry` and `POST /api/careers`.
5. **Admin hardening gaps in `.env` / session configuration**: `ADMIN_MFA_REQUIRED` and `ADMIN_TOTP_KEYS` are unset in active `.env`/`.env.local`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` is unset (breaks Server Actions across restarts/multi-instance), `gu_admin_session` lacks `__Host-` prefix and idle timeout, and `next.config.ts` sets a global `serverActions.bodySizeLimit: "30mb"` without `allowedOrigins`.
6. **Upload / Image Optimizer / JSON-LD gaps**: Hostinger `hcdn` serves `public/uploads/*` directly bypassing `/uploads/[...path]/route.ts` and `mediaResponse.ts` headers (`X-Content-Type-Options: nosniff` absent live on `/uploads/...`), `next.config.ts` `images` lacks `dangerouslyAllowLocalIP: false`, `dangerouslyAllowSVG: false`, and `maximumRedirects: 0`, SVG sanitization uses an incomplete substring blocklist without `sharp.block(...)`, and 5 routes serialize `application/ld+json` via raw `JSON.stringify()` instead of `serializeSafeJsonLd()`.

---

## Audit Coverage Dashboard

| Pillar / Check | Result / Inventory | Key Metrics & Status |
|---|---|---|
| **Check 1: Runtime & Supply Chain** | Conditional Fail (Node runtime) | Local Node `v22.22.0` (< `22.23.4` KEV floor); `next@16.4.6` & `sharp@0.35.5` verified; vendored RSC patch confirmed; `npm audit --omit=dev`: `0` CVEs (`npm-audit.json`) |
| **Check 2: Secrets & Admin Accounts** | Warning (MFA & Keys) | Git history clean (`0` committed `.env`/keys); 2 active MariaDB admins (`superadmin@geetauniversity.edu.in`, `admin@geetauniversity.edu.in`, `0` `.local` dev users); `ADMIN_MFA_REQUIRED` unset; `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` unset |
| **Check 3: Endpoints, Auth, RBAC & CSRF** | Pass w/ Hardening Gaps | `9` API routes + `129` Server Actions audited (`01-endpoint-auth-csrf-matrix.csv`); all admin mutations gated by session + RBAC; public POST APIs lack Turnstile + `Sec-Fetch-Site`; global `30mb` `bodySizeLimit` |
| **Check 4: XSS, JSON-LD, CSP & SQLi** | Warning (JSON-LD & CSP) | `0` `$queryRawUnsafe`; HTML sanitizers solid; **5** pages use raw `JSON.stringify(jsonLd)`; `csp.ts` still whitelists legacy `nopaperforms.com`; `unsafe-inline` in `style-src` |
| **Check 5: SSRF, Traversal & Uploads** | Warning (CDN bypass & SVG/Sharp) | `provider.ts` traversal/symlink defense strong; Hostinger CDN bypasses `mediaResponse.ts` headers on `/uploads/...`; `next.config.ts` `images` lacks `maximumRedirects: 0` & `dangerouslyAllowSVG: false` |
| **Check 6: DDoS, Rate Limit & Headers** | Critical (Robots, Cache, Edge) | Live `/robots.txt` blocks `Googlebot` (`Disallow: /`); `proxy.ts` nonces disable public caching (`no-store`); no Cloudflare WAF/Origin Pulls yet |
| **Check 7: Old vs. New URL/Title Parity** | 1 Mismatch + 5 Broken PDFs | `767` union URLs (`02-seo-url-title-parity.csv`): `270` `EXACT_MATCH`, `443` `OLD_REDIRECT_NEW_200`, `38` `NEW_ONLY`, `1` `TITLE_MISMATCH` (`/gu-incubator`), `5` `NEW_BROKEN_404` (PDFs), `0` staging canonical leaks |
| **Check 8: 3-Layer Legacy Asset Sweep** | Action Required | `0` broken local assets (`1,757` checked); `37` live DOM hotlink hits; `108` MariaDB hits (incl. staging domain in `scholarship.hero` & `SeoMetadata`); `83` `src/` hits (`03-legacy-uploads-and-broken-assets.csv`) |

---

## Findings Register (Ranked P0 -> P3)

### P0 — Critical Cutover Blockers

| ID | Category | Finding & Exact Location | Risk / Impact | Exact Fix |
|---|---|---|---|---|
| **SEC-P0-01** | SEO / Cutover Availability | **Live staging `/robots.txt` blocks Googlebot** (`User-agent: Googlebot` / `Disallow: /`) despite `src/app/robots.ts:1-32` returning `allow: "/"`. Verified via live `GET /robots.txt` (`server: hcdn`). | If carried into production or cached post-cutover, Google de-indexes the entire university domain immediately. | Inspect Hostinger hPanel / edge rules / build artifact for injected `robots.txt` and ensure live production `GET /robots.txt` serves `Allow: /` + `Sitemap: https://geetauniversity.edu.in/sitemap.xml`. |
| **SEC-P0-02** | Supply Chain / RCE | **Local Node.js runtime `v22.22.0`** is below the `22.23.4` patch floor for `CVE-2026-111497` ("Node2Shell" Brotli memory corruption RCE, CISA KEV) and Oct/Dec 2026 security patches. | Potential unauthenticated DoS or RCE via HTTP/2 Brotli payloads on Hostinger Node origin if Hostinger is also `< 22.23.4`. | Verify `node -v` on Hostinger SSH; pin Node.js `>= 22.23.4` (or `24.22.1+` + Dec 2026 release) and restart the Node application process. |
| **SEC-P0-03** | Cutover / Broken Assets | **Staging-domain DB leaks & live legacy hotlinks** (`03-legacy-uploads-and-broken-assets.csv`):<br>1. `PageSection:scholarship.hero` (`body`) & `SeoMetadata:cmwj5vq840000urysl28wx7c0` (`ogImage`) store `mediumspringgreen-buffalo-633359.hostingersite.com/...`.<br>2. Live pages `/programs/school-of-computer-science-and-engineering` & `/school-of-engineering` render `https://geetauniversity.edu.in/uploads/all/766/conversions/cr-8-(1)-full.webp` (`Department.body`/`.translations`).<br>3. `3` blog posts render `https://blog.geetauniversity.edu.in/...` links; `Department.translations` & `SiteSetting.translations` hold `geetauniversity.edu.in/uploads/...`; `76` lines in `src/data/edge/gth.ts` & `src/data/programs/courses/**` hold old URLs. | When old Laravel site/DB is retired or staging domain is disabled, images and documents fail with `404`/DNS errors across school, scholarship, and course pages. | Normalize `scholarship.hero` & `SeoMetadata.ogImage` to relative `/uploads/cms/media/library/scholarship-gu.webp`; migrate `Department.body`/`.translations`, `SiteSetting.translations`, `src/data/edge/gth.ts`, `d-pharmacy.ts`, `bsc-agriculture.ts`, `phd-agriculture.ts`, `llm.ts`, `phd-law.ts` to local `/uploads/...` paths and rewrite `blog.geetauniversity.edu.in` post links to relative `/blog/...`. |
| **SEC-P0-04** | Cutover / 404 PDFs | **5 old sitemap PDFs return `404` on staging** (`02-seo-url-title-parity.csv`):<br>- `/public/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf`<br>- `/uploads/all/1149/Academic-Calendar-2025-26-.pdf`<br>- `/uploads/all/1237/GEETA_UNIVERSITY_UGC_APPROVAL.pdf`<br>- `/uploads/all/2254/Notification-Re-constitution-equal-opportunity-cell.pdf`<br>- `/uploads/all/2079/Student-Grievance-Redressal-Committee.pdf` | Indexed statutory/UGC/academic compliance links break (`404`) after DNS cutover. | Add permanent `301`/`308` redirects in `next.config.ts` from these 5 legacy URLs to their migrated files (or serve them at those exact paths under `public/`). |
| **SEC-P0-05** | Edge / DDoS Exposure | **Origin exposed directly via Hostinger CDN (`server: hcdn`) without Cloudflare WAF/origin lock** AND **`src/proxy.ts:29-55` injects a per-request CSP nonce**, forcing `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` on `/` and every public HTML route (confirmed live). | Every visitor or L7 flood bypasses edge HTML caching and hits Next.js SSR + MariaDB directly; shared Hostinger IP risks null-routing during DDoS. | Enable Cloudflare Proxy (Orange Cloud), WAF rules, and Authenticated Origin Pulls / IP allowlisting on Hostinger; evaluate switching public static/ISR routes off per-request dynamic nonces (or using SRI/hashed/static CSP on non-admin pages) so edge CDN caching works. |

### P1 — High Severity Hardening (Pre-Cutover / Immediate Sprint)

| ID | Category | Finding & Exact Location | Risk / Impact | Exact Fix |
|---|---|---|---|---|
| **SEC-P1-01** | Authentication / MFA | **`ADMIN_MFA_REQUIRED` and `ADMIN_TOTP_KEYS` are not configured** in active `.env` or `.env.local` (`src/server/auth/adminPolicy.ts:1-33`; `.env.example` sets `ADMIN_MFA_REQUIRED="fals***"`). | `SUPER_ADMIN` and `ADMIN` logins currently require only email + password with no TOTP second factor. | Provision `ADMIN_TOTP_KEYS` for all admin accounts and set `ADMIN_MFA_REQUIRED="true"` in Hostinger environment variables prior to go-live. |
| **SEC-P1-02** | Bot / Spam Protection | **Public POST APIs lack Cloudflare Turnstile & `Sec-Fetch-Site` validation**: `src/app/api/enquiry/route.ts` and `src/app/api/careers/route.ts` rely solely on IP rate limiting (`10/3600s`) + `readJson`. | Automated bots rotating residential IPs can flood `ContactSubmission` / Meritto CRM or trigger CSRF-style cross-origin form posts without browser fetch-metadata enforcement. | Verify Cloudflare Turnstile server-side (`TURNSTILE_SECRET_KEY`) on `/api/enquiry` & `/api/careers` and enforce `Sec-Fetch-Site` (`same-origin` / `same-site`) checks on state-changing routes. |
| **SEC-P1-03** | DoS / Server Actions | **Global `experimental.serverActions.bodySizeLimit: "30mb"` without `allowedOrigins`** in `next.config.ts:17-19`, plus **missing `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`** across `.env`/`.env.local`. | Every Server Action accepts 30 MB request bodies in memory (amplifies `CVE-2026-130165`-class CPU/RAM pressure); missing static encryption key breaks in-flight Server Actions across Hostinger deploys/restarts (`AdminError` skew). | Set a persistent `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` in Hostinger env; reduce global `bodySizeLimit` (`2mb`) and use dedicated upload route handlers if 30 MB PDFs are uploaded; configure `serverActions.allowedOrigins: ["geetauniversity.edu.in", "www.geetauniversity.edu.in"]`. |
| **SEC-P1-04** | XSS / JSON-LD | **5 routes inject `application/ld+json` with raw `JSON.stringify()`** instead of `serializeSafeJsonLd()`: `src/components/programs/course/CoursePage.tsx:44`, `src/app/disclaimer/page.tsx:172`, `src/app/privacy-policy/page.tsx:190`, `src/app/scholarship/page.tsx:182`, `src/app/terms-and-conditions/page.tsx:206`. | Stored XSS via `<script>` tag breakout if CMS FAQ/SEO text ever includes `</script>`. | Replace `JSON.stringify(...)` with `serializeSafeJsonLd(...)` (from `src/lib/blog/blogStructuredData.ts`) across all 5 files. |
| **SEC-P1-05** | File Serving / Headers | **Hostinger `hcdn` serves `public/uploads/*` directly**, bypassing `src/app/uploads/[...path]/route.ts` and `mediaResponse.ts` security headers. Live probe `GET /uploads/cms/pages/shared/campus.webp?download=1` returned `x-content-type-options: null`, `content-disposition: null`. | Any HTML/SVG stored under `public/uploads/*` would be served inline by CDN without `Content-Security-Policy: sandbox` or `X-Content-Type-Options: nosniff`. Also `src/server/media/cmsUploadService.ts:81-94` SVG sanitizer uses a trivial substring blacklist (`<script`, `onload=`, etc., bypassable via `<animate>`/`<foreignObject>`). | Disable SVG uploads in `cmsUploadService.ts` unless rasterized or sanitized with DOMPurify/xml parser, never store uploaded SVGs inside `public/`, and ensure Cloudflare/origin forces `X-Content-Type-Options: nosniff` on `/uploads/*`. |
| **SEC-P1-06** | SSRF / Image Optimizer | **`next.config.ts:24-70` `images` lacks hardening flags**: missing `dangerouslyAllowLocalIP: false`, `dangerouslyAllowSVG: false`, `maximumRedirects: 0`, `maximumResponseBody`, `maximumDiskCacheSize`; sets `contentDispositionType: "inline"`; permits broad `*.hostingersite.com` & legacy `geetauniversity.edu.in` (`/_next/image` live-proxied legacy favicon `200`). | Enables `/_next/image` disk cache exhaustion (`CVE-2026-27980`), redirect-chain SSRF (`CVE-2026-94483`), and image-optimizer abuse across third-party `*.hostingersite.com` tenants. | Add `dangerouslyAllowLocalIP: false`, `dangerouslyAllowSVG: false`, `maximumRedirects: 0`, `maximumResponseBody: 10_000_000`, `maximumDiskCacheSize: 500_000_000`, and tighten `remotePatterns` once legacy hotlinks are cleared (remove `geetauniversity.edu.in` and `*.hostingersite.com`). |

### P2 — Medium Severity Hardening

| ID | Category | Finding & Exact Location | Risk / Impact | Exact Fix |
|---|---|---|---|---|
| **SEC-P2-01** | Module Isolation | **`src/lib/env.ts` and `47` files under `src/server/`** (including `src/server/db/client.ts`) lack `import "server-only";`. (`cmsUploadService.ts` uses a runtime `typeof window` check instead of build-time `server-only`). | Accidental import by a `"use client"` component could leak server code or fail late instead of failing cleanly at compile time. | Add `import "server-only";` at line 1 of `src/lib/env.ts`, `src/server/db/client.ts`, and `src/server/**`. |
| **SEC-P2-02** | Session Hardening | **`gu_admin_session` cookie** (`src/lib/adminSession.ts:1`, `src/server/auth/session.ts:95-113`) lacks `__Host-` prefix and sliding idle timeout (fixed 7-day expiry `ADMIN_SESSION_DAYS=7`). | Slightly weaker cookie scope binding and long idle lifetime on unattended admin browsers. | Rename cookie to `__Host-gu_admin_session` in production (`path: "/"`, `secure: true`, `httpOnly: true`) and enforce server-side `lastActivityAt` idle timeout (e.g. 4–8 hours). |
| **SEC-P2-03** | Cryptographic Limit | **`src/server/auth/password.ts:1-11` uses `bcryptjs` (cost 12)** without 72-byte length guard; `src/validations/adminUser.ts:12,18` permits passwords up to `128` chars. | Characters beyond byte 72 are silently ignored by bcrypt (`> 72` byte collision/truncation). | Enforce `max(72)` on password inputs (or pre-hash with SHA-256 / migrate to Argon2id on login). |
| **SEC-P2-04** | Image Processing | **`src/server/media/imageOptimizer.ts:312,374,429`** sets `limitInputPixels: 30_000_000` and `failOn: "error"` (good), but does not call `sharp.block({ operation: ["VipsForeignLoadSvg", "VipsForeignLoadHeif", "VipsForeignLoadTiff"] })` for untrusted uploads. | Unnecessary native libvips/librsvg/libheif attack surface if maliciously crafted non-standard headers bypass magic-byte detection. | Call `sharp.block(...)` for unsupported formats or strictly validate decoded `metadata.format` against `jpeg`/`png`/`webp`/`gif`. |
| **SEC-P2-05** | CSP Hygiene | **`src/lib/security/csp.ts:4-15`** retains legacy `https://v093rne98r.in6.widgets.nopaperforms.com` & `https://widgets.in6.nopaperforms.com`, lacks `www.googletagmanager.com` (GA4/GTM if activated), keeps `style-src 'unsafe-inline'`, and `frame-src` blocks `https://www.niatindia.com/` if embedded via iframe. | Stale third-party CSP trust surface and broken third-party embeds unless reconciled. | Remove decommissioned `nopaperforms.com` origins from `csp.ts` and align `script-src`/`frame-src` strictly with active Enrolyx, Turnstile, GA4, and approved partner embeds. |
| **SEC-P2-06** | Audit Logging & Input | **`AuditLog` missing** on `src/features/admin/blogs/*` actions, `src/features/admin/media/*` actions (`actions.ts`, `cmsUploadActions.ts`), `src/features/admin/pages/actions.ts` (`save*`/`delete*`), `geetaInNewsActions.ts`, and `CmsSectionVisibilityActions.ts`. Also `geetaInNewsActions.ts:68` uses `.parse()` + `...validated` / `...body` spreads, and `geetaInNewsActions.ts:511` / `footer/actions.ts:548` delegate auth to helper actions rather than asserting `requireAdminSession()` directly at entry. | Incomplete forensic trail (CERT-In 180-day log retention readiness) and inconsistent exception handling. | Record `AuditLog` entries for all CMS/blog/media mutations; assert `requireAdminSession()` directly at every `"use server"` entry; replace `.parse()` + raw object spreads with `.safeParse()` + explicit allowlisted fields. |
| **SEC-P2-07** | SEO Parity | **1 Title Mismatch & 2 Missing Canonicals (`02-seo-url-title-parity.csv`)**: `/gu-incubator` (`old="Geeta"` vs `new="GU Incubator \| Entrepreneurship & Innovation \| Geeta University"`), and empty `<link rel="canonical">` on `/phd` and `/sustain-ai-international-conference`. | Minor SEO parity / duplicate indexing risk on flagship PhD and Sustain-AI pages. | Add canonical metadata to `/phd` and `/sustain-ai-international-conference`; confirm `/gu-incubator` intentional upgrade over `"Geeta"`. |

### P3 — Low / Defense-in-Depth & Hygiene

| ID | Category | Finding & Exact Location | Fix |
|---|---|---|---|
| **SEC-P3-01** | HTTP Streaming | `src/server/media/mediaResponse.ts:283` sets manual `Content-Length` header on Route Handler responses; Next.js `16.4.6` auto-gzips and strips `Content-Length` (`GHSA-pc58-hwjq-p385` mitigation). | Verify large PDF downloads (`/api/media/*.pdf`) under `16.4.6` and avoid manual compression. |
| **SEC-P3-02** | DOM Pattern | `src/components/edge/EdgeMentors.tsx:189`, `CourseFaculty.tsx:180`, `ProgramMentors.tsx:184` use `.innerHTML =` inside `onError` with static strings. | Replace with React state fallback component (`useState`). |
| **SEC-P3-03** | Observability | No `src/instrumentation.ts` for startup env validation / global unhandled rejection capture. | Add `instrumentation.ts` calling `serverLogger` and validating required production env vars. |
| **SEC-P3-04** | CERT-In / DPDP | Ensure `AuditLog` & host access/Nginx/Cloudflare logs are shipped to immutable off-host storage retained `>= 180` days (CERT-In Direction 2022) and add explicit DPDP Notice/Consent retention linkage on `/api/enquiry` & `/api/careers`. | Configure log shipping + NTP sync on Hostinger; review DPDP consent copy on public forms. |

---

## Check 7 Summary: Live URL, Title & Canonical Parity (`geetauniversity.edu.in` vs Staging)

Discovered **767** union URLs across both sites' sitemaps and institutional seed routes (see [`02-seo-url-title-parity.csv`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/02-seo-url-title-parity.csv)):
- **`EXACT_MATCH`:** `270` (including `/about-geeta-university`, `/admissions`, `/institutional-social-responsibility`, `/leadership`, `/map`, `/national-and-international-conferences`, `/skill-centre`, `/technical-events`, `/vision-and-mission`, `/phd`, `/sdg`, `/sustain-ai-international-conference`, `/programs/school-of-computer-science-and-engineering/niat-upskilling`)
- **`OLD_REDIRECT_NEW_200`:** `443`
- **`NEW_ONLY`:** `38`
- **`OLD_500_NEW_200`:** `4` (`/faculty/school-of-computer-science-and-engineering-ms-isha-dhingra`, `/programs/sp-bansal-school-of-business/mba`, `/teaching-learning-practices`, `/terms-and-conditions`)
- **`TITLE_MISMATCH`:** `1` (`/gu-incubator`: old `"Geeta"` -> new `"GU Incubator | Entrepreneurship & Innovation | Geeta University"`)
- **`NEW_BROKEN_404`:** `5` (all 5 are legacy `.pdf` URLs from the old sitemap; **0** broken HTML pages)
- **`Canonical_Leak` (`mediumspringgreen-buffalo` or `localhost`):** `0`

---

## Check 8 Summary: 3-Layer Legacy Uploads & Broken Assets Sweep

Full results in [`03-legacy-uploads-and-broken-assets.csv`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/03-legacy-uploads-and-broken-assets.csv):
1. **Live Staging DOM `<body>` (`37` hotlink hits, `0` broken local assets across `1,757` verified):**
   - `/programs/school-of-computer-science-and-engineering` & `/school-of-engineering`: `cr-8-(1)-full.webp` (`src` + `srcset`) pointing to `https://geetauniversity.edu.in/uploads/all/766/...`
   - `3` blog posts (`/blog/how-many-courses-are-there-in-mba`, `/blog/how-to-do-phd-in-law`, `/blog/mba-in-supply-chain-management`): `5` `<a href>` links pointing to `https://blog.geetauniversity.edu.in/...`
2. **MariaDB (`108` hits across Prisma DMMF scan):**
   - `2` staging-domain leaks (`mediumspringgreen-buffalo-633359.hostingersite.com/...`): `PageSection:scholarship.hero` and `SeoMetadata:cmwj5vq840000urysl28wx7c0`
   - `Department` `body` & `translations` (CSE, Nursing, Agriculture, SPBSB, Pharmacy, Health Sciences, SCBM, Hospitality, Law, Humanities) + `SiteSetting:site_metadata` (`translations`) referencing `geetauniversity.edu.in/uploads/...`
   - `BlogMedia` (`wpGuid`/`originalUrl`) & `BlogPostMeta` (`metaValue`) archival WordPress metadata (`0` `BlogPost.contentHtml` hits)
3. **Codebase `src/` (`83` hits):**
   - `76` hardcoded legacy `geetauniversity.edu.in/uploads/all/...` fallback URLs in `src/data/edge/gth.ts` (`16`), `src/data/programs/courses/pharmacy/d-pharmacy.ts` (`34`), `agriculture/bsc-agriculture.ts` (`21`), `agriculture/phd-agriculture.ts` (`3`), `law/llm.ts` (`1`), `law/phd-law.ts` (`1`)
   - `7` defensive regex/comment references in `src/lib/seo/urlSafety.ts` (`2`) and `src/server/media/mediaUsageService.ts` (`5`)

---

## Pre-Cutover Action Plan

1. **Before DNS Cutover (Mandatory Blockers):**
   - Fix live `/robots.txt` (`Googlebot Disallow: /` removal) and verify Node.js `>= 22.23.4` on Hostinger SSH.
   - Clean DB staging-domain URLs (`scholarship.hero`, `SeoMetadata`), remaining `Department.body`/`.translations`, `3` blog links (`blog.geetauniversity.edu.in`), and `76` fallback URLs in `src/data/`, plus redirect the `5` legacy `404` PDF URLs.
   - Set `ADMIN_MFA_REQUIRED="true"`, populate `ADMIN_TOTP_KEYS`, and generate a persistent `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.
   - Enable Cloudflare Proxy + WAF + Turnstile + Origin Pull lock on Hostinger.
2. **Sprint Immediately Following Cutover (Hardening):**
   - Switch 5 raw `JSON.stringify(jsonLd)` routes to `serializeSafeJsonLd()`.
   - Add `dangerouslyAllowLocalIP: false`, `dangerouslyAllowSVG: false`, `maximumRedirects: 0` in `next.config.ts` and remove `geetauniversity.edu.in` / `*.hostingersite.com` from `remotePatterns` once Check 8 hits are resolved.
   - Tighten `serverActions.bodySizeLimit`, add `allowedOrigins`, add `import "server-only";` across `src/server/` + `src/lib/env.ts`, normalize `AuditLog` coverage across blog/media/page actions, and add canonicals to `/phd` and `/sustain-ai-international-conference`.

---

## Deliverables Generated (`audit-reports/security-audit/`)
- [`00-SECURITY-AUDIT-REPORT.md`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/00-SECURITY-AUDIT-REPORT.md)
- [`01-endpoint-auth-csrf-matrix.csv`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/01-endpoint-auth-csrf-matrix.csv)
- [`02-seo-url-title-parity.csv`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/02-seo-url-title-parity.csv)
- [`03-legacy-uploads-and-broken-assets.csv`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/03-legacy-uploads-and-broken-assets.csv)
- [`npm-audit.json`](file:///d:/Geeta%20Edu/projects/Geeta-University/audit-reports/security-audit/npm-audit.json)
