# WordPress Content Mapping Audit — Geeta University Blog

**Audit Date:** 2026-12-02  
**Sources Inspected:** [reports/wordpress-source-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-inventory.json) · [docs/wordpress-source-inventory.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-source-inventory.md) · [prisma/schema.prisma](file:///d:/Geeta%20Edu/projects/Geeta-University/prisma/schema.prisma)  
**Source Database Details:** Label `wordpress-blog-a`, Table Prefix `jnub_`, Theme `jnu-blog`, Permalink Structure `/%postname%/`, Site/Home URL `https://geetauniversity.edu.in/blog/`  
**Scope & Safety:** Strictly read-only analysis of generated inventory outputs. No database writes, no schema edits, no migrations, and no author email or comment PII disclosure.

---

## 1. Post Type Analysis (`3,044` Total `jnub_posts` Rows)

Every row in `jnub_posts` falls into one of **14 distinct `post_type` values**:

| `post_type` | Status Breakdown | Total | Classification | Associated with Blog Articles? |
| :--- | :--- | ---: | :--- | :--- |
| `post` | `publish`: 405, `draft`: 6, `auto-draft`: 1 | **412** | **Editorial blog content** | **Yes — primary blog articles** |
| `page` | `publish`: 3, `draft`: 1 | **4** | Editorial / site static pages | **Potentially** (blog-site pages, e.g., About/Privacy/Archive; individual titles/slugs are not enumerated in the JSON report) |
| `attachment` | `inherit`: 439 | **439** | Media attachments (`wp_posts` media records) | **Yes — featured images & media** (`406` `_thumbnail_id` references; `415` attached to parent posts) |
| `revision` | `inherit`: 2164 (incl. 119 autosaves) | **2,164** | Historical post/page revisions across 414 distinct parents | **Yes — historical edit snapshots** of posts/pages |
| `nav_menu_item` | `publish`: 10 | **10** | CPT — WordPress menu entries (`Header Menu`, `Category Menu`) | No (navigation config) |
| `is_search_form` | `publish`: 4 | **4** | CPT — Ivory Search (`add-search-to-menu`) forms | No (plugin config) |
| `wpcode` | `publish`: 1, `draft`: 2 | **3** | CPT — WPCode (`insert-headers-and-footers`) snippets | No (plugin snippets) |
| `saswp` | `publish`: 2 | **2** | CPT — Schema & Structured Data for WP (`2571` FAQ, `2572` Article) | Indirectly (global schema templates; not blog articles) |
| `wp_navigation` | `publish`: 1 | **1** | CPT — Block navigation config | No (WP system record) |
| `acf-field-group` | `publish`: 1 | **1** | CPT — Advanced Custom Fields group definition | No (plugin config) |
| `acf-field` | `publish`: 1 | **1** | CPT — Advanced Custom Fields field definition | No (plugin config) |
| `wpcf7_contact_form` | `publish`: 1 | **1** | CPT — Contact Form 7 form definition | No (plugin form) |
| `custom_css` | `publish`: 1 | **1** | CPT — Theme Additional CSS (`jnu-blog`) | No (theme config) |
| `wp_global_styles` | `publish`: 1 | **1** | CPT — Block theme global styles | No (WP system record) |
| **Total** | | **3,044** | | |

### Explanation of the Reported `25` Custom Post Types
`customPostTypesCount: 25` is the exact sum of all non-`post`, non-`page`, non-`attachment`, non-`revision` rows:
`10 (nav_menu_item) + 4 (is_search_form) + 3 (wpcode) + 2 (saswp) + 1 (wp_navigation) + 1 (acf-field-group) + 1 (acf-field) + 1 (wpcf7_contact_form) + 1 (custom_css) + 1 (wp_global_styles) = 25`.

**Conclusion:** **None** of the 25 custom post type records are blog articles; all 25 are WordPress core, theme, or plugin configuration entities. Only `post` (412 rows) represents blog articles, supported by `attachment` (439) and `revision` (2,164), plus `page` (4) if legacy `/blog/` static pages are retained.

---

## 2. Blog Posts Verification & Exceptions

- **Verified Blog Post Counts (`post_type = "post"`):**
  - `publish`: **405** (published between `2022-06-10T11:29:21.000Z` and `2026-11-28T09:19:59.000Z`)
  - `draft`: **6**
  - `auto-draft`: **1**
  - `future` (scheduled): **0** · `private`: **0** · `trash`: **0**
  - **Slug uniqueness:** `0` duplicate slugs within `post_type`, `0` duplicate slugs across `post_type`s, `0` orphaned `post_parent` references.
  - **Max field lengths:** `title` = 127 chars, `slug` = 102 chars, `guid` = 169 chars, `content` = 60,554 chars (all well within `BlogPost` column limits).
  - **Gutenberg posts:** `3` total across non-revision rows (`paragraph`: 18, `heading`: 9, `quote`: 2, `page-list`: 1). Most articles use the **Classic Editor** (`classic-editor/classic-editor.php` is active).

### Six Non-Auto-Draft Records with Empty Slugs
All 6 records in `posts.emptySlugPosts` have `post_status = "draft"` (**0 published posts have empty slugs**):

| `wpPostId` | `post_type` | `post_status` | Title | Migration Handling |
| ---: | :--- | :--- | :--- | :--- |
| `548` | `wpcode` | `draft` | `Display a message after the 1st paragraph of posts` | Exclude (`wpcode` plugin snippet) |
| `549` | `wpcode` | `draft` | `Completely Disable Comments` | Exclude (`wpcode` plugin snippet) |
| `2062` | `post` | `draft` | *(empty string `""`)* | Assign fallback title `"Untitled Draft (WP #2062)"` and slug `"draft-wp-2062"` (`wpOriginalSlug: ""`) |
| `2661` | `post` | `draft` | `Cybersecurity Courses in Delhi: Your Path to a High-Paying IT Career` | Generate slugified slug + `"-wp-2661"` (`wpOriginalSlug: ""`) |
| `2812` | `post` | `draft` | `PhD in HR Management: The Complete Guide to PhD in Human Resource Management at Geeta University` | Generate slugified slug + `"-wp-2812"` (`wpOriginalSlug: ""`) |
| `2970` | `post` | `draft` | `BSc Agriculture Top Colleges: How to Choose the Right University for Your Farming Career` | Generate slugified slug + `"-wp-2970"` (`wpOriginalSlug: ""`) |

### Seven Zero-Date Records (`zeroDateAnomaliesCount: 7`)
- **Inventory JSON Limitation:** `reports/wordpress-source-inventory.json` records `zeroDateAnomaliesCount: 7`, which counts non-revision, non-attachment rows where `post_date_gmt` or `post_modified_gmt` starts with `0000-00-00`. However, **the JSON report does not list the individual `wpPostId`, `post_type`, or `post_status` for those 7 rows**.
- **What is known without guessing:** In WordPress, zero GMT dates typically occur on `draft` / `auto-draft` rows (`9` total `draft` + `1` `auto-draft` = 10 unpublished non-attachment/non-revision rows exist in the DB). All 405 published `post` rows have valid `earliestGmt`/`latestGmt` bounds, though exact row-level verification requires a dry-run importer check.
- **Required normalization:** Any `0000-00-00 00:00:00` date encountered during import must be normalized to `NULL` (`publishedAt = null`, `wpModifiedAt = null` or fallback to local `post_modified` if valid).

---

## 3. Shortcode Analysis (`150` Posts / `26` Distinct Bracketed Tokens)

`posts.shortcodePostsCount = 150` across all non-revision `jnub_posts` rows. Exact frequencies from `posts.detectedShortcodes`:

| Token | Occurrences | Classification | Likely Source / Meaning |
| :--- | ---: | :--- | :--- |
| `ez-toc` | **144** | **Plugin shortcode** | **Easy Table of Contents** (`easy-table-of-contents/easy-table-of-contents.php`); correlates with 268 posts having `_ez-toc-*` postmeta |
| `your-subject` | **3** | **Plugin template tag** | Contact Form 7 (`wpcf7_contact_form`) field tag |
| `your-email` | **3** | **Plugin template tag** | Contact Form 7 (`wpcf7_contact_form`) field tag |
| `your-message` | **2** | **Plugin template tag** | Contact Form 7 (`wpcf7_contact_form`) field tag |
| `your-name` | **1** | **Plugin template tag** | Contact Form 7 (`wpcf7_contact_form`) field tag |
| `textarea` | **1** | **Plugin template tag** | Contact Form 7 (`wpcf7_contact_form`) field tag |
| `captchac` | **1** | **Plugin template tag** | Really Simple CAPTCHA inside CF7 |
| `captchar` | **1** | **Plugin template tag** | Really Simple CAPTCHA inside CF7 |
| `submit` | **1** | **Plugin template tag** | Contact Form 7 submit button tag |
| `newsletter` | **1** | **Plugin shortcode** | **Newsletter** plugin (`newsletter/plugin.php`) |
| `Company` (7), `VERIFY` (5), `June` (3), `Your` (2), `Litan` (2), `Hiring` (1), `Phone` (1), `Email` (1), `Previous` (1), `Athey` (1), `Session-II` (1), `forensic` (1), `Entrance` (1), `Interview` (1), `Documents` (1), `whether` (1) | **31** total across 16 tokens | **Likely literal bracketed prose / template placeholders** | Matched by the inventory regex `[tag ...]` inside article text (e.g., `[Company]`, `[Phone]`, `[Email]`), not standard WordPress shortcodes |

### Inventory JSON Limitation
- **`reports/wordpress-source-inventory.json` does NOT record per-post shortcode ownership.** Therefore, it is not possible from the JSON report alone to list which specific published article IDs/slugs contain `[ez-toc]`, `[newsletter]`, or the 16 bracketed prose tokens.
- **Migration handling:** Preserve `contentHtml` verbatim in `BlogPost.contentHtml`, record `hasShortcodes` and `detectedShortcodes` per post during the dry-run/import pass, and strip/render `[ez-toc]` cleanly in the future Next.js public rendering layer (replacing it with a generated React Table of Contents component).

---

## 4. Taxonomy Analysis (`242` Terms / `242` TermTaxonomies / `567` Relationships / `36` TermMeta)

### Taxonomy Breakdown

| Taxonomy | Total Terms | Used (`count > 0`) | Unused (`count = 0`) | Classification | Mapping Target |
| :--- | ---: | ---: | ---: | :--- | :--- |
| `category` | **42** | **37** | **5** (`B.Pharm`, `School of Nursing`, `M.Pharm`, `MA`, `Uncategorized`) | **Blog Categories** (all flat: `hierarchicalParentsCount = 0`, `hasDescription = false` on all) | **Migrate** -> `BlogTaxonomy(key="category", hierarchical=true)` + `BlogTerm` + `BlogTermTaxonomy` |
| `post_tag` | **81** | **78** | **3** (`Featured`, `BBA colleges in Delhi NCR`, `BSc Agriculture colleges`) | **Blog Tags** (note: `Uncategorized` `wpTermId=31` has `count=7` as a tag) | **Migrate** -> `BlogTaxonomy(key="post_tag", hierarchical=false)` + `BlogTerm` + `BlogTermTaxonomy` |
| `platform` | **105** | **0** | **105** | **Plugin taxonomy** (Schema & Structured Data for WP `saswp` review platforms: `Google`, `Facebook`, `Yelp`, etc.) | **Exclude** from public blog taxonomies (0 posts assigned) |
| `nav_menu` | **2** | **2** | **0** | WordPress navigation menus (`Header Menu`: 3, `Category Menu`: 7) | **Exclude** (WP menu wiring, not post taxonomy; document `Category Menu` items for Next.js nav reference) |
| `wpcode_type` | **3** | **3** | **0** | WPCode plugin (`text`, `php`, `js`) | **Exclude** |
| `wpcode_location` | **4** | **3** | **1** | WPCode plugin (`after_paragraph`, `everywhere`, `site_wide_header`, `site_wide_footer`) | **Exclude** |
| `wpcode_tags` | **4** | **4** | **0** | WPCode plugin (`sample`, `message`, `disable`, `comments`) | **Exclude** |
| `wp_theme` | **1** | **1** | **0** | Theme stylesheet taxonomy (`jnu-blog`) | **Exclude** |

### Key Taxonomy Findings
- **Orphan relationships:** `0` orphan `term_relationships`, `0` orphan parent terms.
- **Duplicate term slugs across taxonomies (`2` pairs):**
  - `uncategorized`: `wpTermId=24` (`category`, count 0) and `wpTermId=31` (`post_tag`, count 7).
  - `pharmacy`: `wpTermId=25` (`category`, count 18) and `wpTermId=30` (`post_tag`, count 2).
  - Our schema (`BlogTerm.wpTermId @unique` with non-unique `slug`, and `BlogTermTaxonomy @@unique([taxonomyType, termId])`) handles both cleanly.
- **Term metadata (`36` rows):** `category_items` (18 rows) and `_category_items` (18 rows) — **ACF custom field metadata** attached to categories (`hasSerializedPhp: 0`). Should be preserved in `BlogTermMeta` for migrated `category` terms.
- **Note on `reports/wordpress-source-inventory.json`:** `termRelationshipsCount = 567` is aggregated without per-post breakdown; exact post-to-term links will be read directly during dry-run/import.

---

## 5. SEO Analysis (Active Plugin: **Rank Math**)

Verified from both `active_plugins` (`seo-by-rank-math/rank-math.php`) and `2,804` `rank_math_*` rows in `jnub_postmeta`:

### Rank Math `postmeta` Keys & Recommended Mapping

| `meta_key` | Rows | Distinct Posts | PHP Serialized? | Recommended Mapping |
| :--- | ---: | ---: | :---: | :--- |
| `rank_math_title` | **403** | 403 | No | `BlogPost.seoTitle` + raw row in `BlogPostMeta(isMapped=true)` |
| `rank_math_description` | **403** | 403 | No | `BlogPost.seoDescription` + raw row in `BlogPostMeta(isMapped=true)` |
| `rank_math_primary_category` | **353** | 353 | No | Set `BlogPostTaxonomy.isPrimary = true` for matching `category` `wpTermId` + raw row in `BlogPostMeta(isMapped=true)` |
| `rank_math_og_content_image` | **5** | 5 | **Yes** (`5`) | Preserve raw in `BlogPostMeta`; optionally decode image URL/ID into `BlogPost.ogImageUrl` if present |
| `rank_math_exclude_sitemap` | **3** | 3 | No | Preserve in `BlogPostMeta` (note: review these 3 posts during import; if `"1"`, set `noIndex` only if confirmed, or add `excludeFromSitemap` / document for `sitemap.ts`) |
| `rank_math_focus_keyword` | **406** | 406 | No | Preserve in `BlogPostMeta(isMapped=false)` (CMS editorial keyword reference) |
| `rank_math_internal_links_processed` | **412** | 412 | No | Preserve in `BlogPostMeta(isMapped=false)` |
| `rank_math_seo_score` | **409** | 409 | No | Preserve in `BlogPostMeta(isMapped=false)` |
| `rank_math_contentai_score` | **409** | 409 | **Yes** (`409`) | Preserve raw in `BlogPostMeta(isMapped=false)` |
| `rank_math_lock_modified_date` | **1** | 1 | No | Preserve in `BlogPostMeta(isMapped=false)` |

### Global Rank Math Options (`rank-math-options-titles` & `rank-math-options-general`)
- **No per-post** `rank_math_canonical_url`, `rank_math_robots`, `rank_math_facebook_*`, or `rank_math_twitter_*` rows exist in `jnub_postmeta`. Instead, WordPress relies on Rank Math's global defaults:
  - `BlogSettings.seoTitle` <- `homepage_title`: `"Geeta University Blog: Courses, Admissions & Career Guides"`
  - `BlogSettings.seoDescription` <- `homepage_description`: `"Explore the Geeta University blog for expert insights on courses, admissions, exam results, and career paths across BCA, B.Tech, MBA, law, and more."`
  - Default post SEO pattern: `pt_post_title` = `"%title% %sep% %sitename%"` (`title_separator: "-"`), `pt_post_robots` = `["index"]`, `twitter_card_type` = `"summary_large_image"`.
  - Default `BlogPost.ogImageUrl` / `twitterImageUrl` fallback when unset per post: `featuredMedia` URL (`pt_post_slack_enhanced_sharing: "on"`).
  - Taxonomies: `tax_category_robots` = `["index"]`, `tax_post_tag_robots` = `["noindex"]`, `noindex_empty_taxonomies` = `"on"`.
  - **Canonical URL:** Because `rank_math_canonical_url` is absent per post, importer should set `BlogPost.canonicalUrl = null` (so Next.js dynamically resolves `https://geetauniversity.edu.in/blog/${slug}/`) OR populate `https://geetauniversity.edu.in/blog/${slug}/` explicitly (see Unresolved Decisions).

---

## 6. Complete `postmeta` Analysis (`10,006` Rows / `136` Distinct Keys)

### Summary Metrics
- **Total rows:** `10,006` across `136` distinct `meta_key` values.
- **PHP-serialized rows:** `1,759` rows across **15** distinct `meta_key`s.
- **Duplicate `post_id + meta_key` pairs:** `8` pairs (`_wp_old_date`: `8` duplicate rows across `163` posts; `_wp_old_slug`: `3` duplicate rows across `23` posts — `BlogPostMeta.wpMetaId @unique` preserves every row cleanly without collisions).

### Structured Interpretation vs. Raw Preservation Policy
- **Interpret into first-class columns (AND preserve raw in `BlogPostMeta` with `isMapped = true`):**
  - `_thumbnail_id` (406) -> `BlogPost.featuredMediaId`
  - `rank_math_title` (403) -> `BlogPost.seoTitle`
  - `rank_math_description` (403) -> `BlogPost.seoDescription`
  - `rank_math_primary_category` (353) -> `BlogPostTaxonomy.isPrimary`
  - `rank_math_og_content_image` (5, PHP-serialized) -> inspect/map to `BlogPost.ogImageUrl` if valid URL/attachment
  - **`_post_faqs` (196, PHP-serialized, max 5,521 bytes)** -> **CRITICAL FINDING:** Nearly half of all posts store structured FAQ items in `_post_faqs`! Preserve raw serialized PHP in `BlogPostMeta`, AND decode with a tested read-only PHP deserializer into `BlogPost.structuredData` (`{ "@type": "FAQPage", "faqs": [...] }` or structured JSON) so FAQs are not lost!
  - `saswp_custom_schema_field` (48, max 10,485 bytes) -> preserve raw in `BlogPostMeta`; optionally decode JSON-LD into `BlogPost.structuredData` if valid JSON.
  - `_wp_attached_file` (439), `_wp_attachment_metadata` (439, serialized PHP), `_wp_attachment_image_alt` (402) -> mapped to `BlogMedia` (not `BlogPostMeta`, since attachments map to `BlogMedia`).
- **Preserve raw only (`BlogPostMeta`, `isMapped = false`):**
  - `_heateor_sss_meta` (412, serialized PHP), `wpb_post_views_count` (406 — post view counts), `_ez-toc-*` (12 keys × 268 posts, `_ez-toc-heading-levels` serialized PHP), `_wp_old_date` (171), `_wp_old_slug` (26 — useful for legacy slug redirects!), `_edit_lock` (419), `_edit_last` (414), `_wp_page_template` (3), `_oembed_*` (6 keys), and remaining Rank Math operational keys.
- **Excluded (attached to excluded CPTs `nav_menu_item`, `is_search_form`, `wpcode`, `wpcf7_contact_form`, `saswp`):** `10` `_menu_item_*` keys, `6` `_is_*` keys, `9` `_wpcode_*` keys, `7` CF7 keys (`_form`, `_mail`, `_mail_2`, `_messages`, `_additional_settings`, `_locale`, `_hash`), `data_group_array`, and `55` `saswp_*_2571`/`_2572` keys (only present on the 2 `saswp` CPT posts).

### Complete Table of All `136` Distinct `jnub_postmeta` Keys

| # | `meta_key` | Rows | Posts | Dups | PHP-Ser | Max Bytes | Category |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | `_wp_attached_file` | 439 | 439 | 0 | 0 | 114 | attachment |
| 2 | `_wp_attachment_metadata` | 439 | 439 | 0 | 439 | 2815 | attachment |
| 3 | `_edit_lock` | 419 | 419 | 0 | 0 | 12 | builder_or_plugin |
| 4 | `_edit_last` | 414 | 414 | 0 | 0 | 1 | builder_or_plugin |
| 5 | `_heateor_sss_meta` | 412 | 412 | 0 | 412 | 52 | custom_or_unknown |
| 6 | `rank_math_internal_links_processed` | 412 | 412 | 0 | 0 | 1 | seo |
| 7 | `rank_math_seo_score` | 409 | 409 | 0 | 0 | 2 | seo |
| 8 | `rank_math_contentai_score` | 409 | 409 | 0 | 409 | 135 | seo |
| 9 | `_thumbnail_id` | 406 | 406 | 0 | 0 | 4 | featured_image |
| 10 | `wpb_post_views_count` | 406 | 406 | 0 | 0 | 6 | custom_or_unknown |
| 11 | `rank_math_focus_keyword` | 406 | 406 | 0 | 0 | 179 | seo |
| 12 | `rank_math_title` | 403 | 403 | 0 | 0 | 102 | seo |
| 13 | `rank_math_description` | 403 | 403 | 0 | 0 | 250 | seo |
| 14 | `_wp_attachment_image_alt` | 402 | 402 | 0 | 0 | 281 | attachment |
| 15 | `rank_math_primary_category` | 353 | 353 | 0 | 0 | 3 | seo |
| 16 | `_ez-toc-disabled` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 17 | `_ez-toc-insert` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 18 | `_ez-toc-header-label` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 19 | `_ez-toc-device-target` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 20 | `_ez-toc-alignment` | 268 | 268 | 0 | 0 | 4 | custom_or_unknown |
| 21 | `_ez-toc-heading-levels` | 268 | 268 | 0 | 268 | 6 | custom_or_unknown |
| 22 | `_ez-toc-alttext` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 23 | `_ez-toc-visibility_hide_by_default` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 24 | `_ez-toc-hide_counter` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 25 | `_ez-toc-exclude` | 268 | 268 | 0 | 0 | 0 | custom_or_unknown |
| 26 | `_ez-toc-word_count_limit` | 268 | 268 | 0 | 0 | 1 | custom_or_unknown |
| 27 | `_ez-toc-position-specific` | 268 | 268 | 0 | 0 | 5 | custom_or_unknown |
| 28 | `_post_faqs` | 196 | 196 | 0 | 196 | 5521 | structured_data |
| 29 | `_wp_old_date` | 171 | 163 | 8 | 0 | 10 | custom_or_unknown |
| 30 | `saswp_custom_schema_field` | 48 | 48 | 0 | 0 | 10485 | structured_data |
| 31 | `_wp_old_slug` | 26 | 23 | 3 | 0 | 109 | builder_or_plugin |
| 32 | `_menu_item_type` | 10 | 10 | 0 | 0 | 8 | custom_or_unknown |
| 33 | `_menu_item_menu_item_parent` | 10 | 10 | 0 | 0 | 1 | custom_or_unknown |
| 34 | `_menu_item_object_id` | 10 | 10 | 0 | 0 | 2 | custom_or_unknown |
| 35 | `_menu_item_object` | 10 | 10 | 0 | 0 | 8 | custom_or_unknown |
| 36 | `_menu_item_target` | 10 | 10 | 0 | 0 | 0 | custom_or_unknown |
| 37 | `_menu_item_classes` | 10 | 10 | 0 | 10 | 17 | custom_or_unknown |
| 38 | `_menu_item_xfn` | 10 | 10 | 0 | 0 | 0 | custom_or_unknown |
| 39 | `_menu_item_url` | 10 | 10 | 0 | 0 | 41 | custom_or_unknown |
| 40 | `rank_math_og_content_image` | 5 | 5 | 0 | 5 | 211 | open_graph |
| 41 | `_is_includes` | 4 | 4 | 0 | 4 | 512 | custom_or_unknown |
| 42 | `_is_excludes` | 4 | 4 | 0 | 0 | 0 | custom_or_unknown |
| 43 | `_is_settings` | 4 | 4 | 0 | 4 | 54 | custom_or_unknown |
| 44 | `_is_ajax` | 4 | 4 | 0 | 2 | 534 | custom_or_unknown |
| 45 | `_is_customize` | 4 | 4 | 0 | 0 | 0 | custom_or_unknown |
| 46 | `_is_locale` | 4 | 4 | 0 | 0 | 5 | custom_or_unknown |
| 47 | `_wp_page_template` | 3 | 3 | 0 | 0 | 13 | builder_or_plugin |
| 48 | `rank_math_exclude_sitemap` | 3 | 3 | 0 | 0 | 1 | seo |
| 49 | `_wpcode_auto_insert` | 3 | 3 | 0 | 0 | 1 | custom_or_unknown |
| 50 | `_wpcode_auto_insert_number` | 2 | 2 | 0 | 0 | 1 | custom_or_unknown |
| 51 | `saswp_schema_type_product_pros_enable_cons` | 2 | 2 | 0 | 0 | 1 | structured_data |
| 52 | `schema_type` | 2 | 2 | 0 | 0 | 7 | structured_data |
| 53 | `saswp_enable_speakable_schema` | 2 | 2 | 0 | 0 | 1 | structured_data |
| 54 | `saswp_enable_videoobject` | 2 | 2 | 0 | 0 | 1 | custom_or_unknown |
| 55 | `saswp_enable_append_reviews` | 2 | 2 | 0 | 0 | 1 | custom_or_unknown |
| 56 | `saswp_enable_itemlist_schema` | 2 | 2 | 0 | 0 | 1 | structured_data |
| 57 | `saswp_item_list_custom` | 2 | 2 | 0 | 0 | 0 | custom_or_unknown |
| 58 | `saswp_attahced_reviews` | 2 | 2 | 0 | 0 | 0 | custom_or_unknown |
| 59 | `saswp_attached_collection` | 2 | 2 | 0 | 0 | 0 | custom_or_unknown |
| 60 | `saswp_enable_faq_schema` | 2 | 2 | 0 | 0 | 1 | structured_data |
| 61 | `data_group_array` | 2 | 2 | 0 | 2 | 135 | custom_or_unknown |
| 62 | `_form` | 1 | 1 | 0 | 0 | 483 | custom_or_unknown |
| 63 | `_mail` | 1 | 1 | 0 | 1 | 520 | custom_or_unknown |
| 64 | `_mail_2` | 1 | 1 | 0 | 1 | 549 | custom_or_unknown |
| 65 | `_messages` | 1 | 1 | 0 | 1 | 1571 | custom_or_unknown |
| 66 | `_additional_settings` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 67 | `_locale` | 1 | 1 | 0 | 0 | 5 | custom_or_unknown |
| 68 | `_hash` | 1 | 1 | 0 | 0 | 64 | custom_or_unknown |
| 69 | `rank_math_lock_modified_date` | 1 | 1 | 0 | 0 | 1 | seo |
| 70 | `_wpcode_library_id` | 1 | 1 | 0 | 0 | 2 | custom_or_unknown |
| 71 | `_wpcode_conditional_logic_enabled` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 72 | `_wpcode_priority` | 1 | 1 | 0 | 0 | 2 | custom_or_unknown |
| 73 | `_wpcode_note` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 74 | `_wpcode_location_extra` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 75 | `_wpcode_shortcode_attributes` | 1 | 1 | 0 | 1 | 6 | custom_or_unknown |
| 76 | `_wpcode_conditional_logic` | 1 | 1 | 0 | 1 | 6 | custom_or_unknown |
| 77 | `_oembed_e4fa01a0928bb8c88ba0c45d2b9ad031` | 1 | 1 | 0 | 0 | 11 | builder_or_plugin |
| 78 | `_oembed_e2b3fefc29bcbd7615bd2be5ab2f0063` | 1 | 1 | 0 | 0 | 743 | builder_or_plugin |
| 79 | `_oembed_time_e2b3fefc29bcbd7615bd2be5ab2f0063` | 1 | 1 | 0 | 0 | 10 | builder_or_plugin |
| 80 | `_oembed_62a607b4c21baf09f0db4518fa89ff30` | 1 | 1 | 0 | 0 | 706 | builder_or_plugin |
| 81 | `_oembed_time_62a607b4c21baf09f0db4518fa89ff30` | 1 | 1 | 0 | 0 | 10 | builder_or_plugin |
| 82 | `saswp_enable_disable_schema` | 1 | 1 | 0 | 1 | 27 | structured_data |
| 83 | `saswp_modify_this_schema_2572` | 1 | 1 | 0 | 0 | 1 | structured_data |
| 84 | `saswp_article_id_2572` | 1 | 1 | 0 | 0 | 7 | custom_or_unknown |
| 85 | `saswp_article_main_entity_of_page_2572` | 1 | 1 | 0 | 0 | 43 | custom_or_unknown |
| 86 | `saswp_article_url_2572` | 1 | 1 | 0 | 0 | 43 | custom_or_unknown |
| 87 | `saswp_article_image_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 88 | `saswp_article_inlanguage_2572` | 1 | 1 | 0 | 0 | 5 | custom_or_unknown |
| 89 | `saswp_article_headline_2572` | 1 | 1 | 0 | 0 | 82 | custom_or_unknown |
| 90 | `saswp_article_description_2572` | 1 | 1 | 0 | 0 | 634 | custom_or_unknown |
| 91 | `saswp_article_section_2572` | 1 | 1 | 0 | 0 | 634 | custom_or_unknown |
| 92 | `saswp_article_body_2572` | 1 | 1 | 0 | 0 | 21954 | custom_or_unknown |
| 93 | `saswp_article_keywords_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 94 | `saswp_article_date_published_2572` | 1 | 1 | 0 | 0 | 10 | custom_or_unknown |
| 95 | `saswp_article_date_modified_2572` | 1 | 1 | 0 | 0 | 10 | custom_or_unknown |
| 96 | `saswp_article_author_type_2572` | 1 | 1 | 0 | 0 | 6 | custom_or_unknown |
| 97 | `saswp_article_author_name_2572` | 1 | 1 | 0 | 0 | 2 | custom_or_unknown |
| 98 | `saswp_article_author_honorific_suffix_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 99 | `saswp_article_author_description_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 100 | `saswp_article_author_url_2572` | 1 | 1 | 0 | 0 | 25 | custom_or_unknown |
| 101 | `saswp_article_author_image_2572_detail` | 1 | 1 | 0 | 1 | 187 | custom_or_unknown |
| 102 | `saswp_article_author_image_2572` | 1 | 1 | 0 | 0 | 113 | custom_or_unknown |
| 103 | `saswp_article_author_social_profile_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 104 | `saswp_article_author_jobtitle_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 105 | `saswp_article_reviewedby_type_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 106 | `saswp_article_reviewedby_name_2572` | 1 | 1 | 0 | 0 | 2 | custom_or_unknown |
| 107 | `saswp_article_reviewedby_honorific_suffix_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 108 | `saswp_article_reviewedby_description_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 109 | `saswp_article_reviewedby_url_2572` | 1 | 1 | 0 | 0 | 25 | custom_or_unknown |
| 110 | `saswp_article_editor_type_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 111 | `saswp_article_editor_name_2572` | 1 | 1 | 0 | 0 | 2 | custom_or_unknown |
| 112 | `saswp_article_editor_honorific_suffix_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 113 | `saswp_article_editor_description_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 114 | `saswp_article_editor_url_2572` | 1 | 1 | 0 | 0 | 25 | custom_or_unknown |
| 115 | `saswp_article_editor_image_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 116 | `saswp_article_organization_name_2572` | 1 | 1 | 0 | 0 | 16 | custom_or_unknown |
| 117 | `saswp_article_organization_logo_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 118 | `saswp_article_about_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 119 | `saswp_article_alumniof_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 120 | `saswp_article_knowsabout_2572` | 1 | 1 | 0 | 0 | 0 | custom_or_unknown |
| 121 | `_oembed_ce13fefe64e02f59a95c8edfd7320ccc` | 1 | 1 | 0 | 0 | 11 | builder_or_plugin |
| 122 | `saswp_modify_this_schema_2571` | 1 | 1 | 0 | 0 | 1 | structured_data |
| 123 | `saswp_faq_id_2571` | 1 | 1 | 0 | 0 | 3 | structured_data |
| 124 | `saswp_faq_headline_2571` | 1 | 1 | 0 | 0 | 88 | structured_data |
| 125 | `saswp_faq_keywords_2571` | 1 | 1 | 0 | 0 | 0 | structured_data |
| 126 | `saswp_faq_author_type_2571` | 1 | 1 | 0 | 0 | 0 | structured_data |
| 127 | `saswp_faq_author_name_2571` | 1 | 1 | 0 | 0 | 2 | structured_data |
| 128 | `saswp_faq_author_honorific_suffix_2571` | 1 | 1 | 0 | 0 | 0 | structured_data |
| 129 | `saswp_faq_author_description_2571` | 1 | 1 | 0 | 0 | 0 | structured_data |
| 130 | `saswp_faq_author_url_2571` | 1 | 1 | 0 | 0 | 25 | structured_data |
| 131 | `saswp_faq_author_image_2571_detail` | 1 | 1 | 0 | 1 | 187 | structured_data |
| 132 | `saswp_faq_author_image_2571` | 1 | 1 | 0 | 0 | 113 | structured_data |
| 133 | `saswp_faq_date_created_2571` | 1 | 1 | 0 | 0 | 10 | structured_data |
| 134 | `saswp_faq_date_published_2571` | 1 | 1 | 0 | 0 | 10 | structured_data |
| 135 | `saswp_faq_date_modified_2571` | 1 | 1 | 0 | 0 | 10 | structured_data |
| 136 | `saswp_faq_about_2571` | 1 | 1 | 0 | 0 | 0 | structured_data |

---

## 7. Authors and Comments Analysis (Zero PII)

### Authors (`jnub_users`)
- **Total users:** `1` (`wpUserId: 1`, `userLogin: "GeetaAdm"`, `slug: "GeetaAdm"`, `displayName: "GU"`, `hasBio: false`, `wpRoles: ["administrator"]`, `authoredNonRevisionCount: 879`, `0` missing author references).
- **Anomaly:** `websiteUrl` is `"http://localhost/jnu-blog"` — a local development artifact that must be normalized to `null` (or `https://geetauniversity.edu.in`) rather than exposed publicly.
- Do **not** auto-link or create an `AdminUser` account from `GeetaAdm`; preserve in `BlogAuthor` with `isLegacyOnly = true` (optionally linkable later by an admin).

### Comments (`1,443` Total / `2,870` `commentmeta` Rows)
- **By status (`comment_approved`):**
  - `1` (Approved): **7**
  - `0` (Pending): **1**
  - `trash` (Trashed): **1,435**
- **By type (`comment_type`):**
  - `comment`: **1,150**
  - `pingback`: **291**
  - `trackback`: **2**
- **Structure & Meta:** `0` threaded replies (`comment_parent = 0`), `0` orphan post references. `commentmeta` consists strictly of `1,435` `_wp_trash_meta_status` rows and `1,435` `_wp_trash_meta_time` rows (for the 1,435 trashed records).
- **Recommendation:** Note that WPCode snippet #549 (*"Completely Disable Comments"*) exists in draft, and 99.4% of comments (`1,435 / 1,443`) are trashed (largely pingbacks/old comments). Migrate the **8 active/pending comments** (`7` `APPROVED` + `1` `PENDING`), or optionally migrate all `1,443` (filtering out trashed pingbacks/spam if desired — see Unresolved Decisions). Never expose `authorEmail`, `authorIp`, or `userAgent` publicly.

---

## 8. Media & Attachment Analysis (`439` Attachments)

- **MIME types:** `image/webp` (`309`), `image/jpeg` (`107`), `image/png` (`23`).
- **Metadata coverage:** `439 / 439` have `_wp_attached_file` and `_wp_attachment_metadata` (parsed dimensions + derivative sizes: `thumbnail`: 427, `medium`: 417, `medium_large`: 376, `large`: 356, `1536x1536`: 40, `post-thumbnail`: 39, `2048x2048`: 6). `401` have alt text, `81` have descriptions, `0` have captions, `415` link to a parent post (`24` have `wpParentPostId = 0`).
- **Post references:** `406` posts reference featured images via `_thumbnail_id` (`0` missing targets). `inContentUploadReferencesCount = 0` (no inline `/wp-content/uploads/` URLs detected in `post_content`).
- **Path & URL normalization finding:**
  - All `439` `relativePath` values have max length `114` chars and `0` non-ASCII/space special characters!
  - However, attachment `guid` (`originalUrl`) origins are mixed: `https://geetauniversity.edu.in/blog/...` (**420**), `http://localhost/jnu-blog/...` (**11**), and `https://blog.geetauniversity.edu.in/...` (**8**).
  - Importer MUST build `storageKey` (`blog-uploads/${relativePath}`) and `publicPath` (`/blog/wp-content/uploads/${relativePath}`) from `_wp_attached_file`, **not** from `guid` hostnames.
- **Filesystem scan still required (`media-inventory.ts`):** DB inventory cannot confirm physical file existence on Hostinger disk, exact byte sizes, SHA-256 checksums, duplicate disk files, non-attachment files under `uploads/` (such as `cfdb7_uploads/`, `wpcf7_uploads/`, `rank-math/`, `wpcode/`), or unexpected `.php` files.

---

## 9. Final Migration Recommendation (Source-to-Destination Mapping)

### Records to Exclude from Import
1. **25 plugin/system CPTs:** `nav_menu_item` (10), `is_search_form` (4), `wpcode` (3), `saswp` (2), `wp_navigation` (1), `acf-field-group` (1), `acf-field` (1), `wpcf7_contact_form` (1), `custom_css` (1), `wp_global_styles` (1) — along with their corresponding postmeta rows and revisions (if any).
2. **1 `auto-draft` post** (`post_status = "auto-draft"`).
3. **Plugin/system taxonomies:** `platform` (105 unused SASWP terms), `nav_menu` (2), `wpcode_type` (3), `wpcode_location` (4), `wpcode_tags` (4), `wp_theme` (1).
4. **Sensitive fields:** `user_pass`, `user_activation_key`, `user_email` (unless separately authorized for internal-only `BlogAuthor.email`), `session_tokens`, and all WordPress salts/keys/tokens.

### Target Model Mappings

| Target Model | (A) Required Fields | (B) Optional Fields | (C) Raw Fields to Preserve | (D) Fields to Normalize |
| :--- | :--- | :--- | :--- | :--- |
| **`BlogPost`** | `wpPostId`, `slug`, `postType` (`"post"` / `"page"`), `title`, `contentHtml`, `status`, `legacySource` | `wpParentId`, `excerpt`, `authorId`, `featuredMediaId`, `publishedAt`, `wpModifiedAt`, `seoTitle`, `seoDescription`, `ogImageUrl`, `structuredData`, `seoPluginSource`, `commentStatus`, `pingStatus`, `menuOrder`, `hasShortcodes`, `detectedShortcodes`, `detectedBlocks` | `wpGuid`, `wpOriginalSlug`, `wpStatusRaw`, `contentHtml` (raw HTML + `[ez-toc]` + Gutenberg blocks) | `slug` (4 draft empty slugs -> `<slugified>-wp-<id>` / `draft-wp-<id>`); `title` (empty ID `2062` -> placeholder); zero dates (`0000-00-00` -> `null`); `status` (`publish`->`PUBLISHED`, `draft`->`DRAFT`) |
| **`BlogAuthor`** | `wpUserId`, `slug`, `displayName` | `wpUserLogin`, `wpUserNicename`, `wpRoleRaw`, `adminUserId` (`null`), `isLegacyOnly` (`true`) | `wpUserLogin`, `wpUserNicename`, `wpRoleRaw` | `websiteUrl` (`"http://localhost/jnu-blog"` -> `null`); `slug` (lowercase `geetaadm` or preserve `GeetaAdm`) |
| **`BlogMedia`** | `wpAttachmentId`, `fileName`, `mimeType`, `copyStatus` | `wpParentPostId`, `originalRelativePath`, `storageKey`, `publicPath`, `altText`, `description`, `width`, `height`, `sizeBytes`, `sha256`, `derivatives`, `uploadedAt` | `wpGuid`, `originalUrl`, `wpAttachmentMetaRaw` (raw PHP serialized) | Derive `storageKey` (`blog-uploads/<relativePath>`) and `publicPath` (`/blog/wp-content/uploads/<relativePath>`) from `_wp_attached_file`, ignoring `localhost` / `blog.` GUID hosts |
| **`BlogTaxonomy`** | `key` (`"category"`, `"post_tag"`), `label`, `hierarchical`, `isPublic` | `description` | `key` | Filter out plugin taxonomies (`platform`, `wpcode_*`, `nav_menu`, `wp_theme`) |
| **`BlogTerm` & `BlogTermTaxonomy` & `BlogTermMeta`** | `BlogTerm`: `wpTermId`, `name`, `slug`; `BlogTermTaxonomy`: `wpTermTaxonomyId`, `taxonomyId`, `termId`, `taxonomyType`, `count`; `BlogTermMeta`: `termId`, `metaKey` | `description`, `parentId`, `wpParentTermId`, `BlogTermMeta.metaValue`, `isSerializedPhp` | `BlogTermMeta.metaValue` (`category_items`, `_category_items`), `BlogTerm.slug` | Decode HTML entities (`&amp;` -> `&` in display name if desired, or keep exact) |
| **`BlogPostTaxonomy`** | `postId`, `termTaxonomyId`, `termOrder`, `isPrimary` | — | `termOrder` | Set `isPrimary = true` where `rank_math_primary_category` matches term's `wpTermId` |
| **`BlogPostMeta`** | `postId`, `wpMetaId`, `metaKey`, `isSerializedPhp`, `isMapped` | `wpPostId`, `metaValue` | **All** post `metaKey` + `metaValue` rows verbatim (serialized PHP & duplicate `_wp_old_date`/`_wp_old_slug`) | Mark `isMapped = true` for `_thumbnail_id`, `rank_math_title`, `rank_math_description`, `rank_math_primary_category`, `_post_faqs` |
| **`BlogPostRevision`** | `postId`, `wpRevisionId`, `title`, `contentHtml` | `wpParentPostId`, `wpPostType`, `wpStatusRaw`, `revisionNumber`, `isAutosave`, `slug`, `excerpt`, `authorId`, `wpCreatedAt`, `wpModifiedAt` | `contentHtml`, `wpStatusRaw`, `wpPostType` | Exclude revisions whose parent is an excluded CPT; normalize zero dates to `null` |
| **`BlogComment` & `BlogCommentMeta`** | `postId`, `wpCommentId`, `authorName`, `content`, `status`, `commentedAt` | `wpPostId`, `wpUserId`, `parentId`, `wpParentId`, `authorUrl`, `commentType`, `BlogCommentMeta` (`_wp_trash_meta_*`) | `wpApprovedRaw`, `commentType`, `BlogCommentMeta.metaValue` | Map `1`->`APPROVED`, `0`->`PENDING`, `trash`->`TRASHED`; scrub/omit `authorEmail`/`authorIp`/`userAgent` from public queries |
| **`BlogSettings`** | `id` (`"default"`), `blogTitle`, `postsPerPage` | `blogDescription`, `seoTitle`, `seoDescription`, `legacySiteUrl`, `heroMediaId`, `featuredPostId`, `featuredCategoryId`, `ogImageUrl` | — | Seed from `options` (`blogname`: `"Geeta University"`, `rank-math-options-titles.homepage_title`, `homepage_description`, `legacySiteUrl`: `"https://geetauniversity.edu.in/blog/"`; consider `postsPerPage = 12` vs WP's `120`) |
| **`BlogMigrationRun`** | `mode`, `status`, `sourceIdentifier` | `wpTablePrefix`, counts, `summary`, `warnings`, `errors`, `checkpoint`, `completedAt` | — | Record every dry-run and apply run |

---

## 10. Unresolved Migration Decisions

1. **4 WordPress `page` Rows (`3` publish, `1` draft):** Confirm whether these 4 static pages under `/blog/` should be imported into `BlogPost (postType = "page")` or excluded (their individual titles/slugs are not listed in the inventory JSON).
2. **Trashed Comments (`1,435` of `1,443`) & Pingbacks (`291`):** Decide whether to import only the **8 active/pending comments** (`7` approved + `1` pending) or import all `1,443` (including `1,435` trashed comments + `2,870` trash meta rows).
3. **Zero-Date Row Identification (`7` rows) & Shortcode-to-Post Mapping (`150` posts):** Run a targeted read-only inspection during dry-run to log the exact 7 zero-date post IDs and the exact list of published post IDs containing `[ez-toc]` or `[newsletter]`.
4. **`[ez-toc]` Rendering Strategy:** Confirm whether Next.js should strip `[ez-toc]` at render time and auto-render a React Table of Contents component for those 144+ posts (and honor `_ez-toc-disabled`).
5. **`_post_faqs` (`196` posts) Structured Data Parsing:** Confirm whether the importer should decode `_post_faqs` (PHP-serialized) into `BlogPost.structuredData` JSON alongside preserving the raw serialized string in `BlogPostMeta`.
6. **Legacy `Rank Math` Title Suffix (`%title% %sep% %sitename%`):** Confirm whether `BlogPost.seoTitle` should store the raw `rank_math_title` template/string as-is or expand `%sep% %sitename%` (`- Geeta University`) at render/import time.
7. **`BlogSettings.postsPerPage`:** WordPress `options.posts_per_page` is `120` (unusually high); confirm whether the Next.js `/blog/` landing page should default to `12` (schema default) or `120`.
8. **3 Posts with `rank_math_exclude_sitemap`:** Confirm whether those 3 posts should receive `noIndex = true` or a separate sitemap exclusion flag.
9. **Hostinger Filesystem Media Inventory:** Run `scripts/wordpress-migration/media-inventory.ts` against `/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-content/uploads` before Phase 5 media migration to verify all 439 DB attachments exist on disk and inspect orphaned/plugin directories (`cfdb7_uploads`, `wpcf7_uploads`, `rank-math`, `wpcode`).
