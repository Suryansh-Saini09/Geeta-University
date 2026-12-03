# Phase 6F.2 — Next.js Public Blog Implementation Report

**Implementation Date:** 2026-12-03  
**Architecture Reference:** [docs/blog-rendering-architecture-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-rendering-architecture-audit.md)  
**Media Compatibility Dependency:** [docs/blog-media-url-compatibility-implementation.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-media-url-compatibility-implementation.md)

---

## 1. Files Created and Modified

### Public App Router Pages (7 Routes)
- [src/app/blog/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/page.tsx) — Paginated blog index (`/blog`), hero, optional publicly eligible featured article, category navigation, card grid, and pagination.
- [src/app/blog/page/[number]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/page/%5Bnumber%5D/page.tsx) — Paginated index `/blog/page/[number]` (`page === 1` `permanentRedirect` -> `/blog`; invalid/out-of-range -> `notFound()`).
- [src/app/blog/[slug]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/%5Bslug%5D/page.tsx) — Article page `/blog/[slug]` with breadcrumbs, primary category, author attribution, dates, hero media, responsive ToC, sanitized body, categories/tags, FAQ disclosures, related articles, and safe `@graph` JSON-LD.
- [src/app/blog/category/[slug]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/category/%5Bslug%5D/page.tsx) & [src/app/blog/category/[slug]/page/[number]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/category/%5Bslug%5D/page/%5Bnumber%5D/page.tsx) — Indexable category archives (`noindex, follow` when empty).
- [src/app/blog/tag/[slug]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/tag/%5Bslug%5D/page.tsx) & [src/app/blog/tag/[slug]/page/[number]/page.tsx](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/blog/tag/%5Bslug%5D/page/%5Bnumber%5D/page.tsx) — Tag archives enforcing `robots: { index: false, follow: true }` across all pages.

### Server Services, Cache, Sanitization & SEO Helpers
- [src/server/services/blog.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/services/blog.ts) — Selective Prisma queries enforcing `buildPublicBlogPostWhere()` (`postType = "post"`, `status = "PUBLISHED"`, `publishedAt != null && <= now`, valid slug), DB-side pagination (`skip`/`take`), deterministic ordering (`publishedAt DESC, id DESC`), and sanitized server logging.
- [src/server/services/blogTaxonomy.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/services/blogTaxonomy.ts) — Active category listing & taxonomy lookup scoped strictly to `isPublic: true` (`category` / `post_tag`).
- [src/server/cache/tags.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/server/cache/tags.ts) — Added `blogSettings`, `blogPostsList`, `blogPost`, `blogCategories`, `blogCategory`, and `blogTag` cache tags.
- [src/lib/security/blogHtmlSanitizer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/security/blogHtmlSanitizer.ts) — Isolated `sanitize-html` (`^2.18.1`) profile leaving `src/lib/security/htmlSanitizer.ts` untouched. Strips `[ez-toc]`, scripts, event handlers, inline styles, SVG, and **all** `<iframe>` tags; normalizes trusted legacy hosts to `/blog/wp-content/uploads/...`; extracts & deduplicates `h2`–`h4` IDs (preserving Unicode combining marks).
- [src/lib/blog/blogMedia.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/blog/blogMedia.ts) — Verified `COPIED`/`VERIFIED` image/derivative variant selection excluding `MISSING_SOURCE` and `derivatives.originalImage`.
- [src/lib/blog/blogContent.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/blog/blogContent.ts) — Strict positive pagination parser, slug regex guard, excerpt fallback, date formatting, and runtime `FAQPage` type guard (`extractValidBlogFaqs()`).
- [src/lib/blog/blogMetadata.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/blog/blogMetadata.ts) — Next.js `Metadata` generators rejecting `blog.geetauniversity.edu.in` OG fallback caches and preserving Rank Math category/tag indexing policy.
- [src/lib/blog/blogStructuredData.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/lib/blog/blogStructuredData.ts) — Safe JSON-LD serializer escaping `</script>`/`<`/`>`/`&` (`\u003c`) plus `BlogPosting`, `BreadcrumbList`, and `FAQPage` `@graph` builders.

### UI Components & SEO Files
- Components under `src/components/blog/`: `BlogArchiveView.tsx`, `BlogHero.tsx`, `BlogCategoryNavigation.tsx`, `BlogPostGrid.tsx`, `BlogPostCard.tsx`, `BlogPagination.tsx`, `BlogFeaturedImage.tsx`, `BlogBreadcrumbs.tsx`, `BlogArticleHeader.tsx`, `BlogTableOfContents.tsx`, `BlogArticleContent.tsx`, `BlogArticleContent.module.css`, `BlogFAQ.tsx`, and `BlogRelatedPosts.tsx`.
- [src/app/sitemap.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/sitemap.ts) — Added `/blog`, eligible published non-`noIndex` articles, and non-empty public category archives cleanly without altering existing university sitemap entries; excluded drafts, scheduled posts, `post_tag`, and pagination URLs.
- [src/app/robots.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/app/robots.ts) — Updated `/blog` documentation comment cleanly while keeping crawl directives intact.

### Automated Tests
- [scripts/wordpress-migration/blog-rendering.test.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/blog-rendering.test.ts) — 10 offline unit/structural tests verifying CMS sanitizer isolation, XSS/`<iframe>` stripping, image host normalization, ToC deduplication & Unicode headings, FAQ validation, `MISSING_SOURCE` exclusion, visibility/pagination guards, SEO/JSON-LD escaping, and route precedence/zero nested `<main>`.

---

## 2. Unresolved Pre-Cutover Editorial & Media Review Blockers

No source database records were altered in this phase. Before production cutover, editorial review is required for:

1. **WP Post `#682` (`what-does-llm-degree-stand-for`) — Unverified Legacy `<iframe>`:**
   - The actual `<iframe>` `src` domain inside `BlogPost.contentHtml` was not verified directly against the local rehearsal DB.
   - `sanitizeBlogHtml()` strips **all** `<iframe>` elements fail-closed in this phase without broadening domain allowlists or fabricating fallback links. Verify Post `#682`'s embed source in local rehearsal MariaDB before deciding whether to restore a narrowly allowlisted embed or replace it editorially.
2. **WP Post `#2324` (`civil-engineering-specializations-after-btech`) — `[VERIFY]` ×4:**
   - Contains four literal `[VERIFY]` markers in published contentHtml. Preserved verbatim; requires manual editorial fact-checking and cleanup.
3. **WP Post `#2346` (`construction-technology-and-management-career-options`) — `[VERIFY]` ×1:**
   - Contains one literal `[VERIFY]` marker in published contentHtml. Preserved verbatim; requires manual editorial fact-checking and cleanup.
4. **Missing Source Attachments (`#2386`, `#2387`, `#2388`):**
   - Already excluded cleanly via `copyStatus = MISSING_SOURCE` (`selectBlogMediaImage()` returns `null`; zero broken `<img>` tags emitted).

---

## 3. Validation & Non-Mutation Confirmation

All checks below executed **after final code edits** (with zero live DB writes and `.env` DB URLs unset inside test scripts):

| Check / Suite | Result |
| :--- | :--- |
| `npx prisma validate` | **PASS** (valid) |
| `npx tsc --noEmit` | **PASS** (`0` errors) |
| `npx tsx scripts/wordpress-migration/blog-rendering.test.ts` | **10 / 10 PASS** |
| `npx tsx scripts/wordpress-migration/blog-media-route.test.ts` | **18 / 18 PASS** |
| `npx tsx scripts/wordpress-migration/importer.test.ts` | **28 / 28 PASS** |
| `npx tsx scripts/wordpress-migration/verify-media-storage.test.ts` | **4 / 4 PASS** |
| `npx tsx scripts/wordpress-migration/inventory.test.ts` | **PASS** |
| `npx tsx scripts/testStorageAndManifest.ts` | **19 / 19 PASS** |
| `npx tsx scripts/testHtmlSanitization.ts` | **11 / 11 PASS** |

### Checks Not Performed in This Session
- Live Next.js rendering (`next build` / `next start`) against local MariaDB (`127.0.0.1:3307/u232028417_Geeta_Next`) was not started because local rehearsal DB credentials are not in the agent environment and `.env` / `.env.local` point to remote `82.25.121.78:3306`. Once you point a local test environment cleanly at `127.0.0.1:3307` and `MEDIA_STORAGE_ROOT=D:\Geeta Edu\staging\db-rehearsal\media-storage`, smoke-test `/blog`, `/blog/[slug]`, `/blog/category/[slug]`, `/blog/tag/[slug]`, `/blog/wp-content/uploads/...`, and `/sitemap.xml` in browser DevTools across `375px`, `430px`, `768px`, `1024px`, and `1440px`.

### Non-Mutation Confirmation
- `prisma/schema.prisma`, all Prisma migrations, `.env`, `.env.local`, `src/lib/security/htmlSanitizer.ts`, production database, local rehearsal database (`u232028417_Geeta_Next`), WordPress database, and all files in `D:\Geeta Edu\staging\db-rehearsal\media-storage` remain **completely unchanged**.
