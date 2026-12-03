# Phase 6E.3 — Hardened Legacy WordPress Media URL Compatibility Implementation

**Implementation Date:** 2026-12-03  
**Architecture Chosen:** Option B (Dedicated App Router Compatibility Route + Hardened Shared Storage & Response Pipeline)  
**Audit Basis:** [docs/blog-media-url-compatibility-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-media-url-compatibility-audit.md)

---

## 1. Files Created and Modified

| Action | File | Purpose |
| :--- | :--- | :--- |
| **Created** | [src/app/blog/wp-content/uploads/[...path]/route.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/wp-content/uploads/%5B...path%5D/route.ts) | Next.js App Router `GET` / `HEAD` handler (`runtime = "nodejs"`, `dynamic = "force-dynamic"`) serving `/blog/wp-content/uploads/...` directly without redirects. |
| **Created** | [src/server/media/blogMediaKey.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/blogMediaKey.ts) | Canonical `FORBIDDEN_MEDIA_BASENAMES`, `HIGH_RISK_BLOG_MEDIA_EXTENSIONS`, `assertSafeMediaRelativePath()`, `buildSafeBlogStorageKey()`, and `buildLegacyBlogPublicPath()`. |
| **Created** | [src/server/media/blogMediaResolver.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/blogMediaResolver.ts) | Single-decode segment validation, `blog-uploads/` namespace lock, duplicate-key `BlogMedia` resolution, `MISSING_SOURCE` 404 handling, and fail-closed `500` on DB errors. |
| **Modified** | [src/server/media/provider.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/provider.ts) | Fixed `sanitizeStorageKey()` leading-slash rejection; added `UnsafeMediaPathError`, path-component `lstat()` + symlink/reparse checks, `realpath()` containment inside root & `public/` fallbacks, fd-based `open(..., O_RDONLY | O_NOFOLLOW)` reads, and disabled `public/` fallback for `blog-uploads/`. |
| **Modified** | [src/server/media/mediaResponse.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/media/mediaResponse.ts) | Emitted `Last-Modified` header (`updatedAt.toUTCString()`), implemented `If-Modified-Since` subordinate to `If-None-Match` (`304`), added `HEAD` optimization on `Range` (`206`), mapped `UnsafeMediaPathError` -> opaque `403`, and added `Cache-Control: no-store` + `X-Content-Type-Options: nosniff` on errors. |
| **Modified** | [next.config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/next.config.ts) | Added `{ pathname: "/blog/wp-content/uploads/**", search: "" }` to `images.localPatterns`. |
| **Modified** | [src/proxy.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/proxy.ts) | Excluded `blog/wp-content/uploads/` from proxy matcher alongside `uploads/`. |
| **Modified** | [scripts/wordpress-migration/importer-media.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-media.ts) | Shared `buildSafeBlogStorageKey` & safety constants directly from `src/server/media/blogMediaKey.ts` (zero duplicate logic). |
| **Created** | [scripts/wordpress-migration/blog-media-route.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/blog-media-route.test.ts) | 18-case isolated automated test suite covering compatibility serving, headers, Next.js `getRouteMatcher` decoding, attacks, symlinks, and fallback isolation. |
| **Modified** | [docs/blog-importer-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-runbook.md) | Updated the Pre-Cutover legacy upload URL dependency note to reference Phase 6E.3 implementation. |

---

## 2. Route Behavior & URL Decoding Semantics

- **Preserved Public URL:** Requests to `/blog/wp-content/uploads/<relative-path>` are handled directly in-process via `GET` and `HEAD` without redirecting to `/api/media/`.
- **Next.js `16.4.6` Route Parameter Decoding Verified:** Inspection of [route-matcher.js](file:///d:/Geeta%20Edu/projects/Geeta-University/node_modules/next/dist/shared/lib/router/utils/route-matcher.js#L17-L34) confirmed `getRouteMatcher()` runs `decodeURIComponent()` once per catch-all segment before invoking Route Handlers (throwing `DecodeError` on malformed `%` sequences).
- **Exactly-Once Decoding Strategy (`validateBlogMediaSegments`):**
  - Compares each `params.path` element against the raw segment extracted from `request.url` pathname.
  - When Next.js already decoded a segment (`wireSeg !== rawParam`), the resolver refuses to decode it a second time.
  - When invoked directly in tests with still-encoded segments (`wireSeg === rawParam`), it runs `decodeURIComponent` at most once (catching `URIError` -> opaque `400 Bad Request`).
  - Rejects any remaining `%` after single decode (eliminating double-encoding attacks such as `%252e%252e`), plus empty/`.`/`..` segments, encoded/literal `/` or `\`, `\0`, ASCII control chars, `:`, protocol markers, drive prefixes, forbidden basenames (`terbyf3s2dvl.php`, `.htaccess`, `.user.ini`, `wp-config.php`), and script extensions (`php`, `phtml`, `cgi`, `sh`, `exe`, etc.).
- **Namespace & Storage Abstraction:** Resolves strictly inside `blog-uploads/` and delegates streaming to `serveMediaObject()` (`LocalStorageProvider` or `S3StorageProvider`). No remote proxy or arbitrary filesystem access is permitted.

---

## 3. Path Validation, Symlink Protection & `LocalStorageProvider` Hardening

- **`sanitizeStorageKey()`:** Now rejects leading `/` or `\` *before* normalization (fixing a prior ordering bug and making [testStorageAndManifest.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/testStorageAndManifest.ts#L49) pass 19/19), plus `\0`, `..`, `://`, drive letters (`C:`), and `.`/empty segments.
- **Per-Component `lstat()` + Canonical `realpath()` Verification (`inspectContainedFile`):**
  - Checks `lstat(rootDir)` and `realpath(rootDir)`.
  - Walks every segment inside `safeRelKey`, calling `lstat(current)` on each intermediate directory and leaf file, throwing `UnsafeMediaPathError` (`code: "ELOOP"`, HTTP `403 Forbidden`) if any directory or leaf is a symbolic link or Windows junction (`isSymbolicLink()`), or non-regular file.
  - Verifies `path.relative(baseReal, await realpath(current))` remains strictly inside `baseReal`.
- **FD-Backed Reads & `O_NOFOLLOW` (`openSafeReadHandleForKey`):**
  - Opens validated paths via `open(realTargetPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0))` and derives size/`mtime` via `handle.stat()` and streams via `handle.createReadStream()`, reducing check-then-read TOCTOU exposure across Linux/POSIX and Windows.
- **No `public/` Fallback for `blog-uploads/`:** `resolveFallbackCandidateKeys()` explicitly returns `[]` whenever `safeKey.startsWith("blog-uploads/")`, guaranteeing missing rehearsal/blog media can never accidentally resolve from `public/`. Existing `/uploads/...` fallback paths retain backward compatibility and apply the identical `lstat()` + `realpath()` guard against `public/`.

---

## 4. Duplicate Keys, Missing Sources & Response Headers

- **Duplicate `BlogMedia` Records:** `defaultLookupBlogMedia()` queries `publicPath`, `originalRelativePath`, and `expectedStorageKey` ordered deterministically by `wpAttachmentId ASC, id ASC`. `pickAuthoritativeBlogMediaRecord()` ranks `COPIED` -> `VERIFIED` -> `PENDING` -> `FAILED` -> `MISSING_SOURCE`, ensuring shared-key groups (`#2376`+`#2460` and `#3107`+`#3125`) serve deterministically and sanitized-filename keys stored in `BlogMedia.storageKey` resolve cleanly.
- **Derivatives & `originalImage` Variants:** When no individual `BlogMedia` row exists (e.g. `1,644` size derivatives and `3` unscaled `originalImage` siblings), the validated path maps via `buildSafeBlogStorageKey()` under `blog-uploads/`.
- **Missing Sources & DB Failures:**
  - If all matching DB rows report `MISSING_SOURCE` (or the file is missing on storage), returns opaque `404 Not Found` (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`).
  - Unexpected Prisma/DB errors are logged server-side via `serverLogger.error` and return opaque `500 Internal Media Server Error` (`Cache-Control: no-store`) — **never** masked as `404`.
- **MIME, SVG, Caching, `ETag`, `Last-Modified`, `HEAD`, `Range`:**
  - Inline-safe raster types (`webp`, `jpg`/`jpeg`, `png`, etc.) send `Content-Disposition: inline`; SVGs force `Content-Disposition: attachment` + `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`.
  - Emits `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`, weak `ETag`, `Last-Modified` (`updatedAt.toUTCString()`), `Accept-Ranges: bytes`, and `X-Content-Type-Options: nosniff`.
  - `If-None-Match` (`304`) strictly takes precedence over `If-Modified-Since` (`304`).
  - `HEAD` emits matching headers (`200` / `206` / `304`) with an empty body without opening unnecessary streams; byte ranges emit `206` / `416` cleanly.

---

## 5. Automated Validation Results

All checks ran **after** the final code edits (with `.env` DB URLs removed in route tests and zero DB mutations):

| Check / Suite | Command | Result |
| :--- | :--- | :--- |
| Prisma Schema Validation | `npx prisma validate` | **PASS** (valid) |
| TypeScript Typecheck | `npx tsc --noEmit` | **PASS** (`0` errors) |
| New Route & Resolver Suite | `npx tsx scripts/wordpress-migration/blog-media-route.test.ts` | **18 / 18 PASS** (rehearsal WebP read-only binary SHA check, nested `2026/01` & `2025/09`, `-scaled` + derivatives, JPEG/PNG/WebP MIME, SVG attachment+CSP, duplicate keys, `HEAD`, `MISSING_SOURCE` 404, non-existent 404, Next matcher + direct encoded filename, malformed `%` `DecodeError` + 400, traversal/double-encoding/separators/null/drive/protocol/`.php` 400, file symlink & dir junction 403, `ETag` 304 + `If-None-Match` precedence, Range 206/416, `Last-Modified` + `If-Modified-Since` 304, no `public/` fallback for `blog-uploads/` + `/uploads/` fallback intact, DB error opaque 500) |
| Existing Blog Importer Suite | `npx tsx scripts/wordpress-migration/importer.test.ts` | **28 / 28 PASS** |
| Media Storage Verifier Suite | `npx tsx scripts/wordpress-migration/verify-media-storage.test.ts` | **4 / 4 PASS** |
| Inventory & Media Scanner Suite | `npx tsx scripts/wordpress-migration/inventory.test.ts` | **PASS** |
| Storage & Legacy Assets Suite | `npx tsx scripts/testStorageAndManifest.ts` | **19 / 19 PASS** |

### Tests Not Executed Directly & Remaining Limitations

- **Live Next.js HTTP Server End-to-End Test:** A live `next start` / `next dev` process was **not** started because `.env` / `.env.local` point `DATABASE_URL` to remote `82.25.121.78:3306` and local rehearsal DB credentials are outside agent env; live Next.js route-param behavior was tested programmatically via `next/dist/shared/lib/router/utils/route-matcher` (`getRouteMatcher`) and `handleBlogMediaRequest()`, and `/uploads/[...path]` + `/api/media/[...key]` regression was verified via `serveMediaObject()` + `testStorageAndManifest.ts` (`19/19`).
- **Pre-route Malformed `%` Status under Live `next start`:** Because Next.js `getRouteMatcher()` throws `DecodeError` (`failed to decode param`) before dispatching `[...path]/route.ts`, Next.js server middleware/error layer handles malformed wire `%` upstream of the handler, whereas malformed segments reaching the handler return `400 Bad Request`.
- **Platform `O_NOFOLLOW`:** On Linux/Hostinger deployments, `fs.constants.O_NOFOLLOW` enforces kernel-level no-follow during `open()`. On Windows (`O_NOFOLLOW === undefined`), trailing symlink rejection relies on the preceding `lstat()` + `realpath()` check rather than kernel `O_NOFOLLOW`.
- **Non-Mutation Confirmation:** Zero edits were made to `.env`, `.env.local`, `prisma/schema.prisma`, migration SQL files, HTML sanitizer configuration (`src/lib/security/htmlSanitizer.ts`), production DB, local rehearsal DB (`u232028417_Geeta_Next`), WordPress DB, or `D:\Geeta Edu\staging\db-rehearsal\media-storage`.
