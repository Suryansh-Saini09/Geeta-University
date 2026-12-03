# WordPress Source Inventory Report

- **Generated At:** 2026-12-02T10:18:01.389Z
- **Source Label:** `wordpress-blog-a`
- **Detected Table Prefix:** `jnub_`
- **Detected SEO Plugin(s):** Rank Math
- **Site URL / Home URL:** https://geetauniversity.edu.in/blog/ / https://geetauniversity.edu.in/blog/
- **Permalink Structure:** `/%postname%/`
- **Active Theme:** `jnu-blog`

## 1. High-Level Counts

| Category | Count |
| :--- | ---: |
| Total `posts` rows | 3044 |
| Blog posts (`post_type = post`) | 412 |
| Pages (`post_type = page`) | 4 |
| Custom post types | 25 |
| Attachments | 439 |
| Revisions (incl. 119 autosaves) | 2164 |
| `postmeta` rows (136 distinct keys) | 10006 |
| Terms / TermTaxonomies / Relationships | 242 / 242 / 567 |
| Authors (`users`) | 1 |
| Comments (`comments` / `commentmeta`) | 1443 / 2870 |

## 2. Posts Matrix (`post_type` × `post_status`)

| Post Type | Status Breakdown |
| :--- | :--- |
| `page` | `publish`: 3, `draft`: 1 |
| `wp_navigation` | `publish`: 1 |
| `acf-field-group` | `publish`: 1 |
| `acf-field` | `publish`: 1 |
| `attachment` | `inherit`: 439 |
| `is_search_form` | `publish`: 4 |
| `nav_menu_item` | `publish`: 10 |
| `wpcf7_contact_form` | `publish`: 1 |
| `revision` | `inherit`: 2164 |
| `post` | `publish`: 405, `draft`: 6, `auto-draft`: 1 |
| `custom_css` | `publish`: 1 |
| `wpcode` | `draft`: 2, `publish`: 1 |
| `wp_global_styles` | `publish`: 1 |
| `saswp` | `publish`: 2 |

- **Gutenberg posts:** 3 | **Shortcode posts:** 150
- **Duplicate slugs within same `post_type`:** 0
- **Duplicate slugs across different `post_type`s:** 0
- **Empty slugs (non-auto-draft):** 6
- **Zero-date anomalies (`0000-00-00`):** 7

## 3. Metadata & SEO Plugin Evidence

- **Total `postmeta` rows:** 10006 (1759 PHP-serialized, 8 multi-row `post_id + meta_key` pairs)
- **Missing `_thumbnail_id` targets:** 0
- **Unknown/custom `meta_key` count:** 88

| SEO Plugin | Active in `active_plugins` | Matching `postmeta` Rows |
| :--- | :---: | ---: |
| Rank Math | Yes | 2804 |
| Yoast SEO | No | 0 |
| All in One SEO | No | 0 |
| SEOPress | No | 0 |
| The SEO Framework | No | 0 |

## 4. Taxonomies, Authors, Comments & Attachments

- **Taxonomies:** `category` (42), `post_tag` (81), `nav_menu` (2), `wpcode_type` (3), `wpcode_location` (4), `wpcode_tags` (4), `platform` (105), `wp_theme` (1)
- **Orphan `term_relationships`:** 0
- **Authors (PII-free):** 1 total (1 with authored content, 0 missing author refs)
- **Comments (PII-free):** `0`: 1, `1`: 7, `trash`: 1435
- **Attachments:** 439 (0 missing `_wp_attached_file`, 0 missing in-content upload refs)

## 5. Schema Compatibility & Warnings

- **Warning:** Found 7 post row(s) with WordPress zero-date '0000-00-00 00:00:00'; importer must normalize these to NULL.
