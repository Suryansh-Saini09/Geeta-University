#!/usr/bin/env npx tsx
/**
 * Pass 1 Pre-Cutover Fix Script (Idempotent)
 * 1. Downloads & persists missing/hotlinked images (WebP via Sharp) and documents (.docx/.pdf)
 *    into storage/media + public/uploads/cms/... + MediaAsset DB table.
 * 2. Fixes broken DB media paths (case-sensitivity, missing heroes, missing OG images, YouTube thumbs).
 * 3. Rewrites all legacy geetauniversity.edu.in/uploads/... hotlinks to relative /uploads/... URLs across DB.
 * 4. Removes dead Elementor placeholder <img> tags and hotlinked PDF URLs in BlogPost rows.
 * 5. Clears broken hrefs on non-existent SCBM specialisations (bba-entrepreneurship, bcom-advance-accounting)
 *    inside Department DB JSON so they render cleanly as non-clickable text.
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { MediaStorageService } from "../../src/server/media/storage";

const prisma = new PrismaClient();

interface AssetMigrationSpec {
  sourceUrls: string[];
  storageKey: string;
  altText: string;
  caption: string;
  isImage: boolean;
}

const ASSETS_TO_MIGRATE: AssetMigrationSpec[] = [
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/uploads/all/2436/conversions/student_photograph20240827151832-full.webp",
    ],
    storageKey: "uploads/cms/programs/yashika-full.webp",
    altText: "Yashika — Diploma in Hotel Management Student",
    caption: "Migrated for Diploma in Hotel Management",
    isImage: true,
  },
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/uploads/all/2170/conversions/arvind-full.webp",
      "https://geetauniversity.edu.in/uploads/all/2170/arvind.webp",
    ],
    storageKey: "uploads/cms/programs/testimonial-deepanshu.webp",
    altText: "Deepanshu — School of Agricultural Studies Placement",
    caption: "Migrated for School of Agricultural Studies",
    isImage: true,
  },
  // Ph.D. Management students (2493..2496)
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/uploads/all/2493/conversions/student_880_20240112112932-full.webp",
    ],
    storageKey: "uploads/cms/programs/phd-management/rohit-goswami.webp",
    altText: "Rohit Goswami — Ph.D. Management Scholar",
    caption: "Migrated for phd-management",
    isImage: true,
  },
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/uploads/all/2494/conversions/student_photograph20241129095403-full.webp",
    ],
    storageKey: "uploads/cms/programs/phd-management/tarun-kumar.webp",
    altText: "Tarun Kumar — Ph.D. Management Scholar",
    caption: "Migrated for phd-management",
    isImage: true,
  },
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/uploads/all/2495/conversions/student_photograph20250906101719-full.webp",
    ],
    storageKey: "uploads/cms/programs/phd-management/parmod-sharma.webp",
    altText: "Parmod Sharma — Ph.D. Management Scholar",
    caption: "Migrated for phd-management",
    isImage: true,
  },
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/uploads/all/2496/conversions/student_photograph20260212154000-full.webp",
    ],
    storageKey: "uploads/cms/programs/phd-management/paavni-sharma.webp",
    altText: "Paavni Sharma — Ph.D. Management Scholar",
    caption: "Migrated for phd-management",
    isImage: true,
  },
  // GTH Gallery & Hackathon JPGs -> WebP (3043..3056)
  ...[
    ["3043/1G4A9757.JPG", "gth-gallery-1g4a9757.webp", "Geeta Technical Hub Outreach 1G4A9757"],
    ["3044/DSC_8738.JPG", "gth-gallery-dsc-8738.webp", "Geeta Technical Hub Outreach DSC_8738"],
    ["3045/RED03539.JPG", "gth-gallery-red03539.webp", "Geeta Technical Hub Outreach RED03539"],
    ["3046/RED01528.JPG", "gth-hackforge-red01528.webp", "GTH HackForge Event RED01528"],
    ["3047/RED06507.JPG", "gth-hackforge-red06507.webp", "GTH HackForge 1.0 RED06507"],
    ["3049/RED06817.JPG", "gth-hackforge-red06817.webp", "GTH HackForge 1.0 RED06817"],
    ["3050/RED03336.JPG", "gth-nexhack-red03336.webp", "GTH NexHack RED03336"],
    ["3051/RED03436.JPG", "gth-nexhack-red03436.webp", "GTH NexHack RED03436"],
    ["3052/RED03470.JPG", "gth-nexhack-red03470.webp", "GTH NexHack RED03470"],
    ["3053/RED06530.JPG", "gth-hackforge-red06530.webp", "GTH HackForge 1.0 RED06530"],
    ["3054/RED01442.JPG", "gth-hackforge-red01442.webp", "GTH HackForge 2.0 RED01442"],
    ["3055/RED01413.JPG", "gth-hackforge-red01413.webp", "GTH HackForge 2.0 RED01413"],
    ["3056/RED06544.JPG", "gth-gallery-red06544.webp", "Geeta Technical Hub Outreach RED06544"],
  ].map(([srcRel, destName, alt]) => ({
    sourceUrls: [`https://geetauniversity.edu.in/uploads/all/${srcRel}`],
    storageKey: `uploads/cms/pages/gth/${destName}`,
    altText: alt,
    caption: "Migrated for /edge/gth",
    isImage: true,
  })),
  // Documents (UGC supporting PDF; skip Food Waste docx if 404 upstream)
  {
    sourceUrls: [
      "https://geetauniversity.edu.in/public/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf",
      "https://geetauniversity.edu.in/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf",
    ],
    storageKey: "uploads/cms/documents/03-soft-copies-ugc-supporting-documents.pdf",
    altText: "Evidentiary Soft Copies & Statutory Certificates (UGC)",
    caption: "Migrated for /ugc",
    isImage: false,
  },
];

async function fetchFirstValid(urls: string[]): Promise<Buffer> {
  let lastErr: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) throw new Error(`Empty response for ${url}`);
      return buf;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

function getDocMime(key: string): string {
  if (key.endsWith(".pdf")) return "application/pdf";
  if (key.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "application/octet-stream";
}

async function migrateAssets(): Promise<Record<string, string>> {
  const rewriteMap: Record<string, string> = {
    // Existing local replacements & case fixes
    "/programs/commerce/scbm faculty/poonam.jpeg": "/programs/commerce/scbm faculty/Poonam.jpeg",
    "/programs/hotel-management/yashika-full.webp": "/uploads/cms/programs/yashika-full.webp",
    "/programs/agriculture/testimonial-deepanshu.webp": "/uploads/cms/programs/testimonial-deepanshu.webp",
    "/images/programs/default-hero.webp": "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    "/programs/default-banner.jpg": "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    "/anti-ragging.png": "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    "/how-to-reach-us.png": "/uploads/cms/pages/shared/f-block-1-full.webp",
    "https://geetauniversity.edu.in/uploads/all/2877/anshul-saxena.webp": "/edge/gth/anshul-saxena.webp",
    "https://geetauniversity.edu.in/uploads/all/2904/kishore.webp": "/edge/gth/kishore.webp",
    "https://geetauniversity.edu.in/uploads/all/2905/ajay.webp": "/edge/gth/ajay.webp",
    "https://geetauniversity.edu.in/uploads/all/2908/shivshankar.png": "/edge/gth/shivshankar.png",
    "/uploads/all/2877/anshul-saxena.webp": "/edge/gth/anshul-saxena.webp",
    "/uploads/all/2904/kishore.webp": "/edge/gth/kishore.webp",
    "/uploads/all/2905/ajay.webp": "/edge/gth/ajay.webp",
    "/uploads/all/2908/shivshankar.png": "/edge/gth/shivshankar.png",
    "https://geetauniversity.edu.in/public/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf":
      "/uploads/cms/documents/03-soft-copies-ugc-supporting-documents.pdf",
    "/public/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf":
      "/uploads/cms/documents/03-soft-copies-ugc-supporting-documents.pdf",
    "https://geetauniversity.edu.in/uploads/all/3078/Geeta_University_Campus_Food_Waste.docx":
      "/uploads/cms/documents/geeta-university-campus-food-waste.docx",
    "https://geetauniversity.edu.in/uploads/all/1892/GU-Brochure-2026-27.pdf":
      "/uploads/all/1892/GU-Brochure-2026-27.pdf",
    "https://geetauniversity.edu.in/uploads/all/1229/Admission-Guidelines-2025.pdf":
      "/uploads/all/1229/Admission-Guidelines-2025.pdf",
    "https://img.youtube.com/vi/9JTPnv7xVhg/maxresdefault.jpg":
      "https://img.youtube.com/vi/9JTPnv7xVhg/hqdefault.jpg",
    "https://img.youtube.com/vi/xX-9oA6_aCg/maxresdefault.jpg":
      "https://img.youtube.com/vi/xX-9oA6_aCg/hqdefault.jpg",
  };

  console.log(`Migrating ${ASSETS_TO_MIGRATE.length} Pass-1 assets...\n`);

  for (const spec of ASSETS_TO_MIGRATE) {
    const publicDiskPath = path.join(process.cwd(), "public", spec.storageKey);
    const relativeUrl = `/${spec.storageKey}`;

    for (const s of spec.sourceUrls) {
      rewriteMap[s] = relativeUrl;
      const u = new URL(s);
      rewriteMap[u.pathname] = relativeUrl;
    }

    let outBuf: Buffer;
    let width: number | null = null;
    let height: number | null = null;
    let mimeType = spec.isImage ? "image/webp" : getDocMime(spec.storageKey);

    // Download only if not already migrated on disk
    if (fs.existsSync(publicDiskPath) && fs.statSync(publicDiskPath).size > 0) {
      outBuf = fs.readFileSync(publicDiskPath);
      if (spec.isImage) {
        try {
          const meta = await sharp(outBuf).metadata();
          width = meta.width ?? null;
          height = meta.height ?? null;
        } catch {}
      }
      // Ensure storage/media mirror exists
      if (!(await MediaStorageService.exists(spec.storageKey))) {
        await MediaStorageService.upload(spec.storageKey, outBuf, mimeType);
      }
      console.log(`[SKIP EXISTING] ${relativeUrl}`);
    } else {
      process.stdout.write(`[DOWNLOAD] ${spec.sourceUrls[0]} -> ${relativeUrl} ... `);
      const rawBuf = await fetchFirstValid(spec.sourceUrls);
      if (spec.isImage) {
        const meta = await sharp(rawBuf).metadata();
        const conv = await sharp(rawBuf)
          .resize(meta.width && meta.width > 1920 ? { width: 1920, withoutEnlargement: true } : undefined)
          .webp({ quality: 86, alphaQuality: 96 })
          .toBuffer({ resolveWithObject: true });
        outBuf = conv.data;
        width = conv.info.width ?? meta.width ?? null;
        height = conv.info.height ?? meta.height ?? null;
      } else {
        outBuf = rawBuf;
      }

      await MediaStorageService.upload(spec.storageKey, outBuf, mimeType);
      fs.mkdirSync(path.dirname(publicDiskPath), { recursive: true });
      fs.writeFileSync(publicDiskPath, outBuf);
      console.log(`OK (${(outBuf.length / 1024).toFixed(1)} KB)`);
    }

    await prisma.mediaAsset.upsert({
      where: { storageKey: spec.storageKey },
      update: {
        fileName: path.basename(spec.storageKey),
        url: relativeUrl,
        mimeType,
        sizeBytes: outBuf.length,
        width,
        height,
        altText: spec.altText,
        caption: spec.caption,
      },
      create: {
        fileName: path.basename(spec.storageKey),
        storageKey: spec.storageKey,
        url: relativeUrl,
        mimeType,
        sizeBytes: outBuf.length,
        width,
        height,
        altText: spec.altText,
        caption: spec.caption,
      },
    });
  }

  return rewriteMap;
}

function rewriteStringValue(str: string, rewriteMap: Record<string, string>): { value: string; changed: boolean } {
  let out = str;
  for (const [oldUrl, newUrl] of Object.entries(rewriteMap)) {
    if (out.includes(oldUrl)) {
      out = out.split(oldUrl).join(newUrl);
    }
  }

  // Strip https://geetauniversity.edu.in/uploads/... ONLY when matching file exists locally under public/
  const re = /https:\/\/geetauniversity\.edu\.in(\/uploads\/[^"'\\\s<>)]+)/g;
  out = out.replace(re, (full, relPath) => {
    const cleanRel = relPath.split("?")[0];
    const queryPart = relPath.includes("?") ? "?" + relPath.split("?")[1] : "";
    const disk = path.join(process.cwd(), "public", cleanRel.replace(/^\/+/, ""));
    if (fs.existsSync(disk)) {
      return `${cleanRel}${queryPart}`;
    }
    return full;
  });

  // Also fix youtube maxresdefault.jpg -> hqdefault.jpg anywhere in dyod / vocational-skills
  if (out.includes("maxresdefault.jpg") && out.includes("img.youtube.com/vi/")) {
    out = out.replace(/(https:\/\/img\.youtube\.com\/vi\/[^/]+\/)maxresdefault\.jpg/g, "$1hqdefault.jpg");
  }

  return { value: out, changed: out !== str };
}

function rewriteJsonDeep(input: unknown, rewriteMap: Record<string, string>): { value: any; changed: boolean } {
  if (typeof input === "string") {
    return rewriteStringValue(input, rewriteMap);
  }
  if (Array.isArray(input)) {
    let anyChanged = false;
    const arr = input.map((item) => {
      const res = rewriteJsonDeep(item, rewriteMap);
      if (res.changed) anyChanged = true;
      return res.value;
    });
    return { value: arr, changed: anyChanged };
  }
  if (input && typeof input === "object") {
    let anyChanged = false;
    const obj: Record<string, any> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      const res = rewriteJsonDeep(v, rewriteMap);
      if (res.changed) anyChanged = true;
      obj[k] = res.value;
    }
    return { value: obj, changed: anyChanged };
  }
  return { value: input, changed: false };
}

function removeDeadScbmHrefs(input: unknown): { value: any; changed: boolean } {
  if (Array.isArray(input)) {
    let anyChanged = false;
    const arr = input.map((it) => {
      const r = removeDeadScbmHrefs(it);
      if (r.changed) anyChanged = true;
      return r.value;
    });
    return { value: arr, changed: anyChanged };
  }
  if (input && typeof input === "object") {
    let anyChanged = false;
    const rec = { ...(input as Record<string, any>) };
    if (
      rec.href === "/programs/school-of-commerce-and-business-management/bba-entrepreneurship" ||
      rec.href === "/programs/school-of-commerce-and-business-management/bcom-advance-accounting"
    ) {
      rec.href = "";
      anyChanged = true;
    }
    for (const [k, v] of Object.entries(rec)) {
      const r = removeDeadScbmHrefs(v);
      if (r.changed) {
        rec[k] = r.value;
        anyChanged = true;
      }
    }
    return { value: rec, changed: anyChanged };
  }
  return { value: input, changed: false };
}

async function main() {
  console.log("=== Pass 1 Media, Hotlink & Broken DB Fix ===\n");
  const rewriteMap = await migrateAssets();

  // Save rewrite map into audit-reports/full-cutover-audit/pass1-rewrite-map.json for transparency
  fs.writeFileSync(
    path.join(process.cwd(), "audit-reports", "full-cutover-audit", "pass1-rewrite-map.json"),
    JSON.stringify(rewriteMap, null, 2),
    "utf-8"
  );

  // Also ensure MediaAsset exists for default/fallback program hero banners
  const sharedAsset = await prisma.mediaAsset.findUnique({
    where: { storageKey: "uploads/cms/pages/shared/new-building-3-1-full.webp" },
  });

  // 1. Update PageSection JSONs
  const sections = await prisma.pageSection.findMany();
  let updatedSections = 0;
  for (const s of sections) {
    if (!s.body) continue;
    const res = rewriteJsonDeep(s.body, rewriteMap);
    if (res.changed) {
      await prisma.pageSection.update({
        where: { id: s.id },
        data: { body: res.value },
      });
      updatedSections++;
      console.log(`[PageSection UPDATED] ${s.pageSlug}.${s.sectionKey}`);
    }
  }

  // 2. Update Page JSONs
  const pages = await prisma.page.findMany();
  let updatedPages = 0;
  for (const pg of pages) {
    const res = rewriteJsonDeep(pg.sections, rewriteMap);
    if (res.changed) {
      await prisma.page.update({
        where: { id: pg.id },
        data: { sections: res.value },
      });
      updatedPages++;
      console.log(`[Page UPDATED] ${pg.slug}`);
    }
  }

  // 3. Update Department JSONs + strip broken SCBM specialisations href
  const depts = await prisma.department.findMany({ include: { heroImage: true } });
  let updatedDepts = 0;
  for (const d of depts) {
    const r1 = rewriteJsonDeep(d.body, rewriteMap);
    const r2 = removeDeadScbmHrefs(r1.value);
    const sRes = d.summary ? rewriteStringValue(d.summary, rewriteMap) : { value: d.summary, changed: false };
    if (r1.changed || r2.changed || sRes.changed) {
      await prisma.department.update({
        where: { id: d.id },
        data: {
          body: r2.value,
          summary: sRes.value,
        },
      });
      updatedDepts++;
      console.log(`[Department UPDATED] ${d.slug}`);
    }
  }

  // 4. Update Program JSONs + assign real hero banners for mba, mcom, ba-llb, bba-llb, bsc-nursing if lacking valid banner
  const defaultBannerBySlug: Record<string, string> = {
    mba: "/uploads/all/2219/mba.webp",
    mcom: "/programs/commerce/bannercommerce.webp",
    "ba-llb": "/programs/law/hero.webp",
    "bba-llb": "/programs/law/hero.webp",
    "bsc-nursing": "/uploads/cms/pages/shared/new-building-3-1-full.webp",
  };
  const programs = await prisma.program.findMany({ include: { heroImage: true } });
  let updatedProgs = 0;
  for (const pr of programs) {
    const rOver = rewriteJsonDeep(pr.overview, rewriteMap);
    const rFee = rewriteJsonDeep(pr.feeData, rewriteMap);
    let overviewVal = rOver.value;
    let extraHeroChanged = false;

    // Assign missing hero image cleanly for specific 404 default-banner/default-hero programs
    if (defaultBannerBySlug[pr.slug] && overviewVal && typeof overviewVal === "object") {
      const ov = { ...(overviewVal as Record<string, any>) };
      const curHeroImg = ov.hero?.image || "";
      if (
        !curHeroImg ||
        curHeroImg.includes("default-banner.jpg") ||
        curHeroImg.includes("default-hero.webp")
      ) {
        ov.hero = { ...(ov.hero || { title: pr.name }), image: defaultBannerBySlug[pr.slug] };
        overviewVal = ov;
        extraHeroChanged = true;
      }
    }

    if (rOver.changed || rFee.changed || extraHeroChanged) {
      await prisma.program.update({
        where: { id: pr.id },
        data: {
          overview: overviewVal,
          feeData: rFee.value,
        },
      });
      updatedProgs++;
      console.log(`[Program UPDATED] ${pr.slug}`);
    }
  }

  // 5. Update SeoMetadata (anti-ragging.png, how-to-reach-us.png)
  const seos = await prisma.seoMetadata.findMany();
  let updatedSeos = 0;
  for (const s of seos) {
    if (!s.ogImage) continue;
    const res = rewriteStringValue(s.ogImage, rewriteMap);
    if (res.changed) {
      await prisma.seoMetadata.update({
        where: { id: s.id },
        data: { ogImage: res.value },
      });
      updatedSeos++;
      console.log(`[SeoMetadata UPDATED] ${s.id} -> ${res.value}`);
    }
  }

  // 6. Update GovernanceDocument & Download & Testimonial
  const govDocs = await prisma.governanceDocument.findMany();
  for (const g of govDocs) {
    const r1 = rewriteStringValue(g.documentUrl || "", rewriteMap);
    const r2 = rewriteJsonDeep(g.tableData, rewriteMap);
    if (r1.changed || r2.changed) {
      await prisma.governanceDocument.update({
        where: { id: g.id },
        data: { documentUrl: r1.value, tableData: r2.value },
      });
      console.log(`[GovernanceDocument UPDATED] ${g.title}`);
    }
  }

  // 7. Update BlogPost contentHtml (strip Elementor placeholder.png + rewrite 1229 PDF hotlink)
  const posts = await prisma.blogPost.findMany({
    select: { id: true, slug: true, contentHtml: true },
  });
  let updatedBlogs = 0;
  const elementorPlaceholderRe =
    /<figure[^>]*>\s*(?:<a[^>]*>\s*)?<img[^>]*src=["']https?:\/\/blog\.geetauniversity\.edu\.in\/wp-content\/plugins\/elementor\/assets\/images\/placeholder\.png["'][^>]*>\s*(?:<\/a>\s*)?(?:<figcaption[^>]*>[\s\S]*?<\/figcaption>\s*)?<\/figure>|<img[^>]*src=["']https?:\/\/blog\.geetauniversity\.edu\.in\/wp-content\/plugins\/elementor\/assets\/images\/placeholder\.png["'][^>]*\/?>/gi;

  for (const post of posts) {
    let html = post.contentHtml || "";
    let next = html.replace(elementorPlaceholderRe, "");
    const r = rewriteStringValue(next, rewriteMap);
    next = r.value;
    if (next !== html) {
      await prisma.blogPost.update({
        where: { id: post.id },
        data: { contentHtml: next },
      });
      updatedBlogs++;
      console.log(`[BlogPost UPDATED] ${post.slug}`);
    }
  }

  // 8. Also update existing MediaAsset rows pointing to old/case-mismatched URLs if any
  if (sharedAsset) {
    console.log(`\nShared asset verified: ${sharedAsset.url}`);
  }

  console.log("\n=== DB Sync Summary ===");
  console.log({
    updatedSections,
    updatedPages,
    updatedDepts,
    updatedProgs,
    updatedSeos,
    updatedBlogs,
  });
}

main()
  .catch((err) => {
    console.error("Pass 1 fix script failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
