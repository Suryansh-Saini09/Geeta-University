if (typeof window !== "undefined") {
  throw new Error("This module can only be executed on the server.");
}

import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/server/db/client";

const INDEX_TTL_MS = 60 * 1000;

const MEDIA_EXT_SUFFIX_RE =
  /\.(webp|png|jpe?g|gif|svg|avif|ico|pdf|docx?|xlsx?|csv|pptx?|zip|mp4|webm|mov|m4v)(\?[^"'\s<>\\()]*)?$/i;

const EMBEDDED_MEDIA_URL_RE =
  /(?:https?:\/\/(?:www\.)?(?:geetauniversity\.edu\.in|mediumspringgreen-buffalo-633359\.hostingersite\.com))?(\/[^\s"'`<>\\()]+\.(?:webp|png|jpe?g|gif|svg|avif|ico|pdf|docx?|xlsx?|csv|pptx?|zip|mp4|webm|mov|m4v)(?:\?[^\s"'`<>\\()]*)?)/gi;

const KNOWN_ORIGIN_PREFIXES = [
  "https://geetauniversity.edu.in",
  "http://geetauniversity.edu.in",
  "https://www.geetauniversity.edu.in",
  "http://www.geetauniversity.edu.in",
  "https://mediumspringgreen-buffalo-633359.hostingersite.com",
  "http://mediumspringgreen-buffalo-633359.hostingersite.com",
  "http://localhost:3000",
  "http://localhost:3005",
];

export interface MediaUsageEntry {
  usageCount: number;
  sources: string[];
}

export interface MediaUsageIndex {
  byExactUrl: Map<string, string[]>;
  byLowerUrl: Map<string, string[]>;
  builtAt: number;
}

let cachedIndex: MediaUsageIndex | null = null;
let inflightIndexBuild: Promise<MediaUsageIndex> | null = null;

/**
 * Normalizes any URL or relative path into a clean decoded root-relative path
 * (e.g. `/programs/commerce/scbm faculty/Poonam.jpeg`) for accurate matching.
 */
export function normalizeMediaUrl(raw: string): string {
  let trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return "";
  }

  const lower = trimmed.toLowerCase();
  for (const origin of KNOWN_ORIGIN_PREFIXES) {
    if (lower.startsWith(origin + "/")) {
      trimmed = trimmed.slice(origin.length);
      break;
    }
  }

  // External URLs on unrelated third-party domains shouldn't be normalized to /
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.split("?")[0].split("#")[0];
  }

  const noQuery = trimmed.split("?")[0].split("#")[0];
  let decoded = noQuery;
  try {
    decoded = decodeURIComponent(noQuery);
  } catch {
    decoded = noQuery;
  }

  return decoded.startsWith("/") ? decoded : `/${decoded}`;
}

export function invalidateMediaUsageCache(): void {
  cachedIndex = null;
}

function loadStaticUsageMap(): Record<string, string[]> {
  try {
    const filePath = path.join(process.cwd(), "src", "server", "media", "staticUsageManifest.json");
    if (!fs.existsSync(filePath)) return {};
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as Record<string, string[]>;
  } catch {
    return {};
  }
}

function extractUrlsFromText(text: string): string[] {
  const results: string[] = [];
  const trimmed = text.trim();
  if (!trimmed) return results;

  // Direct string value (e.g. JSON field holding a media path or relative filename)
  if (!trimmed.includes("<") && !trimmed.includes("\n") && MEDIA_EXT_SUFFIX_RE.test(trimmed)) {
    if (
      trimmed.startsWith("/") ||
      /^https?:\/\//i.test(trimmed) ||
      /^(?:uploads|programs|images|home|edge|sdg|blog|about|admissions|campus-life|careers|contact-us|courses|faculty|faq|fee-and-scholarship|industry-integration|international-admissions|library|placements)\//i.test(
        trimmed
      )
    ) {
      results.push(trimmed);
      return results;
    }
  }

  // Embedded paths inside rich text / HTML content
  EMBEDDED_MEDIA_URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EMBEDDED_MEDIA_URL_RE.exec(trimmed)) !== null) {
    if (match[1]) {
      results.push(match[1]);
    }
  }
  return results;
}

function walkJsonValue(value: unknown, sourceLabel: string, addRef: (rawUrl: string, source: string) => void): void {
  if (!value) return;
  if (typeof value === "string") {
    for (const url of extractUrlsFromText(value)) {
      addRef(url, sourceLabel);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      walkJsonValue(item, sourceLabel, addRef);
    }
    return;
  }
  if (typeof value === "object") {
    for (const val of Object.values(value as Record<string, unknown>)) {
      walkJsonValue(val, sourceLabel, addRef);
    }
  }
}

async function computeMediaUsageIndex(): Promise<MediaUsageIndex> {
  const rawSourcesByUrl = new Map<string, Set<string>>();

  const addRef = (rawUrl: string | null | undefined, sourceLabel: string) => {
    if (!rawUrl || typeof rawUrl !== "string") return;
    const normalized = normalizeMediaUrl(rawUrl);
    if (!normalized || normalized.startsWith("http://") || normalized.startsWith("https://")) return;

    let set = rawSourcesByUrl.get(normalized);
    if (!set) {
      set = new Set<string>();
      rawSourcesByUrl.set(normalized, set);
    }
    set.add(sourceLabel);
  };

  // 1. Static src/ usage manifest
  const staticMap = loadStaticUsageMap();
  for (const [url, files] of Object.entries(staticMap)) {
    for (const file of files) {
      addRef(url, `code:${file}`);
    }
  }

  // 2. Database-wide parallel scan (all content tables, JSON blobs, FKs, & Blog)
  const [
    mediaAssetFks,
    pages,
    pageSections,
    departments,
    programs,
    seos,
    siteSettings,
    recruiters,
    awards,
    testimonials,
    leadership,
    partners,
    stars,
    recognitions,
    govDocs,
    notices,
    news,
    events,
    admissionCycles,
    placementRecords,
    navItems,
    heroBanners,
    blogPosts,
    blogAuthors,
    blogSettings,
  ] = await Promise.all([
    prisma.mediaAsset.findMany({
      select: {
        url: true,
        _count: {
          select: {
            galleryImages: true,
            departmentsAsHero: true,
            programsAsHero: true,
            facultyPortraits: true,
            heroBanners: true,
            downloads: true,
            blogMediaAssets: true,
          },
        },
      },
    }),
    prisma.page.findMany({ select: { slug: true, sections: true } }),
    prisma.pageSection.findMany({ select: { sectionKey: true, body: true, translations: true } }),
    prisma.department.findMany({
      select: { slug: true, body: true, translations: true, heroImage: { select: { url: true } } },
    }),
    prisma.program.findMany({
      select: { slug: true, overview: true, feeData: true, translations: true, heroImage: { select: { url: true } } },
    }),
    prisma.seoMetadata.findMany({ select: { id: true, ogImage: true, translations: true } }),
    prisma.siteSetting.findMany({ select: { key: true, value: true, translations: true } }),
    prisma.recruiter.findMany({ select: { name: true, logo: true } }),
    prisma.awardRanking.findMany({ select: { title: true, image: true } }),
    prisma.testimonial.findMany({ select: { name: true, image: true } }),
    prisma.leadershipMember.findMany({ select: { name: true, image: true } }),
    prisma.industryPartner.findMany({ select: { name: true, image: true } }),
    prisma.starPerformance.findMany({ select: { name: true, image: true } }),
    prisma.recognition.findMany({ select: { name: true, image: true } }),
    prisma.governanceDocument.findMany({ select: { title: true, documentUrl: true, tableData: true, translations: true } }),
    prisma.notice.findMany({ select: { slug: true, body: true } }),
    prisma.newsArticle.findMany({ select: { slug: true, body: true } }),
    prisma.event.findMany({ select: { slug: true, body: true } }),
    prisma.admissionCycle.findMany({ select: { title: true, content: true } }),
    prisma.placementRecord.findMany({ select: { title: true, content: true } }),
    prisma.navigationItem.findMany({ select: { label: true, icon: true, href: true, metadata: true, translations: true } }),
    prisma.heroBanner.findMany({ select: { placement: true, ctaHref: true } }),
    prisma.blogPost.findMany({
      select: {
        slug: true,
        contentHtml: true,
        ogImageUrl: true,
        twitterImageUrl: true,
        featuredMedia: { select: { publicPath: true, originalRelativePath: true } },
      },
    }),
    prisma.blogAuthor.findMany({ select: { slug: true, avatarUrl: true } }),
    prisma.blogSettings.findMany({ select: { id: true, ogImageUrl: true } }),
  ]);

  // FK relations on MediaAsset
  for (const m of mediaAssetFks) {
    if (m._count.galleryImages > 0) addRef(m.url, `GalleryImage (${m._count.galleryImages})`);
    if (m._count.departmentsAsHero > 0) addRef(m.url, `DepartmentHeroFK (${m._count.departmentsAsHero})`);
    if (m._count.programsAsHero > 0) addRef(m.url, `ProgramHeroFK (${m._count.programsAsHero})`);
    if (m._count.facultyPortraits > 0) addRef(m.url, `FacultyPortrait (${m._count.facultyPortraits})`);
    if (m._count.heroBanners > 0) addRef(m.url, `HeroBanner (${m._count.heroBanners})`);
    if (m._count.downloads > 0) addRef(m.url, `Download (${m._count.downloads})`);
    if (m._count.blogMediaAssets > 0) addRef(m.url, `BlogMediaFK (${m._count.blogMediaAssets})`);
  }

  for (const row of pages) {
    walkJsonValue(row.sections, `Page:${row.slug}`, addRef);
  }
  for (const row of pageSections) {
    walkJsonValue(row.body, `PageSection:${row.sectionKey}`, addRef);
    walkJsonValue(row.translations, `PageSection:${row.sectionKey}`, addRef);
  }
  for (const row of departments) {
    if (row.heroImage?.url) addRef(row.heroImage.url, `Department:${row.slug}`);
    walkJsonValue(row.body, `Department:${row.slug}`, addRef);
    walkJsonValue(row.translations, `Department:${row.slug}`, addRef);
  }
  for (const row of programs) {
    if (row.heroImage?.url) addRef(row.heroImage.url, `Program:${row.slug}`);
    walkJsonValue(row.overview, `Program:${row.slug}`, addRef);
    walkJsonValue(row.feeData, `Program:${row.slug}`, addRef);
    walkJsonValue(row.translations, `Program:${row.slug}`, addRef);
  }
  for (const row of seos) {
    if (row.ogImage) addRef(row.ogImage, `SeoMetadata:${row.id}`);
    walkJsonValue(row.translations, `SeoMetadata:${row.id}`, addRef);
  }
  for (const row of siteSettings) {
    walkJsonValue(row.value, `SiteSetting:${row.key}`, addRef);
    walkJsonValue(row.translations, `SiteSetting:${row.key}`, addRef);
  }
  for (const row of recruiters) addRef(row.logo, `Recruiter:${row.name}`);
  for (const row of awards) addRef(row.image, `AwardRanking:${row.title}`);
  for (const row of testimonials) addRef(row.image, `Testimonial:${row.name}`);
  for (const row of leadership) addRef(row.image, `LeadershipMember:${row.name}`);
  for (const row of partners) addRef(row.image, `IndustryPartner:${row.name}`);
  for (const row of stars) addRef(row.image, `StarPerformance:${row.name}`);
  for (const row of recognitions) addRef(row.image, `Recognition:${row.name}`);
  for (const row of govDocs) {
    if (row.documentUrl) addRef(row.documentUrl, `GovernanceDocument:${row.title}`);
    walkJsonValue(row.tableData, `GovernanceDocument:${row.title}`, addRef);
    walkJsonValue(row.translations, `GovernanceDocument:${row.title}`, addRef);
  }
  for (const row of notices) walkJsonValue(row.body, `Notice:${row.slug}`, addRef);
  for (const row of news) walkJsonValue(row.body, `NewsArticle:${row.slug}`, addRef);
  for (const row of events) walkJsonValue(row.body, `Event:${row.slug}`, addRef);
  for (const row of admissionCycles) walkJsonValue(row.content, `AdmissionCycle:${row.title}`, addRef);
  for (const row of placementRecords) walkJsonValue(row.content, `PlacementRecord:${row.title}`, addRef);
  for (const row of navItems) {
    if (row.icon && MEDIA_EXT_SUFFIX_RE.test(row.icon)) addRef(row.icon, `NavigationItem:${row.label}`);
    if (row.href && MEDIA_EXT_SUFFIX_RE.test(row.href)) addRef(row.href, `NavigationItem:${row.label}`);
    walkJsonValue(row.metadata, `NavigationItem:${row.label}`, addRef);
    walkJsonValue(row.translations, `NavigationItem:${row.label}`, addRef);
  }
  for (const row of heroBanners) {
    if (row.ctaHref && MEDIA_EXT_SUFFIX_RE.test(row.ctaHref)) {
      addRef(row.ctaHref, `HeroBanner:${row.placement}`);
    }
  }
  for (const row of blogPosts) {
    if (row.ogImageUrl) addRef(row.ogImageUrl, `BlogPost:${row.slug}`);
    if (row.twitterImageUrl) addRef(row.twitterImageUrl, `BlogPost:${row.slug}`);
    if (row.featuredMedia?.publicPath) addRef(row.featuredMedia.publicPath, `BlogPost:${row.slug}`);
    if (row.featuredMedia?.originalRelativePath) {
      addRef(row.featuredMedia.originalRelativePath, `BlogPost:${row.slug}`);
    }
    if (row.contentHtml) {
      for (const u of extractUrlsFromText(row.contentHtml)) {
        addRef(u, `BlogPost:${row.slug}`);
      }
    }
  }
  for (const row of blogAuthors) {
    if (row.avatarUrl) addRef(row.avatarUrl, `BlogAuthor:${row.slug}`);
  }
  for (const row of blogSettings) {
    if (row.ogImageUrl) addRef(row.ogImageUrl, `BlogSettings:${row.id}`);
  }

  const byExactUrl = new Map<string, string[]>();
  const byLowerUrl = new Map<string, string[]>();

  for (const [url, sourcesSet] of rawSourcesByUrl.entries()) {
    const sources = Array.from(sourcesSet);
    byExactUrl.set(url, sources);

    const lowerUrl = url.toLowerCase();
    const existingLower = byLowerUrl.get(lowerUrl);
    if (existingLower) {
      const merged = new Set([...existingLower, ...sources]);
      byLowerUrl.set(lowerUrl, Array.from(merged));
    } else {
      byLowerUrl.set(lowerUrl, sources);
    }
  }

  return {
    byExactUrl,
    byLowerUrl,
    builtAt: Date.now(),
  };
}

/**
 * Returns the cached URL -> Usage Sources index across ALL DB tables, JSON columns,
 * Foreign Keys, Blog content, and static codebase references.
 */
export async function getMediaUsageIndex(): Promise<MediaUsageIndex> {
  if (cachedIndex && Date.now() - cachedIndex.builtAt < INDEX_TTL_MS) {
    return cachedIndex;
  }
  if (!inflightIndexBuild) {
    inflightIndexBuild = computeMediaUsageIndex()
      .then((res) => {
        cachedIndex = res;
        return res;
      })
      .finally(() => {
        inflightIndexBuild = null;
      });
  }
  return inflightIndexBuild;
}

/**
 * Looks up usage count & human-readable source labels for a single asset URL.
 */
export function lookupMediaUsage(index: MediaUsageIndex, rawUrl: string): MediaUsageEntry {
  const normalized = normalizeMediaUrl(rawUrl);
  if (!normalized) return { usageCount: 0, sources: [] };
  const exact = index.byExactUrl.get(normalized);
  if (exact && exact.length > 0) {
    return { usageCount: exact.length, sources: exact };
  }
  const lower = index.byLowerUrl.get(normalized.toLowerCase());
  if (lower && lower.length > 0) {
    return { usageCount: lower.length, sources: lower };
  }
  return { usageCount: 0, sources: [] };
}
