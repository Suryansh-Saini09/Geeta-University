# Phase 4B — WordPress Targeted Source Audit

**Audit Date:** 2026-12-02  
**JSON Deliverable:** [reports/wordpress-source-detail-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-detail-audit.json)  
**Prior Audits Referenced:** [reports/wordpress-source-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-inventory.json) · [docs/wordpress-source-inventory.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-source-inventory.md) · [docs/wordpress-content-mapping-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-content-mapping-audit.md)  
**Connection & Safety Verification:**
- Connected strictly to `WP_DATABASE_URL` (`sourceLabel: wordpress-blog-a`, table prefix `jnub_`), never `DATABASE_URL`.
- Enforced TLS (`rejectUnauthorized: true`), `multipleStatements: false`, `SET SESSION TRANSACTION READ ONLY`, and single-statement `SELECT`-only `assertReadOnlySql()` guards from [scripts/wordpress-migration/config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/config.ts).
- Zero shortcodes or PHP object instantiation executed (`safeParsePhpSerialized` pure JS parser only).
- Zero author/commenter emails, IPs, URLs, comment bodies, FAQ Q/A prose, passwords, session tokens, or API secrets emitted.
- Zero changes to Prisma schema, migrations, application code, or either database.

> [!NOTE]
> **`.env` URL-Encoding Operational Finding:** When storing `WP_DATABASE_URL` in `.env` / `.env.local`, special characters in the password (`@`, `/`) must be percent-encoded (`%40`, `%2F`). Node's `new URL()` inside [scripts/wordpress-migration/config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/config.ts#L186-L190) otherwise misparses the segment after the first `@` as the hostname. Use percent-encoding in `.env` (or pass via the secure PowerShell helper in [docs/wordpress-inventory-remote-connection.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-inventory-remote-connection.md)).

---

## 1. Seven Zero-Date Records (`jnub_posts`)

All **7** non-revision records reported by `zeroDateAnomaliesCount: 7` were identified (`0` revisions have zero dates). **Zero published (`publish`) posts are affected** — all 7 are `draft` or `auto-draft` rows, and every row has valid local `post_date` and `post_modified` timestamps:

| `wpPostId` | `post_type` | `post_status` | Affected Columns (`0000-00-00 00:00:00`) | Local `post_date` (Valid?) | Local `post_modified` (Valid?) | `post_modified_gmt` | Slug / Notes |
| ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `548` | `wpcode` | `draft` | `post_date_gmt`, `post_modified_gmt` | `2026-01-07 08:28:15` (Yes) | `2026-01-07 08:28:15` (Yes) | `0000-00-00 00:00:00` | *(empty slug)* — Excluded WPCode snippet |
| `549` | `wpcode` | `draft` | `post_date_gmt`, `post_modified_gmt` | `2026-01-07 08:28:15` (Yes) | `2026-01-07 08:28:15` (Yes) | `0000-00-00 00:00:00` | *(empty slug)* — Excluded WPCode snippet |
| `2062` | `post` | `draft` | `post_date_gmt` | `2026-05-15 04:09:04` (Yes) | `2026-05-15 04:09:04` (Yes) | `2026-05-15 04:09:04` | *(empty title & slug)* |
| `2611` | `post` | `draft` | `post_date_gmt` | `2026-06-30 11:10:24` (Yes) | `2026-06-30 11:10:24` (Yes) | `2026-06-30 11:10:24` | `best-university-for-b-pharmacy-india` |
| `2661` | `post` | `draft` | `post_date_gmt` | `2026-07-03 04:48:47` (Yes) | `2026-07-03 04:48:47` (Yes) | `2026-07-03 04:48:47` | *(empty slug)* |
| `2688` | `post` | `draft` | `post_date_gmt` | `2026-07-07 07:29:51` (Yes) | `2026-07-07 07:29:51` (Yes) | `2026-07-07 07:29:51` | `bsc-agriculture-colleges` |
| `3225` | `post` | `auto-draft` | `post_date_gmt`, `post_modified_gmt` | `2026-11-26 09:37:04` (Yes) | `2026-11-26 09:37:04` (Yes) | `0000-00-00 00:00:00` | `"Auto Draft"` — Excluded |

**Importer Implication:** Once `wpcode` (`548`, `549`) and `auto-draft` (`3225`) are excluded, only **4 draft blog posts** (`2062`, `2611`, `2661`, `2688`) have `post_date_gmt = 0000-00-00 00:00:00`. All 4 already have valid `post_modified_gmt` values, and since they are `DRAFT` (unpublished), setting `publishedAt = null` cleanly preserves WordPress semantics without needing to guess dates.

---

## 2. Four WordPress Pages (`post_type = 'page'`)

All 4 rows with `post_type = 'page'` are default WordPress boilerplate, a plugin shortcode page, or an empty stub:

| `wpPostId` | Title | Slug | `post_status` | Published (`post_date_gmt`) | Modified (`post_modified_gmt`) | `post_parent` | Content Length | Assessment |
| ---: | :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| `2` | `Sample Page` | `sample-page` | `publish` | `2025-09-18 22:06:44` | `2025-09-18 22:06:44` | `0` | `1,252` | Default WordPress installation boilerplate |
| `3` | `Privacy Policy` | `privacy-policy` | `draft` | `2025-09-18 22:06:44` | `2025-12-24 06:20:31` | `0` | `5,609` | Default WordPress Privacy Policy draft template |
| `32` | `Newsletter` | `newsletter` | `publish` | `2025-09-19 15:24:04` | `2025-09-19 15:24:04` | `0` | `12` | Newsletter plugin page containing only `[newsletter]` |
| `727` | `All Blogs` | `all-blogs` | `publish` | `2026-01-17 09:40:45` | `2026-06-22 11:57:04` | `0` | `0` | Empty placeholder page (`0` chars) for a blog archive template |

**Importer Implication:** **Exclude all 4 `page` rows** from the public Next.js blog migration (none contain real university editorial pages). Record them in the migration log/report so nothing is silently dropped.

---

## 3. Shortcode Ownership & 150-Record Reconciliation

Scanning all non-revision `jnub_posts` rows with the exact inventory bracket matcher reproduces **exactly `150` matched records** (`148` `post` + `1` `page` + `1` `wpcf7_contact_form`):

| Category | Matched Records | Total Occurrences | Breakdown & Exact Ownership |
| :--- | ---: | ---: | :--- |
| **1. Confirmed WP/Plugin Shortcodes** | **145** | **145** | `[ez-toc]`: **144** blog `post` rows (`142` `publish`, `2` `draft`, 1 each) · `[newsletter]`: **1** `page` (`wpPostId=32`, slug `newsletter`) |
| **2. Contact Form 7 Field Tags** | **1** | **13** | All 8 CF7 tags (`your-subject` ×3, `your-email` ×3, `your-message` ×2, `your-name` ×1, `textarea` ×1, `captchac` ×1, `captchar` ×1, `submit` ×1) exist **exclusively** inside CPT `wpcf7_contact_form` (`wpPostId=58`, `contact-form-1`). **0 blog posts use CF7 tags.** |
| **3. Ordinary Bracketed Prose** | **9** | **30** | Found inside **9 published `post` rows** (`5` also have `[ez-toc]`, `4` have only prose brackets). These are literal editorial/template brackets, **not** WordPress shortcodes. |
| **4. Unknown Tokens** | **0** | **0** | None remaining after verification. |
| **Reconciled Unique Records** | **150** | **188** | `144` `[ez-toc]` posts + `4` prose-only posts (`245`, `527`, `2324`, `2346`) + `1` `page` (`32`) + `1` `wpcf7_contact_form` (`58`) = **`150`** |

### Blog Posts Containing Non-`[ez-toc]` Bracketed Prose (`9` Published Posts)

The full `148`-row per-post list (including all `144` `[ez-toc]` post IDs and slugs) is recorded in [reports/wordpress-source-detail-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-detail-audit.json). The `9` posts with literal bracketed text are:

| `wpPostId` | Slug | Status | Also has `[ez-toc]`? | Matched Literal Prose Brackets (Token: Count — Sample Context) |
| ---: | :--- | :--- | :---: | :--- |
| `245` | `cover-letter-writing-guide` | `publish` | No | `Company`: 7 (`[Company Name]`), `Your`: 2 (`[Your Name]`), `Hiring`: 1 (`[Hiring Manager’s Name]`), `Phone`: 1 (`[Phone Number]`), `Email`: 1 (`[Email Address]`), `Previous`: 1 (`[Previous Company]`) |
| `527` | `role-of-economics-in-business-management` | `publish` | No | `Litan`: 2 (`[Litan (2014)]`), `Athey`: 1 (`[Athey and Luca (2019)]`) |
| `1699` | `jee-mains-2026-result-announced` | `publish` | Yes | `Session-II`: 1 (`[Session-II]`) |
| `1722` | `career-options-after-bsc-forensic-science` | `publish` | Yes | `forensic`: 1 (`[forensic science solves modern crimes]`) |
| `2324` | `civil-engineering-specializations-after-btech` | `publish` | No | `VERIFY`: 4 (`[VERIFY]`) — *editorial fact-check marker left in published article* |
| `2346` | `construction-technology-and-management-career-options` | `publish` | No | `VERIFY`: 1 (`[VERIFY]`) — *editorial fact-check marker left in published article* |
| `2433` | `top-bba-banking-finance-colleges-in-haryana` | `publish` | Yes | `Entrance`: 1 (`[Entrance Examination/Merit Listing]`), `Interview`: 1 (`[Interview &amp; Counseling]`), `Documents`: 1 (`[Documents Checking and Admission]`) |
| `2462` | `cuet-ug-result-2026` | `publish` | Yes | `June`: 3 (`[June 23, 12:26 PM IST]`, `[June 23, 11:43 AM IST]`, `[June 21, 11:59 PM IST]`) |
| `2760` | `phd-in-human-resource-management` | `publish` | Yes | `whether`: 1 (`[whether Geeta University offers a monthly PhD fellowship or stipend.]`) |

**Importer & Editorial Implication:**
- Only `[ez-toc]` (`144` blog posts) is an actual shortcode inside blog article content; do **not** strip or rewrite the `30` literal prose brackets in those `9` posts during import.
- Flag posts `2324` and `2346` for Geeta University editorial review because they contain literal `[VERIFY]` markers in live published text.

---

## 4. Comments Cross-Tabulation & Active/Pending Records (No PII)

### Cross-Tabulation (`1,443` Total Rows)

| `comment_approved` | `comment_type` | Count | Share | Notes |
| :--- | :--- | ---: | ---: | :--- |
| `trash` | `comment` | **1,142** | 79.1% | Trashed spam/old comments |
| `trash` | `pingback` | **291** | 20.2% | Trashed pingbacks |
| `trash` | `trackback` | **2** | 0.1% | Trashed trackbacks |
| `1` (Approved) | `comment` | **7** | 0.5% | Active published comments |
| `0` (Pending) | `comment` | **1** | 0.1% | Pending moderation comment |
| **Total** | | **1,443** | **100%** | `1,435` trashed + `8` active/pending |

### Active & Pending Records (`8` Comments, Zero PII)

All `8` non-trashed comments are top-level (`wpParentId = 0`), guest/unauthenticated (`wpUserId = 0`), attached to `publish` blog `post` rows, and created between `2026-11-30` and `2026-12-02`:

| `wpCommentId` | `wpPostId` | Post Type / Status | Status (`comment_approved`) | `comment_type` | `comment_date_gmt` |
| ---: | ---: | :--- | :--- | :--- | :--- |
| `1588` | `2891` | `post` / `publish` | `PENDING` (`0`) | `comment` | `2026-11-30 10:05:53` |
| `1589` | `1225` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-11-30 11:42:41` |
| `1590` | `1225` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-11-30 11:43:03` |
| `1591` | `2891` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-11-30 18:32:41` |
| `1592` | `3136` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-12-01 08:16:46` |
| `1593` | `2891` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-12-01 20:31:59` |
| `1594` | `458` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-12-02 08:38:58` |
| `1595` | `461` | `post` / `publish` | `APPROVED` (`1`) | `comment` | `2026-12-02 08:40:11` |

---

## 5. FAQ Metadata (`_post_faqs`) Structural Inspection (Zero Q/A Exposure)

Inspecting all **196** `_post_faqs` rows (`194` on `publish` posts, `2` on `draft` posts) using a non-executing TypeScript parser (`isSerializedPhp` + `safeParsePhpSerialized` in [scripts/wordpress-migration/inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inventory-core.ts#L294-L400)):

- **Valid PHP serialization:** **`196 / 196` (100%)**
- **Decoded reliably by non-executing parser:** **`196 / 196` (100%)** (`0` malformed, `0` empty arrays)
- **PHP object instantiation markers (`O:` / `C:`):** **`0`** (pure PHP arrays and UTF-8 strings only)
- **Exact data structure:**
  - Top level: `196 / 196` are **sequential PHP arrays** (`a:N:{i:0;a:2:{...};...}`)
  - Item level: **`1,153 / 1,153` FAQ entries** uniformly match exact shape `{ question: string, answer: string }`
- **Entries per record:** Min **`2`**, Max **`13`**, Total **`1,153`** across `196` posts:
  - Distribution (`faqs: posts`): `2`: 1 · `3`: 8 · `4`: 27 · `5`: 73 · `6`: 36 · `7`: 14 · `8`: 19 · `9`: 2 · `10`: 11 · `11`: 1 · `12`: 3 · `13`: 1

**Conclusion:** A safe, non-executing TypeScript parser (`safeParsePhpSerialized`) can deterministically decode **100% of `_post_faqs`** into `{ "@type": "FAQPage", "faqs": [{ question, answer }] }` in `BlogPost.structuredData`, alongside storing the raw serialized string in `BlogPostMeta`.

---

## 6. SEO Exceptions (`rank_math_*`)

| `meta_key` | Total Rows | By Post Type / Status | Value Pattern Verification | Importer / SEO Implication |
| :--- | ---: | :--- | :--- | :--- |
| `rank_math_exclude_sitemap` | **3** | All `3` on `post_type = 'attachment'` (`wpPostId` `216`, `217`, `218`, `inherit`) | All `meta_value = "1"` | **`0` blog posts or pages have sitemap exclusion!** No post-level `noIndex` exception needed for these `3` attachments. |
| `rank_math_title` | **403** | `publish`: 401, `draft`: 2 | **`403 / 403` are literal custom strings** (`36–102` chars; `0` empty, `0` `%token%` templates) | Copy directly into `BlogPost.seoTitle`. Only the `4` `publish` + `4` `draft` posts lacking it fall back to `%title% - Geeta University`. |
| `rank_math_description` | **403** | `publish`: 401, `draft`: 2 | **`403 / 403` are literal custom strings** (`96–247` chars; `0` empty, `0` `%token%` templates) | Copy directly into `BlogPost.seoDescription`. |
| `rank_math_og_content_image` | **5** | `publish` `post` (`252`, `392`, `420`, `501`, `2475`) | Serialized PHP `{ check: <md5>, images: <cached URL list> }` containing an Elementor `placeholder.png` and `blog.geetauniversity.edu.in` thumbnail URLs | **Internal Rank Math cache, NOT a manual OG image override** (`rank_math_facebook_image` has **0 rows**). Preserve raw in `BlogPostMeta`; use `featuredMedia` for `ogImageUrl`. |
| `rank_math_primary_category` | **353** | `publish`: 352, `draft`: 1 | **`353 / 353` are numeric strings matching `category.term_id`** (`0` non-numeric) | See Section 7: `342` match assigned categories cleanly; `11` are stale. |
| `rank_math_robots` | **0** | — | Absent | Per-post `noIndex`/`noFollow` overrides do not exist in WP (`BlogPost.noIndex = false`, `noFollow = false` for all posts). |
| `rank_math_canonical_url` | **0** | — | Absent | Derive canonical URL dynamically in Next.js (`https://geetauniversity.edu.in/blog/${slug}/`). |

### Distinguishing Sitemap Exclusion vs. `noindex`
Yes, they can be distinguished cleanly and reliably:
1. **Per-post robots (`noindex`):** `0` `rank_math_robots` rows exist; global `pt_post_robots = ["index"]` and `pt_post_sitemap = "on"`. All published blog posts are **indexed and included in sitemap**.
2. **Per-attachment sitemap exclusion:** Only `3` media `attachment` rows (`216`, `217`, `218`) carry `rank_math_exclude_sitemap = "1"`.
3. **Taxonomy indexing & sitemap rules (from global Rank Math options):**
   - **Categories (`category`):** `tax_category_robots = ["index"]`, `tax_category_sitemap = "on"`, with `noindex_empty_taxonomies = "on"`.
   - **Tags (`post_tag`):** **`tax_post_tag_robots = ["noindex"]`**, **`tax_post_tag_sitemap = "off"`** — tag archive pages in WordPress were explicitly configured as `noindex` and excluded from sitemaps.

---

## 7. Taxonomy Relationships (`category` & `post_tag`)

- **Blog post category coverage:**
  - **`405 / 405` published posts** have at least `1` category (`442` relationships total; `33` published posts belong to `>1` category).
  - **`6 / 6` draft posts** have categories (`6` relationships total).
  - Only **`1` post (`wpPostId=3225`, `auto-draft`)** has `0` categories (excluded).
- **Blog post tag coverage:**
  - **`71` published posts** have tags (`95` relationships); `draft` posts have `2` tag relationships (`97` total).
- **Referential integrity:**
  - **`0` invalid `term_relationships`** (no missing posts, no missing `term_taxonomy`/`terms`).
  - **`0` `term_taxonomy.count` mismatches** (every stored WordPress `count` equals exact `publish` post count).
- **Unused public terms (all `count = 0`):**
  - **Categories (`5`):** `wpTermId=2` (`B.Pharm` / `b-pharm`), `11` (`School of Nursing` / `nursing`), `16` (`M.Pharm` / `m-pharm`), `19` (`MA` / `ma`), `24` (`Uncategorized` / `uncategorized`).
  - **Tags (`3`):** `wpTermId=8` (`Featured` / `featured`), `169` (`BBA colleges in Delhi NCR` / `bba-colleges-in-delhi-ncr`), `201` (`BSc Agriculture colleges` / `bsc-agriculture-colleges`).
- **`rank_math_primary_category` Validation (`353` rows):**
  - **`342 / 353`:** Reference a valid `category.term_id` **currently assigned** to that post -> set `BlogPostTaxonomy.isPrimary = true`.
  - **`11 / 353` (Stale Meta):** Reference a valid `category.term_id` that is **NOT assigned** to the post (`8` posts reference `term_id=24` `Uncategorized` [`186`, `215`, `266`, `284`, `294`, `344`, `352`, `421`], `2` reference `term_id=1` `Law` [`1360`, `1370`], and `1` [`213`] references `term_id=34` while assigned `term_id=35`). Preserve raw row in `BlogPostMeta` and do **not** create an unassigned `BlogPostTaxonomy` link.

---

## 8. WordPress Settings & Rank Math Templates (Non-Secret)

| Option / Setting | Verified Value | Importer Mapping (`BlogSettings`) |
| :--- | :--- | :--- |
| `blogname` | `"Geeta University"` | `blogTitle` |
| `blogdescription` | `"Geeta University Official Logo"` | Preserve carefully (`seoDescription` should use `homepage_description`, not `blogdescription`) |
| `siteurl` / `home` | `"https://geetauniversity.edu.in/blog/"` | `legacySiteUrl` |
| `posts_per_page` | `120` | Confirm whether Next.js paginates at `12` or `120` (WP used 120) |
| `permalink_structure` | `"/%postname%/"` | Confirms flat `/blog/{slug}/` canonical routing |
| `default_category` | `"1"` (`Law`, `slug: "law"`, `40` posts) | WordPress historical default ID `1` was renamed to `Law` |
| `timezone_string` / `gmt_offset` | `""` / `"0"` | Stored `post_date` / `post_date_gmt` are both UTC/offset-0 in DB |
| `template` / `stylesheet` | `"jnu-blog"` / `"jnu-blog"` | Reference only |
| Rank Math `homepage_title` | `"Geeta University Blog: Courses, Admissions & Career Guides"` | `BlogSettings.seoTitle` |
| Rank Math `homepage_description` | `"Explore the Geeta University blog for expert insights on courses, admissions, exam results, and career paths across BCA, B.Tech, MBA, law, and more."` | `BlogSettings.seoDescription` |
| Rank Math `title_separator` | `"-"` | Title pattern separator |
| Rank Math `pt_post_title` / `description` | `"%title% %sep% %sitename%"` / `"%excerpt%"` | Fallback SEO templates when post-level custom meta is absent |
| Rank Math `pt_post_default_article_type` | `"BlogPosting"` (`rich_snippet: "article"`) | Default schema.org article type |
| Rank Math `twitter_card_type` | `"summary_large_image"` | Default Twitter card metadata |

*(All `54` `rank-math-options-general` keys and `16` `rank-math-options-sitemap` keys were screened for secrets; non-secret sitemap keys are in [reports/wordpress-source-detail-audit.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-detail-audit.json).)*

---

## 9. Media Scanner Review (`media-inventory.ts` vs Hostinger Remote Directory)

After inspecting [scripts/wordpress-migration/media-inventory.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/media-inventory.ts), [scripts/wordpress-migration/media-inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/media-inventory-core.ts), [scripts/wordpress-migration/config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/config.ts#L299-L302), [scripts/wordpress-migration/README.md](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/README.md), and [docs/blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md):

1. **Why running `media-inventory.ts` locally against the Hostinger path fails:**
   - `resolveWordPressUploadsDir()` passes `/home/u232028417/.../uploads` to Node's local `path.resolve()`, and `scanWordPressUploadsDirectory()` uses local `node:fs` (`fsp.lstat`, `fsp.readdir`, `fs.createReadStream`).
   - Running on Windows defaults or `--uploads-dir "/home/u232028417/..."` resolves to `D:\home\u232028417\...` and fails immediately (`Uploads directory does not exist or is not accessible`).
   - **`media-inventory.ts` has no built-in SSH/SFTP transport** and cannot scan remote directories over the network.
2. **Recommended Safe Execution Method (Local Scan of Downloaded Hostinger Backup Archive):**
   - Create the verified uploads backup archive on Hostinger using Section 3 Item 2 of [docs/blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md#L116-L119) (`wp_a_uploads_<TS>.tar.gz`, ~290 MB).
   - Copy the archive over `scp`/`sftp` to a **non-repo staging directory** on Windows (e.g., `D:\Geeta Edu\staging\wp_a_uploads`), extract it locally, and run `media-inventory.ts` with `--uploads-dir` pointing to the extracted `uploads` folder and `--db-inventory "reports/wordpress-source-inventory.json"`.
   - *Advantages:* Runs the exact tested SHA-256 + DB-cross-reference scanner unmodified, outputs `reports/wordpress-media-inventory.json`, `reports/wordpress-media-inventory.csv`, and `docs/wordpress-media-inventory.md` directly in the workspace, keeps the live WordPress disk untouched, and simultaneously provides the staged media files needed for Phase 5.
   - *(Alternative if you want a quick pre-check directly on Hostinger over SSH before downloading: run a read-only `find`/`stat`/`sha256sum` shell inspection without writing scripts inside `public_html/blog`, though it will not produce the cross-checked `wordpress-media-inventory.json` report.)*

---

## 10. Summary & Next-Stage Execution

### What Is Now Verified
1. Every remaining DB ambiguity (`7` zero-date records, `4` pages, all `150` shortcode matches, `1,443` comment cross-tabs + `8` active/pending IDs, `196` `_post_faqs` payloads, `3` `rank_math_exclude_sitemap` attachment rows, `403` custom SEO titles/descriptions, `5` `rank_math_og_content_image` caches, `353` `rank_math_primary_category` refs + `11` stale links, `405/405` published post category coverage, and Rank Math global templates/settings).
2. Zero published posts have empty slugs, zero dates, sitemap exclusions, or `noindex`.
3. `100%` of `_post_faqs` (`196` rows, `1,153` FAQs) are pure sequential PHP arrays of `{ question, answer }` strings with `0` PHP objects (`O:`/`C:`) and `0` parse failures.

### What Remains Unknown
1. **Physical disk state of `wp-content/uploads`:** Exact byte sizes, SHA-256 hashes, thumbnail derivatives, missing-on-disk DB attachments (out of `439`), and files inside non-media plugin directories (`cfdb7_uploads/`, `wpcf7_uploads/`, `rank-math/`, `wpcode/`) will remain unknown until `media-inventory.ts` runs against the extracted Hostinger uploads backup.
2. **Legacy `/blog/` static/page URL traffic:** Confirmed the `4` `page` rows are `Sample Page`, draft `Privacy Policy`, `Newsletter`, and empty `All Blogs`; product/SEO sign-off is needed only on whether `/blog/newsletter/` or `/blog/all-blogs/` need redirects to `/blog/`.
3. **Final comment & pagination policy:** Whether to migrate only the `8` active/pending comments (or also trashed history) and whether Next.js `BlogSettings.postsPerPage` should be `12` or `120`.

### Recommended Importer Rules
1. **Include:** `post_type = 'post'` (`412` minus `auto-draft` `3225` = **`411` posts**: `405` `PUBLISHED` + `6` `DRAFT`), `attachment` (`439`), non-CPT `revision` rows whose parent is among those `411` posts, `category` (`42`), `post_tag` (`81`), their `term_taxonomy`/`term_relationships`/`termmeta` (`36` rows), and `postmeta` attached to imported posts.
2. **Exclude:** All `25` CPT rows (`nav_menu_item`, `is_search_form`, `wpcode`, `saswp`, `wp_navigation`, `acf-*`, `wpcf7_contact_form`, `custom_css`, `wp_global_styles`), all `4` `page` rows (`2`, `3`, `32`, `727`), `1` `auto-draft` (`3225`), and non-blog taxonomies (`platform`, `nav_menu`, `wpcode_*`, `wp_theme`).
3. **Dates & Empty Draft Slugs:** Map any `0000-00-00 00:00:00` GMT date to `null` (`4` draft posts: `2062`, `2611`, `2661`, `2688`); generate fallback draft slugs (`draft-wp-2062`, `<slugified>-wp-<id>` for `2661`, `2812`, `2970`) and title for `2062` while keeping `wpOriginalSlug = ""`.
4. **FAQs (`_post_faqs`) & Shortcodes:** Decode all `196` `_post_faqs` entries using the non-executing `safeParsePhpSerialized()` parser into `BlogPost.structuredData` (`FAQPage`) and keep raw in `BlogPostMeta`. Preserve `contentHtml` verbatim; in the future renderer, treat only `[ez-toc]` (`144` posts) as a shortcode (strip/replace with React ToC) and leave the `30` literal prose brackets untouched (optionally alerting editors about `[VERIFY]` in `2324` & `2346`).
5. **Primary Category & SEO:** Set `BlogPostTaxonomy.isPrimary = true` from `rank_math_primary_category` **only if** that `(postId, categoryTermId)` pair exists in `term_relationships` (`342` posts); for the `11` stale mismatches, preserve raw meta only and fall back to the assigned category. Do **not** copy `rank_math_og_content_image` (`5` cached arrays) into `BlogPost.ogImageUrl`; use `featuredMedia`. Preserve Rank Math `noindex` semantics on `post_tag` archives (`noIndex = true` / excluded from sitemap in Next.js).
6. **Media URLs & Comments:** Always compute `BlogMedia.storageKey` and `publicPath` from `_wp_attached_file`, ignoring `guid` hosts (`11` `localhost/jnu-blog`, `8` `blog.geetauniversity.edu.in`). Scrub author `websiteUrl = "http://localhost/jnu-blog"` to `null`. Import the `8` active/pending comments (`1588`–`1595`) cleanly without exposing PII.

### Exact Safe Command for Next Stage (Media Inventory)

Run these commands in **Windows PowerShell** from `d:\Geeta Edu\projects\Geeta-University` after downloading your verified Hostinger uploads backup (`wp_a_uploads_<TS>.tar.gz` created per [docs/blog-migration-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-migration-runbook.md#L116-L119)):

```powershell
# 1. Stage outside the Git repository and extract read-only archive
$stagingRoot = "D:\Geeta Edu\staging\wp-a-uploads"
New-Item -ItemType Directory -Force -Path $stagingRoot | Out-Null
tar -xzf "D:\path\to\wp_a_uploads_<TS>.tar.gz" -C $stagingRoot

# 2. Run the read-only media inventory against the extracted 'uploads' directory
npx tsx scripts/wordpress-migration/media-inventory.ts `
  --uploads-dir "$stagingRoot\uploads" `
  --db-inventory "reports\wordpress-source-inventory.json" `
  --json-out "reports\wordpress-media-inventory.json" `
  --csv-out "reports\wordpress-media-inventory.csv" `
  --md-out "docs\wordpress-media-inventory.md"
```
