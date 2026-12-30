#!/usr/bin/env npx tsx
/**
 * Download, WebP-optimize via Sharp, persist into:
 *   - public/uploads/cms/pages/sustain-ai-international-conference/<name>.webp
 *   - storage/media/uploads/cms/pages/sustain-ai-international-conference/<name>.webp
 * and register in MariaDB `MediaAsset` for every image used on
 * `/sustain-ai-international-conference`.
 *
 * Also ensures `/uploads/cms/pages/shared/campus.webp` exists locally in
 * `storage/media/` and `MediaAsset`.
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface AssetSpec {
  sourceUrl: string;
  targetFileName: string;
  alt: string;
}

const TARGET_DIR_REL = "uploads/cms/pages/sustain-ai-international-conference";

const SUSTAIN_AI_ASSETS: AssetSpec[] = [
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2084/scbm.webp", targetFileName: "scbm.webp", alt: "School of Commerce and Business Management" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2086/conference-photo.webp", targetFileName: "conference-photo.webp", alt: "SUSTAIN-AI Conference at Geeta University" },
  // Keynote Speakers
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2087/1.jpg.webp", targetFileName: "dr-viana-hassan.webp", alt: "Dr. Viana Hassan" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2088/2.jpg.webp", targetFileName: "prof-hebatallah-adam.webp", alt: "Prof. (Dr.) Hebatallah ADAM" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2089/3.jpg.webp", targetFileName: "dr-firdous-ahmad-malik.webp", alt: "Dr. Firdous Ahmad Malik" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2090/4.jpg.webp", targetFileName: "dr-samriti-mahajan.webp", alt: "Dr. Samriti Mahajan" },
  // Panelists
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2091/5.jpg.webp", targetFileName: "dr-laeeq-razzak-janjua.webp", alt: "Dr. Laeeq Razzak Janjua" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2092/6.jpg.webp", targetFileName: "dr-shajara-ul-durar.webp", alt: "Dr. Shajara Ul-Durar" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2093/7.jpg.webp", targetFileName: "prof-marco-de-sisto.webp", alt: "Prof. (Associate) Marco De Sisto" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2094/8.jpg.webp", targetFileName: "prof-aniela-balacescu.webp", alt: "Prof. PhD Aniela Bălăcescu" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2095/9.jpg.webp", targetFileName: "costinela-fortea.webp", alt: "Costinela Fortea" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2096/10.jpg.webp", targetFileName: "dr-volha-rudkouskaya.webp", alt: "Dr. Volha Rudkouskaya" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2097/11.jpg.webp", targetFileName: "prof-seda-yildirim.webp", alt: "Prof. Dr. Seda Yıldırım" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2098/12.webp", targetFileName: "dr-amna-javed.webp", alt: "Dr. Amna Javed" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2099/13.webp", targetFileName: "assoc-prof-isil-demirtas.webp", alt: "Assoc. Prof. Dr. Işıl Demirtaş" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2232/dimitra.webp", targetFileName: "ms-dimitra-skandali.webp", alt: "Ms. Dimitra Skandali" },
  // Session Chairs
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2100/14.webp", targetFileName: "dr-poojha-chaturvedi-sharma.webp", alt: "Dr. Poojha Chaturvedi Sharma" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2214/Dr.-Sneha-Kadyan.webp", targetFileName: "dr-sneha-kadyan.webp", alt: "Dr. Sneha Kadyan" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2213/Prof.-Dr.-Sneha-Rajput.webp", targetFileName: "prof-dr-sneha-rajput.webp", alt: "Prof. Dr. Sneha Rajput" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2231/nisha.webp", targetFileName: "dr-nisha-nujumudeen.webp", alt: "Dr. Nisha Nujumudeen" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2221/Dr-Bhawana.webp", targetFileName: "dr-bhawana-bhardwaj.webp", alt: "Dr. Bhawana Bhardwaj" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2220/Dr-Bilal.webp", targetFileName: "dr-bilal-ahmad-pandow.webp", alt: "Dr. Bilal Ahmad Pandow" },
  // Conference Committee
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1969/13.webp", targetFileName: "sh-s-p-bansal.webp", alt: "Sh. S. P. Bansal" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1970/14.webp", targetFileName: "sh-nishant-bansal.webp", alt: "Sh. Nishant Bansal" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1971/15.webp", targetFileName: "sh-ankush-bansal.webp", alt: "Sh. Ankush Bansal" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1974/16.webp", targetFileName: "dr-manoj-manuja.webp", alt: "Dr. Manoj Manuja" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1973/17.webp", targetFileName: "dr-gulshan-chauhan.webp", alt: "Dr. Gulshan Chauhan" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1909/dr-chander-prakash.jpeg", targetFileName: "prof-chander-prakash.webp", alt: "Prof. (Dr.) Chander Prakash" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1906/indira.png", targetFileName: "prof-indira-bhardwaj.webp", alt: "Prof. (Dr.) Indira Bhardwaj" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1487/conversions/Neeraj-Rana-(Custom)-full.webp", targetFileName: "dr-neeraj-rana.webp", alt: "Dr. Neeraj Rana" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2173/Dr-Poonam-(1).webp", targetFileName: "dr-poonam.webp", alt: "Dr. Poonam" },
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/1486/conversions/Needhi-Gehlawat-(Custom)-full.webp", targetFileName: "dr-nidhi-gehlawat.webp", alt: "Dr. Nidhi Gehlawat" },
  // Partner badge
  { sourceUrl: "https://geetauniversity.edu.in/uploads/all/2216/Conference-Alerts.webp", targetFileName: "conference-alerts.webp", alt: "Conference Alerts" },
];

async function fetchWithRetry(url: string, attempts = 3): Promise<Buffer> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) throw new Error(`Empty response for ${url}`);
      return buf;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

async function upsertMediaAsset(storageKey: string, url: string, bytes: Buffer, width: number | null, height: number | null, altText: string) {
  const fileName = path.basename(storageKey);
  const existing = await prisma.mediaAsset.findUnique({ where: { storageKey } });
  if (existing) {
    return prisma.mediaAsset.update({
      where: { id: existing.id },
      data: { url, fileName, mimeType: "image/webp", sizeBytes: bytes.length, width, height, altText },
    });
  }
  return prisma.mediaAsset.create({
    data: { fileName, storageKey, url, mimeType: "image/webp", sizeBytes: bytes.length, width, height, altText },
  });
}

async function main() {
  const root = process.cwd();
  console.log(`Migrating ${SUSTAIN_AI_ASSETS.length} Sustain-AI assets -> public/${TARGET_DIR_REL} + storage/media/${TARGET_DIR_REL}...\n`);

  // Also ensure shared campus.webp exists in storage/media
  const sharedCampusPub = path.join(root, "public", "uploads", "cms", "pages", "shared", "campus.webp");
  const sharedCampusSto = path.join(root, "storage", "media", "uploads", "cms", "pages", "shared", "campus.webp");
  if (fs.existsSync(sharedCampusPub)) {
    fs.mkdirSync(path.dirname(sharedCampusSto), { recursive: true });
    if (!fs.existsSync(sharedCampusSto)) {
      fs.copyFileSync(sharedCampusPub, sharedCampusSto);
    }
    const campusBytes = fs.readFileSync(sharedCampusPub);
    const campusMeta = await sharp(campusBytes).metadata().catch(() => null);
    await upsertMediaAsset(
      "uploads/cms/pages/shared/campus.webp",
      "/uploads/cms/pages/shared/campus.webp",
      campusBytes,
      campusMeta?.width ?? null,
      campusMeta?.height ?? null,
      "Geeta Group Campus"
    );
  }

  let migrated = 0;
  for (const item of SUSTAIN_AI_ASSETS) {
    const storageKey = `${TARGET_DIR_REL}/${item.targetFileName}`;
    const publicUrl = `/${storageKey}`;
    const publicPath = path.join(root, "public", ...storageKey.split("/"));
    const storagePath = path.join(root, "storage", "media", ...storageKey.split("/"));

    fs.mkdirSync(path.dirname(publicPath), { recursive: true });
    fs.mkdirSync(path.dirname(storagePath), { recursive: true });

    let finalBytes: Buffer;
    let width: number | null = null;
    let height: number | null = null;

    if (fs.existsSync(publicPath) && fs.statSync(publicPath).size > 0) {
      finalBytes = fs.readFileSync(publicPath);
      const meta = await sharp(finalBytes).metadata().catch(() => null);
      width = meta?.width ?? null;
      height = meta?.height ?? null;
    } else {
      const rawBytes = await fetchWithRetry(item.sourceUrl);
      const converted = await sharp(rawBytes).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
      finalBytes = converted.data;
      width = converted.info.width ?? null;
      height = converted.info.height ?? null;
      fs.writeFileSync(publicPath, finalBytes);
    }

    if (!fs.existsSync(storagePath) || fs.statSync(storagePath).size !== finalBytes.length) {
      fs.writeFileSync(storagePath, finalBytes);
    }

    await upsertMediaAsset(storageKey, publicUrl, finalBytes, width, height, item.alt);
    migrated++;
    console.log(`[OK ${migrated}/${SUSTAIN_AI_ASSETS.length}] ${publicUrl} (${(finalBytes.length / 1024).toFixed(1)} KB)`);
  }

  console.log(`\nCompleted migrating ${migrated} images cleanly.`);
}

main()
  .catch((err) => {
    console.error("Failed migrating Sustain-AI assets:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
