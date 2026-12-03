# Legacy PHP Website — Blog Integration Audit

**Audit Date:** 2026-12-02  
**Audit Mode:** Strictly Read-Only (No PHP execution, no Composer execution, no remote SSH, no `.env` or `wp-config.php` inspection, no schema/code changes)  
**Source Inspected:** Supplied archive `legacy-php-audit.zip` (400 entries representing the Laravel PHP application from `/home/u232028417/domains/geetauniversity.edu.in/public_html/` and root WordPress entrypoints under `blog/`), cross-checked against the Next.js repository (`d:\Geeta Edu\projects\Geeta-University`).

> **Missing Expected Files in Supplied Archive:** Root `.htaccess`, `public/.htaccess`, and `config/*.php` were not included in `legacy-php-audit.zip`. Web-server rewrite rules in `.htaccess` could not be verified directly from the supplied snapshot and are flagged in Section 8.

---

## 1. PHP Application Structure

`composer.json` confirms the legacy website is a **Laravel 9** (`laravel/framework: ^9.19`, PHP `^8.0.2`) monolith using:

- **Routing:** `routes/web.php`, `routes/admin.php` (`/admin` prefix via `App\Providers\RouteServiceProvider`), `routes/api.php` (`/api` prefix), `routes/auth.php`, `routes/channels.php`, `routes/console.php`.
- **Service & Repository Layer:**
  - `app/Services/RepositoriesServicesProvider.php` (sole file in `app/Services/`)
  - `app/Interfaces/` (10 interfaces, including `PostInterfaces.php`)
  - `app/Repositories/` (10 repositories, including `PostRepositories.php`)
- **Controllers:** `app/Http/Controllers/HomeController.php`, `Pages/PagesController.php`, `Pages/NewsEventsController.php`, `Pages/PageOthersController.php`, `UploadsMediaController.php`, `RedirectionController.php`, `Setting/MenuController.php`, etc.
- **Models:** `app/Models/Post.php`, `PostsMeta.php`, `PostsSection.php`, `PostTranslation.php`, `Menu.php`, `Upload.php`, `Redirection.php`, `Comment.php`, `Faq.php`, etc.
- **Middleware:** `app/Http/Kernel.php` (`CheckRedirection`, `LaravelMinifyHtml`, `IsAdmin`, Spatie `role`/`permission`).
- **Views:** `resources/views/frontend/geetau/` (`layouts/`, `inc/`, `partials/`, `pages/`) and `resources/views/backend/` (`modules/websites/...`).
- **Separate WordPress Directory:** The archive also includes top-level `blog/` WordPress core entrypoints (`blog/index.php`, `blog/wp-blog-header.php`, `blog/wp-comments-post.php`, `blog/wp-cron.php`, `blog/wp-activate.php`, `blog/wp-config-sample.php`, plus an unverified file `blog/terbyf3s2dvl.php` which was not executed or treated as Laravel code).

---

## 2. Blog-Related Service Inventory

Inspection of `app/Services/`, `app/Interfaces/`, `app/Repositories/`, and `app/Http/Helpers.php` confirms:

1. **No Blog Service Exists:** `app/Services/RepositoriesServicesProvider.php` only binds `App\Interfaces\PostInterfaces` to `App\Repositories\PostRepositories`.
2. **`PostRepositories` Is a Generic CMS Page Repository, Not a Blog Service:**
   - Queries `App\Models\Post::where('type', $post_type)` (`all($request, $post_type)`), `store()`, `update()`, `sections()`, `status()`, and soft-delete `destory()`.
   - Stores metadata in `PostsMeta` (morph relation `pageable_type = 'App\Models\Post'`) and translations in `PostTranslation`.
   - Used across `custom_page`, `programs_details`, `news_events`, `page_others`, `department_details`, `publications_details`, and `gallery_page`.
3. **No External WordPress Integration:** Neither `PostRepositories`, `HomeController`, `PagesController`, nor `Helpers.php` uses `guzzlehttp/guzzle` (or cURL) to fetch WordPress REST API endpoints (`/wp-json/wp/v2/*`), RSS feeds, or WordPress database tables (`wp_posts`, `wp_postmeta`, etc.).

---

## 3. Service-to-Controller-to-Route Relationships

### Routes (`routes/web.php` and `routes/admin.php`)
- **No `/blog` or `/blog/{slug}` route exists** in `routes/web.php`, `routes/api.php`, or `routes/admin.php`.
- `routes/web.php` registers a 4-segment catch-all route at the bottom (lines 465 and 469):
  ```php
  Route::get('/{page}/{slug1?}/{slug2?}/{slug3?}', 'Pages\PagesController@show_custom_page')
      ->name('custom-pages.show_custom_page');
  ```
- `routes/admin.php` registers admin CRUD routes for `pages`, `news-events`, `updates`, `programs`, `departments`, `galleries`, `faculty`, `placements`, `page-others`, `faq-section`, `menus`, and `redirections` — **no admin route or permission exists for blog posts**.

### Dead / Misnamed "Blog" Artifacts in Controllers & Views
1. **Dead `blogs_template` Branch in `PagesController::show_custom_page()` (lines 357–360):**
   ```php
   if($page->template == 'blogs_template'){
       $posts = Post::where('type', 'posts')->paginate(6);
       return view('frontend.'.env('FRONTEND_THEME', 'geetau').'.pages.'.$page->template, compact('page', 'header_menu', 'posts', 'pageContent','faqs'));
   }
   ```
   - `resources/views/frontend/geetau/pages/blogs_template.blade.php` **does not exist** in the supplied `resources/views/` tree.
   - No controller or admin form creates `Post` rows with `type = 'posts'`. This branch is non-functional leftover scaffolding.
2. **Hardcoded CUET Article Template (`resources/views/frontend/geetau/pages/cuet_blog.blade.php`):**
   - A static single-page CUET UG 2025 informational article (with embedded NoPaperForms widget `cc53b914cae1d736d235f9adb19f5426`), not a dynamic blog engine.
3. **"Geeta in News" & Placement Updates Variable Naming (`$blogsData`):**
   - `resources/views/frontend/geetau/pages/geeta_news.blade.php` (line 37) queries `Post::where('type', 'news_events')->where('status', 1)->where('cat_type', 'news')->orderBy('id', 'DESC')->simplePaginate(40)` into a PHP variable named `$blogsData`, rendering lightbox press-clipping images via Fancybox.
   - `resources/views/frontend/geetau/index.blade.php` (line 1488) similarly queries `Post::where('type', 'news_events')->where('cat_type', 'placement_updates')` into `$blogsData`.
   - Neither is a blog post; both are press clippings / placement updates already handled separately in the Next.js app (`/geeta-in-news` and `/news`).

---

## 4. Blog-Related Models and Database Dependencies

| Laravel Model | Actual Purpose in Legacy App | Blog Relevance |
| :--- | :--- | :--- |
| `App\Models\Post` | Stores CMS pages (`custom_page`), schools/courses (`programs_details`), press clippings (`news_events`), and `page_others`. | Does **not** store `/blog/` articles. |
| `App\Models\PostsMeta` | Key-value section fields for `Post` (`dsld_page_meta_fields()`). | CMS page sections only. |
| `App\Models\PostsSection` | Page section definitions. | CMS page sections only. |
| `App\Models\Comment` | Unused model with `dogs_id`, `parents_id`, `level`, `content` and `Dog::class` relation. | Unrelated leftover code; not used for blog comments. |
| `App\Models\Menu` | Database-driven navigation (`header_menu`) and footer columns (`apply_here`, `quick_link`, `visit_here`, `others`). | Likely held the external/relative `/blog/` link in footer/header DB rows (already preserved in Next.js [footer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/validations/footer.ts#L264-L265)). |
| `App\Models\Redirection` | Database redirect table (`old_url`, `new_url`, `status`). | Lookup is **commented out** in both `routes/web.php` (lines 140–145) and `CheckRedirection::handle()` (lines 231–236). |

---

## 5. WordPress Integration Findings

- **API Calls:** None. Zero references to `wp-json`, WordPress REST endpoints, or `wp-content` exist in `app/` or `resources/`.
- **Database Queries:** None. Zero queries against `wp_posts`, `wp_postmeta`, `wp_terms`, `wp_users`, or `wp_comments` exist in the Laravel codebase.
- **Navigation / Linking:** No hardcoded `/blog` link appears in `resources/views/frontend/geetau/inc/nav.blade.php`, `nav_new.blade.php`, or `footer-section.blade.php`. Any `/blog/` navigation item on the live legacy site comes either from dynamic `Menu` rows in the Laravel MySQL database (`footerMenu('quick_link'|'others')` / `Menu::where('type', 'header_menu')`) or directly inside WordPress.
- **Independent Blog Functionality:** None in the Laravel PHP application.

---

## 6. Existing URL and SEO Behaviour

- **Laravel SEO Partials (`partials/page_meta.blade.php` & `partials/canonical.blade.php`):**
  - `page_meta.blade.php` sets `meta_title`, `meta_description`, `meta_keywords`.
  - `canonical.blade.php` outputs `<link rel="canonical" href="{{ route('home') }}/{{ $page->slug }}">` (without trailing slash) plus `og:url`, `og:title`, `og:description`, `og:image`, `og:image:secure_url`, `twitter:card`, `twitter:title`, `twitter:description`, and `twitter:image`.
  - Newer templates (`cuet_blog.blade.php`, `geeta_news.blade.php`) override canonical to `<link rel="canonical" href="{{ rtrim(url()->current(), '/') }}/">` (with trailing slash).
- **Sitemaps & Robots (`routes/web.php`):**
  - `sitemap.xml` redirects `301` to `/sitemap.xml`; `sitemap_index.xml` serves `public_path('sitemap.xml')`; `robots.txt` serves `public_path('robots.txt')`.
- **WordPress `/blog/` URLs & SEO:**
  - `/blog/` and `/blog/{slug}/` are served independently from `/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/`, where WordPress (with Rank Math sitemap artifacts observed in `wp-content/uploads/rank-math/`) manages its own permalinks, trailing slashes, canonicals, and Open Graph tags.

---

## 7. Media and Image Handling

- **Laravel Media (`App\Models\Upload` + `UploadsMediaController`):**
  - Uses `spatie/laravel-medialibrary` (`uploads` table) and helpers `dsld_uploaded_file_path($id, $thumb)`, `dsld_uploaded_asset($id)`, and `dsld_lazy_image_by_id()` resolving to `/uploads/all/...`.
  - This system is already replicated in Next.js via `MediaAsset`, `MediaStorageService`, and `/uploads/[...path]/route.ts`.
- **WordPress Blog Media:**
  - Completely separate under `/blog/wp-content/uploads/...` and WordPress `wp_posts` (`post_type = 'attachment'`). The Laravel `Upload` model has no dependency on `wp-content/uploads/`.

---

## 8. Dependencies That Must Be Preserved

1. **Public `/blog/` and `/blog/{original-wordpress-slug}/` URLs:** WordPress owns all `/blog/*` routes; Next.js must preserve the exact `/blog/` landing URL and `/blog/{slug}/` article URLs (trailing-slash normalization consistent with WordPress permalinks).
2. **Footer / Navigation Link to `/blog/`:** Already present in Next.js [src/validations/footer.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/src/validations/footer.ts#L264-L265) (`https://geetauniversity.edu.in/blog/`). Also confirm during cutover whether any Laravel `Menu` DB row in `header_menu` currently points to `/blog/`.
3. **WordPress Media Path Compatibility (`/blog/wp-content/uploads/...`):** Preserved in our `BlogMedia` design and future `/home/u232028417/media_storage/blog-uploads/` storage namespace.
4. **Missing `.htaccess` Verification Before Cutover:** Because root `.htaccess` / `public/.htaccess` was not in `legacy-php-audit.zip`, inspect `.htaccess` on Hostinger before final DNS/routing cutover to confirm there are no custom Apache redirects touching `/blog/` or `/blog/*`.

---

## 9. Functions That Can Be Retired

- `PagesController::show_custom_page()`'s dead `if ($page->template == 'blogs_template')` branch (missing template, unused `type = 'posts'`).
- `App\Services\RepositoriesServicesProvider`, `App\Interfaces\PostInterfaces`, and `App\Repositories\PostRepositories` (superseded by Next.js Prisma services).
- `cuet_blog.blade.php` (already superseded by Next.js `/cuet`) and `geeta_news.blade.php` (already superseded by Next.js `/geeta-in-news` and `/news`).
- Unused `App\Models\Comment` (`dogs_id`) and disabled `CheckRedirection` / `RedirectionController`.
- `laravel-html-minify`, `spatie/laravel-medialibrary` runtime, and `UploadsMediaController` (superseded by Next.js SSR, `MediaStorageService`, and `sharp` WebP pipeline).

---

## 10. Recommendations for the Next.js Migration

1. **Source Exclusively from WordPress Installation A:** Do **not** migrate any rows from the Laravel database (`posts`, `posts_metas`, `comments`, `uploads`) as blog posts; Laravel `posts` holds institutional pages, courses, and `news_events` (press clippings), which are already modeled in Next.js (`Page`, `Department`, `Program`, `NewsArticle`).
2. **Proceed Directly to WordPress Inventory & Target Blog Tables:** The Next.js `BlogPost`, `BlogAuthor`, `BlogMedia`, `BlogTaxonomy`/`BlogTerm`/`BlogTermTaxonomy`/`BlogPostTaxonomy`, `BlogPostMeta`, `BlogPostRevision`, `BlogComment`/`BlogCommentMeta`, `BlogSettings`, and `BlogMigrationRun` schema already captures 100% of what powers `/blog/`.
3. **Verify Two Small Runtime Items Outside PHP Code Before Cutover:**
   - Read-only check of Hostinger `.htaccess` for any `/blog/` rewrite or redirect rules.
   - Read-only check of whether the legacy Laravel `menus` table has a `header_menu` item pointing to `/blog/` (the Next.js footer already includes `Blog`).

---

## Conclusion

**The WordPress installation under `/home/u232028417/domains/geetauniversity.edu.in/public_html/blog` exclusively powers the existing `/blog/` section.** The old Laravel PHP application does **not** contain an independent blog implementation, does **not** store blog articles, and does **not** integrate with WordPress APIs or WordPress database tables (its sole `blogs_template` controller check is dead code with no Blade view or admin module).
