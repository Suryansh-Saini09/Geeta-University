#!/usr/bin/env npx tsx
/**
 * Download, optimize (WebP), persist (storage/media + public/uploads/cms/pages),
 * and register in MariaDB MediaAsset all images scraped from the 9 missing non-SDG pages.
 *
 * Output map: audit-reports/missing-9-media-map.json
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { MediaStorageService } from "../src/server/media/storage";

const prisma = new PrismaClient();

interface ScrapedPage {
  slug: string;
  images: Array<{ url: string; alt: string }>;
}

interface MediaMapEntry {
  sourceUrl: string;
  url: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  alt: string;
  pages: string[];
}

function sanitizeName(raw: string): string {
  const noExt = raw.replace(/\.[a-z0-9]+$/i, "");
  return (
    noExt
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "asset"
  );
}

// Friendly deterministic names for generic filenames like 1.jpg..11.jpg on /skill-centre
const FRIENDLY_NAME_OVERRIDES: Record<string, string> = {
  "uploads/all/346/1.jpg": "github-skill-centre-banner",
  "uploads/all/347/2.jpg": "hubspot-skill-centre-banner",
  "uploads/all/348/3.jpg": "aws-skill-centre-banner",
  "uploads/all/349/4.jpg": "redhat-skill-centre-banner",
  "uploads/all/350/5.jpg": "cisco-skill-centre-banner",
  "uploads/all/351/comtia-back-(1).jpg": "comptia-skill-centre-banner",
  "uploads/all/352/7.jpg": "google-cloud-skill-centre-banner",
  "uploads/all/353/8.jpg": "microsoft-azure-skill-centre-banner",
  "uploads/all/354/9.jpg": "ec-council-skill-centre-banner",
  "uploads/all/355/10.jpg": "vmware-skill-centre-banner",
  "uploads/all/356/11.jpg": "oracle-skill-centre-banner",
  "uploads/images/12.webp": "campus-life-12",
  "uploads/all/391/image.webp": "international-conference-2021",
  "uploads/all/401/img32.webp": "g-care-research-methodology",
  "uploads/all/395/4380747.webp": "ai-workshop-banner",
  "uploads/all/399/eytabs.jpg": "etabs-structural-workshop",
};

async function fetchWithRetry(url: string, attempts = 3): Promise<Buffer> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      if (buf.length === 0) throw new Error(`Empty response for ${url}`);
      return buf;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

async function main() {
  const scrapedPath = path.join(
    process.cwd(),
    "audit-reports",
    "missing-9-pages-scraped.json"
  );
  const pages: ScrapedPage[] = JSON.parse(fs.readFileSync(scrapedPath, "utf-8"));

  // Group images by source URL across pages
  const urlUsage = new Map<string, { alt: string; slugs: Set<string> }>();
  for (const page of pages) {
    const cleanSlug = page.slug.replace(/^\//, "");
    for (const img of page.images) {
      const existing = urlUsage.get(img.url);
      if (existing) {
        existing.slugs.add(cleanSlug);
        if (!existing.alt && img.alt) existing.alt = img.alt;
      } else {
        urlUsage.set(img.url, {
          alt: img.alt || "",
          slugs: new Set([cleanSlug]),
        });
      }
    }
  }

  console.log(`Found ${urlUsage.size} unique images to migrate across 9 pages.\n`);

  const mediaMap: Record<string, MediaMapEntry> = {};
  const usedKeys = new Set<string>();

  for (const [sourceUrl, info] of urlUsage.entries()) {
    const slugs = Array.from(info.slugs);
    const bucket = slugs.length > 1 ? "shared" : slugs[0];

    const u = new URL(sourceUrl);
    const relPath = u.pathname.replace(/^\/+/, "");
    const overrideBase = FRIENDLY_NAME_OVERRIDES[relPath];
    const origBase = decodeURIComponent(path.basename(u.pathname));
    const cleanBase = overrideBase || sanitizeName(origBase);

    // Download original bytes
    process.stdout.write(`Migrating ${sourceUrl} -> bucket=${bucket} ... `);
    const rawBuf = await fetchWithRetry(sourceUrl);

    let outBuf = rawBuf;
    let ext = path.extname(origBase).toLowerCase().replace(/^\./, "") || "webp";
    let mimeType = "image/webp";
    let width: number | null = null;
    let height: number | null = null;

    if (ext === "svg") {
      mimeType = "image/svg+xml";
    } else {
      // Convert/optimize to WebP while keeping max dimension <= 1920 & preserving alpha for logos
      const image = sharp(rawBuf, { animated: false });
      const meta = await image.metadata();
      const targetWidth =
        meta.width && meta.width > 1920 ? 1920 : undefined;
      const converted = await image
        .resize(targetWidth ? { width: targetWidth, withoutEnlargement: true } : undefined)
        .webp({ quality: 86, alphaQuality: 96 })
        .toBuffer({ resolveWithObject: true });

      outBuf = converted.data;
      ext = "webp";
      mimeType = "image/webp";
      width = converted.info.width ?? meta.width ?? null;
      height = converted.info.height ?? meta.height ?? null;
    }

    let fileName = `${cleanBase}.${ext}`;
    let storageKey = `uploads/cms/pages/${bucket}/${fileName}`;
    let counter = 1;
    while (usedKeys.has(storageKey)) {
      fileName = `${cleanBase}-${counter}.${ext}`;
      storageKey = `uploads/cms/pages/${bucket}/${fileName}`;
      counter++;
    }
    usedKeys.add(storageKey);

    const publicUrl = `/${storageKey}`;

    // 1. Write to MediaStorageService (storage/media/... locally or MEDIA_STORAGE_ROOT)
    await MediaStorageService.upload(storageKey, outBuf, mimeType);

    // 2. Mirror to public/uploads/cms/pages/<bucket>/<fileName> for git deploy + direct static serving
    const publicDiskPath = path.join(process.cwd(), "public", storageKey);
    fs.mkdirSync(path.dirname(publicDiskPath), { recursive: true });
    fs.writeFileSync(publicDiskPath, outBuf);

    // 3. Upsert into MediaAsset in MariaDB
    await prisma.mediaAsset.upsert({
      where: { storageKey },
      update: {
        fileName,
        url: publicUrl,
        mimeType,
        sizeBytes: outBuf.length,
        width,
        height,
        altText: info.alt || cleanBase.replace(/-/g, " "),
        caption: `Migrated for ${slugs.map((s) => "/" + s).join(", ")}`,
      },
      create: {
        fileName,
        storageKey,
        url: publicUrl,
        mimeType,
        sizeBytes: outBuf.length,
        width,
        height,
        altText: info.alt || cleanBase.replace(/-/g, " "),
        caption: `Migrated for ${slugs.map((s) => "/" + s).join(", ")}`,
      },
    });

    mediaMap[sourceUrl] = {
      sourceUrl,
      url: publicUrl,
      storageKey,
      fileName,
      mimeType,
      sizeBytes: outBuf.length,
      width,
      height,
      alt: info.alt || cleanBase.replace(/-/g, " "),
      pages: slugs.map((s) => "/" + s),
    };

    console.log(
      `OK -> ${publicUrl} (${(outBuf.length / 1024).toFixed(1)} KB, ${width}x${height})`
    );
  }

  const outMapPath = path.join(
    process.cwd(),
    "audit-reports",
    "missing-9-media-map.json"
  );
  fs.writeFileSync(outMapPath, JSON.stringify(mediaMap, null, 2), "utf-8");
  console.log(`\nDone! Migrated ${Object.keys(mediaMap).length} assets. Map saved to ${outMapPath}`);
}

main()
  .catch((err) => {
    console.error("Media migration error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
