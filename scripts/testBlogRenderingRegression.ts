import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BlogMediaCopyStatus, BlogPostStatus } from "@prisma/client";
import { sanitizeRichText } from "../src/lib/security/htmlSanitizer";
import {
  isValidSafeBlogColor,
  normalizeSafeYouTubeEmbedUrl,
  normalizeTrustedBlogImageUrl,
  sanitizeBlogHtml,
  sanitizeBlogHtmlForStorage,
} from "../src/lib/security/blogHtmlSanitizer";
import {
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
  extractValidBlogFaqs,
  isValidBlogSlug,
  parseBlogPageNumber,
  stripHtmlToPlainText,
} from "../src/lib/blog/blogContent";
import {
  selectBlogMediaImage,
  type BlogMediaLike,
} from "../src/lib/blog/blogMedia";
import {
  buildBlogCategoryMetadata,
  buildBlogPostMetadata,
  buildBlogTagMetadata,
} from "../src/lib/blog/blogMetadata";
import {
  buildBlogPostJsonLdGraph,
  serializeSafeJsonLd,
} from "../src/lib/blog/blogStructuredData";
import {
  buildPublicBlogPostWhere,
  isPublicBlogPostRecord,
} from "../src/server/services/blog";

/**
 * Standalone Blog Rendering, Sanitizer & YouTube Embed Regression Suite.
 *
 * NOTE: `scripts/wordpress-migration/blog-rendering.test.ts` remains untouched
 * because modifying migration-workstream test files is blocked pending explicit
 * migration-workstream authorization (Test 2 in that file asserts the pre-CMS-2
 * rule that strips ALL iframes including YouTube embeds).
 *
 * This suite verifies all public blog rendering invariants plus the approved
 * CMS-2 sanitizer specification:
 *  - General CMS `htmlSanitizer` remains untouched
 *  - Approved YouTube & YouTube-nocookie embeds are permitted & normalized
 *  - Untrusted iframe origins, malformed URLs & unsafe iframe attributes fail closed
 *  - Scripts, event handlers, arbitrary inline CSS, SVG XSS, forms & objects are stripped
 *  - All migrated WordPress media, ToC, FAQ, visibility, SEO & decoding protections hold
 */

// Never read .env or contact production DB
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

function runTests(): void {
  let passed = 0;

  function test(name: string, fn: () => void): void {
    fn();
    passed += 1;
    console.log(`  [+] ${name}`);
  }

  // 1. Existing CMS sanitizer remains completely unaltered
  test("1. Existing general CMS htmlSanitizer remains unchanged (still strips img/iframe)", () => {
    const out = sanitizeRichText(
      '<p>Hello</p><img src="/blog/wp-content/uploads/2026/06/a.webp"><iframe src="https://www.youtube.com/embed/abc"></iframe>'
    );
    assert.ok(out.includes("<p>Hello</p>"));
    assert.equal(out.includes("<img"), false);
    assert.equal(out.includes("<iframe"), false);
  });

  // 2. Approved YouTube embeds allowed while XSS, unsafe HTML & untrusted iframes are stripped
  test("2. Strips scripts/handlers/SVG/forms/objects/untrusted iframes while keeping validated YouTube embed", () => {
    const mixed = `
      <p style="color:red" onclick="alert(1)">Article lead</p>
      <script>alert('xss')</script>
      <svg onload="alert(2)"><circle r="10"/></svg>
      <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>
      <iframe src="https://evil.example/frame"></iframe>
      <form action="/steal"><input name="x" /></form>
      <object data="x.swf"></object>
    `;
    const { sanitizedHtml } = sanitizeBlogHtml(mixed);
    assert.ok(sanitizedHtml.includes("<p>Article lead</p>"));
    assert.ok(
      sanitizedHtml.includes('src="https://www.youtube.com/embed/dQw4w9WgXcQ"')
    );
    assert.equal(sanitizedHtml.includes("evil.example"), false);
    assert.equal(
      /<script|onclick|onload|<svg|<form|<input|<object/i.test(sanitizedHtml),
      false
    );
    // Arbitrary paragraph inline style (`color:red`) stripped; only safe YouTube iframe remains
    assert.equal(sanitizedHtml.includes("color:red"), false);
    const iframeCount = (sanitizedHtml.match(/<iframe\b/gi) ?? []).length;
    assert.equal(iframeCount, 1);
  });

  // 3. Explicit positive tests for approved YouTube & YouTube-nocookie embed URLs
  test("3. Positive tests: approved YouTube & YouTube-nocookie URLs normalize and render safely", () => {
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("https://www.youtube.com/embed/dQw4w9WgXcQ"),
      "https://www.youtube.com/embed/dQw4w9WgXcQ"
    );
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("https://youtube.com/watch?v=dQw4w9WgXcQ&t=45"),
      "https://www.youtube.com/embed/dQw4w9WgXcQ?start=45"
    );
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ?start=120"),
      "https://www.youtube.com/embed/dQw4w9WgXcQ?start=120"
    );
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
      "https://www.youtube.com/embed/dQw4w9WgXcQ"
    );
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("https://youtube-nocookie.com/embed/dQw4w9WgXcQ"),
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("http://www.youtube.com/watch?v=dQw4w9WgXcQ"),
      "https://www.youtube.com/embed/dQw4w9WgXcQ"
    );
    assert.equal(
      normalizeSafeYouTubeEmbedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"),
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );

    const richEmbed = `
      <div data-youtube-video="" class="gu-youtube-embed">
        <iframe src="https://youtu.be/dQw4w9WgXcQ?t=30" title="Campus Tour 2026" width="800" height="450"></iframe>
      </div>
      <div data-youtube-video="">
        <iframe src="https://www.youtube-nocookie.com/embed/M7lc1UVf-VE"></iframe>
      </div>
      <iframe src="http://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>
    `;
    const rendered = sanitizeBlogHtml(richEmbed).sanitizedHtml;
    const stored = sanitizeBlogHtmlForStorage(richEmbed);

    for (const out of [rendered, stored]) {
      assert.ok(out.includes('src="https://www.youtube.com/embed/dQw4w9WgXcQ?start=30"'));
      assert.ok(out.includes('src="https://www.youtube-nocookie.com/embed/M7lc1UVf-VE"'));
      assert.ok(out.includes('src="https://www.youtube.com/embed/dQw4w9WgXcQ"'));
      assert.equal(out.includes("http://"), false);
      assert.ok(out.includes('title="Campus Tour 2026"'));
      assert.ok(out.includes('referrerpolicy="strict-origin-when-cross-origin"'));
      assert.ok(out.includes('loading="lazy"'));
      assert.ok(out.includes("data-youtube-video"));
      assert.ok(out.includes('class="gu-youtube-embed"'));
      assert.equal((out.match(/<iframe\b/gi) ?? []).length, 3);
    }
  });

  // 4. Negative tests: untrusted iframe origins, malformed URLs & unsafe attributes rejected
  test("4. Negative tests: rejects untrusted origins, malformed/non-HTTPS URLs & strips unsafe iframe attributes", () => {
    const blockedSources = [
      "https://evil.example/embed/dQw4w9WgXcQ",
      "https://youtube.com.evil.com/embed/dQw4w9WgXcQ",
      "https://fake-youtube-nocookie.com/embed/dQw4w9WgXcQ",
      "https://player.vimeo.com/video/12345678",
      "https://www.youtube.com/embed/too-short",
      "https://www.youtube.com/embed/has spaces!!",
      "https://www.youtube.com/watch?v=../../etc/passwd",
      "https://www.youtube.com/channel/UC1234567890",
      "https://user:pass@www.youtube.com/embed/dQw4w9WgXcQ",
      "https://www.youtube.com:8443/embed/dQw4w9WgXcQ",
      "//www.youtube.com/embed/dQw4w9WgXcQ",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "/embed/dQw4w9WgXcQ",
      "https://www.youtube.com/embed/dQw4w9WgXcQ\\evil",
      "",
    ];

    for (const src of blockedSources) {
      assert.equal(
        normalizeSafeYouTubeEmbedUrl(src),
        null,
        `Expected URL to be rejected: ${src}`
      );
    }

    const htmlWithBadIframes = `
      ${blockedSources.map((src) => `<iframe src="${src}" onload="alert(1)"></iframe>`).join("\n")}
      <iframe src="ftp://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>
      <iframe
        src="https://www.youtube.com/embed/dQw4w9WgXcQ"
        onload="alert(9)"
        onclick="steal()"
        srcdoc="<script>alert(1)</script>"
        style="position:fixed;inset:0;z-index:9999"
        allow="camera; microphone; geolocation"
        name="phish"
      ></iframe>
    `;
    const { sanitizedHtml } = sanitizeBlogHtml(htmlWithBadIframes);
    assert.equal((sanitizedHtml.match(/<iframe\b/gi) ?? []).length, 1);
    assert.equal(/evil\.example|vimeo\.com|srcdoc|onload|onclick|camera|microphone|geolocation|position:fixed|javascript:|data:/i.test(sanitizedHtml), false);
    assert.ok(sanitizedHtml.includes('src="https://www.youtube.com/embed/dQw4w9WgXcQ"'));
  });

  // 5. Strict formatting & color allowlist (CMS-2 extension)
  test("5. Preserves safe alignment, validated hex/rgb colors, and image sizing while stripping arbitrary CSS", () => {
    assert.equal(isValidSafeBlogColor("#0A1F44"), true);
    assert.equal(isValidSafeBlogColor("rgb(10, 31, 68)"), true);
    assert.equal(isValidSafeBlogColor("red"), false);
    assert.equal(isValidSafeBlogColor("expression(alert(1))"), false);

    const { sanitizedHtml } = sanitizeBlogHtml(`
      <p style="text-align: center; position: fixed; background: url(javascript:alert(1))">Aligned</p>
      <p><span style="color: #0A1F44; font-family: evil">Brand Text</span>
      <mark data-color="#FEF3C7" style="background-color: #FEF3C7; position: absolute">Highlight</mark></p>
      <figure class="gu-align-center" data-align="center">
        <img src="/blog/wp-content/uploads/2026/06/pic.webp" class="gu-align-center" data-align="center" style="width: 75%; max-width: 100%; border: 9px solid red" alt="Campus" />
        <figcaption>Figure caption</figcaption>
      </figure>
    `);

    assert.ok(sanitizedHtml.includes("text-align:center") || sanitizedHtml.includes("text-align: center"));
    assert.ok(sanitizedHtml.includes("color:#0A1F44") || sanitizedHtml.includes("color: #0A1F44"));
    assert.ok(sanitizedHtml.includes('class="gu-align-center"'));
    assert.ok(sanitizedHtml.includes('data-align="center"'));
    assert.ok(sanitizedHtml.includes("width:75%") || sanitizedHtml.includes("width: 75%"));
    assert.equal(/position:|url\(|font-family|border:/i.test(sanitizedHtml), false);
  });

  // 6. Trusted image URL normalization & untrusted host/scheme rejection
  test("6. Blog image URL normalizer accepts legacy GU hosts -> relative path and rejects untrusted URLs", () => {
    assert.equal(
      normalizeTrustedBlogImageUrl("https://geetauniversity.edu.in/blog/wp-content/uploads/2026/06/pic.webp"),
      "/blog/wp-content/uploads/2026/06/pic.webp"
    );
    assert.equal(
      normalizeTrustedBlogImageUrl("https://www.geetauniversity.edu.in/blog/wp-content/uploads/2026/06/pic.webp?ver=2"),
      "/blog/wp-content/uploads/2026/06/pic.webp"
    );
    assert.equal(
      normalizeTrustedBlogImageUrl("https://blog.geetauniversity.edu.in/wp-content/uploads/2024/04/logo.jpg"),
      "/blog/wp-content/uploads/2024/04/logo.jpg"
    );
    assert.equal(normalizeTrustedBlogImageUrl("https://evil.example/x.png"), null);
    assert.equal(normalizeTrustedBlogImageUrl("data:image/png;base64,AAAA"), null);
    assert.equal(normalizeTrustedBlogImageUrl("javascript:alert(1)"), null);
    assert.equal(normalizeTrustedBlogImageUrl("//evil.example/x.png"), null);

    const { sanitizedHtml } = sanitizeBlogHtml(
      `<figure>
        <img src="https://blog.geetauniversity.edu.in/wp-content/uploads/2026/01/hero.webp"
             srcset="https://geetauniversity.edu.in/blog/wp-content/uploads/2026/01/hero-300x150.webp 300w, https://evil.com/bad.webp 600w"
             alt="Campus" width="1200" height="630" onerror="alert(1)" />
        <img src="https://evil.example/tracker.png" alt="Evil" />
        <figcaption>Campus caption</figcaption>
      </figure>`
    );
    assert.ok(sanitizedHtml.includes('src="/blog/wp-content/uploads/2026/01/hero.webp"'));
    assert.ok(sanitizedHtml.includes('srcset="/blog/wp-content/uploads/2026/01/hero-300x150.webp 300w"'));
    assert.ok(sanitizedHtml.includes('loading="lazy"'));
    assert.ok(sanitizedHtml.includes('decoding="async"'));
    assert.equal(sanitizedHtml.includes("evil.example"), false);
    assert.equal(sanitizedHtml.includes("evil.com"), false);
    assert.equal(sanitizedHtml.includes("onerror"), false);
  });

  // 7. Safe links enforcement & malformed HTML recovery
  test("7. Links force noopener noreferrer on external targets and reject javascript: URLs; malformed HTML fails safely", () => {
    const { sanitizedHtml } = sanitizeBlogHtml(
      '<p><a href="https://external.example/guide" target="_blank">Guide</a> <a href="javascript:alert(1)">Bad</a> <b>Unclosed bold'
    );
    assert.ok(sanitizedHtml.includes('rel="noopener noreferrer"'));
    assert.equal(sanitizedHtml.includes("javascript:"), false);
    assert.ok(sanitizedHtml.includes("<b>Unclosed bold</b>"));
  });

  // 8. Shortcode stripping vs literal bracket preservation + ToC heading ID deduplication
  test("8. Strips [ez-toc] while preserving [VERIFY] prose and builds deduplicated ToC IDs", () => {
    const html = `
      <p>[ez-toc]</p>
      <p>[ez-toc title="Contents"]</p>
      <p>Candidate [VERIFY] salary details [Company Name].</p>
      <h2>Overview</h2>
      <h3>Sub <strong>Section</strong> &amp; Details</h3>
      <h2>   </h2>
      <h2>Overview</h2>
      <h2>Overview</h2>
      <h3>प्रवेश प्रक्रिया 2026</h3>
      <h4>???</h4>
    `;
    const { sanitizedHtml, headings } = sanitizeBlogHtml(html);
    assert.equal(sanitizedHtml.includes("[ez-toc"), false);
    assert.ok(sanitizedHtml.includes("[VERIFY]"));
    assert.ok(sanitizedHtml.includes("[Company Name]"));

    assert.deepEqual(headings, [
      { id: "overview", text: "Overview", level: 2 },
      { id: "sub-section-details", text: "Sub Section & Details", level: 3 },
      { id: "overview-2", text: "Overview", level: 2 },
      { id: "overview-3", text: "Overview", level: 2 },
      { id: "प्रवेश-प्रक्रिया-2026", text: "प्रवेश प्रक्रिया 2026", level: 3 },
      { id: "section", text: "???", level: 4 },
    ]);
    assert.ok(sanitizedHtml.includes('<h2 id="overview-2">Overview</h2>'));
    assert.ok(sanitizedHtml.includes('<h2 id="overview-3">Overview</h2>'));
  });

  // 9. FAQ runtime validation & answer sanitization
  test("9. FAQ validator filters malformed entries, preserves real entries, and sanitizes answer HTML", () => {
    const valid = extractValidBlogFaqs({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What is the eligibility?",
          acceptedAnswer: {
            "@type": "Answer",
            text: '<p>Minimum 50% marks.<script>alert(1)</script> See <a href="https://geetauniversity.edu.in">site</a>.</p>',
          },
        },
        { "@type": "Question", name: "", acceptedAnswer: { "@type": "Answer", text: "Empty question ignored" } },
        { "@type": "Question", name: "No answer", acceptedAnswer: { "@type": "Answer", text: "   " } },
      ],
    });
    assert.equal(valid.length, 1);
    assert.equal(valid[0].question, "What is the eligibility?");
    assert.equal(valid[0].answerHtml.includes("<script"), false);
    assert.ok(valid[0].answerText.includes("Minimum 50% marks."));
    assert.deepEqual(extractValidBlogFaqs({ "@type": "Article" }), []);
  });

  // 10. Featured media variant selector skips MISSING_SOURCE & originalImage
  test("10. BlogMedia selector blocks MISSING_SOURCE rows/derivatives and avoids originalImage", () => {
    const missingMedia: BlogMediaLike = {
      publicPath: "/blog/wp-content/uploads/2026/06/missing.webp",
      copyStatus: BlogMediaCopyStatus.MISSING_SOURCE,
      altText: "Missing",
      derivatives: null,
    };
    assert.equal(selectBlogMediaImage(missingMedia, { role: "card", fallbackAlt: "Fallback" }), null);

    const mixedMedia: BlogMediaLike = {
      publicPath: "/blog/wp-content/uploads/2026/06/hero-scaled.jpg",
      copyStatus: BlogMediaCopyStatus.COPIED,
      width: 2560,
      height: 1700,
      altText: "",
      derivatives: {
        isScaledPrimary: true,
        originalImage: {
          publicPath: "/blog/wp-content/uploads/2026/06/hero.jpg",
          copyStatus: "COPIED",
        },
        sizes: [
          { sizeKey: "thumbnail", publicPath: "/blog/wp-content/uploads/2026/06/hero-150x150.jpg", width: 150, height: 150, copyStatus: "COPIED" },
          { sizeKey: "stale", publicPath: "/blog/wp-content/uploads/2026/06/hero-768x388.jpg", width: 768, height: 388, copyStatus: "MISSING_SOURCE" },
          { sizeKey: "medium_large", publicPath: "/blog/wp-content/uploads/2026/06/hero-768x512.jpg", width: 768, height: 512, copyStatus: "VERIFIED" },
          { sizeKey: "large", publicPath: "/blog/wp-content/uploads/2026/06/hero-1024x682.jpg", width: 1024, height: 682, copyStatus: "COPIED" },
        ],
      },
    };

    const cardImg = selectBlogMediaImage(mixedMedia, { role: "card", fallbackAlt: "Post Title" });
    assert.ok(cardImg);
    assert.equal(cardImg.src, "/blog/wp-content/uploads/2026/06/hero-768x512.jpg");
    assert.equal(cardImg.alt, "Post Title");

    const heroImg = selectBlogMediaImage(mixedMedia, { role: "hero", fallbackAlt: "Post Title" });
    assert.ok(heroImg);
    assert.equal(heroImg.src, "/blog/wp-content/uploads/2026/06/hero-scaled.jpg");
  });

  // 11. Public visibility filter, pagination validation & slug sanitization
  test("11. Visibility filter rejects drafts, future scheduled posts, non-post types & bad pagination", () => {
    const now = new Date("2026-12-03T10:00:00Z");
    const where = buildPublicBlogPostWhere(now);
    assert.equal(where.postType, "post");
    assert.equal(where.status, BlogPostStatus.PUBLISHED);

    assert.equal(
      isPublicBlogPostRecord({ postType: "post", status: BlogPostStatus.PUBLISHED, publishedAt: new Date("2026-12-02T00:00:00Z"), slug: "valid-post" }, now),
      true
    );
    assert.equal(
      isPublicBlogPostRecord({ postType: "post", status: BlogPostStatus.DRAFT, publishedAt: new Date("2026-12-02T00:00:00Z"), slug: "draft-post" }, now),
      false
    );
    assert.equal(
      isPublicBlogPostRecord({ postType: "post", status: BlogPostStatus.PUBLISHED, publishedAt: new Date("2026-12-10T00:00:00Z"), slug: "future-post" }, now),
      false
    );
    assert.equal(
      isPublicBlogPostRecord({ postType: "page", status: BlogPostStatus.PUBLISHED, publishedAt: new Date("2026-12-02T00:00:00Z"), slug: "sample-page" }, now),
      false
    );

    assert.equal(parseBlogPageNumber("2"), 2);
    assert.equal(parseBlogPageNumber("0"), null);
    assert.equal(parseBlogPageNumber("-1"), null);
    assert.equal(parseBlogPageNumber("1.5"), null);
    assert.equal(parseBlogPageNumber("abc"), null);
    assert.equal(parseBlogPageNumber("999999"), null);
    assert.equal(isValidBlogSlug("btech-cse-guide"), true);
    assert.equal(isValidBlogSlug("../evil"), false);
  });

  // 12. SEO Metadata, Robots & safe JSON-LD script serialization
  test("12. Metadata blocks legacy blog subdomain OG URLs, keeps tag archives noindex, and escapes JSON-LD safely", () => {
    const postMeta = buildBlogPostMetadata({
      slug: "test-article",
      title: "Test Article",
      contentHtml: "<p>Body content here</p>",
      ogImageUrl: "https://blog.geetauniversity.edu.in/wp-content/plugins/elementor/placeholder.png",
      featuredMedia: {
        publicPath: "/blog/wp-content/uploads/2026/06/valid-cover.webp",
        copyStatus: BlogMediaCopyStatus.COPIED,
      },
    });
    assert.equal(postMeta.alternates?.canonical, "https://geetauniversity.edu.in/blog/test-article");
    assert.deepEqual(postMeta.openGraph?.images, [
      { url: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/06/valid-cover.webp" },
    ]);

    const emptyCatMeta = buildBlogCategoryMetadata({
      name: "Nursing",
      slug: "nursing",
      hasPublishedPosts: false,
    });
    assert.deepEqual(emptyCatMeta.robots, { index: false, follow: true });

    const tagMeta = buildBlogTagMetadata({ name: "MBA", slug: "mba", page: 2 });
    assert.deepEqual(tagMeta.robots, { index: false, follow: true });

    const graph = buildBlogPostJsonLdGraph({
      title: "Break </script><script>alert(1)</script>",
      description: "Desc",
      canonicalUrl: "https://geetauniversity.edu.in/blog/test-article",
      publishedAt: new Date("2026-12-01T00:00:00Z"),
      modifiedAt: new Date("2026-12-02T00:00:00Z"),
      authorName: "GU",
      breadcrumbs: [{ name: "Home", href: "/" }, { name: "Blog", href: "/blog" }],
      faqs: [],
    });
    const serialized = serializeSafeJsonLd(graph);
    assert.equal(serialized.includes("</script>"), false);
    assert.ok(serialized.includes("\\u003c/script\\u003e"));
  });

  // 13. Structural checks: all 7 blog routes + compatibility media route exist cleanly with no nested <main>
  test("13. All 7 blog routes + compatibility upload route exist cleanly without nested <main>", () => {
    const requiredRouteFiles = [
      "src/app/blog/page.tsx",
      "src/app/blog/page/[number]/page.tsx",
      "src/app/blog/[slug]/page.tsx",
      "src/app/blog/category/[slug]/page.tsx",
      "src/app/blog/category/[slug]/page/[number]/page.tsx",
      "src/app/blog/tag/[slug]/page.tsx",
      "src/app/blog/tag/[slug]/page/[number]/page.tsx",
      "src/app/blog/wp-content/uploads/[...path]/route.ts",
    ];
    for (const rel of requiredRouteFiles) {
      const full = path.resolve(process.cwd(), rel);
      assert.ok(fs.existsSync(full), `Missing expected route file: ${rel}`);
      const content = fs.readFileSync(full, "utf8");
      assert.equal(/<main\b/i.test(content), false, `Nested <main> prohibited in ${rel}`);
    }
  });

  // 14. Single-pass WordPress HTML entity decoding
  test("14. Single-pass WordPress HTML entity decoding normalizes titles, taxonomy names, and SEO metadata", () => {
    assert.equal(
      decodeBlogHtmlEntities("Hospitality &amp; Hotel Management &#8211; India&#8217;s Best"),
      "Hospitality & Hotel Management \u2013 India\u2019s Best"
    );
    assert.equal(decodeBlogHtmlEntities("Literal &amp;lt;script&amp;gt;"), "Literal &lt;script&gt;");
    assert.equal(decodeOptionalBlogText("  Nutrition &amp; Dietetics  "), "Nutrition & Dietetics");
    assert.equal(decodeOptionalBlogText("   "), null);
    assert.equal(stripHtmlToPlainText("<p>Courses &amp; Fees &#038; Scope</p>"), "Courses & Fees & Scope");

    const meta = buildBlogPostMetadata({
      slug: "what-does-llm-degree-stand-for",
      title: decodeBlogHtmlEntities("What Does LLM Degree Stand For - Course, Duration &amp; Careers"),
      seoTitle: decodeOptionalBlogText("What Does LLM Degree Stand For - Course, Duration &amp; Careers"),
      contentHtml: "<p>Overview</p>",
    });
    assert.equal(meta.title, "What Does LLM Degree Stand For - Course, Duration & Careers");
    assert.equal(meta.openGraph?.title, "What Does LLM Degree Stand For - Course, Duration & Careers");
  });

  // 15. Next.js image config serves optimized images inline (not attachment) without enabling SVG
  test("15. Next.js images config uses inline contentDispositionType and keeps dangerouslyAllowSVG disabled", () => {
    const nextConfigText = fs.readFileSync(path.resolve(process.cwd(), "next.config.ts"), "utf8");
    assert.ok(nextConfigText.includes('contentDispositionType: "inline"'));
    assert.equal(/dangerouslyAllowSVG\s*:\s*true/.test(nextConfigText), false);
  });

  console.log(`\n[+] All ${passed}/15 standalone blog rendering, sanitizer & YouTube embed regression tests passed!`);
}

runTests();
