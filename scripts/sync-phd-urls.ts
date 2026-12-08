import { PrismaClient, ContentStatus } from "@prisma/client";

const EXACT_PHD_TITLES: Record<string, string> = {
  "/phd-agriculture": "PhD in Agriculture | Best Agriculture Research University in Delhi",
  "/phd-commerce": "Ph.D in Commerce | Best Private University in Delhi",
  "/phd-computer-application": "PhD in Computer Application & Computer Science (After MCA)",
  "/phd-cse": "PhD in Computer Science | Top Private University Delhi",
  "/phd-forensic-science": "PhD in Forensic Science in Delhi NCR & Haryana | Get Admissions",
  "/phd-law": "PhD in Law in India | Doctorate of Law (PhD Law Degree) at GU",
  "/phd-management": "PhD in Management | Top Private University in Haryana & Delhi",
  "/phd-nutrition-and-dietetics": "PhD in Nutrition & Dietetics | Best Private University Delhi",
  "/phd-pharmacy": "PhD in Pharmacy | Best Research-Driven Doctoral Program",
  "/phd-political-science": "PhD in Political Science | Best Research University in Delhi",
  "/phd-psychology": "Pursue a PhD in Psychology at GU, Haryana & Delhi NCR",
};

const prisma = new PrismaClient();

const CANONICAL_PHD_SLUGS = new Set([
  "phd-agriculture",
  "phd-commerce",
  "phd-computer-application",
  "phd-cse",
  "phd-forensic-science",
  "phd-law",
  "phd-management",
  "phd-nutrition-and-dietetics",
  "phd-pharmacy",
  "phd-political-science",
  "phd-psychology",
]);

const DISABLED_PHD_SLUGS = new Set([
  "phd-hotel-and-tourism-management",
  "phd-hotel-tourism-management",
  "phd-hotel-management",
]);

const IMAGE_OR_ASSET_RE = /\.(webp|jpe?g|png|gif|svg|ico|pdf|mp4|css|js|json|xml)(\?.*)?$/i;

function normalizeNestedPhdUrl(value: string): string {
  if (!value || IMAGE_OR_ASSET_RE.test(value)) {
    return value;
  }

  // Exact full canonical or domain-prefixed nested Ph.D. URL
  const fullMatch = value.match(
    /^(https?:\/\/[^/]+)\/programs\/[^/?#]+\/(phd-[a-z0-9-]+)\/?$/i
  );
  if (fullMatch) {
    const phdSlug = fullMatch[2].toLowerCase();
    return DISABLED_PHD_SLUGS.has(phdSlug) ? "" : `${fullMatch[1]}/${phdSlug}`;
  }

  // Domain-prefixed root Ph.D. URL with trailing slash
  const rootFullMatch = value.match(
    /^(https?:\/\/geetauniversity\.edu\.in)\/(phd-[a-z0-9-]+)\/$/i
  );
  if (rootFullMatch) {
    const phdSlug = rootFullMatch[2].toLowerCase();
    return DISABLED_PHD_SLUGS.has(phdSlug) ? "" : `${rootFullMatch[1]}/${phdSlug}`;
  }

  // Relative nested Ph.D. route `/programs/<school>/<phd-slug>`
  const relMatch = value.match(/^\/programs\/[^/?#]+\/(phd-[a-z0-9-]+)\/?$/i);
  if (relMatch) {
    const phdSlug = relMatch[1].toLowerCase();
    return DISABLED_PHD_SLUGS.has(phdSlug) ? "" : `/${phdSlug}`;
  }

  return value;
}

function sanitizeJsonPhdUrls(node: unknown): { value: unknown; changed: boolean } {
  if (typeof node === "string") {
    const updated = normalizeNestedPhdUrl(node);
    return { value: updated, changed: updated !== node };
  }

  if (Array.isArray(node)) {
    let anyChanged = false;
    const next = node.map((item) => {
      const res = sanitizeJsonPhdUrls(item);
      if (res.changed) anyChanged = true;
      return res.value;
    });
    return { value: next, changed: anyChanged };
  }

  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    let anyChanged = false;
    const next: Record<string, unknown> = {};

    const label =
      (typeof obj.name === "string" && obj.name) ||
      (typeof obj.program === "string" && obj.program) ||
      (typeof obj.title === "string" && obj.title) ||
      "";
    const isHotelPhdItem =
      /ph\.?\s*d\.?/i.test(label) && /hotel\s*&?\s*tourism/i.test(label);

    for (const [k, v] of Object.entries(obj)) {
      if (isHotelPhdItem && k === "href") {
        if (v !== "") anyChanged = true;
        next[k] = "";
        continue;
      }
      const res = sanitizeJsonPhdUrls(v);
      if (res.changed) anyChanged = true;
      next[k] = res.value;
    }

    if (isHotelPhdItem && !("href" in obj)) {
      next.href = "";
      anyChanged = true;
    }

    return { value: next, changed: anyChanged };
  }

  return { value: node, changed: false };
}

async function main() {
  console.log("=== Syncing Ph.D. Root URLs Across MariaDB ===");

  // 1. Program & SeoMetadata synchronization
  const phdPrograms = await prisma.program.findMany({
    where: { slug: { startsWith: "phd-" } },
    include: { seo: true, department: { select: { slug: true, name: true } } },
  });

  console.log(`Found ${phdPrograms.length} Ph.D. Program rows.`);
  for (const prog of phdPrograms) {
    if (!CANONICAL_PHD_SLUGS.has(prog.slug)) {
      console.warn(`Skipping unexpected Ph.D. row: ${prog.slug}`);
      continue;
    }

    const rootPath = `/${prog.slug}`;
    const canonical = `https://geetauniversity.edu.in${rootPath}`;
    const parityTitle = EXACT_PHD_TITLES[rootPath];
    const targetTitle = parityTitle || prog.seo?.title || prog.name;
    const targetDescription =
      prog.seo?.description ||
      `Explore ${prog.name} doctoral research program at Geeta University.`;

    let seoId = prog.seoId;
    if (seoId && prog.seo) {
      await prisma.seoMetadata.update({
        where: { id: seoId },
        data: {
          title: targetTitle,
          canonical,
        },
      });
    } else {
      const createdSeo = await prisma.seoMetadata.create({
        data: {
          title: targetTitle,
          description: targetDescription,
          canonical,
          noIndex: false,
        },
      });
      seoId = createdSeo.id;
    }

    const rawOverview =
      prog.overview && typeof prog.overview === "object" && !Array.isArray(prog.overview)
        ? (JSON.parse(JSON.stringify(prog.overview)) as Record<string, any>)
        : {};

    const sanitizedOverviewRes = sanitizeJsonPhdUrls(rawOverview);
    const updatedOverview = (sanitizedOverviewRes.value || {}) as Record<string, any>;

    if (!updatedOverview.quickInfo || typeof updatedOverview.quickInfo !== "object") {
      updatedOverview.quickInfo = {};
    }
    updatedOverview.quickInfo.level = "Doctoral";

    if (!updatedOverview.seo || typeof updatedOverview.seo !== "object") {
      updatedOverview.seo = {};
    }
    updatedOverview.seo.title = targetTitle;
    updatedOverview.seo.canonical = canonical;

    await prisma.program.update({
      where: { id: prog.id },
      data: {
        level: "Doctoral",
        status: ContentStatus.PUBLISHED,
        publishedAt: prog.publishedAt ?? new Date(),
        seoId,
        overview: updatedOverview,
      },
    });

    console.log(
      `[Program] ${prog.slug} (dept: ${prog.department.slug}) -> canonical: ${canonical}, title: "${targetTitle}"`
    );
  }

  // 2. Department.body synchronization
  const departments = await prisma.department.findMany({
    select: { id: true, slug: true, body: true },
  });
  let deptUpdates = 0;
  for (const dept of departments) {
    if (!dept.body) continue;
    const sanitized = sanitizeJsonPhdUrls(dept.body);
    if (sanitized.changed) {
      await prisma.department.update({
        where: { id: dept.id },
        data: { body: sanitized.value as any },
      });
      deptUpdates++;
      console.log(`[Department] Updated nested Ph.D. references in ${dept.slug}`);
    }
  }
  console.log(`Updated ${deptUpdates} Department body records.`);

  // 3. Page & PageSection synchronization
  const pages = await prisma.page.findMany({
    select: { id: true, slug: true, sections: true },
  });
  let pageUpdates = 0;
  for (const page of pages) {
    if (!page.sections) continue;
    const sanitized = sanitizeJsonPhdUrls(page.sections);
    if (sanitized.changed) {
      await prisma.page.update({
        where: { id: page.id },
        data: { sections: sanitized.value as any },
      });
      pageUpdates++;
      console.log(`[Page] Updated nested Ph.D. references in page "${page.slug}"`);
    }
  }

  const pageSections = await prisma.pageSection.findMany({
    select: { id: true, pageSlug: true, sectionKey: true, body: true },
  });
  let sectionUpdates = 0;
  for (const sec of pageSections) {
    if (!sec.body) continue;
    const sanitized = sanitizeJsonPhdUrls(sec.body);
    if (sanitized.changed) {
      await prisma.pageSection.update({
        where: { id: sec.id },
        data: { body: sanitized.value as any },
      });
      sectionUpdates++;
      console.log(
        `[PageSection] Updated nested Ph.D. references in ${sec.pageSlug}.${sec.sectionKey}`
      );
    }
  }
  console.log(`Updated ${pageUpdates} Pages and ${sectionUpdates} PageSections.`);

  // 4. SearchDocument synchronization
  const searchDocs = await prisma.searchDocument.findMany({
    where: {
      OR: [{ href: { contains: "phd-" } }, { slug: { startsWith: "phd-" } }],
    },
    select: { id: true, href: true, slug: true, title: true },
  });

  let searchUpdates = 0;
  for (const doc of searchDocs) {
    const nextHref = normalizeNestedPhdUrl(doc.href);
    if (nextHref === "") {
      await prisma.searchDocument.delete({ where: { id: doc.id } });
      searchUpdates++;
      console.log(`[SearchDocument] Removed non-offered Ph.D. doc: ${doc.href}`);
      continue;
    }
    if (nextHref !== doc.href) {
      const existingTarget = await prisma.searchDocument.findUnique({
        where: { href: nextHref },
      });
      if (existingTarget && existingTarget.id !== doc.id) {
        await prisma.searchDocument.delete({ where: { id: doc.id } });
        console.log(`[SearchDocument] Removed duplicate nested doc ${doc.href} (kept ${nextHref})`);
      } else {
        await prisma.searchDocument.update({
          where: { id: doc.id },
          data: { href: nextHref },
        });
        console.log(`[SearchDocument] Updated ${doc.href} -> ${nextHref}`);
      }
      searchUpdates++;
    }
  }
  console.log(`Updated ${searchUpdates} SearchDocument rows.`);
  console.log("=== Sync Complete ===");
}

main()
  .catch((err) => {
    console.error("Error syncing Ph.D. URLs:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
