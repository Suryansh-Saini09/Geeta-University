# Phase 6F.1 — Blog Rendering Architecture & Data-Mapping Audit

**Audit Date:** 2026-12-03  
**Audit Mode:** Strictly Read-Only Architecture & Data-Mapping Audit  
**Deliverable:** [docs/blog-rendering-architecture-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-rendering-architecture-audit.md)  
**Predecessor:** Phase 6E.3 ([docs/blog-media-url-compatibility-implementation.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-media-url-compatibility-implementation.md))

---

## 1. Audit Scope, Data Sources & Unverified Runtime Items

### Sources Inspected Read-Only
- Next.js App Router tree, layouts, config, proxy, SEO, UI components, CSS tokens, and cache helpers under `src/` and `next.config.ts`.
- Complete `Blog*` Prisma models in [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma#L850-L1220).
- Migration & integrity artifacts:
  - [reports/blog-import-local-media-copy-20261203.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-import-local-media-copy-20261203.json) (latest local rehearsal apply, run `cmx6zwvpa0000ureg3j2iq0dv`)
  - [reports/blog-media-storage-integrity-20261203.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-media-storage-integrity-20261203.json)
  - [reports/wordpress-source-detail-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-detail-audit.json) & [docs/wordpress-source-detail-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-source-detail-audit.md)
  - [scripts/wordpress-migration/importer-transform.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/importer-transform.ts)

### Unverified Items Requiring Local Rehearsal DB Read-Only Check Before Implementation
Local rehearsal MariaDB (`127.0.0.1:3307`, `u232028417_Geeta_Next`) credentials were not present in the session environment, and `.env` / `.env.local` point to remote `82.25.121.78:3306` (strictly uncontacted). Based on existing migration reports, only the following **content-level specifics** remain to be inspected via a single read-only `SELECT` on the local rehearsal DB before coding Phase 6F.2:
1. **Exact `<iframe>` tag attributes / `src` domain in WP Post `#682`** (`what-does-llm-degree-stand-for`) — needed to confirm whether it is a trusted YouTube/Google Maps embed or should be stripped/replaced with a link.
2. **Exact surrounding context of `[VERIFY]` markers in WP Posts `#2324` (`×4`) and `#2346` (`×1`)** — needed for editorial review before cutover.
3. **Spot-check of `BlogPost.contentHtml` `<img src>` attributes** — Phase 4A (`inContentUploadReferencesCount = 0`) confirmed zero inline `/wp-content/uploads/` `<img>` references across posts, so verifying whether any non-`/wp-content/uploads/` inline `<img>` tags appear in `contentHtml` requires a single DB read-only query.

---

## 2. Existing Next.js Application Architecture

### 2.1 Global Layout, Chrome & Landmark Rules
- **[src/app/layout.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/layout.tsx):** Loads Google fonts `Source_Sans_3` (`--font-sans`) and `Zilla_Slab` (`--font-serif`), reads `x-is-standalone-route` set by [src/proxy.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/proxy.ts), fetches footer, social links, and header navigation, and renders `<LenisProvider><SiteChrome navData={navData} footer={<Footer ... />}>{children}</SiteChrome></LenisProvider>`.
- **[src/components/layout/SiteChrome.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/components/layout/SiteChrome.tsx):** Already renders `<Navbar />`, `<FloatingSocialBar />`, **`<main className="w-full min-w-0 flex-1">{children}</main>`**, `<Footer />`, and `<MerittoFloatingEnquiry />` on all non-standalone routes (everything except `/admin/*` and `/social-links/*`).
  - **Architectural Rule for `/blog/**`:** Never duplicate `<Navbar />`, `<Footer />`, or a nested `<main>` inside blog pages/layouts. Wrap blog views in `<div>` or `<article>` (matching [src/app/news/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/news/page.tsx) and [src/app/scholarship/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/scholarship/page.tsx)).
  - **Footer Link:** [src/validations/footer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/validations/footer.ts#L264-L265) already defines `label: "Blog"`, `href: "https://geetauniversity.edu.in/blog/"`.

### 2.2 Design Tokens, Typography & UI Patterns
- **[src/app/globals.css](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/globals.css):** Tailwind CSS v4 (`@import "tailwindcss";`, `@theme`) using:
  - Colors: `--gu-navy: #0A1F44`, `--gu-navy-mid: #1A3A6B`, `--gu-navy-steel: #2C5282`, `--gu-gold: #E8871A`, `--gu-gold-light: #F5A623`, `--gu-bg: #F7F9FC`, `--gu-text: #1A1A2E`, `--gu-text-muted: #64748B`, `--gu-border: #E2E8F0`.
  - Layout container: `.gu-container` (`width: min(1200px, calc(100% - 48px))`, collapsing to `32px` gutter `<=768px` and `24px` gutter `<=480px`), `h1`–`h6` using `Zilla Slab` (`font-serif`), body using `Source Sans 3` (`font-sans`).
- **Existing Reusable UI Conventions:**
  - **Listing / Pagination:** [src/app/news/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/news/page.tsx) uses server-side paginated lists (`pageSize = 12`) with Prev/Next links.
  - **Breadcrumbs + JSON-LD:** [src/app/scholarship/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/scholarship/page.tsx#L152-L215) renders semantic `<nav aria-label="Breadcrumb">` paired with `@type: "BreadcrumbList"` JSON-LD.
  - **FAQ Accordions:** [src/components/faq/FAQAccordionSection.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/components/faq/FAQAccordionSection.tsx) implements interactive disclosure items cleanly (or accessible `<details>`/`<summary>`).
  - **404 & Error Handling:** Root [src/app/not-found.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/not-found.tsx) and [src/app/error.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/error.tsx) handle `notFound()` and sanitized error digests cleanly (`blog/[slug]` should call `notFound()` whenever a post is missing, unpublished, or invalid).

### 2.3 Routing, Cache & Database Patterns
- **[src/app/[slug]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/%5Bslug%5D/page.tsx):** Captures **single-segment** slugs only; multi-segment `/blog/...` paths never collide with it.
- **[src/server/cache/tags.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/cache/tags.ts):** Uses `unstable_cache(..., { revalidate: DEFAULT_CACHE_TTL, tags })` (`300s` TTL) with tag helpers (`invalidateCacheTag()`). Add dedicated `blogList`, `blogPost(slug)`, `blogCategory(slug)`, `blogTag(slug)`, `blogSettings` tags for phase 6F.2 services (note: when scheduling/date-gating matters, keep listing/article queries either short-TTL + `lte: new Date()` filtering at read time or `dynamic = "force-dynamic"` matching [news.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/services/news.ts)).

---

## 3. Blog Prisma Schema & Exact Field Mapping

All 14 `Blog*` models reside in [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma#L861-L1220) (the 13 content/config models below plus `BlogMigrationRun` for import audit state):

| Blog Requirement | Actual Prisma Field / Relation | Rendering Purpose |
| :--- | :--- | :--- |
| **Post title** | `BlogPost.title` (`VarChar(512)`) | Article `<h1>`, card title, fallback SEO title |
| **Post slug** | `BlogPost.slug` (`VarChar(255)`, `@@unique([postType, slug])`, `@@index([slug])`) | Canonical `/blog/<slug>` route resolution |
| **HTML content** | `BlogPost.contentHtml` (`LongText`), `contentFormat`, `hasShortcodes`, `detectedShortcodes` (`Json?`) | Sanitized article body + `[ez-toc]` replacement |
| **Excerpt** | `BlogPost.excerpt` (`Text?`) | Listing card summary & meta description fallback (with plain-text truncation fallback from `contentHtml` if `excerpt` is null/empty) |
| **Publication date** | `BlogPost.publishedAt` (`DateTime?`), `wpModifiedAt` (`DateTime?`), `updatedAt` (`DateTime`) | Display date, `scheduled` filter (`<= now`), JSON-LD `datePublished`/`dateModified` |
| **Author** | `BlogPost.author` -> `BlogAuthor` (`displayName`, `slug`, `bio`, `avatarUrl`, `isLegacyOnly`) | Editorial byline & author schema (`email` is null / redacted on legacy user `#1`) |
| **Featured image** | `BlogPost.featuredMedia` -> `BlogMedia` (`publicPath`, `storageKey`, `copyStatus`, `altText`, `caption`, `width`, `height`, `derivatives`) | Listing card & hero image via `/blog/wp-content/uploads/...` |
| **Categories** | `BlogPost.taxonomies` -> `BlogPostTaxonomy` (`isPrimary`, `termOrder`) -> `BlogTermTaxonomy` (`taxonomyType = "category"`, `seoTitle`, `seoDescription`, `description`, `count`) -> `BlogTerm` (`name`, `slug`) + `BlogTermMeta` (`category_items`) | Primary badge, breadcrumbs, `/blog/category/[slug]` archives |
| **Tags** | Same relation chain with `BlogTermTaxonomy.taxonomyType = "post_tag"` -> `BlogTerm` (`name`, `slug`) | Article tag chips, `/blog/tag/[slug]` archives (`noindex`) |
| **SEO title** | `BlogPost.seoTitle` (`VarChar(512)?`) -> fallback `BlogPost.title` + `BlogSettings.blogTitle` | `<title>` in `generateMetadata()` |
| **SEO description** | `BlogPost.seoDescription` (`Text?`) -> fallback `BlogPost.excerpt` / text excerpt | `<meta name="description">` |
| **Canonical URL** | `BlogPost.canonicalUrl` (`VarChar(512)?`) -> validated/fallback via `resolveSafeCanonicalUrl(..., "/blog/" + slug)` | `<link rel="canonical">` |
| **Open Graph & Twitter** | `BlogPost.ogTitle`, `ogDescription`, `ogImageUrl`, `ogType`, `twitterTitle`, `twitterDescription`, `twitterImageUrl`, `twitterCard` + `featuredMedia` fallback | Social sharing previews |
| **FAQ information** | `BlogPost.structuredData` (`Json?` containing W3C `FAQPage` `{ "@context", "@type": "FAQPage", mainEntity: [...] }`) + raw `_post_faqs` in `BlogPostMeta` | Accessible FAQ disclosure block & `FAQPage` JSON-LD |
| **Article status** | `BlogPost.status` (`BlogPostStatus`: `PUBLISHED | DRAFT | PENDING_REVIEW | SCHEDULED | PRIVATE | TRASHED | ARCHIVED`) & `BlogPost.postType` | Strict public visibility gate (`status === "PUBLISHED"` && `postType === "post"` && `publishedAt <= now`) |

### Additional Prisma Relations Verified
- `BlogPost.revisions` (`BlogPostRevision`), `BlogPost.meta` (`BlogPostMeta`), `BlogPostRevision.createdByAdmin` -> **internal CMS/audit only**; never queried on public blog routes.
- `BlogPost.comments` (`BlogComment`: `status: APPROVED | PENDING | SPAM | TRASH`, `authorEmail`/`authorIp`/`userAgent` **must never be queried or serialized** to public client props; if comments are later displayed, project `id`, `authorName`, `content`, `commentedAt`, `parentId` only with `status = APPROVED` and `commentType = "comment"`).
- `BlogSettings` (`id = "default"`): `blogTitle`, `blogDescription`, `postsPerPage` (`12`), `heroMedia` (`BlogMedia?`), `featuredPost` (`BlogPost?`), `featuredCategory` (`BlogTermTaxonomy?`), `seoTitle`, `seoDescription`, `ogImageUrl`, `legacySiteUrl`.

### Recommended Read-Only Public Query Shapes
- **Published Listing (`getPublishedBlogPosts`)**: Filter `where: { postType: "post", status: "PUBLISHED", publishedAt: { not: null, lte: now } }` with optional category/tag `taxonomies: { some: { termTaxonomy: { taxonomyType, term: { slug } } } }`. Order by `[{ publishedAt: "desc" }, { id: "desc" }]`. `select` only listing fields (`id`, `slug`, `title`, `excerpt`, `publishedAt`, `author: { select: { displayName, slug } }`, `featuredMedia: { select: { publicPath, copyStatus, altText, width, height, derivatives } }`, and `taxonomies` where `termTaxonomy.taxonomyType === "category"`).
- **Single Article (`getPublishedBlogPostBySlug`)**: `prisma.blogPost.findFirst({ where: { postType: "post", slug, status: "PUBLISHED", publishedAt: { not: null, lte: now } }, select: ... })` (never query `meta`, `revisions`, or `comment.authorEmail`/`authorIp`).

---

## 4. Imported Data Reconciliation & Public Visibility Gate

Reconciled against [blog-import-local-media-copy-20261203.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-import-local-media-copy-20261203.json) & [blog-media-storage-integrity-20261203.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/blog-media-storage-integrity-20261203.json):

| Model / Entity | Audit Baseline | Latest Local Report | Public Visibility / Exclusion Rule |
| :--- | :--- | :--- | :--- |
| `BlogPost` | `411` (`405` published, `6` drafts) | **`411`** (`405` `PUBLISHED`, `6` `DRAFT`) | Expose ONLY `postType = "post" AND status = "PUBLISHED" AND publishedAt IS NOT NULL AND publishedAt <= NOW()`; drafts (`2062`, `2611`, `2661`, `2688`, plus 2 others) return `404`. |
| `BlogAuthor` | `1` | **`1`** | Public attribution `GU` (`isLegacyOnly: true`); `email` and `websiteUrl` are `null`. |
| `BlogMedia` | `439` | **`439`** (`434` `COPIED`, `2` `VERIFIED`, `3` `MISSING_SOURCE`) | Serve only `COPIED` / `VERIFIED` assets; skip `MISSING_SOURCE` (`2386–2388`) and `#2376`'s `3` stale replaced derivatives. |
| `BlogTaxonomy` | `2` (`category`, `post_tag`) | **`2`** | `123` `BlogTerm` & `123` `BlogTermTaxonomy` (`42` categories, `81` tags; `36` `BlogTermMeta`). |
| `BlogPostTaxonomy` | `545` | **`545`** (`342` `isPrimary = true`) | All `405` published posts have `>= 1` category (`5` categories & `3` tags have `count = 0`). |
| `BlogPostMeta` / `Revisions` | `8,531` / `2,150` | **`8,531`** / **`2,150`** | Internal provenance only; never exposed publicly. |
| `BlogComment` | `9` (latest snapshot) | **`9`** (`8` `APPROVED`, `1` `PENDING`, `0` meta) | Reconciled with WP `#1596` added post-Phase 5C; never render `PENDING`/`SPAM`/`TRASH`. |
| `BlogSettings` | `1` | **`1`** (`postsPerPage = 12`) | Overrides legacy WP `posts_per_page = 120`. |

**Slug Safety Filter:** Validate dynamic `[slug]` params against `/^[a-z0-9-]+$/i` (matches `sitemap.ts` `SAFE_SLUG_PATTERN`) before querying; note all `4` fallback empty-slug records (`2062`, `2661`, `2812`, `2970`) are `DRAFT`, so `0` published posts lack valid slugs.

---

## 5. Public Route Matrix & URL Compatibility Plan

Original WordPress site (`https://geetauniversity.edu.in/blog/`) used flat `permalink_structure: "/%postname%/"` (`https://geetauniversity.edu.in/blog/<slug>/`). **Recommendation:** support path-based pagination routes (`/blog/page/[number]`, etc.) cleanly alongside `?page=` (or redirect `?page=N` / canonicalize page `1` back to page `0` path) so inbound WordPress pagination URLs do not 404:

| Route Path | File Location | Intended Behavior & Precedence |
| :--- | :--- | :--- |
| `/blog` (`/blog/`) | `src/app/blog/page.tsx` | Paginated published post index (`postsPerPage = 12`, featured hero/highlight optional from `BlogSettings`) |
| `/blog/page/[number]` | `src/app/blog/page/[number]/page.tsx` | Valid integer `>= 2` pagination page (`number === "1"` 308/301 -> `/blog`; invalid -> `notFound()`) |
| `/blog/[slug]` | `src/app/blog/[slug]/page.tsx` | Published post article; static segments (`wp-content`, `category`, `tag`, `page`) always take App Router precedence over `[slug]` |
| `/blog/category/[slug]` & `/page/[number]` | `src/app/blog/category/[slug]/...` | Indexable category archive (`noindex` if `0` published posts per WP `noindex_empty_taxonomies: "on"`) |
| `/blog/tag/[slug]` & `/page/[number]` | `src/app/blog/tag/[slug]/...` | Tag archive rendered with `robots: { index: false, follow: true }` per Rank Math `tax_post_tag_robots` |
| `/blog/wp-content/uploads/[...path]` | `src/app/blog/wp-content/uploads/[...path]/route.ts` *(Live Phase 6E.3)* | Serves migrated media directly from `blog-uploads/`; static prefix `wp-content` guarantees zero capture by `[slug]` |

### Trailing Slash Behavior
- [next.config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/next.config.ts) uses Next.js default (`trailingSlash: false`). Next.js automatically 308-redirects incoming `/blog/<slug>/` requests to `/blog/<slug>`, and [urlSafety.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/seo/urlSafety.ts) strips trailing slashes in `resolveSafeCanonicalUrl()`.
- **Important Caution:** Enabling `trailingSlash: true` in `next.config.ts` is global and would change URLs for every existing university route (`/about-us`, `/news/...`, `/programs/...`). Keep `trailingSlash: false` globally unless an explicit product/SEO decision mandates trailing-slash parity across the entire domain.

---

## 6. Article HTML Rendering & Isolated Sanitizer (`src/lib/security/blogHtmlSanitizer.ts`)

- **Preserve [src/lib/security/htmlSanitizer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/security/htmlSanitizer.ts) Unchanged:** Current `SANITIZER_OPTIONS` strips `<img>` and `<iframe>` and must stay untouched for its existing CMS callers (`GeetaInNewsClient`, `ProgramAbout`).
- **New Isolated Module (`src/lib/security/blogHtmlSanitizer.ts`):** Built on already-installed `sanitize-html` (`^2.18.1`), returning `{ sanitizedHtml, headings }`:
  - **Allowed Tags:** `p`, `br`, `hr`, `h1`–`h6`, `b`, `strong`, `i`, `em`, `u`, `s`, `sub`, `sup`, `small`, `mark`, `span`, `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `blockquote`, `pre`, `code`, `table`, `caption`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`, `a`, `figure`, `figcaption`, `img`. (Strip `<script>`, `<style>`, `<object>`, `<embed>`, `<applet>`, `<form>`, `<input>`, SVG `<svg>`, all `on*` event attributes, and `style=` inline CSS.)
  - **Links (`a`):** Permit `href` (`http`, `https`, `mailto`, `tel`, relative `/`), `title`, `target`, `rel`; add `rel="noopener noreferrer"` automatically on external/blank links and reject `javascript:` / `vbscript:` / `data:`.
  - **Images (`img`):**
    - Transform `src` before allowlisting: rewrite `https://geetauniversity.edu.in/blog/wp-content/uploads/...`, `https://www.geetauniversity.edu.in/blog/wp-content/uploads/...`, and `https://blog.geetauniversity.edu.in/blog/wp-content/uploads/...` into domain-relative `/blog/wp-content/uploads/...` so they resolve via Phase 6E.3's compatibility handler.
    - Reject `data:`, `blob:`, `javascript:`, and arbitrary unapproved remote hosts (allow only relative `/blog/wp-content/uploads/...`, `/uploads/...`, or explicit allowlisted HTTPS host `geetauniversity.edu.in`).
    - Drop untrusted `srcset` (or filter every URL entry through the exact same normalizer), retain `alt`, numeric `width`/`height`, and default `loading="lazy"` + `decoding="async"`.
  - **Legacy `<iframe>` in Post `#682` (`what-does-llm-degree-stand-for`):**
    - Because the `<iframe>` `src` was not captured verbatim in static reports, default `blogHtmlSanitizer.ts` to **strip all arbitrary `<iframe>` tags**, allowing embeds **only** if a host-level `https://` allowlist matches (matching `next.config.ts` CSP `frame-src`: `www.youtube.com/embed/`, `www.youtube-nocookie.com/embed/`, `www.google.com/maps/embed`) with sandboxed attributes (`loading="lazy"`, `referrerpolicy="strict-origin-when-cross-origin"`), and converting non-allowlisted safe `https:` iframe URLs into a safe external fallback link (or stripping if unsafe).
  - **Malformed HTML:** `sanitize-html`'s `htmlparser2` parser recovers unclosed tags safely without DOM execution or innerHTML injection.

---

## 7. Shortcodes, FAQs & Editorial Markers

1. **`[ez-toc]` Table of Contents (`144` posts):**
   - Strip `[ez-toc]` (and `[ez-toc ...]` attribute variants) cleanly from `contentHtml` prior to render — **never** execute raw shortcodes. (Keep literal editorial prose brackets in the `9` non-shortcode posts such as `#245`, `#527`, `#1699`, `#1722`, `#2433`, `#2462`, `#2760` untouched.)
   - Extract `h2`–`h4` headings inside the sanitizer / AST pass, generate deterministic kebab-case IDs (`text.toLowerCase().replace(/[^a-z0-9]+/g, "-")`), deduplicate collisions with numeric suffixes (`-2`, `-3`), inject `id` onto the rendered heading tags, and pass `headings` (`{ id, text, level }`) to a responsive `<BlogTableOfContents />` component (`<details>` disclosure on mobile/narrow viewports, sticky sidebar or collapsible card on desktop) using `<a href="#id">` smooth anchor links (no `scrollIntoView` traps).
2. **FAQ Rendering (`196` posts / `1,153` items):**
   - Already safely decoded into `BlogPost.structuredData`: `{ "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{ "@type": "Question", "name": string, "acceptedAnswer": { "@type": "Answer", "text": string } }] }`.
   - Validate via runtime TypeScript type guard before rendering; display an accessible FAQ accordion (`<button aria-expanded aria-controls>` or native `<details>`/`<summary>`) sanitizing any embedded HTML in `answer.text` through `blogHtmlSanitizer`, and emit a single consolidated `FAQPage` block inside the post JSON-LD `@graph`. Do not synthesize or mutate entries.
3. **`[VERIFY]` Editorial Markers (`#2324` ×4 & `#2346` ×1):**
   - Present verbatim in published `BlogPost.contentHtml` (`civil-engineering-specializations-after-btech`, `construction-technology-and-management-career-options`).
   - Do **not** silently strip `[VERIFY]` at render time; inspect exact surrounding prose on local rehearsal DB and flag `#2324` & `#2346` for editorial fact-check resolution in WordPress/Next Admin prior to public cutover.

---

## 8. Featured Media & Image Variant Selection

`BlogMedia` stores `storageKey`, `publicPath` (`/blog/wp-content/uploads/...`), `copyStatus`, `width`, `height`, `altText`, and `derivatives` (`{ isScaledPrimary, sourceDisk, originalImage, sizes[] }`):

1. **Strict `MISSING_SOURCE` Exclusion:** Always reject `BlogMedia` rows or `sizes[]` variants whose `copyStatus === "MISSING_SOURCE"` (excludes `#2386–#2388` and `#2376`'s `3` replaced historical sizes `300x151`, `1024x517`, `768x388`). If a post's `featuredMedia` is missing or `MISSING_SOURCE`, fall back cleanly to an editorial category gradient/typographic header (`0` broken `<img>` tags).
2. **Variant Selection Helper (`selectBlogMediaVariant(media, targetMinWidth)`):**
   - Filter `derivatives.sizes` for `(s.copyStatus === "COPIED" || s.copyStatus === "VERIFIED") && typeof s.publicPath === "string" && s.publicPath.startsWith("/blog/wp-content/uploads/")`.
   - For listing cards (`~400px`–`768px` slot): pick the smallest verified `sizes[]` entry with `width >= 480` (typically `medium_large` `768w` or `large` `1024w`), else largest verified `sizes[]`, else primary `media.publicPath`.
   - For article hero / OG image (`>= 1200px` preferred): use verified primary `media.publicPath` (or largest verified `sizes[]`).
   - Never rely on `derivatives.originalImage` for web rendering (unscaled originals can exceed `20 MB`, e.g., `#710`'s `21.78 MB` JPEG!).
3. **Dimension Caveat Observed:**
   - Primary `BlogMedia.width`/`height` and `sizes[].width`/`height` are populated for raster attachments, whereas `derivatives.originalImage` does not store `width`/`height` in JSON. Also note `#2376` (`copyStatus: COPIED`, unused as a featured image) preserves pre-replacement DB dimensions (`1500×757`) while sharing the `1774×887` physical file replaced by `#2460` (`post #2375`'s `_thumbnail_id`). Use CSS `aspect-ratio` containers (`object-cover` with `aspect-[16/9]` / `aspect-[1200/630]`) or Next `<Image>` (`localPatterns` now includes `/blog/wp-content/uploads/**`) so layout shift (`CLS`) stays `0` regardless of aspect variation.

---

## 9. SEO, Open Graph, Structured Data & Sitemap Mapping

| Signal | Recommended Implementation | Verified Source / Rule |
| :--- | :--- | :--- |
| **`title`** | `post.seoTitle || `${post.title} - Geeta University`` | `403` posts have custom `rank_math_title`; matches Rank Math `%title% %sep% %sitename%` |
| **`description`** | `post.seoDescription || plainTextExcerpt(post.excerpt || post.contentHtml, 160)` | `403` posts have custom `rank_math_description` |
| **`canonical`** | `resolveSafeCanonicalUrl(post.canonicalUrl, `/blog/${post.slug}`)` | `0` custom WP canonicals; always emits `https://geetauniversity.edu.in/blog/<slug>` |
| **`openGraph`** | `title`: `ogTitle \|\| seoTitle \|\| title`; `description`: `ogDescription \|\| seoDescription \|\| excerpt`; `type: "article"`, `publishedTime`, `modifiedTime`, `authors`, `images`: explicit safe `ogImageUrl` **else** `featuredMedia.publicPath` | **Never** read `rank_math_og_content_image` (`5` cached `blog.geetauniversity.edu.in` / Elementor placeholder URLs) |
| **`twitter`** | `card`: `post.twitterCard \|\| "summary_large_image"`, `title`, `description`, `images` | Matches Rank Math `twitter_card_type: "summary_large_image"` |
| **JSON-LD (`@graph`)** | `BlogPosting` (`headline`, `datePublished`, `dateModified`, `author: Organization/Person`, `publisher: Geeta University`, `image`, `mainEntityOfPage`) + `BreadcrumbList` (`Home -> Blog -> [Primary Category] -> Post`) + conditional `FAQPage` (when `structuredData` valid) | Reuses [scholarship/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/scholarship/page.tsx#L140-L176) pattern & Rank Math `pt_post_default_article_type: "BlogPosting"` |
| **Robots (`post`)** | `index: !post.noIndex`, `follow: !post.noFollow` (Draft/scheduled return `notFound()`, never metadata) | `0` published posts have `noIndex` |
| **Robots (`category`)** | `index: publishedCount > 0`, `follow: true` | WordPress `tax_category_robots = ["index"]`, `noindex_empty_taxonomies = "on"` |
| **Robots (`tag`)** | `index: false, follow: true` (always `noindex`) | WordPress `tax_post_tag_robots = ["noindex"]`, `tax_post_tag_sitemap = "off"` |
| **`sitemap.ts`** | Include `/blog`, all `PUBLISHED` (`publishedAt <= now`, `!noIndex`, valid slug) `/blog/<slug>` URLs, and non-empty `/blog/category/<slug>` URLs; **exclude** `DRAFT`s, pagination `/page/N` URLs (or canonicalize cleanly), and all `/blog/tag/<slug>` URLs | Aligns [src/app/sitemap.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/sitemap.ts) with Rank Math indexing policy |
| **`robots.ts`** | Keep `/` allowed (`sitemap.xml` includes blog entries directly once blog routes go live) | Update coexistence comment in [src/app/robots.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/robots.ts) during Phase 6F.2 |
