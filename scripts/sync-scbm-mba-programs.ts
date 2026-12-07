import "dotenv/config";
import { PrismaClient, ContentStatus } from "@prisma/client";
import type { CoursePageData } from "../src/data/programs/courses/types";
import { mbaAIForBusiness } from "../src/data/programs/courses/commerce/mba-ai-for-business";
import { mbaDigitalMarketing } from "../src/data/programs/courses/commerce/mba-digital-marketing";
import { mbaFinance } from "../src/data/programs/courses/commerce/mba-finance";
import { mbaMarketing } from "../src/data/programs/courses/commerce/mba-marketing";
import { mbaHumanResourceManagement } from "../src/data/programs/courses/commerce/mba-human-resource-management";
import { mbaSupplyChainManagement } from "../src/data/programs/courses/commerce/mba-supply-chain-management-and-logistics";
import { mbaEntrepreneurshipFamilyBusiness } from "../src/data/programs/courses/commerce/mba-entrepreneurship-family-business";
import { commerceSchool } from "../src/data/programs/schools/commerce";
import { spBansalSchoolNew } from "../src/data/programs/schools/spBansalNew";

const SCBM_DEPARTMENT_ID = "cmuqsaq5r0003urjoxu25wu6m";
const SCBM_SLUG = "school-of-commerce-and-business-management";
const SPBSB_SLUG = "sp-bansal-school-of-business";

const OFFICIAL_MBA_COURSES: CoursePageData[] = [
  mbaAIForBusiness,
  mbaDigitalMarketing,
  mbaFinance,
  mbaMarketing,
  mbaHumanResourceManagement,
  mbaSupplyChainManagement,
  mbaEntrepreneurshipFamilyBusiness,
];

const SHORT_ALIASES: Array<{ alias: string; targetSlug: string }> = [
  { alias: "mba-hrm", targetSlug: "mba-human-resource-management" },
  {
    alias: "mba-supply-chain-management",
    targetSlug: "mba-supply-chain-management-and-logistics",
  },
];

const prisma = new PrismaClient({ log: ["error"] });

async function syncMbaProgram(course: CoursePageData, departmentId: string) {
  const existing = await prisma.program.findUnique({
    where: { slug: course.slug },
    include: { seo: true },
  });

  const serializedOverview = JSON.parse(JSON.stringify(course));
  const seoPayload = {
    title: course.seo.title,
    description: course.seo.description,
    keywords: course.seo.keywords ?? [],
    canonical:
      course.seo.canonical ??
      `https://geetauniversity.edu.in/programs/${SCBM_SLUG}/${course.slug}`,
    ogTitle: course.seo.title,
    ogImage: course.seo.ogImage ?? course.hero.image,
  };

  let seoId = existing?.seoId ?? null;
  if (seoId) {
    await prisma.seoMetadata.update({
      where: { id: seoId },
      data: seoPayload,
    });
  } else {
    const createdSeo = await prisma.seoMetadata.create({
      data: seoPayload,
    });
    seoId = createdSeo.id;
  }

  const programName = course.quickInfo?.program || course.hero.title;
  const duration = course.quickInfo?.duration || "2 Years (4 Semesters)";
  const eligibility =
    course.quickInfo?.eligibility || course.admission?.eligibility || "";

  if (existing) {
    const updated = await prisma.program.update({
      where: { id: existing.id },
      data: {
        departmentId,
        name: programName,
        level: "Postgraduate",
        duration,
        eligibility,
        overview: serializedOverview,
        status: ContentStatus.PUBLISHED,
        publishedAt: existing.publishedAt ?? new Date(),
        seoId,
      },
    });
    return { action: "UPDATED" as const, program: updated };
  }

  const created = await prisma.program.create({
    data: {
      departmentId,
      name: programName,
      slug: course.slug,
      level: "Postgraduate",
      duration,
      eligibility,
      overview: serializedOverview,
      status: ContentStatus.PUBLISHED,
      sortOrder: 10,
      publishedAt: new Date(),
      seoId,
    },
  });
  return { action: "INSERTED" as const, program: created };
}

async function syncDepartmentCourses(slug: string, coursesData: unknown) {
  const dept = await prisma.department.findUnique({
    where: { slug },
    select: { id: true, body: true },
  });
  if (!dept) {
    console.warn(`[WARN] Department '${slug}' not found, skipping body.courses sync.`);
    return;
  }
  const existingBody =
    dept.body && typeof dept.body === "object" && !Array.isArray(dept.body)
      ? (dept.body as Record<string, unknown>)
      : {};
  const nextBody = JSON.parse(
    JSON.stringify({
      ...existingBody,
      courses: coursesData,
    })
  );
  await prisma.department.update({
    where: { id: dept.id },
    data: { body: nextBody },
  });
  console.log(`[Department] Synced body.courses for '${slug}'.`);
}

async function main() {
  const scbmDept = await prisma.department.findFirst({
    where: { OR: [{ id: SCBM_DEPARTMENT_ID }, { slug: SCBM_SLUG }] },
    select: { id: true, slug: true, name: true },
  });

  if (!scbmDept) {
    throw new Error(`SCBM department (${SCBM_DEPARTMENT_ID} / ${SCBM_SLUG}) not found.`);
  }
  console.log(`Target SCBM Department: ${scbmDept.name} (${scbmDept.id})`);

  const results = [];
  for (const course of OFFICIAL_MBA_COURSES) {
    const res = await syncMbaProgram(course, scbmDept.id);
    results.push({ action: res.action, slug: res.program.slug, id: res.program.id });
    console.log(`[${res.action}] ${res.program.slug} -> ${res.program.id}`);
  }

  for (const { alias, targetSlug } of SHORT_ALIASES) {
    const target = await prisma.program.findUnique({
      where: { slug: targetSlug },
      select: { id: true },
    });
    if (!target) continue;
    await prisma.programAlias.upsert({
      where: { slug: alias },
      update: { programId: target.id },
      create: { slug: alias, programId: target.id },
    });
    console.log(`[ALIAS] ${alias} -> ${targetSlug}`);
  }

  await syncDepartmentCourses(SCBM_SLUG, commerceSchool.courses);
  await syncDepartmentCourses(SPBSB_SLUG, spBansalSchoolNew.courses);

  // Verify all MBA rows under SCBM + SPBSB
  const allMbaRows = await prisma.program.findMany({
    where: {
      OR: [{ departmentId: scbmDept.id, slug: { startsWith: "mba" } }, { slug: "mba" }],
    },
    select: {
      id: true,
      departmentId: true,
      name: true,
      slug: true,
      level: true,
      status: true,
      seo: { select: { title: true } },
      overview: true,
    },
    orderBy: [{ slug: "asc" }],
  });

  console.log("\n=== VERIFIED MBA ROWS IN DATABASE ===");
  for (const r of allMbaRows) {
    const ovStr = r.overview ? JSON.stringify(r.overview) : "";
    console.log({
      id: r.id,
      departmentId: r.departmentId,
      name: r.name,
      slug: r.slug,
      level: r.level,
      status: r.status,
      seoTitle: r.seo?.title ?? null,
      overviewLength: ovStr.length,
    });
  }
}

main()
  .catch((err) => {
    console.error("Sync failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
