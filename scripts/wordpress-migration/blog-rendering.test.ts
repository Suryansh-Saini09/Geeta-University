import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BlogMediaCopyStatus, BlogPostStatus } from "@prisma/client";
import { sanitizeRichText } from "../../src/lib/security/htmlSanitizer";
import {
  normalizeTrustedBlogImageUrl,
  sanitizeBlogHtml,
} from "../../src/lib/security/blogHtmlSanitizer";
import {
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
  extractValidBlogFaqs,
  isValidBlogSlug,
  parseBlogPageNumber,
  stripHtmlToPlainText,
} from "../../src/lib/blog/blogContent";
import { selectBlogMediaImage, type BlogMediaLike } from "../../src/lib/blog/blogMedia";
import {
  buildBlogCategoryMetadata,
  buildBlogPostMetadata,
  buildBlogTagMetadata,
} from "../../src/lib/blog/blogMetadata";
import {
  buildBlogPostJsonLdGraph,
  serializeSafeJsonLd,
} from "../../src/lib/blog/blogStructuredData";
import {
  buildPublicBlogPostWhere,
  isPublicBlogPostRecord,
} from "../../src/server/services/blog";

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

  // 2. Blog sanitizer strips dangerous tags, scripts, event handlers, inline styles, SVG, and ALL iframes
  test("2. Blog sanitizer strips scripts, handlers, styles, SVG, and ALL iframes including post #682 embed", () => {
    const dirty = `
      <p style="color:red" onclick="alert(1)">Article lead</p>
      <script>alert('xss')</script>
      <svg onload="alert(2)"><circle r="10"/></svg>
      <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>
      <iframe src="https://evil.example/frame"></iframe>
      <form action="/steal"><input name="x" /></form>
      <object data="x.swf"></object>
    `;
    const { sanitizedHtml } = sanitizeBlogHtml(dirty);
    assert.ok(sanitizedHtml.includes("<p>Article lead</p>"));
    assert.equal(/<script|onclick|onload|style=|<svg|<iframe|<form|<input|<object/i.test(sanitizedHtml), false);
  });

  // 3. Trusted image URL normalization & untrusted host/scheme rejection
  test("3. Blog image URL normalizer accepts legacy GU hosts -> relative path and rejects untrusted URLs", () => {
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

  // 4. Safe links enforcement, GU internal path normalization & malformed HTML recovery
  test("4. Links normalize trusted GU hosts to relative paths, force noopener noreferrer on external targets, and reject javascript: URLs", () => {
    const { sanitizedHtml } = sanitizeBlogHtml(
      '<p><a href="https://geetauniversity.edu.in/spbsb">SPBSB</a> <a href="https://www.geetauniversity.edu.in/programs/sp-bansal-school-of-business?ref=blog#fees">MBA</a> <a href="https://blog.geetauniversity.edu.in/sample-post/">Sub</a> <a href="https://admissions.geetauniversity.edu.in/apply">Apply</a> <a href="https://external.example/guide" target="_blank">Guide</a> <a href="javascript:alert(1)">Bad</a> <b>Unclosed bold'
    );
    assert.ok(sanitizedHtml.includes('href="/spbsb"'));
    assert.ok(sanitizedHtml.includes('href="/programs/sp-bansal-school-of-business?ref=blog#fees"'));
    assert.ok(sanitizedHtml.includes('href="/blog/sample-post/"'));
    assert.ok(sanitizedHtml.includes('href="https://admissions.geetauniversity.edu.in/apply" rel="noopener noreferrer"'));
    assert.ok(sanitizedHtml.includes('href="https://external.example/guide" target="_blank" rel="noopener noreferrer"'));
    assert.equal(sanitizedHtml.includes("javascript:"), false);
    assert.ok(sanitizedHtml.includes("<b>Unclosed bold</b>"));
  });

  // 5. Shortcode stripping vs literal bracket preservation + ToC heading ID deduplication & edge cases
  test("5. Strips [ez-toc] while preserving [VERIFY] prose and builds deduplicated ToC IDs across nested/empty/Unicode headings", () => {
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

  // 6. FAQ runtime validation & answer sanitization
  test("6. FAQ validator filters malformed entries, preserves real entries, and sanitizes answer HTML", () => {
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
    assert.ok(valid[0].answerHtml.includes('href="/"'));
    assert.ok(valid[0].answerText.includes("Minimum 50% marks."));
    assert.deepEqual(extractValidBlogFaqs({ "@type": "Article" }), []);
  });

  // 7. Featured media variant selector skips MISSING_SOURCE & originalImage
  test("7. BlogMedia selector blocks MISSING_SOURCE rows/derivatives and avoids originalImage", () => {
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

  // 8. Public visibility filter, pagination validation & slug sanitization
  test("8. Visibility filter rejects drafts, future scheduled posts, non-post types & bad pagination", () => {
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

  // 9. SEO Metadata, Robots & safe JSON-LD script serialization
  test("9. Metadata blocks legacy blog subdomain OG URLs, keeps tag archives noindex, and escapes JSON-LD safely", () => {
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

  // 10. Structural checks: all 7 blog routes + compatibility media route exist cleanly with no nested <main>
  test("10. All 7 blog routes + compatibility upload route exist cleanly without nested <main>", () => {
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

  // 11. Single-pass WordPress HTML entity decoding prevents double-escaped &amp;amp; in plain text and metadata
  test("11. Single-pass WordPress HTML entity decoding normalizes titles, taxonomy names, and SEO metadata", () => {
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

  console.log(`\n[+] All ${passed}/11 Phase 6F.3 blog rendering, sanitizer & SEO tests passed!`);
}

runTests();
