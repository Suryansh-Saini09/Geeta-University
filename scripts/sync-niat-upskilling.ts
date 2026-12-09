#!/usr/bin/env npx tsx
/**
 * Idempotent DB & Media sync script for:
 *   /programs/school-of-computer-science-and-engineering/niat-upskilling
 *
 * Syncs:
 *   1. WebP hero banner `/uploads/cms/programs/niat-upskilling/btech-cse-niat.webp`
 *      and shared `/uploads/cms/pages/shared/campus.webp` across `public/uploads/cms/`,
 *      persistent `storage/media/uploads/cms/`, and MariaDB `MediaAsset`.
 *   2. `SeoMetadata` + `Program` (`slug: "niat-upskilling"`) under
 *      `school-of-computer-science-and-engineering` (`status: PUBLISHED`).
 *
 * Safe to re-run anytime.
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ContentStatus, PrismaClient } from "@prisma/client";
import { niatUpskilling } from "../src/data/programs/courses/computer-science-and-engineering/niat-upskilling";

const prisma = new PrismaClient();

async function ensureMediaAsset(params: {
  sourcePath: string;
  relativeUrl: string;
  altText: string;
  convertToWebp?: boolean;
}) {
  const projectRoot = process.cwd();
  const storageKey = params.relativeUrl.replace(/^\/+/, "");
  const publicDest = path.join(projectRoot, "public", ...storageKey.split("/"));
  const storageDest = path.join(projectRoot, "storage", "media", ...storageKey.split("/"));

  fs.mkdirSync(path.dirname(publicDest), { recursive: true });
  fs.mkdirSync(path.dirname(storageDest), { recursive: true });

  let bytes: Buffer;
  let width: number | null = null;
  let height: number | null = null;

  if (fs.existsSync(publicDest)) {
    bytes = fs.readFileSync(publicDest);
    const meta = await sharp(bytes).metadata().catch(() => null);
    width = meta?.width ?? null;
    height = meta?.height ?? null;
  } else {
    const srcBytes = fs.readFileSync(params.sourcePath);
    if (params.convertToWebp) {
      const converted = await sharp(srcBytes)
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      bytes = converted.data;
      width = converted.info.width ?? null;
      height = converted.info.height ?? null;
    } else {
      bytes = srcBytes;
      const meta = await sharp(bytes).metadata().catch(() => null);
      width = meta?.width ?? null;
      height = meta?.height ?? null;
    }
    fs.writeFileSync(publicDest, bytes);
  }

  if (!fs.existsSync(storageDest)) {
    fs.writeFileSync(storageDest, bytes);
  }

  const fileName = path.basename(storageKey);
  const existingByKey = await prisma.mediaAsset.findUnique({
    where: { storageKey },
  });

  if (existingByKey) {
    return prisma.mediaAsset.update({
      where: { id: existingByKey.id },
      data: {
        url: params.relativeUrl,
        fileName,
        mimeType: "image/webp",
        sizeBytes: bytes.length,
        width,
        height,
        altText: params.altText,
      },
    });
  }

  return prisma.mediaAsset.create({
    data: {
      fileName,
      storageKey,
      url: params.relativeUrl,
      mimeType: "image/webp",
      sizeBytes: bytes.length,
      width,
      height,
      altText: params.altText,
    },
  });
}

async function main() {
  const dept = await prisma.department.findUnique({
    where: { slug: "school-of-computer-science-and-engineering" },
    select: { id: true, slug: true, name: true },
  });

  if (!dept) {
    throw new Error("Department school-of-computer-science-and-engineering not found");
  }

  const heroBannerAsset = await ensureMediaAsset({
    sourcePath: path.join(process.cwd(), "public", "uploads", "all", "1831", "B.Tech-(Hons)-CSE.jpg"),
    relativeUrl: "/uploads/cms/programs/niat-upskilling/btech-cse-niat.webp",
    altText: "B.Tech CSE with NIAT Upskilling at Geeta University",
    convertToWebp: true,
  });

  const campusAsset = await ensureMediaAsset({
    sourcePath: path.join(process.cwd(), "public", "uploads", "all", "2080", "campus.webp"),
    relativeUrl: "/uploads/cms/pages/shared/campus.webp",
    altText: "Geeta Group Campus",
    convertToWebp: false,
  });

  console.log("[MediaAsset SYNCED]", heroBannerAsset.url, `(${heroBannerAsset.sizeBytes} bytes)`);
  console.log("[MediaAsset VERIFIED]", campusAsset.url, `(${campusAsset.sizeBytes} bytes)`);

  const existingProgram = await prisma.program.findUnique({
    where: { slug: niatUpskilling.slug },
    include: { seo: true },
  });

  let seoId: string;
  if (existingProgram?.seoId) {
    await prisma.seoMetadata.update({
      where: { id: existingProgram.seoId },
      data: {
        title: niatUpskilling.seo.title,
        description: niatUpskilling.seo.description,
        keywords: niatUpskilling.seo.keywords ?? [],
        canonical: niatUpskilling.seo.canonical ?? null,
        ogTitle: niatUpskilling.seo.title,
        ogImage: niatUpskilling.seo.ogImage ?? null,
      },
    });
    seoId = existingProgram.seoId;
  } else {
    const createdSeo = await prisma.seoMetadata.create({
      data: {
        title: niatUpskilling.seo.title,
        description: niatUpskilling.seo.description,
        keywords: niatUpskilling.seo.keywords ?? [],
        canonical: niatUpskilling.seo.canonical ?? null,
        ogTitle: niatUpskilling.seo.title,
        ogImage: niatUpskilling.seo.ogImage ?? null,
      },
    });
    seoId = createdSeo.id;
  }

  const overviewPayload = JSON.parse(JSON.stringify(niatUpskilling));

  const savedProgram = existingProgram
    ? await prisma.program.update({
        where: { id: existingProgram.id },
        data: {
          departmentId: dept.id,
          name: "B.Tech CSE with NIAT Upskilling",
          level: niatUpskilling.quickInfo.level ?? "Undergraduate",
          duration: niatUpskilling.quickInfo.duration,
          eligibility: niatUpskilling.quickInfo.eligibility,
          overview: overviewPayload,
          status: ContentStatus.PUBLISHED,
          publishedAt: existingProgram.publishedAt ?? new Date(),
          heroImageId: heroBannerAsset.id,
          seoId,
        },
      })
    : await prisma.program.create({
        data: {
          departmentId: dept.id,
          slug: niatUpskilling.slug,
          name: "B.Tech CSE with NIAT Upskilling",
          level: niatUpskilling.quickInfo.level ?? "Undergraduate",
          duration: niatUpskilling.quickInfo.duration,
          eligibility: niatUpskilling.quickInfo.eligibility,
          overview: overviewPayload,
          status: ContentStatus.PUBLISHED,
          sortOrder: 6,
          publishedAt: new Date(),
          heroImageId: heroBannerAsset.id,
          seoId,
        },
      });

  console.log(
    `[Program ${existingProgram ? "UPDATED" : "CREATED"}]`,
    savedProgram.id,
    savedProgram.slug,
    savedProgram.status,
    `seoId=${savedProgram.seoId}`
  );
}

main()
  .catch((err) => {
    console.error("Sync failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
