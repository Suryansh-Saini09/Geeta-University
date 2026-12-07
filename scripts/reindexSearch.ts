import type { PrismaClient } from "@prisma/client";
import { prisma } from "../src/server/db/client";
import { buildSearchIndex } from "../src/lib/search/buildSearchIndex";
import {
  extractCleanText,
  extractProgramContent,
  cleanSearchText,
} from "../src/lib/search/contentExtractor";
import { invalidateSearchCache } from "../src/lib/search/searchRepository";
import { resolveCanonicalUrl } from "../src/lib/search/urlResolver";
import { getProgramPublicUrl } from "../src/lib/programs/programUrls";
import {
  BLOG_POST_SEARCH_SELECT,
  BLOG_SEARCH_CATEGORY,
  BLOG_SEARCH_DOC_ID_PREFIX,
  evaluateBlogPostForSearch,
  syncBlogPostsBatch,
  type BlogPostSearchSource,
} from "../src/server/services/blogSearchSync";

interface IndexableDoc {
  id?: string;
  title: string;
  slug: string;
  href: string;
  category: string;
  subcategory?: string;
  description: string;
  content: string;
  tags: string[];
  createdAt?: Date;
  postId?: string;
  sourceType: string;
}

interface RejectedDoc {
  rawHref: string;
  title: string;
  reason: string;
  sourceType: string;
}

export interface SearchReindexSummary {
  dryRun: boolean;
  blogsOnly: boolean;
  totalCandidateDocs: number;
  upsertCount: number;
  failCount: number;
  stalePrunedCount: number;
  blogStats: {
    processed: number;
    indexed: number;
    skipped: number;
    removed: number;
    failed: number;
    failedPostIds: string[];
  };
}

export interface ReindexRunnerOptions {
  db?: Partial<PrismaClient>;
  dryRun?: boolean;
  blogsOnly?: boolean;
  now?: Date;
}

function isBlogSearchDocumentRecord(doc: { id: string; href: string; category?: string | null }): boolean {
  return (
    doc.id.startsWith(BLOG_SEARCH_DOC_ID_PREFIX) ||
    doc.category === BLOG_SEARCH_CATEGORY ||
    doc.href.startsWith("/blog/")
  );
}

export async function runSearchReindex(
  options?: ReindexRunnerOptions
): Promise<SearchReindexSummary> {
  const db = (options?.db ?? prisma) as PrismaClient;
  const isDryRun =
    options?.dryRun ??
    (typeof process !== "undefined" && process.argv.includes("--dry-run"));
  const blogsOnly =
    options?.blogsOnly ??
    (typeof process !== "undefined" && process.argv.includes("--blogs-only"));
  const now = options?.now ?? new Date();

  console.log("==================================================");
  console.log(
    `🚀 Geeta University Search Re-indexing ${
      isDryRun ? "[DRY RUN MODE]" : "[LIVE SYNC MODE]"
    }${blogsOnly ? " [BLOGS ONLY]" : ""}`
  );
  console.log("==================================================");

  const startTime = Date.now();

  if (blogsOnly) {
    const batch = await syncBlogPostsBatch(db, {
      pruneOrphans: true,
      dryRun: isDryRun,
      now,
    });
    console.log(
      `📝 Blog Re-index Summary: processed=${batch.processed}, indexed=${batch.indexed}, skipped=${batch.skipped}, removed=${batch.removed}, stalePruned=${batch.stalePruned}, failed=${batch.failed}`
    );
    return {
      dryRun: isDryRun,
      blogsOnly: true,
      totalCandidateDocs: batch.indexed,
      upsertCount: batch.indexed,
      failCount: batch.failed,
      stalePrunedCount: batch.removed + batch.stalePruned,
      blogStats: {
        processed: batch.processed,
        indexed: batch.indexed,
        skipped: batch.skipped,
        removed: batch.removed + batch.stalePruned,
        failed: batch.failed,
        failedPostIds: batch.failedPostIds,
      },
    };
  }

  // 1. Inspect existing search documents in DB
  let existingCount = 0;
  const existingDocsMap = new Map<
    string,
    { id: string; title: string; category?: string | null }
  >();

  try {
    const existing = await db.searchDocument.findMany({
      select: { id: true, href: true, title: true, category: true },
    });
    existingCount = existing.length;
    existing.forEach((d) =>
      existingDocsMap.set(d.href, {
        id: d.id,
        title: d.title,
        category: d.category,
      })
    );
    console.log(`📊 Existing search documents in DB: ${existingCount}`);
  } catch (err) {
    console.warn("⚠️ Warning: Could not read existing search documents:", err);
  }

  const documentMap = new Map<string, IndexableDoc>();
  const duplicatesDetected: { href: string; titleA: string; titleB: string }[] = [];
  const rejectedDocs: RejectedDoc[] = [];
  const candidatesByType: Record<string, number> = {};
  let excludedDraftCount = 0;

  // Blog statistics
  const blogStats = {
    processed: 0,
    indexed: 0,
    skipped: 0,
    removed: 0,
    failed: 0,
    failedPostIds: [] as string[],
  };
  const indexedBlogCandidateHrefs = new Set<string>();
  const blogHrefToPostId = new Map<string, string>();

  // Crawl completion flags prevent accidental pruning of unrelated documents on partial failure
  let pagesCrawlOk = false;
  let programsCrawlOk = false;
  let awardsCrawlOk = false;
  let newsCrawlOk = false;
  let blogsCrawlOk = false;

  // Helper to safely register a candidate document
  const registerDoc = (doc: IndexableDoc): boolean => {
    candidatesByType[doc.sourceType] = (candidatesByType[doc.sourceType] || 0) + 1;

    // Validate and resolve canonical URL
    const resolution = resolveCanonicalUrl(doc.href, {
      category: doc.category,
      subcategory: doc.subcategory,
      title: doc.title,
      id: doc.id,
    });

    if (!resolution.valid) {
      rejectedDocs.push({
        rawHref: doc.href,
        title: doc.title,
        reason: resolution.reason || "Invalid destination route",
        sourceType: doc.sourceType,
      });
      return false;
    }

    const canonicalHref = resolution.canonicalUrl;
    const cleanTitle = cleanSearchText(doc.title);
    const cleanDesc = cleanSearchText(doc.description);
    const cleanContent = cleanSearchText(doc.content);

    // Skip documents with completely empty content
    if (!cleanTitle && !cleanDesc && !cleanContent) {
      rejectedDocs.push({
        rawHref: doc.href,
        title: doc.title,
        reason: "Document contains no usable public text",
        sourceType: doc.sourceType,
      });
      return false;
    }

    if (documentMap.has(canonicalHref)) {
      const existing = documentMap.get(canonicalHref)!;
      duplicatesDetected.push({
        href: canonicalHref,
        titleA: existing.title,
        titleB: cleanTitle,
      });

      // Consolidate content and merge tags instead of duplicating
      const mergedTags = Array.from(new Set([...existing.tags, ...doc.tags]));
      existing.content = cleanSearchText(`${existing.content} ${cleanContent}`);
      existing.tags = mergedTags;
      if (!existing.description && cleanDesc) {
        existing.description = cleanDesc;
      }
      return true;
    }

    documentMap.set(canonicalHref, {
      ...doc,
      href: canonicalHref,
      title: cleanTitle,
      description: cleanDesc,
      content: cleanContent,
    });
    return true;
  };

  /* ── 1. Static Foundation Documents ── */
  console.log("\n📦 1. Collecting static program, course & institutional pages...");
  const staticDocs = buildSearchIndex();
  for (const doc of staticDocs) {
    registerDoc({
      id: doc.id,
      title: doc.title,
      slug: doc.href.replace(/^\//, "").replace(/\//g, "-"),
      href: doc.href,
      category: doc.category,
      subcategory: doc.subcategory,
      description: doc.description,
      content: doc.content || "",
      tags: doc.keywords || [],
      sourceType: "Static Pages & Programs",
    });
  }
  console.log(`   Processed ${staticDocs.length} static candidate documents.`);

  /* ── 2. Database CMS Pages ── */
  console.log("📄 2. Crawling published CMS Pages & Sections...");
  try {
    const pages = await db.page.findMany({
      include: { seo: true },
    });

    for (const page of pages) {
      if (page.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      const href = `/${page.slug.replace(/^\//, "")}`;
      const title = page.seo?.title || page.title;
      const description = page.seo?.description || `Geeta University ${page.title} information.`;

      // Safely extract clean human text without JSON syntax
      const contentText = extractCleanText(page.sections);

      const tags: string[] = [];
      if (Array.isArray(page.seo?.keywords)) {
        tags.push(...(page.seo.keywords as string[]));
      }

      registerDoc({
        id: `cms-page-${page.id}`,
        title,
        slug: page.slug,
        href,
        category: "General",
        subcategory: "CMS Page",
        description,
        content: contentText,
        tags,
        sourceType: "CMS Pages",
      });
    }

    // Crawl PageSection entries
    const sections = await db.pageSection.findMany();
    for (const sec of sections) {
      if (sec.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      const pageHref = sec.pageSlug === "home" ? "/" : `/${sec.pageSlug.replace(/^\//, "")}`;
      const sectionText = extractCleanText(sec.body);

      registerDoc({
        id: `page-${sec.pageSlug}`,
        title: sec.title || sec.pageSlug.replace(/-/g, " "),
        slug: sec.pageSlug,
        href: pageHref,
        category: "General",
        subcategory: "Page Section",
        description: `Geeta University ${sec.pageSlug} section.`,
        content: sectionText,
        tags: [sec.pageSlug, sec.sectionKey],
        sourceType: "Page Sections",
      });
    }
    pagesCrawlOk = true;
  } catch (err) {
    console.warn("   ⚠️ Warning: Could not crawl CMS pages from DB:", err);
  }

  /* ── 3. Database Programs & Departments ── */
  console.log("🎓 3. Crawling published CMS Programs & Departments...");
  try {
    const departments = await db.department.findMany({
      include: { seo: true },
    });

    for (const dept of departments) {
      if (dept.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      const href = `/programs/${dept.slug}`;
      registerDoc({
        id: `dept-${dept.id}`,
        title: dept.seo?.title || dept.name,
        slug: dept.slug,
        href,
        category: "Programs",
        subcategory: dept.shortName || "Department",
        description: dept.seo?.description || dept.summary || "",
        content: extractCleanText(dept.body),
        tags: [dept.name, dept.shortName || "", "department", "faculty"].filter(Boolean),
        sourceType: "CMS Departments",
      });
    }

    const programs = await db.program.findMany({
      include: { seo: true, department: true },
    });

    for (const prog of programs) {
      if (prog.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      const href = getProgramPublicUrl({
        slug: prog.slug,
        departmentSlug: prog.department.slug,
        level: prog.level,
      });
      if (!href) continue;
      const progContent = extractProgramContent(prog);

      registerDoc({
        id: `prog-${prog.id}`,
        title: prog.seo?.title || prog.name,
        slug: prog.slug,
        href,
        category: "Programs",
        subcategory: prog.level || "Degree",
        description: prog.seo?.description || `${prog.name} program at Geeta University`,
        content: progContent,
        tags: [prog.name, prog.level || "", prog.department.name, "admission"].filter(Boolean),
        sourceType: "CMS Programs",
      });
    }
    programsCrawlOk = true;
  } catch (err) {
    console.warn("   ⚠️ Warning: Could not crawl programs from DB:", err);
  }

  /* ── 4. Database Awards & Rankings ── */
  console.log("🏆 4. Crawling published Awards & Rankings (linking to /about-us#awards-ranking)...");
  try {
    const awards = await db.awardRanking.findMany();
    for (const award of awards) {
      if (award.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      registerDoc({
        id: `db-award-${award.id}`,
        title: award.title,
        slug: "awards-ranking",
        href: "/about-us#awards-ranking",
        category: "About",
        subcategory: "Awards & Rankings",
        description: `Awarded to Geeta University: ${award.title}, presented by ${award.presentedBy || "Dignitaries"}.`,
        content: `${award.title} ${award.presentedBy || ""} Geeta University academic excellence distinction honors recognition.`,
        tags: ["award", "recognition", "certificate of excellence", award.title, award.presentedBy || ""].filter(Boolean),
        sourceType: "Awards & Rankings",
      });
    }
    awardsCrawlOk = true;
  } catch (err) {
    console.warn("   ⚠️ Warning: Could not crawl awards from DB:", err);
  }

  /* ── 5. News, Notices, & Events ── */
  console.log("📰 5. Crawling published News, Notices & Events...");
  try {
    const news = await db.newsArticle.findMany({
      include: { seo: true },
    });

    for (const item of news) {
      if (item.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      registerDoc({
        id: `news-${item.id}`,
        title: item.seo?.title || item.title,
        slug: item.slug,
        href: `/news/${item.slug}`,
        category: "Campus Life",
        subcategory: "News & Media",
        description: item.seo?.description || item.excerpt || "",
        content: extractCleanText(item.body),
        tags: ["news", "campus update", "announcement"],
        sourceType: "News Articles",
      });
    }

    const notices = await db.notice.findMany({
      include: { seo: true },
    });

    for (const notice of notices) {
      if (notice.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      registerDoc({
        id: `notice-${notice.id}`,
        title: notice.seo?.title || notice.title,
        slug: notice.slug,
        href: `/notices/${notice.slug}`,
        category: "General",
        subcategory: "Official Notice",
        description: notice.seo?.description || notice.summary || "",
        content: extractCleanText(notice.body),
        tags: ["notice", "circular", "official"],
        sourceType: "Notices",
      });
    }

    const events = await db.event.findMany({
      include: { seo: true },
    });

    for (const ev of events) {
      if (ev.status !== "PUBLISHED") {
        excludedDraftCount++;
        continue;
      }

      registerDoc({
        id: `event-${ev.id}`,
        title: ev.seo?.title || ev.title,
        slug: ev.slug,
        href: `/events/${ev.slug}`,
        category: "Campus Life",
        subcategory: "Events",
        description: ev.seo?.description || ev.excerpt || "",
        content: extractCleanText(ev.body),
        tags: ["event", "campus event", ev.location || ""].filter(Boolean),
        sourceType: "Events",
      });
    }
    newsCrawlOk = true;
  } catch (err) {
    console.warn("   ⚠️ Warning: Could not crawl news/events from DB:", err);
  }

  /* ── 6. Published Blog Articles (Read-Only Evaluation) ── */
  console.log("📝 6. Crawling eligible published Blog Articles...");
  try {
    const blogPosts = (await db.blogPost.findMany({
      where: { postType: "post" },
      orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
      select: BLOG_POST_SEARCH_SELECT,
    })) as BlogPostSearchSource[];

    for (const post of blogPosts) {
      blogStats.processed++;
      const evaluation = evaluateBlogPostForSearch(post, { now });

      if (!evaluation.eligible) {
        blogStats.skipped++;
        excludedDraftCount++;
        continue;
      }

      const registered = registerDoc({
        id: evaluation.document.id,
        postId: post.id,
        title: evaluation.document.title,
        slug: evaluation.document.slug,
        href: evaluation.document.href,
        category: evaluation.document.category,
        subcategory: evaluation.document.subcategory ?? undefined,
        description: evaluation.document.description,
        content: evaluation.document.content,
        tags: evaluation.document.tags,
        createdAt: evaluation.document.createdAt,
        sourceType: "Blog Articles",
      });

      if (registered) {
        indexedBlogCandidateHrefs.add(evaluation.document.href);
        blogHrefToPostId.set(evaluation.document.href, post.id);
      } else {
        blogStats.skipped++;
      }
    }
    blogsCrawlOk = true;
  } catch (err) {
    console.warn("   ⚠️ Warning: Could not crawl blog posts from DB:", err);
  }

  const finalDocs = Array.from(documentMap.values());
  const allNonBlogCrawlsSucceeded =
    pagesCrawlOk && programsCrawlOk && awardsCrawlOk && newsCrawlOk;

  // Determine documents to add vs update vs prune
  let willAddCount = 0;
  let willUpdateCount = 0;
  const targetHrefs = new Set(finalDocs.map((d) => d.href));
  const staleHrefs: string[] = [];

  for (const doc of finalDocs) {
    if (existingDocsMap.has(doc.href)) {
      willUpdateCount++;
    } else {
      willAddCount++;
    }
  }

  for (const [href, existingMeta] of existingDocsMap) {
    if (!targetHrefs.has(href)) {
      const isBlogDoc = isBlogSearchDocumentRecord({
        id: existingMeta.id,
        href,
        category: existingMeta.category,
      });
      if (isBlogDoc) {
        if (blogsCrawlOk && href !== "/blog") {
          staleHrefs.push(href);
        }
      } else if (allNonBlogCrawlsSucceeded) {
        staleHrefs.push(href);
      }
    }
  }

  console.log("\n==================================================");
  console.log("📋 RE-INDEX AUDIT & CANDIDATE BREAKDOWN");
  console.log("==================================================");
  console.log(`Candidate Documents by Source:`);
  for (const [type, count] of Object.entries(candidatesByType)) {
    console.log(`  • ${type.padEnd(25)}: ${count}`);
  }
  console.log(`\nPublication State Filter:`);
  console.log(`  • Excluded Draft/Archived records : ${excludedDraftCount}`);
  console.log(`\nBlog Indexing Summary:`);
  console.log(`  • Processed Blog Posts            : ${blogStats.processed}`);
  console.log(`  • Eligible Blog Posts             : ${indexedBlogCandidateHrefs.size}`);
  console.log(`  • Skipped Ineligible Blog Posts   : ${blogStats.skipped}`);
  console.log(`\nValidation & Deduplication:`);
  console.log(`  • Rejected invalid destinations   : ${rejectedDocs.length}`);
  if (rejectedDocs.length > 0) {
    rejectedDocs.forEach((r) => {
      console.log(`    ❌ [${r.sourceType}] ${r.title} -> ${r.rawHref} (${r.reason})`);
    });
  }
  console.log(`  • Duplicates consolidated         : ${duplicatesDetected.length}`);
  console.log(`  • Clean Unique Documents to Index : ${finalDocs.length}`);
  console.log(`  • Net New Documents to Insert     : ${willAddCount}`);
  console.log(`  • Existing Documents to Update    : ${willUpdateCount}`);
  console.log(`  • Stale / Orphaned to Prune       : ${staleHrefs.length}`);
  if (staleHrefs.length > 0) {
    console.log(`    🗑️ Stale Hrefs to prune:`, staleHrefs);
  }
  console.log("==================================================");

  if (isDryRun) {
    blogStats.indexed = indexedBlogCandidateHrefs.size;
    console.log("ℹ️ DRY RUN COMPLETE — Database was not modified.");
    return {
      dryRun: true,
      blogsOnly: false,
      totalCandidateDocs: finalDocs.length,
      upsertCount: 0,
      failCount: 0,
      stalePrunedCount: staleHrefs.length,
      blogStats,
    };
  }

  /* ── 7. Live Database Prune & Upsert ── */
  let stalePrunedCount = 0;
  if (staleHrefs.length > 0) {
    console.log(`\n🧹 Pruning ${staleHrefs.length} stale / obsolete search documents...`);
    try {
      const deleteResult = await db.searchDocument.deleteMany({
        where: { href: { in: staleHrefs } },
      });
      stalePrunedCount = deleteResult.count;
      blogStats.removed = staleHrefs.filter((href) => {
        const meta = existingDocsMap.get(href);
        return meta ? isBlogSearchDocumentRecord({ id: meta.id, href, category: meta.category }) : false;
      }).length;
      console.log(`   Deleted ${deleteResult.count} obsolete documents from search_documents.`);
    } catch (err) {
      console.warn("   ⚠️ Warning during pruning:", err);
    }
  }

  console.log(`\n💾 Writing ${finalDocs.length} clean documents to MySQL 'search_documents' table...`);
  let upsertCount = 0;
  let failCount = 0;

  for (const doc of finalDocs) {
    try {
      // If a blog document previously existed under the deterministic id at another href, prune collision cleanly
      if (doc.id && doc.id.startsWith(BLOG_SEARCH_DOC_ID_PREFIX)) {
        await db.searchDocument.deleteMany({
          where: {
            OR: [
              { id: doc.id, href: { not: doc.href } },
              { href: doc.href, id: { not: doc.id } },
            ],
          },
        });
      }

      await db.searchDocument.upsert({
        where: { href: doc.href },
        update: {
          title: doc.title,
          slug: doc.slug,
          category: doc.category,
          subcategory: doc.subcategory || null,
          description: doc.description,
          content: doc.content,
          tags: doc.tags,
          ...(doc.createdAt ? { createdAt: doc.createdAt } : {}),
        },
        create: {
          ...(doc.id ? { id: doc.id } : {}),
          title: doc.title,
          slug: doc.slug,
          href: doc.href,
          category: doc.category,
          subcategory: doc.subcategory || null,
          description: doc.description,
          content: doc.content,
          tags: doc.tags,
          ...(doc.createdAt ? { createdAt: doc.createdAt } : {}),
        },
      });
      upsertCount++;
      if (doc.sourceType === "Blog Articles") {
        blogStats.indexed++;
      }
    } catch (err) {
      const targetId = doc.postId ?? doc.id ?? doc.href;
      console.error(`   ❌ Failed to upsert ${doc.href} (id=${targetId}):`, err);
      failCount++;
      if (doc.sourceType === "Blog Articles") {
        blogStats.failed++;
        if (doc.postId) blogStats.failedPostIds.push(doc.postId);
      }
    }
  }

  invalidateSearchCache();

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log("\n==================================================");
  console.log(`✅ Live Re-indexing Complete in ${elapsed}s!`);
  console.log(`   Successfully Indexed : ${upsertCount} documents`);
  console.log(
    `   Blog Articles Report : processed=${blogStats.processed}, indexed=${blogStats.indexed}, skipped=${blogStats.skipped}, removed=${blogStats.removed}, failed=${blogStats.failed}`
  );
  if (failCount > 0) console.log(`   Failed               : ${failCount} documents`);
  console.log("==================================================");

  return {
    dryRun: false,
    blogsOnly: false,
    totalCandidateDocs: finalDocs.length,
    upsertCount,
    failCount,
    stalePrunedCount,
    blogStats,
  };
}

const isCliExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === "string" &&
  /[\\/]reindexSearch(?:\.[cm]?[jt]s)?$/i.test(process.argv[1]);

if (isCliExecution) {
  runSearchReindex()
    .then((summary) => {
      if (summary.failCount > 0) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error("Fatal reindex error:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
