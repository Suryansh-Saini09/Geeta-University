# Phase 6E.2 — Legacy WordPress Media URL Compatibility Audit

**Audit Date:** 2026-12-03  
**Audit Mode:** Strictly Read-Only Routing & Architecture Audit  
**Deliverable:** [docs/blog-media-url-compatibility-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-media-url-compatibility-audit.md)  
**Verified Baseline:** [reports/blog-media-storage-integrity-20261203.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-media-storage-integrity-20261203.json) (`verdict: CONDITIONAL`, `439` `BlogMedia` rows, `2,076` physical files / `152.71 MB` verified with `0` SHA-256/size mismatches, `0` unsafe paths/symlinks, `20` documented missing source files)

---

## 1. Current Media-Serving & Storage Architecture

### 1.1 Existing Route Handlers

| Route / Pattern | File | Methods | Database Lookup | Key Resolution |
| :--- | :--- | :--- | :--- | :--- |
| `/api/media/[...key]` | [src/app/api/media/[...key]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/api/media/%5B...key%5D/route.ts) | `GET`, `HEAD` | Queries **`prisma.mediaAsset`** (`storageKey`, `url`) only; **does not query `BlogMedia`** | `decodeURIComponent(key.join("/"))` -> falls back to `decodedKey` when `mediaAsset` is null -> `serveMediaObject()` |
| `/uploads/[...path]` | [src/app/uploads/[...path]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/uploads/%5B...path%5D/route.ts) | `GET`, `HEAD` | Queries **`prisma.mediaAsset`** (`storageKey`, `url`) with `.catch(() => null)` | Maps directly to ``storageKey = `uploads/${key}` `` -> `serveMediaObject()` |
| `/blog/wp-content/uploads/[...path]` | *(Does not exist yet)* | — | — | Requests currently fall through Next.js routing as 404 |

### 1.2 Response Pipeline (`src/server/media/mediaResponse.ts`)

Both `/api/media/[...key]` and `/uploads/[...path]` delegate to `serveMediaObject()` in [mediaResponse.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/mediaResponse.ts#L120-L258):

- **Key validation:** Calls `sanitizeStorageKey(storageKey)` from [provider.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts#L59-L76); returns `400 Invalid storage key` (`X-Content-Type-Options: nosniff`) if validation throws.
- **MIME resolution (`resolveSafeMimeType`):** Prefers verified supplied/stored `mimeType` in `SAFE_INLINE_MIME_MAP` (`webp`, `jpg`/`jpeg`, `png`, `gif`, `svg`, `avif`, `pdf`, `mp4`, `webm`, `mp3`, `wav`, `ogg`), otherwise infers from extension, falling back to `application/octet-stream` with `isInlineSafe: false`.
  - **SVG XSS defense:** `image/svg+xml` explicitly sets `isInlineSafe: false`, forcing `Content-Disposition: attachment` plus `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` (lines 72–78, 189, 207–209).
- **`GET` & `HEAD` handling:** Sets `isHead = request.method === "HEAD"`. Computes all response headers (`Content-Type`, `Content-Length`, `Accept-Ranges: bytes`, `Cache-Control`, `ETag`, `Content-Disposition`, `X-Content-Type-Options: nosniff`), handles HTTP `Range` (`206` / `416`), and returns `new Response(null, { status: 200 | 206, headers })` on `HEAD`.
- **Caching & validators:**
  - `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` on `200`/`304`.
  - Weak ETag `W/"${totalLength}-${meta.updatedAt ? meta.updatedAt.getTime() : "0"}"` with `If-None-Match` -> `304 Not Modified`.
  - **Gap noted:** `Last-Modified` is **not** currently emitted by `serveMediaObject()` even though `meta.updatedAt` is already returned by `StorageProvider.getMetadata()`.
- **Missing files & error opacity:**
  - Returns `404 Not Found` (`Content-Type: text/plain; charset=utf-8`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`) when `getMetadata()` returns `null` or stream throws `ENOENT` / `NotFound` / `NoSuchKey`.
  - Other unexpected errors return generic `500 Internal Media Server Error` with no stack trace or filesystem path in the response body.

### 1.3 Storage Provider & Root Resolution (`src/server/media/provider.ts` & `storage.ts`)

- `getStorageProvider()` ([provider.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts#L671-L688)) selects `S3StorageProvider` when `MEDIA_STORAGE_DRIVER === "s3"` and `MEDIA_STORAGE_BUCKET` is set; otherwise uses `LocalStorageProvider`.
- `resolveStorageRoot()` reads `MEDIA_STORAGE_ROOT` / `MEDIA_STORAGE_DIR` dynamically from `process.env` or validated [env.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/env.ts#L34-L108), strips accidental surrounding quotes, enforces an absolute path in production (never ephemeral build directories), and defaults only in non-production to `<cwd>/storage/media`.
- `LocalStorageProvider.resolvePath(key)` runs `sanitizeStorageKey(key)` (strips leading slashes, normalizes `\`, rejects `..` and `://`, restricts to `/^[a-zA-Z0-9_\-\.\/]+$/`), then checks `path.relative(baseDir, path.resolve(baseDir, safeKey))` does not start with `..` or an absolute prefix.
  - **Security gap noted in `LocalStorageProvider`:** `resolvePath()`, `getMetadata()`, and `readStream()` call `fs.promises.stat()` and `createReadStream()` **without** calling `lstat()` or `fs.realpathSync()` containment verification. If a symlink existed inside `MEDIA_STORAGE_ROOT` (or fallback `public/`), `stat()` would follow it outside the root.
  - **Legacy `public/` fallback:** On `ENOENT`, `LocalStorageProvider.resolveFallbackPaths()` checks `public/<safeKey>`, `public/<without-uploads>`, and `public/uploads/<safeKey>`.
- `LocalStorageProvider.getPublicUrl(key)` returns `/${key}` when `key` begins with `uploads/`, and `/api/media/${safeKey}` for all other prefixes (including `blog-uploads/...`).

### 1.4 Next.js Configuration & Request Proxy

- **[next.config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/next.config.ts):**
  - `images.remotePatterns` permits `https://geetauniversity.edu.in/**`, `https://*.hostingersite.com/**`, YouTube thumbnails, Unsplash, and `spbsb.vercel.app`.
  - `images.localPatterns` allows `/api/media/**`, `/uploads/**`, `/images/**`, etc. (`search: ""`), but **does not include `/blog/wp-content/uploads/**`**.
  - Global `headers()` on `/:path*` applies `Content-Security-Policy` (`img-src 'self' data: blob: ... https://geetauniversity.edu.in ...`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, HSTS, `Referrer-Policy`, and `Permissions-Policy`. Notice `'self'` permits relative `/blog/wp-content/uploads/...`, while `https://geetauniversity.edu.in/...` is also allowed in `img-src`; `blog.geetauniversity.edu.in` and `www.geetauniversity.edu.in` are not in `img-src` / `remotePatterns`.
  - `redirects()` redirects only `/about -> /about-us`. No `rewrites()` exist.
- **[src/proxy.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/proxy.ts):**
  - Matcher `"/((?!_next/static|_next/image|favicon.ico|uploads/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|woff2?|css|js)$).*)"` skips `uploads/` and common media extensions (`webp`, `jpg`, `jpeg`, `png`, `svg`, etc.).
  - Requests for `/blog/wp-content/uploads/...` with non-excluded extensions (e.g., uppercase extensions, `.avif`, `.pdf`, or malformed probe paths) run `proxy()`, which only guards `/admin/*` and strips/sets `x-is-standalone-route`, then calls `NextResponse.next()`. No conflict exists, though adding `blog/wp-content/uploads/` to the matcher exclusion list mirrors `uploads/`.

### 1.5 `BlogMedia` Prisma Model ([prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma#L889-L926))

- `wpAttachmentId Int? @unique`
- `originalRelativePath String? @db.VarChar(512)` (e.g., `2026/06/jobs-for-journalism-and-mass-communication.webp`)
- `originalUrl String? @db.VarChar(512)` (WordPress `guid`)
- `storageKey String? @db.VarChar(512)` (e.g., `blog-uploads/2026/06/jobs-for-journalism-and-mass-communication.webp`) with non-unique index `@@index([storageKey], map: "BlogMedia_storageKey_idx")` supporting shared physical files (`#2376`+`#2460` and `#3107`+`#3125`)
- `publicPath String? @db.VarChar(512)` (populated by importer as `/blog/wp-content/uploads/<relativePath>`)
- `derivatives Json?` (stores `{ isScaledPrimary, sourceDisk, originalImage, sizes[] }`, where `originalImage` and each `sizes[]` entry hold `relativePath`, `storageKey`, `publicPath`, `sha256`, `sizeBytes`, `copyStatus`)
- `copyStatus BlogMediaCopyStatus` (`PENDING`, `COPIED`, `VERIFIED`, `MISSING_SOURCE`, `FAILED`)

---

## 2. Blog URL Generation, Rendering & Sanitization Audit

1. **No Public Next.js Blog Pages Exist Yet:**
   - Inspection of `src/app/` shows **no** `/blog`, `/blog/[slug]`, `/blog/category/[slug]`, or `/blog/tag/[slug]` routes implemented yet.
   - Single-segment [src/app/[slug]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/%5Bslug%5D/page.tsx) handles only courses, schools, and `Page` slugs; it never matches multi-segment `/blog/...` URLs.
2. **How `BlogMedia.publicPath` Is Generated:**
   - [importer-media.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts#L149-L177) sets:
     - `storageKey = buildSafeBlogStorageKey(relativePath)` -> `blog-uploads/<normalized>` (replaces characters outside `[a-zA-Z0-9_\-./]` with `-` + 8-char SHA-256 suffix when necessary).
     - `publicPath = buildLegacyBlogPublicPath(relativePath)` -> `/blog/wp-content/uploads/<normalized>` on the primary `BlogMedia` record as well as `derivatives.originalImage` and every entry in `derivatives.sizes[]`.
   - On the verified local rehearsal storage (`2,076` physical files: `1,414` `.webp`, `456` `.jpg`, `133` `.jpeg`, `73` `.png`), **`0` filenames contain spaces or characters outside `[a-zA-Z0-9._-]`**, so every imported `storageKey` maps 1:1 from `blog-uploads/${relativePath}`.
3. **WordPress Content URLs & Preserved Metadata (`BlogPost.contentHtml` & Meta):**
   - [importer-transform.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-transform.ts#L892-L975) stores `post_content` verbatim in `BlogPost.contentHtml` (`contentFormat: "wordpress-html"`) without rewriting internal links or image URLs.
   - WordPress `siteurl`/`home` (`https://geetauniversity.edu.in/blog/`) is recorded in `BlogSettings.legacySiteUrl`, attachment `guid` in `BlogMedia.originalUrl`, and `_wp_attached_file` in `BlogMedia.originalRelativePath`.
   - Phase 4A/5B inventory (`inContentUploadReferencesCount: 0`) verified that current imported articles link visuals through featured images (`_thumbnail_id` -> `BlogPost.featuredMediaId` -> `BlogMedia`, `406` featured links, `0` broken targets), while `5` legacy posts carry cached `blog.geetauniversity.edu.in` URLs in `rank_math_og_content_image` (`BlogPostMeta`). Preserving `/blog/wp-content/uploads/...` also protects historical external hotlinks, Google Image index entries, social metadata, `BlogMedia.publicPath`, and any future Classic Editor content containing `/blog/wp-content/uploads/...`.
4. **HTML Sanitizer Constraints ([src/lib/security/htmlSanitizer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/security/htmlSanitizer.ts)):**
   - Currently used in [GeetaInNewsClient.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/components/geeta-in-news/GeetaInNewsClient.tsx) and [ProgramAbout.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/components/programs/ProgramAbout.tsx).
   - `SANITIZER_OPTIONS.allowedTags` allows structural typography/lists/tables/`<a>` only — it **explicitly strips `<img>`, `<figure>`, `<figcaption>`, `<iframe>`, `<script>`, and `on*` attributes**.
   - **Important for future blog rendering (do NOT weaken `SANITIZER_OPTIONS`):** Existing `sanitizeRichText` must remain unchanged for its current CMS callers. When `/blog/[slug]` is implemented, if inline `<img>` rendering is introduced for editorial content, add a separate blog-specific `sanitizeBlogHtml()` configuration (allowing only safe `https:`/`/` `img[src,alt,width,height,loading]` and never enabling arbitrary URL rewriting, `<script>`, event handlers, or unvalidated `<iframe>` embeds — noting Post `#682` `what-does-llm-degree-stand-for` carries the single legacy `<iframe>`).
5. **Compatibility Gaps Identified:**
   - **Gap 1 (Critical):** No `/blog/wp-content/uploads/[...path]` route exists; all `436` copied `BlogMedia.publicPath` values and `1,644` derivative `publicPath`s 404.
   - **Gap 2:** `/api/media/[...key]` queries only `MediaAsset`, ignoring `BlogMedia` metadata (`mimeType`, `sizeBytes`, `MISSING_SOURCE` status, or hash-sanitized `originalRelativePath -> storageKey` fallback).
   - **Gap 3:** `/api/media/[...key]` and `/uploads/[...path]` do not gracefully catch malformed URI escape sequences (e.g., `%E0%A4%A`), causing unhandled `URIError` `500`s instead of `400`, and `LocalStorageProvider` relies on `stat()` without `lstat()`/`realpathSync()` symlink verification.
   - **Gap 4:** `serveMediaObject()` emits `ETag` and `Cache-Control`, but omits `Last-Modified`.
   - **Gap 5:** `next.config.ts` `images.localPatterns` omits `/blog/wp-content/uploads/**`.

---

## 3. Comparison of Compatibility Implementations

| Criterion | Option A: Redirect (`/blog/wp-content/uploads/...` -> `/api/media/blog-uploads/...`) | Option B: Dedicated Route (`src/app/blog/wp-content/uploads/[...path]/route.ts`) using `StorageProvider` (**Recommended**) | Option C: Rewrite / Proxy (`next.config.ts` `rewrites()` or `fetch` proxy to `/api/media/...`) |
| :--- | :--- | :--- | :--- |
| **Original URL preservation** | **Poor.** Exposed client URL shifts to `/api/media/blog-uploads/...` on navigation/save-as/crawler canonicalization. | **Exact.** Keeps `/blog/wp-content/uploads/...` as the canonical `200 OK` HTTP resource. | Preserved externally (rewrite), though internal `rewrites()` decouple validation from DB metadata. |
| **Browser & SEO behavior** | Extra HTTP round-trip (+1 RTT per image); `301`/`308` permanent caches can trap future changes; crawlers re-index `/api/media/...`. | Single round-trip, `200`/`206`/`304`, stable image SEO URL matching WordPress history. | Single round-trip for `rewrites()`, or **+internal HTTP hop** overhead for `fetch` proxy (`X-Forwarded-*` / `Range` fragility). |
| **Cache behavior** | Browser/CDN must cache redirect separately from `/api/media/...` payload. | Clean single cache entry keyed on `/blog/wp-content/uploads/...` with `Cache-Control`, `ETag`, `Last-Modified`, and `304`. | `rewrites()` inherit `/api/media/[...key]` headers; `fetch` proxy risks double-buffering & broken conditional `304`/`206`. |
| **Content-Type & SVG safety** | Handled after second hop by `/api/media/[...key]`. | Handled directly by `serveMediaObject()` (`SAFE_INLINE_MIME_MAP`, SVG forced to `attachment` + sandbox CSP, `nosniff`). | `rewrites()` miss `BlogMedia.mimeType` lookup unless `/api/media` is modified; proxy must sanitize/re-copy every header carefully. |
| **Performance** | Worst (`2` requests per uncached image, plus extra DB query in `/api/media` if checked). | Best (optional single indexed `BlogMedia` check or direct local/S3 stream via `StorageProvider`). | `rewrites()` similar to B for filesystem; `fetch` proxy wastes Node sockets and risks self-request loop/deadlocks. |
| **Security (traversal / symlinks)** | Must still harden `/api/media/[...key]` (`decodeURIComponent` `URIError`, symlink check); invalid paths still bounce cleanly or error on hop 1/2. | Full strict segment validation + `lstat`/`realpathSync` containment check **before** touching `StorageProvider`; zero open proxy risk. | **Risky:** Next `rewrites()` normalize/decode segments before reaching `[...key]`; `/api/media/[...key]` currently allows `URIError` 500s and lacks `lstat` check. |
| **Duplicate `storageKey` groups** | Safe if mapped deterministically to `blog-uploads/...`, though DB lookup returns first match unless ordered cleanly. | Safe: `#2376`+`#2460` & `#3107`+`#3125` resolve identically to the same physical key; deterministic `findFirst({ orderBy: { wpAttachmentId: "asc" } })`. | Same DB gap in `/api/media/[...key]` (no `BlogMedia` lookup at all). |
| **Missing files (`#2386–#2388`, 20 total)** | Either blindly redirects broken URLs (2 hops to `404`), or adds DB check on hop 1 anyway. | Single `404 Not Found` (`Cache-Control: no-store`), short-circuiting immediately when `BlogMedia.copyStatus === "MISSING_SOURCE"`. | Rewrites to `/api/media` which checks `MediaAsset` unnecessarily before `ENOENT` `404`. |
| **URL encoding & filenames** | Unhandled `URIError` on malformed `%` if forwarded; cannot resolve hash-renamed keys (`buildSafeBlogStorageKey`). | Explicit per-segment decode + strict validation + fallback to `BlogMedia.originalRelativePath` -> `storageKey` if special chars were sanitized. | `rewrites()` cannot resolve `BlogMedia` DB mappings when sanitized storage keys differ from URL characters. |
| **App Router route conflicts** | Static prefix avoids `[slug]`, still requires a route handler or middleware/redirect rule. | **Zero conflict.** Static path `blog/wp-content/uploads/[...path]/route.ts` wins cleanly over dynamic `blog/[slug]/page.tsx` and `[slug]/page.tsx`. | **Maintenance trap:** config-level `rewrites()` split routing rules across `next.config.ts` and `src/app/`. |

### Recommended Architecture: **Option B** (Dedicated Compatibility Route Handler + Hardened Shared Resolver)

Implement `src/app/blog/wp-content/uploads/[...path]/route.ts` following the codebase's existing precedent ([src/app/uploads/[...path]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/uploads/%5B...path%5D/route.ts)), backed by a reusable hardened path/symlink/response helper in `src/server/media/` so it supports **both `LocalStorageProvider` and future `S3StorageProvider`** cleanly:

1. **Per-Segment Decoding & Strict Path Normalization (Fail-Closed `400`):**
   - Extract `segments` from `params`, reject empty segments, `%` malformed sequences (`decodeURIComponent` in `try/catch`), null bytes (`\0`), backslashes (`\` / `%5c`), protocol markers (`://`), drive letters (`/^[a-zA-Z]:/`), empty/`.`/`..` segments (including after decoding, e.g. `%2e%2e`), leading/trailing control characters, forbidden basenames (`.htaccess`, `.user.ini`, `wp-config.php`), and script extensions (`php`, `phtml`, `sh`, `cgi`, `exe`, etc.).
2. **Scoped Key Resolution (`BlogMedia` + Direct `blog-uploads/...`):**
   - Normalize `relativePosix = decodedSegments.join("/")`.
   - Enforce `public` compatibility namespace strictly to `blog-uploads/...` (never arbitrary filesystem paths or non-blog storage prefixes).
   - Compute candidate `storageKey`:
     - First validate if `blog-uploads/${relativePosix}` passes strict `[a-zA-Z0-9_\-./]` key constraints;
     - Also query `prisma.blogMedia.findFirst` by `{ publicPath: "/blog/wp-content/uploads/" + relativePosix }` or `{ originalRelativePath: relativePosix }` (ordered deterministically `orderBy: { wpAttachmentId: "asc" }` for shared-key groups `#2376`/`#2460` and `#3107`/`#3125`) — `.catch(() => null)` only for non-fatal DB errors, or short-circuiting `404` immediately if `copyStatus === "MISSING_SOURCE"`.
     - If `BlogMedia` row supplies a verified `storageKey` starting with `blog-uploads/`, use that key (covering sanitized filenames cleanly); note `1,644` derivatives and `3` `originalImage` siblings have no separate `BlogMedia` row and resolve directly via `blog-uploads/${relativePosix}` (or `buildSafeBlogStorageKey(relativePosix)`).
3. **Symlink-Safe Containment Check + `StorageProvider` Streaming:**
   - Before calling `serveMediaObject()` when `driver === "local"`, run `assertLocalPathContainmentNoSymlinks(baseDir, safeKey)` using `fs.lstat()` on each path segment inside `MEDIA_STORAGE_ROOT` + `fs.realpath()` prefix verification against `fs.realpathSync(MEDIA_STORAGE_ROOT)`. Reject symlinks/reparse points with `403`/`404` (and do **not** fall back to `public/` for `blog-uploads/` keys!).
   - Call `serveMediaObject(request, effectiveKey, { fileName, mimeType, sizeBytes })`, enhanced to emit `Last-Modified` alongside `ETag` and handle malformed `%` cleanly.

---

## 4. Security Requirements Checklist for Implementation

The implemented compatibility handler MUST satisfy every control below:

- **Methods:** Export `GET` and `HEAD` (`export const runtime = "nodejs"; export const dynamic = "force-dynamic";`); Next.js automatically rejects unsupported methods cleanly (`405`).
- **Traversal & Encoding Defense:** Decode each route segment once safely (`400` on `URIError`), reject `%2f`/`%5c`/`\` before and after decoding, reject `.` / `..` segments (`..`, `%2e%2e`, `%2e%2e%2f`, double-encoded `%252e%252e` where literal `%` or disallowed chars fail `[a-zA-Z0-9._-]`), reject `\0`, `://`, and `C:`/`D:` Windows drive prefixes.
- **Strict Namespace Scoping:** Map strictly under `blog-uploads/` inside `MEDIA_STORAGE_ROOT` (`LocalStorageProvider`) or `S3StorageProvider`; never read arbitrary filesystem paths and skip `public/` fallback for `blog-uploads/`.
- **Symlink / Reparse-Point Protection:** Verify `lstat()` (`!isSymbolicLink()`) for target directory components/file and verify `fs.realpath()` stays strictly inside `fs.realpathSync(MEDIA_STORAGE_ROOT)`.
- **No Script Execution / Header Hardening:** Block high-risk extensions (`.php`, `.htaccess`, etc.), always send `X-Content-Type-Options: nosniff`, force `image/svg+xml` to `Content-Disposition: attachment` + `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`, sanitize `Content-Disposition` filename headers, and keep HTML sanitization unchanged.
- **No Information Disclosure:** Return uniform `400` / `404` / `500` plain-text responses without stack traces, `MEDIA_STORAGE_ROOT` paths, SQL errors, or attachment IDs.
- **No Open Proxy:** Handler accepts only local storage keys under `blog-uploads/` — never fetches remote URLs or query-string target hosts.

---

## 5. Local Route Testing Plan (Isolated Rehearsal Root Only)

Run all automated/manual verification strictly against `MEDIA_STORAGE_ROOT = D:\Geeta Edu\staging\db-rehearsal\media-storage` (and an isolated temporary copy in `os.tmpdir()` ONLY for tests needing a synthetic symlink or SVG file — **never mutate** `D:\Geeta Edu\staging\db-rehearsal\media-storage`):

| # | Scenario | Concrete Test Input | Expected HTTP Status & Assertions |
| ---: | :--- | :--- | :--- |
| **1** | Existing uploaded primary image | `GET /blog/wp-content/uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` | `200 OK`; binary SHA-256 matches `8f16e4b8...ca1f6` (`94,502` B); `Content-Type: image/webp`; `Content-Disposition: inline` |
| **2** | Nested year/month & `-scaled`/derivative paths | `GET` on `2025/09/photo-1448932223592-d1fc686e76ea-scaled.jpg`, `2025/09/photo-1448932223592-d1fc686e76ea-300x200.jpg`, and `2026/01/MBA.webp.webp` | `200 OK` on primary, unscaled `originalImage`, derivative `-300x200`, and Installation B recovery (`MBA.webp.webp`) |
| **3** | JPEG, PNG, WebP & SVG behavior | `GET` `.jpg`/`.jpeg`, `.png`, `.webp` from rehearsal root; plus `.svg` in isolated `tmpdir` storage copy | Raster types return `image/jpeg`, `image/png`, `image/webp` + `inline`; SVG returns `image/svg+xml`, `Content-Disposition: attachment`, and restrictive CSP sandbox |
| **4** | Duplicate `BlogMedia` rows sharing one `storageKey` | `GET /blog/wp-content/uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` (`#2376` & `#2460`) and `2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp` (`#3107` & `#3125`) | Deterministic `200 OK`; consistent metadata; matches shared physical file bytes |
| **5** | `HEAD` request | `HEAD /blog/wp-content/uploads/2026/06/jobs-for-journalism-and-mass-communication.webp` | `200 OK`, zero response body (`byteLength === 0`), matching `Content-Length`, `Content-Type`, `ETag`, `Last-Modified`, `Cache-Control` |
| **6** | Missing source & non-existent asset | `GET /blog/wp-content/uploads/2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp` (`#2386`), plus `2026/06/does-not-exist.webp` | `404 Not Found`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, body `"Not Found"` (no paths/stack traces) |
| **7** | URL-encoded spaces, valid punctuation & malformed `%` | Isolated `tmpdir` fixture for `my%20file%20(1).webp` (hashed via `buildSafeBlogStorageKey` or mapped `BlogMedia` row); malformed `%E0%A4%A`; uppercase/valid `.webp` | Valid mapped encoded path -> `200 OK` (or safe `404` if unmapped); malformed percent sequence -> `400 Bad Request` (not `500`) |
| **8** | Encoded `..` traversal | `GET` `../.env`, `%2e%2e/.env`, `%2e%2e%2fpackage.json`, `%252e%252e/secret`, `2026%5c..%5csecret.txt`, null byte `%00` | `400 Bad Request` (or Next path normalization caught before handler, never `200` / never leaks parent files) |
| **9** | Absolute path, protocol & drive letters | `GET` `/etc/passwd` prefix forms, `C:/Windows/win.ini`, `D:%3a/Geeta%20Edu/...`, `file://...` | `400 Bad Request`, `X-Content-Type-Options: nosniff` |
| **10** | Symlink / reparse escape | Isolated `tmpdir` root containing a symlink `blog-uploads/2026/06/escape.webp` targeting a file outside the `tmpdir` root | Rejected (`403`/`404`/`400`), never serves external file bytes |
| **11** | MIME, `ETag`, `Last-Modified` & cache headers | Inspect `200 OK` headers then replay `GET` with `If-None-Match: <ETag>` | `200` includes `Content-Type`, `ETag`, `Last-Modified`, `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`, `Accept-Ranges: bytes`, `X-Content-Type-Options: nosniff`; conditional `GET` returns `304 Not Modified` |

---

## 6. Files Expected to Change in Future Implementation

| File | Planned Role |
| :--- | :--- |
| `src/app/blog/wp-content/uploads/[...path]/route.ts` *(New)* | Dedicated App Router `GET`/`HEAD` handler preserving `/blog/wp-content/uploads/...` URLs without redirects. |
| `src/server/media/blogMediaResolver.ts` *(New)* | Pure/testable path decoding, traversal/drive/extension validation, `BlogMedia` DB lookup (`publicPath` / `originalRelativePath` / `storageKey` + `MISSING_SOURCE` check), and symlink/containment guard (`lstat` + `realpath`). |
| `src/server/media/mediaResponse.ts` *(Minor hardening)* | Emit `Last-Modified` header alongside `ETag`, and keep `serveMediaObject()` consistent for `HEAD` and `304`. |
| `src/server/media/provider.ts` *(Minor hardening)* | Add `lstat`/`realpath` containment verification inside `LocalStorageProvider` (so symlinks inside `MEDIA_STORAGE_ROOT` or fallbacks can never escape). |
| `next.config.ts` *(Minor config update)* | Add `{ pathname: "/blog/wp-content/uploads/**", search: "" }` to `images.localPatterns` when blog pages begin using `next/image`. |
| `src/proxy.ts` *(Optional performance tweak)* | Exclude `blog/wp-content/uploads/` from proxy matcher alongside `uploads/`. |
| `scripts/wordpress-migration/blog-media-route.test.ts` *(New)* | Automated route/resolver test suite covering all 11 scenarios in Section 5 using isolated temporary storage & mocked/read-only fixtures. |
