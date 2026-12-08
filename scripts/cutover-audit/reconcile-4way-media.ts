#!/usr/bin/env npx tsx
/**
 * Pillar 3 & Pillar 4 Metrics: Read-Only 4-Way Media & Storage Reconciliation
 * Reconciles:
 *   Layer A: Codebase public/ + publicMediaManifest.json
 *   Layer B: Local storage/media (+ optional --hostinger-tsv=<path> dump)
 *   Layer C: MariaDB MediaAsset + every content model/JSON column
 *   Layer D: Codebase static references in src/
 *
 * Outputs into audit-reports/full-cutover-audit/:
 *   - 04-media-4way-reconciliation.csv
 *   - reconcile-summary.json
 */

import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const STAGING_ORIGIN = "https://mediumspringgreen-buffalo-633359.hostingersite.com";
const OLD_ORIGIN = "https://geetauniversity.edu.in";
const OUT_DIR = path.join(process.cwd(), "audit-reports", "full-cutover-audit");

const MEDIA_EXT_RE =
  /\.(webp|png|jpe?g|gif|svg|avif|ico|pdf|xlsx?|csv|docx?|pptx?|zip|mp4|webm|mov)(\?.*)?$/i;

function csvCell(val: unknown): string {
  const s = val == null ? "" : String(val);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function writeCsv(filePath: string, headers: string[], rows: Array<Record<string, unknown>>) {
  const lines = [headers.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(headers.map((h) => csvCell(r[h])).join(","));
  }
  fs.writeFileSync(filePath, lines.join("\n"), "utf-8");
}

function getKind(urlOrName: string): "IMAGE" | "PDF_DOC" | "VIDEO" | "OTHER" {
  const clean = urlOrName.split("?")[0].toLowerCase();
  if (/\.(webp|png|jpe?g|gif|svg|avif|ico)$/.test(clean)) return "IMAGE";
  if (/\.(pdf|xlsx?|csv|docx?|pptx?|zip)$/.test(clean)) return "PDF_DOC";
  if (/\.(mp4|webm|mov)$/.test(clean)) return "VIDEO";
  return "OTHER";
}

function normalizeAssetUrl(raw: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  let trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return null;

  // Strip site origin if it's our old/new site
  for (const origin of [OLD_ORIGIN, STAGING_ORIGIN, "http://localhost:3000", "http://localhost:3005"]) {
    if (trimmed.toLowerCase().startsWith(origin.toLowerCase() + "/")) {
      trimmed = trimmed.slice(origin.length);
      break;
    }
  }

  // Strip Next.js image proxy
  if (trimmed.startsWith("/_next/image?")) {
    try {
      const u = new URL("https://dummy.local" + trimmed);
      const inner = u.searchParams.get("url");
      if (inner) return normalizeAssetUrl(inner);
    } catch {}
  }

  // Strip trailing query hash on local static paths
  if (trimmed.startsWith("/")) {
    const clean = trimmed.split("#")[0].split("?")[0];
    if (MEDIA_EXT_RE.test(clean) || clean.startsWith("/api/media/")) {
      return clean;
    }
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const clean = trimmed.split("#")[0];
    if (MEDIA_EXT_RE.test(clean) || clean.includes("/wp-content/uploads/") || clean.includes("/uploads/")) {
      return clean;
    }
  }

  return null;
}

function extractUrlsFromUnknown(val: unknown, out: Set<string>) {
  if (!val) return;
  if (typeof val === "string") {
    // Direct URL or embedded HTML/JSON strings
    const direct = normalizeAssetUrl(val);
    if (direct) out.add(direct);

    // Match path/URL patterns inside rich HTML or strings
    const regex =
      /(?:https?:\/\/[^\s"'<>()]+|\/(?:uploads|about|campus-life|careers|contact-us|courses|edge|faculty|faq|fee-and-scholarship|gallery|home|images|industry-integration|international-admissions|library|notices|pdfs|documents|placements|programs|recruiters|scholarship-predictor|sdg|teaching-learning-practices|ugc|blog\/wp-content\/uploads|api\/media)\/[^\s"'<>()\\]+?\.(?:webp|png|jpe?g|gif|svg|avif|ico|pdf|xlsx?|csv|docx?|pptx?|zip|mp4|webm))/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(val)) !== null) {
      const n = normalizeAssetUrl(m[0]);
      if (n) out.add(n);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) extractUrlsFromUnknown(item, out);
    return;
  }
  if (typeof val === "object") {
    for (const v of Object.values(val as Record<string, unknown>)) {
      extractUrlsFromUnknown(v, out);
    }
  }
}

async function runPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        await fn(items[idx]);
      }
    })
  );
}

async function probeStaging(url: string): Promise<number> {
  const full = url.startsWith("http") ? url : `${STAGING_ORIGIN}${url}`;
  try {
    let res = await fetch(full, { method: "HEAD", signal: AbortSignal.timeout(10000) });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(full, {
        method: "GET",
        headers: { range: "bytes=0-256" },
        signal: AbortSignal.timeout(10000),
      });
    }
    return res.status;
  } catch {
    return 0;
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log("=== Pillar 3: 4-Way Media & Storage Reconciliation ===\n");

  // Optional Hostinger TSV arg
  const tsvArg = process.argv.find((a) => a.startsWith("--hostinger-tsv="));
  const hostingerMap = new Map<string, { sizeBytes: number }>();
  if (tsvArg) {
    const tsvPath = tsvArg.split("=")[1];
    if (fs.existsSync(tsvPath)) {
      const lines = fs.readFileSync(tsvPath, "utf-8").split(/\r?\n/).slice(1);
      for (const line of lines) {
        if (!line.trim()) continue;
        const [key, sizeStr] = line.split("\t");
        if (key) hostingerMap.set(key.trim().toLowerCase(), { sizeBytes: Number(sizeStr) || 0 });
      }
    }
  }

  // Layer A1: public/ filesystem scan
  const publicMap = new Map<string, { url: string; sizeBytes: number; dir: string; ext: string }>();
  const publicRoot = path.join(process.cwd(), "public");
  if (fs.existsSync(publicRoot)) {
    const walk = (d: string) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const fp = path.join(d, ent.name);
        if (ent.isDirectory()) walk(fp);
        else if (ent.isFile() && MEDIA_EXT_RE.test(ent.name)) {
          const rel = "/" + path.relative(publicRoot, fp).replace(/\\/g, "/");
          const stat = fs.statSync(fp);
          const dir = path.posix.dirname(rel).replace(/^\//, "") || "(root)";
          publicMap.set(rel.toLowerCase(), {
            url: rel,
            sizeBytes: stat.size,
            dir,
            ext: path.extname(ent.name).replace(/^\./, "").toLowerCase(),
          });
        }
      }
    };
    walk(publicRoot);
  }
  console.log(`Layer A (public/ disk): ${publicMap.size} media/doc files`);

  // Layer A2: publicMediaManifest.json
  const manifestSet = new Set<string>();
  const manifestPath = path.join(process.cwd(), "src", "server", "media", "publicMediaManifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const items = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      if (Array.isArray(items)) {
        for (const it of items) {
          if (it?.url) manifestSet.add(String(it.url).trim().toLowerCase());
        }
      }
    } catch {}
  }
  console.log(`Layer A2 (publicMediaManifest.json): ${manifestSet.size} entries`);

  // Layer B: storage/media local persistent dir scan
  const storageMap = new Map<string, { key: string; url: string; sizeBytes: number }>();
  const storageRoot = path.join(process.cwd(), "storage", "media");
  if (fs.existsSync(storageRoot)) {
    const walk = (d: string) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const fp = path.join(d, ent.name);
        if (ent.isDirectory()) walk(fp);
        else if (ent.isFile()) {
          const relKey = path.relative(storageRoot, fp).replace(/\\/g, "/");
          const url = relKey.startsWith("uploads/") ? `/${relKey}` : `/api/media/${relKey}`;
          const stat = fs.statSync(fp);
          storageMap.set(url.toLowerCase(), {
            key: relKey,
            url,
            sizeBytes: stat.size,
          });
        }
      }
    };
    walk(storageRoot);
  }
  console.log(`Layer B (local storage/media): ${storageMap.size} files`);

  // Layer C1: MediaAsset DB table + relational _count (what unifiedMediaCatalog checks)
  const mediaAssets = await prisma.mediaAsset.findMany({
    include: {
      _count: {
        select: {
          galleryImages: true,
          departmentsAsHero: true,
          programsAsHero: true,
          facultyPortraits: true,
          heroBanners: true,
          downloads: true,
        },
      },
    },
  });
  const mediaAssetMap = new Map<
    string,
    { id: string; url: string; storageKey: string; sizeBytes: number; cmsRelCount: number }
  >();
  for (const ma of mediaAssets) {
    const keyUrl = (ma.url || "").trim().toLowerCase();
    const cmsRelCount = Object.values(ma._count).reduce((a, b) => a + b, 0);
    mediaAssetMap.set(keyUrl, {
      id: ma.id,
      url: ma.url,
      storageKey: ma.storageKey,
      sizeBytes: ma.sizeBytes,
      cmsRelCount,
    });
  }
  console.log(`Layer C1 (MediaAsset table): ${mediaAssetMap.size} rows`);

  // Layer C2: BlogMedia DB table
  const blogMediaRows = await prisma.blogMedia.findMany({
    select: {
      id: true,
      storageKey: true,
      publicPath: true,
      originalRelativePath: true,
      originalUrl: true,
      copyStatus: true,
      mediaAssetId: true,
    },
  });
  const blogMediaByNormUrl = new Set<string>();
  for (const bm of blogMediaRows) {
    if (bm.publicPath) blogMediaByNormUrl.add(bm.publicPath.trim().toLowerCase());
    if (bm.storageKey) {
      const k = bm.storageKey.trim().toLowerCase();
      blogMediaByNormUrl.add(k.startsWith("uploads/") ? `/${k}` : `/api/media/${k}`);
    }
  }
  console.log(`Layer C2 (BlogMedia table): ${blogMediaRows.length} rows`);

  // Layer C3: Scan EVERY content table + JSON column in MariaDB
  const dbRefMap = new Map<string, Set<string>>(); // lowerUrl -> Set<"Model:identifier">
  const recordDbRef = (rawUrl: string, sourceLabel: string) => {
    const lower = rawUrl.toLowerCase();
    if (!dbRefMap.has(lower)) dbRefMap.set(lower, new Set());
    dbRefMap.get(lower)!.add(sourceLabel);
  };

  const scanTable = async <T>(
    tableName: string,
    rows: T[],
    extractor: (row: T) => { id: string; fields: unknown[] }
  ) => {
    for (const r of rows) {
      const { id, fields } = extractor(r);
      const urls = new Set<string>();
      for (const f of fields) extractUrlsFromUnknown(f, urls);
      for (const u of urls) recordDbRef(u, `${tableName}:${id}`);
    }
  };

  const [
    pages,
    pageSections,
    departments,
    programs,
    faculty,
    notices,
    news,
    events,
    admissions,
    placements,
    navItems,
    siteSettings,
    recruiters,
    awards,
    testimonials,
    leaders,
    partners,
    stars,
    recognitions,
    govDocs,
    seoRows,
    blogPosts,
    blogAuthors,
    downloads,
    heroBanners,
    galleryImages,
  ] = await Promise.all([
    prisma.page.findMany({ select: { slug: true, sections: true } }),
    prisma.pageSection.findMany({ select: { pageSlug: true, sectionKey: true, body: true } }),
    prisma.department.findMany({
      select: { slug: true, summary: true, body: true, heroImage: { select: { url: true } } },
    }),
    prisma.program.findMany({
      select: {
        slug: true,
        overview: true,
        eligibility: true,
        feeData: true,
        heroImage: { select: { url: true } },
      },
    }),
    prisma.facultyMember.findMany({
      select: { slug: true, bio: true, portrait: { select: { url: true } } },
    }),
    prisma.notice.findMany({ select: { slug: true, summary: true, body: true } }),
    prisma.newsArticle.findMany({ select: { slug: true, excerpt: true, body: true } }),
    prisma.event.findMany({ select: { slug: true, excerpt: true, body: true } }),
    prisma.admissionCycle.findMany({ select: { year: true, content: true } }),
    prisma.placementRecord.findMany({ select: { id: true, content: true } }),
    prisma.navigationItem.findMany({ select: { id: true, href: true } }),
    prisma.siteSetting.findMany({ select: { key: true, value: true } }),
    prisma.recruiter.findMany({ select: { name: true, logo: true } }),
    prisma.awardRanking.findMany({ select: { title: true, image: true } }),
    prisma.testimonial.findMany({ select: { name: true, image: true } }),
    prisma.leadershipMember.findMany({ select: { name: true, image: true } }),
    prisma.industryPartner.findMany({ select: { name: true, image: true } }),
    prisma.starPerformance.findMany({ select: { name: true, image: true } }),
    prisma.recognition.findMany({ select: { name: true, image: true } }),
    prisma.governanceDocument.findMany({ select: { title: true, documentUrl: true, tableData: true } }),
    prisma.seoMetadata.findMany({ select: { id: true, ogImage: true } }),
    prisma.blogPost.findMany({
      select: {
        slug: true,
        contentHtml: true,
        ogImageUrl: true,
        twitterImageUrl: true,
        featuredMedia: { select: { publicPath: true, storageKey: true } },
      },
    }),
    prisma.blogAuthor.findMany({ select: { slug: true, avatarUrl: true } }),
    prisma.download.findMany({
      select: { id: true, slug: true, media: { select: { url: true } } },
    }),
    prisma.heroBanner.findMany({
      select: { id: true, placement: true, media: { select: { url: true } } },
    }),
    prisma.galleryImage.findMany({
      select: { id: true, albumId: true, media: { select: { url: true } } },
    }),
  ]);

  await scanTable("Page", pages, (r) => ({ id: r.slug, fields: [r.sections] }));
  await scanTable("PageSection", pageSections, (r) => ({
    id: `${r.pageSlug}.${r.sectionKey}`,
    fields: [r.body],
  }));
  await scanTable("Department", departments, (r) => ({
    id: r.slug,
    fields: [r.summary, r.body, r.heroImage?.url],
  }));
  await scanTable("Program", programs, (r) => ({
    id: r.slug,
    fields: [r.overview, r.eligibility, r.feeData, r.heroImage?.url],
  }));
  await scanTable("FacultyMember", faculty, (r) => ({
    id: r.slug,
    fields: [r.bio, r.portrait?.url],
  }));
  await scanTable("Notice", notices, (r) => ({ id: r.slug, fields: [r.summary, r.body] }));
  await scanTable("NewsArticle", news, (r) => ({ id: r.slug, fields: [r.excerpt, r.body] }));
  await scanTable("Event", events, (r) => ({ id: r.slug, fields: [r.excerpt, r.body] }));
  await scanTable("AdmissionCycle", admissions, (r) => ({ id: r.year, fields: [r.content] }));
  await scanTable("PlacementRecord", placements, (r) => ({ id: r.id, fields: [r.content] }));
  await scanTable("NavigationItem", navItems, (r) => ({ id: r.id, fields: [r.href] }));
  await scanTable("SiteSetting", siteSettings, (r) => ({ id: r.key, fields: [r.value] }));
  await scanTable("Recruiter", recruiters, (r) => ({ id: r.name, fields: [r.logo] }));
  await scanTable("AwardRanking", awards, (r) => ({ id: r.title, fields: [r.image] }));
  await scanTable("Testimonial", testimonials, (r) => ({ id: r.name, fields: [r.image] }));
  await scanTable("LeadershipMember", leaders, (r) => ({ id: r.name, fields: [r.image] }));
  await scanTable("IndustryPartner", partners, (r) => ({ id: r.name, fields: [r.image] }));
  await scanTable("StarPerformance", stars, (r) => ({ id: r.name, fields: [r.image] }));
  await scanTable("Recognition", recognitions, (r) => ({ id: r.name, fields: [r.image] }));
  await scanTable("GovernanceDocument", govDocs, (r) => ({
    id: r.title,
    fields: [r.documentUrl, r.tableData],
  }));
  await scanTable("SeoMetadata", seoRows, (r) => ({ id: r.id, fields: [r.ogImage] }));
  await scanTable("BlogPost", blogPosts, (r) => ({
    id: r.slug,
    fields: [
      r.contentHtml,
      r.ogImageUrl,
      r.twitterImageUrl,
      r.featuredMedia?.publicPath,
      r.featuredMedia?.storageKey
        ? `/blog/wp-content/uploads/${r.featuredMedia.storageKey.replace(/^blog-uploads\//, "")}`
        : null,
    ],
  }));
  await scanTable("BlogAuthor", blogAuthors, (r) => ({ id: r.slug, fields: [r.avatarUrl] }));
  await scanTable("Download", downloads, (r) => ({
    id: r.slug,
    fields: [r.media?.url],
  }));
  await scanTable("HeroBanner", heroBanners, (r) => ({
    id: r.placement,
    fields: [r.media?.url],
  }));
  await scanTable("GalleryImage", galleryImages, (r) => ({
    id: r.id,
    fields: [r.media?.url],
  }));

  console.log(`Layer C3 (All DB Tables/JSON): ${dbRefMap.size} unique referenced URLs`);

  // Layer D: Codebase src/ static references
  const srcRefMap = new Map<string, Set<string>>();
  const srcRoot = path.join(process.cwd(), "src");
  const walkSrc = (d: string) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, ent.name);
      if (ent.isDirectory()) walkSrc(fp);
      else if (/\.(ts|tsx|css|mjs|js)$/.test(ent.name)) {
        const text = fs.readFileSync(fp, "utf-8");
        const urls = new Set<string>();
        extractUrlsFromUnknown(text, urls);
        const relFile = path.relative(process.cwd(), fp).replace(/\\/g, "/");
        for (const u of urls) {
          const lower = u.toLowerCase();
          if (!srcRefMap.has(lower)) srcRefMap.set(lower, new Set());
          srcRefMap.get(lower)!.add(relFile);
        }
      }
    }
  };
  walkSrc(srcRoot);
  console.log(`Layer D (src/ code scan): ${srcRefMap.size} unique referenced URLs`);

  // Union of all local & CMS asset paths across all 4 layers
  const allKeys = new Set<string>([
    ...publicMap.keys(),
    ...storageMap.keys(),
    ...mediaAssetMap.keys(),
    ...dbRefMap.keys(),
    ...srcRefMap.keys(),
  ]);

  // Filter staging HTTP checks cleanly: check every asset referenced in DB/src or MediaAsset, plus sample check or all /uploads/cms/!
  const pathsToHttpProbe = Array.from(allKeys).filter(
    (k) =>
      k.startsWith("/uploads/") ||
      k.startsWith("/api/media/") ||
      dbRefMap.has(k) ||
      srcRefMap.has(k) ||
      mediaAssetMap.has(k)
  );
  console.log(`\nProbing live staging HTTP status for ${pathsToHttpProbe.length} referenced/CMS assets...`);
  const httpStatusMap = new Map<string, number>();
  let probed = 0;
  await runPool(pathsToHttpProbe, 6, async (k) => {
    const rawUrl =
      mediaAssetMap.get(k)?.url ||
      publicMap.get(k)?.url ||
      storageMap.get(k)?.url ||
      k;
    const st = await probeStaging(rawUrl);
    httpStatusMap.set(k, st);
    probed++;
    if (probed % 150 === 0) console.log(`   [STAGE MEDIA PROBE] ${probed}/${pathsToHttpProbe.length}`);
  });

  // Build CSV rows & flags
  const rows: Array<Record<string, unknown>> = [];
  let trueUsedCatalogCount = 0;
  let cmsReportedUsedCount = 0;
  let unregisteredPublicCount = 0;
  let unregisteredManifestCount = 0;
  let ghostMediaAssetCount = 0;
  let brokenDbOrCodeRefCount = 0;
  let unusedDiskCount = 0;
  let unusedDiskBytes = 0;
  let over500KbCount = 0;

  for (const key of Array.from(allKeys).sort()) {
    const pub = publicMap.get(key);
    const inManifest = manifestSet.has(key);
    const stor = storageMap.get(key);
    const ma = mediaAssetMap.get(key);
    const inBlogMedia = blogMediaByNormUrl.has(key);
    const dbRefs = Array.from(dbRefMap.get(key) || []);
    const srcRefs = Array.from(srcRefMap.get(key) || []);

    const displayUrl = pub?.url || ma?.url || stor?.url || key;
    const sizeBytes = pub?.sizeBytes ?? stor?.sizeBytes ?? ma?.sizeBytes ?? 0;
    const kind = getKind(displayUrl);
    const cmsRelCount = ma?.cmsRelCount ?? 0;
    const isCatalogItem = inManifest || Boolean(ma);
    const isUsedAnywhere = dbRefs.length > 0 || srcRefs.length > 0 || cmsRelCount > 0;
    const stagingStatus = httpStatusMap.has(key) ? httpStatusMap.get(key)! : "";

    const flags: string[] = [];
    if ((dbRefs.length > 0 || srcRefs.length > 0) && !pub && !stor && stagingStatus !== 200) {
      if (!displayUrl.startsWith("http")) {
        flags.push("BROKEN_LOCAL_REF");
        brokenDbOrCodeRefCount++;
      } else if (displayUrl.startsWith(OLD_ORIGIN)) {
        flags.push("LEGACY_OLD_SITE_URL_IN_DB_OR_CODE");
      }
    }
    if (pub && !inManifest && !ma) {
      flags.push("UNREGISTERED_IN_MANIFEST_AND_MEDIA_ASSET");
      unregisteredManifestCount++;
    }
    if (pub && !ma) {
      unregisteredPublicCount++;
    }
    if (ma && !pub && !stor && stagingStatus !== 200) {
      flags.push("GHOST_MEDIA_ASSET_ROW");
      ghostMediaAssetCount++;
    }
    if ((pub || stor || ma) && !isUsedAnywhere) {
      flags.push("UNUSED_ORPHAN");
      if (pub || stor) {
        unusedDiskCount++;
        unusedDiskBytes += sizeBytes;
      }
    }
    if (kind === "IMAGE" && sizeBytes > 500 * 1024) {
      flags.push("LARGE_IMAGE_OVER_500KB");
      over500KbCount++;
    }
    if (stagingStatus !== "" && stagingStatus >= 400) {
      flags.push(`STAGING_HTTP_${stagingStatus}`);
    }

    if (isCatalogItem && isUsedAnywhere) trueUsedCatalogCount++;
    if (cmsRelCount > 0) cmsReportedUsedCount++;

    rows.push({
      Asset_URL: displayUrl,
      Kind: kind,
      Size_Bytes: sizeBytes,
      Over_500KB: kind === "IMAGE" && sizeBytes > 500 * 1024 ? "YES" : "NO",
      In_Public_Dir: pub ? "YES" : "NO",
      In_Public_Manifest: inManifest ? "YES" : "NO",
      In_Local_Storage_Media: stor ? "YES" : "NO",
      In_MediaAsset_DB: ma ? "YES" : "NO",
      In_BlogMedia_DB: inBlogMedia ? "YES" : "NO",
      CMS_Reported_Rel_Count: cmsRelCount,
      True_DB_Ref_Count: dbRefs.length,
      DB_Sources: dbRefs.slice(0, 8).join(" | "),
      Src_Code_Ref_Count: srcRefs.length,
      Src_Code_Files: srcRefs.slice(0, 5).join(" | "),
      Used_Anywhere: isUsedAnywhere ? "YES" : "NO",
      Staging_HTTP_Status: stagingStatus,
      Issue_Flags: flags.join("; "),
    });
  }

  writeCsv(
    path.join(OUT_DIR, "04-media-4way-reconciliation.csv"),
    [
      "Asset_URL",
      "Kind",
      "Size_Bytes",
      "Over_500KB",
      "In_Public_Dir",
      "In_Public_Manifest",
      "In_Local_Storage_Media",
      "In_MediaAsset_DB",
      "In_BlogMedia_DB",
      "CMS_Reported_Rel_Count",
      "True_DB_Ref_Count",
      "DB_Sources",
      "Src_Code_Ref_Count",
      "Src_Code_Files",
      "Used_Anywhere",
      "Staging_HTTP_Status",
      "Issue_Flags",
    ],
    rows
  );

  // Also write exact discrepancy stats
  const summary = {
    generatedAt: new Date().toISOString(),
    publicFilesCount: publicMap.size,
    publicManifestCount: manifestSet.size,
    localStorageMediaCount: storageMap.size,
    mediaAssetDbCount: mediaAssetMap.size,
    blogMediaDbCount: blogMediaRows.length,
    totalUnionEntries: allKeys.size,
    cmsReportedInUseCount: cmsReportedUsedCount,
    trueUsedInUnifiedCatalogCount: trueUsedCatalogCount,
    unregisteredInPublicVsMediaAsset: unregisteredPublicCount,
    unregisteredInManifestAndMediaAsset: unregisteredManifestCount,
    ghostMediaAssetCount,
    brokenLocalDbOrCodeRefCount: brokenDbOrCodeRefCount,
    unusedDiskCount,
    unusedDiskMB: Number((unusedDiskBytes / (1024 * 1024)).toFixed(2)),
    largeImagesOver500KbCount: over500KbCount,
    dbLegacyHotlinkCount: Array.from(dbRefMap.keys()).filter((k) =>
      k.startsWith(OLD_ORIGIN)
    ).length,
    srcLegacyHotlinkCount: Array.from(srcRefMap.keys()).filter((k) =>
      k.startsWith(OLD_ORIGIN)
    ).length,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "reconcile-summary.json"),
    JSON.stringify(summary, null, 2),
    "utf-8"
  );

  console.log("\n=== Pillar 3 Complete ===");
  console.log(summary);
}

main()
  .catch((err) => {
    console.error("Reconciliation error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
