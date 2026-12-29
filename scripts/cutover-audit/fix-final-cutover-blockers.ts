#!/usr/bin/env tsx
/**
 * Idempotent Final Pre-Cutover DB & Legacy Media Cleanup Script
 *
 * Cleans all remaining Check 8 MariaDB findings:
 *  1. Normalizes staging-domain URLs in PageSection:scholarship.hero & SeoMetadata
 *  2. Downloads/optimizes any missing remote legacy images into public/uploads/cms/ & storage/media/ + MediaAsset
 *  3. Rewrites Department.body, Department.translations, and SiteSetting.translations to relative /uploads/... paths
 *  4. Rewrites 5 legacy blog.geetauniversity.edu.in internal post links in BlogPost.contentHtml to relative /blog/...
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";

dotenv.config({ path: ".env" });
dotenv.config({ path: ".env.local", override: true });

const prisma = new PrismaClient();
const WORKSPACE = process.cwd();
const PUBLIC_DIR = path.join(WORKSPACE, "public");
const STORAGE_MEDIA_DIR = process.env.MEDIA_STORAGE_ROOT?.trim() || path.join(WORKSPACE, "storage", "media");

const MISSING_PHARMACY_PORTRAITS = [
  {
    sourceUrl: "https://geetauniversity.edu.in/uploads/all/2854/conversions/pragati-full.webp",
    destRel: "uploads/cms/programs/pharmacy/pragati.webp",
    altText: "Ms Pragati - Assistant Professor, Pharmacy",
  },
  {
    sourceUrl: "https://geetauniversity.edu.in/uploads/all/2850/conversions/Annu-full.webp",
    destRel: "uploads/cms/programs/pharmacy/annu-sharma.webp",
    altText: "Ms Annu Sharma - Assistant Professor, Pharmacy",
  },
  {
    sourceUrl: "https://geetauniversity.edu.in/uploads/all/2851/conversions/himansu-full.webp",
    destRel: "uploads/cms/programs/pharmacy/himanshu.webp",
    altText: "Mr Himanshu - Assistant Professor, Pharmacy",
  },
  {
    sourceUrl: "https://geetauniversity.edu.in/uploads/all/2856/conversions/akshita-full.webp",
    destRel: "uploads/cms/programs/pharmacy/akshita.webp",
    altText: "Ms Akshita - Assistant Professor, Pharmacy",
  },
];

async function ensureLegacyAssetMigrated(item: {
  sourceUrl: string;
  destRel: string;
  altText: string;
}): Promise<void> {
  const pubPath = path.join(PUBLIC_DIR, item.destRel);
  const storagePath = path.join(STORAGE_MEDIA_DIR, item.destRel);
  const publicUrl = `/${item.destRel.replace(/\\/g, "/")}`;

  let bytes: Buffer;
  let width: number | null = null;
  let height: number | null = null;

  if (fs.existsSync(pubPath)) {
    bytes = fs.readFileSync(pubPath);
    const meta = await sharp(bytes).metadata();
    width = meta.width ?? null;
    height = meta.height ?? null;
    console.log(`[Media] Already mirrored locally: ${publicUrl}`);
  } else {
    console.log(`[Media] Fetching ${item.sourceUrl} -> ${publicUrl}`);
    const res = await fetch(item.sourceUrl, {
      headers: { "user-agent": "Mozilla/5.0 GeetaUniversity-CutoverSync/1.0" },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${item.sourceUrl}: HTTP ${res.status}`);
    }
    const rawBuf = Buffer.from(await res.arrayBuffer());
    bytes = await sharp(rawBuf).webp({ quality: 84 }).toBuffer();
    const meta = await sharp(bytes).metadata();
    width = meta.width ?? null;
    height = meta.height ?? null;

    fs.mkdirSync(path.dirname(pubPath), { recursive: true });
    fs.writeFileSync(pubPath, bytes);
  }

  fs.mkdirSync(path.dirname(storagePath), { recursive: true });
  fs.writeFileSync(storagePath, bytes);

  await prisma.mediaAsset.upsert({
    where: { storageKey: item.destRel },
    update: {
      fileName: path.basename(item.destRel),
      url: publicUrl,
      mimeType: "image/webp",
      sizeBytes: bytes.length,
      width,
      height,
      altText: item.altText,
    },
    create: {
      storageKey: item.destRel,
      url: publicUrl,
      fileName: path.basename(item.destRel),
      mimeType: "image/webp",
      sizeBytes: bytes.length,
      width,
      height,
      altText: item.altText,
    },
  });
}

function rewriteLegacyUrlString(input: string): { changed: boolean; value: string } {
  let out = input;

  // 1. Strip staging hostname leaks
  out = out.replace(
    /https?:\/\/mediumspringgreen-buffalo-633359\.hostingersite\.com(\/[^\s"'<>\\]*)/gi,
    "$1"
  );

  // 2. Replace stale missing legacy brochure links in Department translations with the migrated local brochure
  out = out.replace(
    /https?:\/\/(?:www\.)?geetauniversity\.edu\.in\/uploads\/all\/2692\/Health-Sciences-Brochure\.pdf/gi,
    "/uploads/all/1892/GU-Brochure-2026-27.pdf"
  );
  out = out.replace(
    /https?:\/\/(?:www\.)?geetauniversity\.edu\.in\/uploads\/pdf\/GU-Brochure-25-26\.pdf/gi,
    "/uploads/all/1892/GU-Brochure-2026-27.pdf"
  );

  // 3. Rewrite remaining geetauniversity.edu.in/uploads/... ONLY when file exists in public/
  out = out.replace(
    /https?:\/\/(?:www\.)?geetauniversity\.edu\.in(\/uploads\/[^\s"'<>\\]+)/gi,
    (full, relPath) => {
      const localPath = path.join(PUBLIC_DIR, relPath);
      if (fs.existsSync(localPath)) {
        return relPath;
      }
      console.warn(`[WARN] Legacy URL kept because file not in public/: ${full}`);
      return full;
    }
  );

  return { changed: out !== input, value: out };
}

function walkAndRewriteJson(val: unknown): { changed: boolean; value: unknown } {
  if (typeof val === "string") {
    return rewriteLegacyUrlString(val);
  }
  if (Array.isArray(val)) {
    let anyChanged = false;
    const next = val.map((item) => {
      const r = walkAndRewriteJson(item);
      if (r.changed) anyChanged = true;
      return r.value;
    });
    return { changed: anyChanged, value: anyChanged ? next : val };
  }
  if (val && typeof val === "object") {
    let anyChanged = false;
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const r = walkAndRewriteJson(v);
      if (r.changed) anyChanged = true;
      next[k] = r.value;
    }
    return { changed: anyChanged, value: anyChanged ? next : val };
  }
  return { changed: false, value: val };
}

async function main() {
  console.log("=== Task 1A: Migrating 4 Missing Pharmacy Faculty Portraits ===");
  for (const item of MISSING_PHARMACY_PORTRAITS) {
    await ensureLegacyAssetMigrated(item);
  }

  console.log("\n=== Task 1B: Fixing PageSection Staging Leak (scholarship.hero) ===");
  const scholarshipHero = await prisma.pageSection.findUnique({
    where: {
      pageSlug_sectionKey: { pageSlug: "scholarship", sectionKey: "hero" },
    },
  });
  if (scholarshipHero) {
    const res = walkAndRewriteJson(scholarshipHero.body);
    if (res.changed) {
      await prisma.pageSection.update({
        where: { id: scholarshipHero.id },
        data: { body: res.value as any },
      });
      console.log("[DB] Updated PageSection:scholarship.hero");
    } else {
      console.log("[DB] PageSection:scholarship.hero already clean.");
    }
  }

  console.log("\n=== Task 1C: Fixing SeoMetadata Staging Leak ===");
  const seoRows = await prisma.seoMetadata.findMany({
    where: {
      OR: [
        { ogImage: { contains: "mediumspringgreen-buffalo" } },
        { canonical: { contains: "mediumspringgreen-buffalo" } },
      ],
    },
  });
  for (const seo of seoRows) {
    const nextOg = seo.ogImage ? rewriteLegacyUrlString(seo.ogImage).value : seo.ogImage;
    const nextCan = seo.canonical ? rewriteLegacyUrlString(seo.canonical).value : seo.canonical;
    await prisma.seoMetadata.update({
      where: { id: seo.id },
      data: { ogImage: nextOg, canonical: nextCan },
    });
    console.log(`[DB] Updated SeoMetadata:${seo.id} ogImage=${nextOg}`);
  }

  console.log("\n=== Task 1D: Cleaning Department.body & Department.translations ===");
  const depts = await prisma.department.findMany({
    select: { id: true, slug: true, body: true, translations: true },
  });
  for (const dept of depts) {
    const bodyRes = dept.body ? walkAndRewriteJson(dept.body) : { changed: false, value: dept.body };
    const transRes = dept.translations
      ? walkAndRewriteJson(dept.translations)
      : { changed: false, value: dept.translations };

    if (bodyRes.changed || transRes.changed) {
      await prisma.department.update({
        where: { id: dept.id },
        data: {
          ...(bodyRes.changed ? { body: bodyRes.value as any } : {}),
          ...(transRes.changed ? { translations: transRes.value as any } : {}),
        },
      });
      console.log(
        `[DB] Cleaned Department:${dept.slug} (body=${bodyRes.changed}, translations=${transRes.changed})`
      );
    }
  }

  console.log("\n=== Task 1E: Cleaning SiteSetting.translations (site_metadata) ===");
  const siteSettings = await prisma.siteSetting.findMany({
    select: { id: true, key: true, value: true, translations: true },
  });
  for (const setting of siteSettings) {
    const valRes = setting.value ? walkAndRewriteJson(setting.value) : { changed: false, value: setting.value };
    const transRes = setting.translations
      ? walkAndRewriteJson(setting.translations)
      : { changed: false, value: setting.translations };
    if (valRes.changed || transRes.changed) {
      await prisma.siteSetting.update({
        where: { id: setting.id },
        data: {
          ...(valRes.changed ? { value: valRes.value as any } : {}),
          ...(transRes.changed ? { translations: transRes.value as any } : {}),
        },
      });
      console.log(`[DB] Cleaned SiteSetting:${setting.key}`);
    }
  }

  console.log("\n=== Task 1F: Rewriting blog.geetauniversity.edu.in Links in BlogPost ===");
  const targetPostSlugs = [
    "how-many-courses-are-there-in-mba",
    "how-to-do-phd-in-law",
    "mba-in-supply-chain-management",
  ];
  const blogPosts = await prisma.blogPost.findMany({
    where: {
      OR: [
        { slug: { in: targetPostSlugs } },
        { contentHtml: { contains: "blog.geetauniversity.edu.in" } },
      ],
    },
    select: { id: true, slug: true, contentHtml: true },
  });

  // Fetch all published blog post slugs to verify before rewriting links
  const allPosts = await prisma.blogPost.findMany({
    where: { status: "PUBLISHED" },
    select: { slug: true },
  });
  const validSlugs = new Set(allPosts.map((p) => p.slug));

  for (const post of blogPosts) {
    if (!post.contentHtml) continue;
    const nextHtml = post.contentHtml.replace(
      /https?:\/\/blog\.geetauniversity\.edu\.in\/([a-z0-9-]+)\/?/gi,
      (full, targetSlug) => {
        if (validSlugs.has(targetSlug)) {
          return `/blog/${targetSlug}`;
        }
        console.warn(`[WARN] Target blog slug missing for ${full} on ${post.slug}`);
        return full;
      }
    );
    if (nextHtml !== post.contentHtml) {
      await prisma.blogPost.update({
        where: { id: post.id },
        data: { contentHtml: nextHtml },
      });
      console.log(`[DB] Rewrote internal blog links in BlogPost:${post.slug}`);
    }
  }

  console.log("\n=== Done ===");
}

main()
  .catch((err) => {
    console.error("Cleanup script failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
