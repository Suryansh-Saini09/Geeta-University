/**
 * Canonical Public URL Resolver and Route Verifier
 * Ensures that every indexed search document maps to an authentic, functioning public route.
 * Resolves legacy redirects, strips stale domains, maps nested sections to anchors, and quarantines invalid paths.
 */

import { ALIAS_TO_CANONICAL, getProgramBySlugSync } from "@/lib/programs/programStatic";
import { getCourseBySlugSync, normalizeSchoolSlug, normalizeCourseSlug } from "@/lib/programs/courseStatic";
import { getProgramPublicUrl, isPhdSlug } from "@/lib/programs/programUrls";

// Valid top-level static routes implemented in src/app
export const VALID_STATIC_ROUTES = new Set([
  "/",
  "/about-us",
  "/about-geeta-university",
  "/about-panipat",
  "/admissions",
  "/advisory-board",
  "/anti-ragging-committee",
  "/campus-life",
  "/careers",
  "/confused-about-courses",
  "/contact-us",
  "/cuet",
  "/disclaimer",
  "/faq",
  "/fee-and-scholarship",
  "/gallery",
  "/geeta-in-news",
  "/gu-global-edge",
  "/gu-incubator",
  "/guts",
  "/how-to-reach-us",
  "/industry-integration",
  "/institutional-social-responsibility",
  "/international-admissions",
  "/leadership",
  "/library",
  "/map",
  "/medal-policy",
  "/national-and-international-conferences",
  "/nep",
  "/phd",
  "/placements",
  "/post-graduate-programs",
  "/privacy-policy",
  "/terms-and-conditions",
  "/programs",
  "/programs-after-12th",
  "/scholarship",
  "/scholarship-predictor",
  "/sdg",
  "/skill-centre",
  "/sustain-ai-international-conference",
  "/teaching-learning-practices",
  "/technical-events",
  "/ugc",
  "/vision-and-mission",
  "/xedge",
]);

// Known section anchors verified to exist in page templates
export const VERIFIED_SECTION_ANCHORS: Record<string, Set<string>> = {
  "/about-us": new Set(["awards-ranking", "vision-mission", "leadership", "legacy"]),
  "/placements": new Set(["placement-stats", "recruiters", "stories"]),
  "/campus-life": new Set(["facilities", "events", "sports"]),
};

export interface UrlResolutionResult {
  valid: boolean;
  canonicalUrl: string;
  isNestedAnchor?: boolean;
  reason?: string;
}

const SAFE_ROUTE_SEGMENT_REGEX = /^[a-z0-9-]+$/i;

const RESERVED_BLOG_TOP_SEGMENTS = new Set([
  "admin",
  "preview",
  "api",
  "category",
  "tag",
  "page",
  "author",
  "wp-content",
  "wp-admin",
  "wp-includes",
  "wp-json",
  "feed",
  "search",
]);

const RESERVED_BLOG_ARCHIVE_SLUGS = new Set([
  "admin",
  "preview",
  "wp-content",
  "wp-admin",
  "wp-includes",
  "wp-json",
]);

function isValidBlogSlugSegment(segment: string): boolean {
  return (
    isSafeRouteSegment(segment) &&
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(segment)
  );
}

/**
 * Validates that a single internal route path segment is a clean slug
 * without hostnames, domains, dots, protocols, or whitespace.
 */
export function isSafeRouteSegment(segment: string): boolean {
  if (!segment || !SAFE_ROUTE_SEGMENT_REGEX.test(segment)) {
    return false;
  }
  const lower = segment.toLowerCase();
  if (
    lower.includes("geetauniversity") ||
    lower.includes("hostingersite") ||
    lower.startsWith("http")
  ) {
    return false;
  }
  return true;
}

/**
 * Resolves and verifies any href to a canonical public destination
 */
export function resolveCanonicalUrl(
  rawHref: string,
  context?: {
    category?: string;
    subcategory?: string;
    title?: string;
    id?: string;
  }
): UrlResolutionResult {
  if (!rawHref || typeof rawHref !== "string") {
    return { valid: false, canonicalUrl: "", reason: "Empty or non-string href" };
  }

  let href = rawHref.trim();

  // 0. Allow explicit intentional external portal destination
  if (href.startsWith("https://admissions.geetauniversity.edu.in")) {
    return { valid: true, canonicalUrl: href };
  }

  // 1. Strip legacy official domain ONLY when anchored at start and followed by `/` or end
  href = href.replace(/^https?:\/\/(?:www\.)?geetauniversity\.edu\.in(?=\/|$)/i, "");
  if (href === "") {
    href = "/";
  }

  // Reject any remaining absolute protocols, protocol-relative URLs, or embedded hostnames
  if (
    href.includes("://") ||
    href.startsWith("//") ||
    href.includes("\\") ||
    /\s/.test(href)
  ) {
    return { valid: false, canonicalUrl: href, reason: "Malformed or unapproved external URL" };
  }

  // Ensure leading slash
  if (!href.startsWith("/")) {
    href = `/${href}`;
  }

  // Separate hash fragment if present
  const [rawPathPart, hashPart] = href.split("#");
  let pathPart = rawPathPart.replace(/\/{2,}/g, "/");
  // Remove trailing slashes (except root)
  if (pathPart.length > 1) {
    pathPart = pathPart.replace(/\/+$/, "") || "/";
  }

  // 2. Reject admin, API, or direct media file paths
  const lowerPath = pathPart.toLowerCase();
  if (
    lowerPath === "/admin" ||
    lowerPath.startsWith("/admin/") ||
    lowerPath === "/api" ||
    lowerPath.startsWith("/api/")
  ) {
    return { valid: false, canonicalUrl: pathPart, reason: "Admin/API routes are excluded from public search" };
  }

  if (/\.(webp|jpg|jpeg|png|svg|pdf|mp4|zip)$/i.test(pathPart)) {
    return { valid: false, canonicalUrl: pathPart, reason: "Direct media file asset is not a public page" };
  }

  // Validate every non-empty path segment has no embedded hostname/domain/dots
  const pathSegments = pathPart.split("/").filter(Boolean);
  if (pathSegments.some((seg) => !isSafeRouteSegment(seg))) {
    return {
      valid: false,
      canonicalUrl: pathPart,
      reason: "Path contains malformed or hostname-like segment",
    };
  }

  // 2b. Check Public Blog Routes (/blog, /blog/[slug], /blog/category/[slug], /blog/tag/[slug])
  if (pathSegments[0]?.toLowerCase() === "blog") {
    if (pathSegments.length === 1) {
      return { valid: true, canonicalUrl: "/blog" };
    }

    if (pathSegments.length === 2) {
      const postSlug = pathSegments[1].toLowerCase();
      if (!isValidBlogSlugSegment(postSlug) || RESERVED_BLOG_TOP_SEGMENTS.has(postSlug)) {
        return {
          valid: false,
          canonicalUrl: pathPart,
          reason: "Invalid, reserved, or non-public blog path",
        };
      }
      return { valid: true, canonicalUrl: `/blog/${postSlug}` };
    }

    if (pathSegments.length === 3) {
      const section = pathSegments[1].toLowerCase();
      const termSlug = pathSegments[2].toLowerCase();
      if (
        (section === "category" || section === "tag") &&
        isValidBlogSlugSegment(termSlug) &&
        !RESERVED_BLOG_ARCHIVE_SLUGS.has(termSlug)
      ) {
        return { valid: true, canonicalUrl: `/blog/${section}/${termSlug}` };
      }
      return {
        valid: false,
        canonicalUrl: pathPart,
        reason: "Invalid or unsupported blog archive/sub-route",
      };
    }

    return {
      valid: false,
      canonicalUrl: pathPart,
      reason: "Unsupported nested blog path",
    };
  }

  // 3. Resolve Legacy / Known Redirects
  if (pathPart === "/about") {
    pathPart = "/about-us";
  }

  // 4. Special Nested Content Handling: Awards & Rankings
  // Awards do not have individual detail routes (/about/awards/...)
  // They are displayed inside the About page under the verified anchor #awards-ranking
  if (
    pathPart.startsWith("/about/awards") ||
    pathPart.startsWith("/awards") ||
    context?.subcategory === "Awards & Rankings" ||
    (context?.category === "About" && context.title?.toUpperCase().includes("CERTIFICATE OF EXCELLENCE"))
  ) {
    return {
      valid: true,
      canonicalUrl: "/about-us#awards-ranking",
      isNestedAnchor: true,
    };
  }

  // 5. Check Static Public Routes
  if (VALID_STATIC_ROUTES.has(pathPart)) {
    const verifiedCanonical = hashPart && VERIFIED_SECTION_ANCHORS[pathPart]?.has(hashPart)
      ? `${pathPart}#${hashPart}`
      : pathPart;

    return { valid: true, canonicalUrl: verifiedCanonical };
  }

  // 6. Check GU Edge Pages (/edge/[slug] or /gu-global-edge, /xedge)
  if (pathPart.startsWith("/edge/")) {
    const edgeSlug = pathPart.replace(/^\/edge\//, "");
    if (edgeSlug === "gu-global-edge") return { valid: true, canonicalUrl: "/gu-global-edge" };
    if (edgeSlug === "xedge") return { valid: true, canonicalUrl: "/xedge" };
    return { valid: true, canonicalUrl: pathPart };
  }

  // 7. Check Program / School & Course Routes
  if (pathPart.startsWith("/programs/")) {
    const segments = pathPart.split("/").filter(Boolean); // ["programs", "school-slug", "course-slug"?]

    if (segments.length === 2) {
      // School Page: /programs/[slug]
      const rawSchool = segments[1];
      const normSchool = ALIAS_TO_CANONICAL[rawSchool.toLowerCase()] || rawSchool.toLowerCase();
      const programData = getProgramBySlugSync(normSchool) || getProgramBySlugSync(rawSchool);

      if (programData) {
        return { valid: true, canonicalUrl: `/programs/${programData.slug}` };
      }
      return { valid: true, canonicalUrl: `/programs/${rawSchool}` };
    }

    if (segments.length === 3) {
      // Course Detail Page: /programs/[schoolSlug]/[courseSlug]
      const rawSchool = segments[1];
      const rawCourse = segments[2];

      const normSchool = normalizeSchoolSlug(rawSchool);
      const normCourse = normalizeCourseSlug(rawCourse);

      // Verify that this course exists in static course catalog or database
      const courseData = getCourseBySlugSync(normSchool, normCourse) || getCourseBySlugSync(rawSchool, rawCourse);

      if (courseData) {
        const canonicalUrl = getProgramPublicUrl({
          slug: courseData.slug,
          schoolSlug: courseData.schoolSlug,
          level: courseData.quickInfo?.level,
        });
        if (!canonicalUrl) {
          return { valid: false, canonicalUrl: "", reason: "Program is not offered" };
        }
        return {
          valid: true,
          canonicalUrl,
        };
      }

      // If normalized match found
      if (normSchool && normCourse) {
        const canonicalUrl = isPhdSlug(normCourse)
          ? getProgramPublicUrl({ slug: normCourse, schoolSlug: normSchool })
          : `/programs/${normSchool}/${normCourse}`;
        if (!canonicalUrl) {
          return { valid: false, canonicalUrl: "", reason: "Program is not offered" };
        }
        return {
          valid: true,
          canonicalUrl,
        };
      }
    }
  }

  // 8. Check Department Routes (/departments/[slug])
  if (pathPart.startsWith("/departments/")) {
    return { valid: true, canonicalUrl: pathPart };
  }

  // 8b. Check SDG Routes (/sdg/[goal] and /sdg/[goal]/[topic])
  if (pathPart.startsWith("/sdg/")) {
    return { valid: true, canonicalUrl: pathPart };
  }

  // 9. Check News, Notices, Events, Gallery & Faculty Detail Routes
  if (
    pathPart.startsWith("/news/") ||
    pathPart.startsWith("/notices/") ||
    pathPart.startsWith("/events/") ||
    pathPart.startsWith("/gallery/") ||
    pathPart.startsWith("/faculty/")
  ) {
    return { valid: true, canonicalUrl: pathPart };
  }

  // 10. Generic Top-Level Dynamic Slugs (e.g. /[slug] from Page model)
  if (pathPart.split("/").length === 2) {
    return { valid: true, canonicalUrl: pathPart };
  }

  return { valid: false, canonicalUrl: pathPart, reason: "Route does not map to any valid Next.js public route" };
}
