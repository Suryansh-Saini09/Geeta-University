import { PrismaClient, ContentStatus } from "@prisma/client";
import { phdCommerce } from "../src/data/programs/courses/commerce/phd-commerce";
import { phdManagement } from "../src/data/programs/courses/commerce/phd-management";
import type { CoursePageData } from "../src/data/programs/courses/types";

const prisma = new PrismaClient();

interface SyncTarget {
  slug: string;
  heroMediaId: string;
  course: CoursePageData;
}

const TARGETS: SyncTarget[] = [
  {
    slug: "phd-commerce",
    heroMediaId: "cmwllprp9000159axjaxwaa9l",
    course: phdCommerce,
  },
  {
    slug: "phd-management",
    heroMediaId: "cmwlmqoux000f59axryrosh1p",
    course: phdManagement,
  },
];

function buildSearchContent(course: CoursePageData): string {
  const parts = [
    course.overview?.paragraphs?.join(" "),
    course.thrustAreas?.items?.map((i) => `${i.title}: ${i.description}`).join(" "),
    course.collaborationsSection?.items?.map((i) => `${i.title}: ${i.description}`).join(" "),
    course.subjectsSection?.items?.join(", "),
    course.whatIs?.points?.join(" "),
    course.whatWeOffer?.items?.map((i) => `${i.text} ${(i.subItems || []).join(" ")}`).join(" "),
    course.career?.intro,
    course.career?.privateRoles?.map((r) => `${r.title}: ${r.description}`).join(" "),
  ].filter(Boolean);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

async function main() {
  console.log("=== Synchronizing Ph.D. Commerce & Management Across DB & Search ===");

  for (const { slug, heroMediaId, course } of TARGETS) {
    const existing = await prisma.program.findUnique({
      where: { slug },
      include: { seo: true, department: { select: { id: true, slug: true, name: true } } },
    });

    if (!existing) {
      console.error(`Missing Program row for slug: ${slug}`);
      process.exitCode = 1;
      continue;
    }

    const mediaExists = await prisma.mediaAsset.findUnique({
      where: { id: heroMediaId },
      select: { id: true, url: true },
    });

    let seoId = existing.seoId;
    if (seoId) {
      await prisma.seoMetadata.update({
        where: { id: seoId },
        data: {
          title: course.seo.title,
          description: course.seo.description,
          keywords: (course.seo.keywords || []) as any,
          canonical: course.seo.canonical || `https://geetauniversity.edu.in/${slug}`,
          ogTitle: course.seo.title,
          ogImage: course.seo.ogImage || course.hero.image,
          noIndex: false,
        },
      });
    } else {
      const createdSeo = await prisma.seoMetadata.create({
        data: {
          title: course.seo.title,
          description: course.seo.description,
          keywords: (course.seo.keywords || []) as any,
          canonical: course.seo.canonical || `https://geetauniversity.edu.in/${slug}`,
          ogTitle: course.seo.title,
          ogImage: course.seo.ogImage || course.hero.image,
          noIndex: false,
        },
      });
      seoId = createdSeo.id;
    }

    const overviewPayload = {
      id: course.id,
      slug: course.slug,
      schoolSlug: existing.department.slug || course.schoolSlug,
      seo: course.seo,
      hero: course.hero,
      quickInfo: course.quickInfo,
      overview: course.overview,
      whatIs: course.whatIs,
      thrustAreas: course.thrustAreas,
      collaborationsSection: course.collaborationsSection,
      subjectsSection: course.subjectsSection,
      subjects: course.subjects,
      subjectsTitle: course.subjectsSection?.title || course.subjectsTitle,
      subjectsParagraphs: course.subjectsSection?.intro ? [course.subjectsSection.intro] : [],
      takeawaysTitle: course.takeawaysTitle,
      takeaways: course.takeaways,
      learningOutcomesTitle: course.learningOutcomesTitle,
      learningOutcomes: course.learningOutcomes,
      researchAchievements: course.researchAchievements,
      whatWeOffer: course.whatWeOffer,
      additionalStrengths: course.additionalStrengths,
      admission: course.admission,
      whyGeeta: course.whyGeeta,
      career: course.career,
      faculty: course.faculty,
      learningSpaces: course.learningSpaces,
      testimonials: course.testimonials,
      faqs: course.faqs,
      cta: course.cta,
    };

    const updated = await prisma.program.update({
      where: { id: existing.id },
      data: {
        name: course.quickInfo.program,
        level: "Doctoral",
        duration: course.quickInfo.duration,
        eligibility: course.quickInfo.eligibility,
        status: ContentStatus.PUBLISHED,
        publishedAt: existing.publishedAt ?? new Date(),
        heroImageId: mediaExists ? mediaExists.id : existing.heroImageId,
        seoId,
        overview: overviewPayload as any,
      },
    });

    const searchHref = `/${slug}`;
    const searchDocId = `prog-${existing.id}`;
    await prisma.searchDocument.upsert({
      where: { href: searchHref },
      update: {
        title: course.hero.title,
        slug: course.slug,
        category: "Courses",
        subcategory: "Doctoral Program",
        description: course.seo.description,
        content: buildSearchContent(course),
        tags: (course.seo.keywords || []) as any,
      },
      create: {
        id: searchDocId,
        title: course.hero.title,
        slug: course.slug,
        href: searchHref,
        category: "Courses",
        subcategory: "Doctoral Program",
        description: course.seo.description,
        content: buildSearchContent(course),
        tags: (course.seo.keywords || []) as any,
      },
    });

    console.log(
      `[OK] ${updated.slug} -> hero="${course.hero.image}", faculty=${course.faculty?.length || 0}, spaces=${course.learningSpaces?.spaces?.length || 0}, testimonials=${course.testimonials?.length || 0}, faqs=${course.faqs?.length || 0}`
    );
  }

  console.log("=== Done ===");
}

main()
  .catch((err) => {
    console.error("Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
