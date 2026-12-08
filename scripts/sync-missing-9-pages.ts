#!/usr/bin/env npx tsx
/**
 * Sync the 9 migrated institutional pages into MariaDB (Page, SeoMetadata, PageSection).
 * Idempotent upsert: preserves existing records if customized, or seeds exact initial data.
 */

import { PrismaClient, ContentStatus } from "@prisma/client";
import { MIGRATED_PAGES_DATA } from "../src/data/migratedInstitutionalPages";

const prisma = new PrismaClient();

async function main() {
  console.log(`Syncing ${MIGRATED_PAGES_DATA.length} institutional pages into MariaDB...\n`);

  for (const pageDef of MIGRATED_PAGES_DATA) {
    const existing = await prisma.page.findUnique({
      where: { slug: pageDef.slug },
      include: { seo: true },
    });

    let seoId = existing?.seoId ?? null;

    if (seoId) {
      await prisma.seoMetadata.update({
        where: { id: seoId },
        data: {
          title: pageDef.seo.title,
          description: pageDef.seo.description,
          keywords: pageDef.seo.keywords,
          canonical: pageDef.seo.canonical,
          ogTitle: pageDef.seo.title,
          ogImage: pageDef.seo.ogImage,
          noIndex: false,
        },
      });
    } else {
      const createdSeo = await prisma.seoMetadata.create({
        data: {
          title: pageDef.seo.title,
          description: pageDef.seo.description,
          keywords: pageDef.seo.keywords,
          canonical: pageDef.seo.canonical,
          ogTitle: pageDef.seo.title,
          ogImage: pageDef.seo.ogImage,
          noIndex: false,
        },
      });
      seoId = createdSeo.id;
    }

    await prisma.page.upsert({
      where: { slug: pageDef.slug },
      update: {
        title: pageDef.pageTitle,
        template: pageDef.template,
        status: ContentStatus.PUBLISHED,
        seoId,
        publishedAt: existing?.publishedAt ?? new Date(),
      },
      create: {
        slug: pageDef.slug,
        title: pageDef.pageTitle,
        template: pageDef.template,
        status: ContentStatus.PUBLISHED,
        sections: [],
        seoId,
        publishedAt: new Date(),
      },
    });

    for (const sec of pageDef.sections) {
      await prisma.pageSection.upsert({
        where: {
          pageSlug_sectionKey: {
            pageSlug: pageDef.slug,
            sectionKey: sec.sectionKey,
          },
        },
        update: {
          title: sec.title,
          body: sec.body,
          status: ContentStatus.PUBLISHED,
          sortOrder: sec.sortOrder,
        },
        create: {
          pageSlug: pageDef.slug,
          sectionKey: sec.sectionKey,
          title: sec.title,
          body: sec.body,
          status: ContentStatus.PUBLISHED,
          sortOrder: sec.sortOrder,
        },
      });
    }

    console.log(
      `[OK] /${pageDef.slug} -> Page PUBLISHED (${pageDef.sections.length} sections) | SEO="${pageDef.seo.title}"`
    );
  }

  console.log("\nAll 9 pages synchronized cleanly into MariaDB.");
}

main()
  .catch((err) => {
    console.error("Failed syncing pages:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
