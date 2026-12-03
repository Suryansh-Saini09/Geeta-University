import assert from "node:assert/strict";
import {
  OFFICIAL_SITE_ORIGIN,
  getSafeSiteOrigin,
  normalizeLegacyTempMediaUrl,
  resolveSafeCanonicalUrl,
} from "../src/lib/seo/urlSafety";
import { resolveCanonicalUrl, isSafeRouteSegment } from "../src/lib/search/urlResolver";
import { buildSearchIndex } from "../src/lib/search/buildSearchIndex";
import { admissionEnquirySchema } from "../src/validations/admissionEnquiry";
import { processEnquirySubmission } from "../src/server/services/enquirySubmission";
import { submitContactEnquiry } from "../src/components/contact-us/ContactFormSection";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";

async function runTests() {
  console.log("=== Phase 1 Pre-Cutover Hardening Verification ===\n");

  // 1. Phase A — Legacy temp media URL normalizer
  assert.equal(
    normalizeLegacyTempMediaUrl(
      "https://mediumspringgreen-buffalo-633359.hostingersite.com/uploads/cms/media/library/scholarship-gu.webp"
    ),
    "/uploads/cms/media/library/scholarship-gu.webp",
    "Temporary Hostinger /uploads/ URL must normalize to relative path"
  );
  assert.equal(
    normalizeLegacyTempMediaUrl("https://images.unsplash.com/photo-123.jpg"),
    "https://images.unsplash.com/photo-123.jpg",
    "Unrelated external image URLs must remain untouched"
  );
  assert.equal(
    normalizeLegacyTempMediaUrl("https://spbsb.vercel.app/images/student.webp"),
    "https://spbsb.vercel.app/images/student.webp",
    "Unrelated external SPBSB URLs must remain untouched"
  );
  assert.equal(
    normalizeLegacyTempMediaUrl(
      "https://mediumspringgreen-buffalo-633359.hostingersite.com/about-us"
    ),
    "https://mediumspringgreen-buffalo-633359.hostingersite.com/about-us",
    "Non-/uploads/ paths on temp host must not be rewritten by media normalizer"
  );
  assert.equal(
    normalizeLegacyTempMediaUrl("/uploads/cms/media/library/scholarship-gu.webp"),
    "/uploads/cms/media/library/scholarship-gu.webp"
  );
  console.log("[PASS] Phase A: Scholarship media URL normalization");

  // 2. Phase B — Canonical URL validation helper & safe origin
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL =
    "https://mediumspringgreen-buffalo-633359.hostingersite.com";
  assert.equal(
    getSafeSiteOrigin(),
    OFFICIAL_SITE_ORIGIN,
    "getSafeSiteOrigin must ignore temporary Hostinger domain overrides"
  );
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  assert.equal(getSafeSiteOrigin(), OFFICIAL_SITE_ORIGIN);
  if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;

  assert.equal(
    resolveSafeCanonicalUrl("/about-us", "/fallback"),
    "https://geetauniversity.edu.in/about-us"
  );
  assert.equal(
    resolveSafeCanonicalUrl("/about-us/", "/fallback"),
    "https://geetauniversity.edu.in/about-us"
  );
  assert.equal(
    resolveSafeCanonicalUrl("https://geetauniversity.edu.in/about-us", "/fallback"),
    "https://geetauniversity.edu.in/about-us"
  );
  assert.equal(
    resolveSafeCanonicalUrl("https://geetauniversity.edu.in/", "/fallback"),
    "https://geetauniversity.edu.in"
  );
  assert.equal(
    resolveSafeCanonicalUrl(
      "https://mediumspringgreen-buffalo-633359.hostingersite.com/about-us",
      "/about-us"
    ),
    "https://geetauniversity.edu.in/about-us",
    "Temporary Hostinger domain must be rejected and replaced with fallback"
  );
  assert.equal(
    resolveSafeCanonicalUrl("https://example.com/about-us", "/about-us"),
    "https://geetauniversity.edu.in/about-us",
    "Unrelated third-party domain must be rejected"
  );
  assert.equal(
    resolveSafeCanonicalUrl(
      "https://geetauniversity.edu.in.evil.com/about-us",
      "/about-us"
    ),
    "https://geetauniversity.edu.in/about-us",
    "Substring attack domain must be rejected"
  );
  assert.equal(
    resolveSafeCanonicalUrl("http://geetauniversity.edu.in/about-us", "/about-us"),
    "https://geetauniversity.edu.in/about-us",
    "Insecure HTTP canonical must be rejected"
  );
  assert.equal(
    resolveSafeCanonicalUrl("not a valid :// url", "/about-us"),
    "https://geetauniversity.edu.in/about-us",
    "Malformed URL must be rejected"
  );
  assert.equal(
    resolveSafeCanonicalUrl("//evil.com/about-us", "/about-us"),
    "https://geetauniversity.edu.in/about-us",
    "Protocol-relative URL must be rejected"
  );
  assert.equal(
    resolveSafeCanonicalUrl("//geetauniversity.edu.in/about-us", "/about-us"),
    "https://geetauniversity.edu.in/about-us",
    "Protocol-relative URL even to official host must be rejected"
  );
  assert.equal(
    resolveSafeCanonicalUrl("/\\evil.com/about-us", "/about-us"),
    "https://geetauniversity.edu.in/about-us",
    "Backslash relative bypass must be rejected"
  );
  console.log("[PASS] Phase B: Canonical URL validation & origin hardening");

  // 3. Phase D — Robots & Sitemap checks (with temp env override check)
  process.env.NEXT_PUBLIC_SITE_URL =
    "https://mediumspringgreen-buffalo-633359.hostingersite.com";
  const robotsOutput = robots();
  assert.equal(robotsOutput.sitemap, "https://geetauniversity.edu.in/sitemap.xml");
  assert.equal(robotsOutput.host, "geetauniversity.edu.in");

  const sitemapOutput = await sitemap();
  const sitemapUrls = sitemapOutput.map((entry) => entry.url);
  assert.ok(
    !sitemapUrls.some((u) => u.includes("hostingersite.com")),
    "Sitemap must never contain temporary Hostinger domain"
  );
  assert.ok(
    !sitemapUrls.includes("https://geetauniversity.edu.in/admissions"),
    "Sitemap must not include 404 /admissions route"
  );
  for (const requiredPath of [
    "",
    "/about-us",
    "/programs",
    "/departments",
    "/news",
    "/events",
    "/notices",
    "/gallery",
    "/scholarship",
    "/privacy-policy",
    "/terms-and-conditions",
    "/disclaimer",
  ]) {
    assert.ok(
      sitemapUrls.includes(`https://geetauniversity.edu.in${requiredPath}`),
      `Sitemap must include ${requiredPath || "/"}`
    );
  }
  assert.equal(
    new Set(sitemapUrls).size,
    sitemapUrls.length,
    "Sitemap URLs must be deduplicated"
  );
  if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
  console.log("[PASS] Phase D: Robots and Sitemap verification");

  // 4. Phase E — Contact Us validation, client helper (mocked fetch), and backend flow (mocked DB)
  const validContact = admissionEnquirySchema.safeParse({
    type: "CONTACT_US",
    name: "Aarav Sharma",
    mobile: "9876543210",
    email: "aarav@example.com",
    course: "Computer Science Engineering (B.Tech)",
    message: "Please share fee details.",
  });
  assert.ok(validContact.success, "CONTACT_US payload should validate without state/city");

  const invalidAdmission = admissionEnquirySchema.safeParse({
    type: "ADMISSION_ENQUIRY",
    name: "Aarav Sharma",
    mobile: "9876543210",
  });
  assert.ok(
    !invalidAdmission.success,
    "ADMISSION_ENQUIRY must still require state, city, and course"
  );

  let createdRecord: Record<string, unknown> | null = null;
  let crmRelayCalled = false;
  const backendRes = await processEnquirySubmission(
    validContact.data,
    { sourcePath: "/contact-us", ipAddress: "127.0.0.1", userAgent: "unit-test" },
    {
      createSubmission: async (data) => {
        createdRecord = data;
        return { id: "test-contact-id-1" };
      },
      genericFetchFn: async () => {
        crmRelayCalled = true;
        return new Response("{}", { status: 200 });
      },
    }
  );
  assert.equal(backendRes.leadId, "test-contact-id-1");
  assert.equal(crmRelayCalled, false, "CONTACT_US should not hit admissions CRM relay");
  assert.equal((createdRecord as any)?.type, "CONTACT_US");
  assert.equal((createdRecord as any)?.message, "Please share fee details.");

  let fetchCalled = false;
  const badClientRes = await submitContactEnquiry(
    { fullName: "A", email: "", phone: "123", program: "", message: "" },
    async () => {
      fetchCalled = true;
      return new Response("{}", { status: 201 });
    }
  );
  assert.equal(badClientRes.success, false);
  assert.equal(fetchCalled, false, "Client validation must block invalid request before fetch");

  const okClientRes = await submitContactEnquiry(
    {
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "98765-43210",
      program: "Management (BBA/MBA)",
      message: "Need hostel fee info",
    },
    async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.type, "CONTACT_US");
      assert.equal(body.mobile, "9876543210");
      return new Response(
        JSON.stringify({ success: true, leadId: "lead-123", message: "Saved!" }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    },
    "https://geetauniversity.edu.in/contact-us"
  );
  assert.equal(okClientRes.success, true);
  assert.equal(okClientRes.leadId, "lead-123");

  const failClientRes = await submitContactEnquiry(
    {
      fullName: "Aarav Sharma",
      email: "",
      phone: "9876543210",
      program: "",
      message: "Hello",
    },
    async () =>
      new Response(JSON.stringify({ success: false, message: "Server busy" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      })
  );
  assert.equal(failClientRes.success, false);
  assert.equal(failClientRes.message, "Server busy");
  console.log("[PASS] Phase E: Contact-Us form validation & submission flow");

  // 5. Phase F — Search URL generator regression tests
  assert.equal(
    isSafeRouteSegment("geetauniversity.edu.inschool-of-humanities-and-social-science"),
    false
  );
  assert.equal(isSafeRouteSegment("btech-cse"), true);

  const malformedCases = [
    "/programs/school-of-humanities-and-social-science/geetauniversity.edu.inschool-of-humanities-and-social-science",
    "https://geetauniversity.edu.inschool-of-humanities-and-social-science",
    "/programs/school-of-humanities-and-social-science/https://geetauniversity.edu.in/ba-psychology",
    "/programs/school-of-humanities-and-social-science/example.com",
    "/geetauniversity.edu.in",
    "https://mediumspringgreen-buffalo-633359.hostingersite.com/about-us",
  ];
  for (const badHref of malformedCases) {
    const res = resolveCanonicalUrl(badHref);
    assert.equal(res.valid, false, `Expected invalid for malformed href: ${badHref}`);
  }

  const validCourseRes = resolveCanonicalUrl(
    "https://geetauniversity.edu.in/programs/school-of-computer-science-and-engineering/btech-cse"
  );
  assert.equal(validCourseRes.valid, true);
  assert.equal(
    validCourseRes.canonicalUrl,
    "/programs/school-of-computer-science-and-engineering/btech-cse"
  );

  const indexDocs = buildSearchIndex();
  assert.ok(indexDocs.length > 50);
  assert.ok(
    !indexDocs.some((d) => d.href.includes("geetauniversity.edu.in")),
    "buildSearchIndex must not contain embedded geetauniversity.edu.in in any href"
  );
  console.log("[PASS] Phase F: Search URL generator regression tests");

  console.log("\nALL PHASE 1 VERIFICATION CHECKS PASSED.");
}

runTests().catch((err) => {
  console.error("Test failure:", err);
  process.exit(1);
});
