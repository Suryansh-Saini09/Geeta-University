import type { MetadataRoute } from "next";
import { prisma } from "@/server/db/client";
import { getSafeSiteOrigin } from "@/lib/seo/urlSafety";
import { getProgramPublicUrl } from "@/lib/programs/programUrls";
import { serverLogger } from "@/lib/security/logger";
import { SDG_GOALS, getAllSdgTopicParams } from "@/data/sdgData";

export const dynamic = "force-dynamic";

const SAFE_SLUG_PATTERN = /^[a-z0-9-]+$/i;

const STATIC_ROUTE_SPECS: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/about-us", changeFrequency: "weekly", priority: 0.9 },
  { path: "/about-geeta-university", changeFrequency: "monthly", priority: 0.85 },
  { path: "/about-panipat", changeFrequency: "monthly", priority: 0.6 },
  { path: "/admissions", changeFrequency: "weekly", priority: 0.9 },
  { path: "/leadership", changeFrequency: "monthly", priority: 0.8 },
  { path: "/vision-and-mission", changeFrequency: "monthly", priority: 0.8 },
  { path: "/institutional-social-responsibility", changeFrequency: "monthly", priority: 0.75 },
  { path: "/national-and-international-conferences", changeFrequency: "monthly", priority: 0.75 },
  { path: "/skill-centre", changeFrequency: "monthly", priority: 0.8 },
  { path: "/technical-events", changeFrequency: "monthly", priority: 0.75 },
  { path: "/map", changeFrequency: "yearly", priority: 0.65 },
  { path: "/programs", changeFrequency: "weekly", priority: 0.9 },
  { path: "/departments", changeFrequency: "weekly", priority: 0.85 },
  { path: "/programs-after-12th", changeFrequency: "weekly", priority: 0.9 },
  { path: "/post-graduate-programs", changeFrequency: "weekly", priority: 0.9 },
  { path: "/cuet", changeFrequency: "weekly", priority: 0.9 },
  { path: "/guts", changeFrequency: "weekly", priority: 0.9 },
  { path: "/phd", changeFrequency: "weekly", priority: 0.9 },
  { path: "/international-admissions", changeFrequency: "monthly", priority: 0.85 },
  { path: "/fee-and-scholarship", changeFrequency: "monthly", priority: 0.8 },
  { path: "/scholarship", changeFrequency: "monthly", priority: 0.8 },
  { path: "/scholarship-predictor", changeFrequency: "monthly", priority: 0.7 },
  { path: "/confused-about-courses", changeFrequency: "monthly", priority: 0.7 },
  { path: "/placements", changeFrequency: "weekly", priority: 0.9 },
  { path: "/campus-life", changeFrequency: "monthly", priority: 0.8 },
  { path: "/industry-integration", changeFrequency: "monthly", priority: 0.8 },
  { path: "/teaching-learning-practices", changeFrequency: "monthly", priority: 0.8 },
  { path: "/contact-us", changeFrequency: "monthly", priority: 0.8 },
  { path: "/how-to-reach-us", changeFrequency: "yearly", priority: 0.6 },
  { path: "/library", changeFrequency: "monthly", priority: 0.7 },
  { path: "/careers", changeFrequency: "monthly", priority: 0.7 },
  { path: "/ugc", changeFrequency: "monthly", priority: 0.8 },
  { path: "/medal-policy", changeFrequency: "monthly", priority: 0.6 },
  { path: "/advisory-board", changeFrequency: "monthly", priority: 0.7 },
  { path: "/anti-ragging-committee", changeFrequency: "yearly", priority: 0.6 },
  { path: "/privacy-policy", changeFrequency: "monthly", priority: 0.6 },
  { path: "/terms-and-conditions", changeFrequency: "monthly", priority: 0.6 },
  { path: "/disclaimer", changeFrequency: "monthly", priority: 0.6 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.7 },
  { path: "/news", changeFrequency: "daily", priority: 0.8 },
  { path: "/blog", changeFrequency: "daily", priority: 0.85 },
  { path: "/events", changeFrequency: "daily", priority: 0.8 },
  { path: "/notices", changeFrequency: "daily", priority: 0.8 },
  { path: "/gallery", changeFrequency: "monthly", priority: 0.75 },
  { path: "/faculty", changeFrequency: "monthly", priority: 0.75 },
  { path: "/geeta-in-news", changeFrequency: "daily", priority: 0.8 },
  { path: "/gu-global-edge", changeFrequency: "monthly", priority: 0.8 },
  { path: "/gu-incubator", changeFrequency: "monthly", priority: 0.85 },
  { path: "/nep", changeFrequency: "monthly", priority: 0.8 },
  { path: "/xedge", changeFrequency: "monthly", priority: 0.8 },
  { path: "/edge/dyod", changeFrequency: "monthly", priority: 0.8 },
  { path: "/edge/gfs", changeFrequency: "monthly", priority: 0.8 },
  { path: "/edge/gth", changeFrequency: "monthly", priority: 0.8 },
  { path: "/edge/vocational-skills", changeFrequency: "monthly", priority: 0.8 },
  { path: "/icnfpr", changeFrequency: "monthly", priority: 0.7 },
  { path: "/sustain-ai-international-conference", changeFrequency: "monthly", priority: 0.8 },
  { path: "/sdg", changeFrequency: "weekly", priority: 0.85 },
  { path: "/sitemap", changeFrequency: "monthly", priority: 0.5 },
];

// Slugs that should not be emitted as standalone root CMS URLs
const EXCLUDED_PAGE_SLUGS = new Set([
  "home",
  "about",
]);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSafeSiteOrigin();
  const now = new Date();
  const urlMap = new Map<string, MetadataRoute.Sitemap[number]>();

  const registerEntry = (entry: MetadataRoute.Sitemap[number]) => {
    if (!urlMap.has(entry.url)) {
      urlMap.set(entry.url, entry);
    }
  };

  for (const spec of STATIC_ROUTE_SPECS) {
    registerEntry({
      url: `${baseUrl}${spec.path}`,
      lastModified: now,
      changeFrequency: spec.changeFrequency,
      priority: spec.priority,
    });
  }

  for (const goal of SDG_GOALS) {
    registerEntry({
      url: `${baseUrl}/sdg/${goal.slug}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    });
  }

  for (const { goal, topic } of getAllSdgTopicParams()) {
    registerEntry({
      url: `${baseUrl}/sdg/${goal}/${topic}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  const staticPaths = new Set(STATIC_ROUTE_SPECS.map((s) => s.path));

  try {
    const [
      departments,
      programs,
      news,
      events,
      notices,
      albums,
      faculty,
      pages,
    ] = await Promise.all([
      prisma.department.findMany({
        where: {
          status: "PUBLISHED",
          OR: [{ seoId: null }, { seo: { noIndex: false } }],
        },
        select: { slug: true, updatedAt: true },
      }),
      prisma.program.findMany({
        where: {
          status: "PUBLISHED",
          department: { status: "PUBLISHED" },
          OR: [{ seoId: null }, { seo: { noIndex: false } }],
        },
        select: {
          slug: true,
          level: true,
          updatedAt: true,
          department: { select: { slug: true } },
        },
      }),
      prisma.newsArticle.findMany({
        where: {
          status: "PUBLISHED",
          publishedAt: { not: null, lte: now },
          OR: [{ seoId: null }, { seo: { noIndex: false } }],
        },
        select: { slug: true, updatedAt: true },
        take: 200,
      }),
      prisma.event.findMany({
        where: {
          status: "PUBLISHED",
          publishedAt: { not: null, lte: now },
          OR: [{ seoId: null }, { seo: { noIndex: false } }],
        },
        select: { slug: true, updatedAt: true },
        take: 100,
      }),
      prisma.notice.findMany({
        where: {
          status: "PUBLISHED",
          publishedAt: { not: null, lte: now },
          AND: [
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
            { OR: [{ seoId: null }, { seo: { noIndex: false } }] },
          ],
        },
        select: { slug: true, updatedAt: true },
        take: 100,
      }),
      prisma.galleryAlbum.findMany({
        where: {
          status: "PUBLISHED",
          publishedAt: { not: null, lte: now },
        },
        select: { slug: true, updatedAt: true },
        take: 100,
      }),
      prisma.facultyMember.findMany({
        where: {
          status: "PUBLISHED",
          OR: [{ departmentId: null }, { department: { status: "PUBLISHED" } }],
        },
        select: { slug: true, updatedAt: true },
        take: 300,
      }),
      prisma.page.findMany({
        where: {
          status: "PUBLISHED",
          OR: [{ seoId: null }, { seo: { noIndex: false } }],
        },
        select: { slug: true, updatedAt: true },
      }),
    ]);

    for (const d of departments) {
      if (!SAFE_SLUG_PATTERN.test(d.slug)) continue;
      registerEntry({
        url: `${baseUrl}/programs/${d.slug}`,
        lastModified: d.updatedAt,
        changeFrequency: "weekly",
        priority: 0.85,
      });
    }

    for (const p of programs) {
      if (!SAFE_SLUG_PATTERN.test(p.department.slug) || !SAFE_SLUG_PATTERN.test(p.slug)) {
        continue;
      }
      const publicPath = getProgramPublicUrl({
        slug: p.slug,
        departmentSlug: p.department.slug,
        level: p.level,
      });
      if (!publicPath) continue;
      registerEntry({
        url: `${baseUrl}${publicPath}`,
        lastModified: p.updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    for (const n of news) {
      if (!SAFE_SLUG_PATTERN.test(n.slug)) continue;
      registerEntry({
        url: `${baseUrl}/news/${n.slug}`,
        lastModified: n.updatedAt,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }

    for (const e of events) {
      if (!SAFE_SLUG_PATTERN.test(e.slug)) continue;
      registerEntry({
        url: `${baseUrl}/events/${e.slug}`,
        lastModified: e.updatedAt,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }

    for (const notice of notices) {
      if (!SAFE_SLUG_PATTERN.test(notice.slug)) continue;
      registerEntry({
        url: `${baseUrl}/notices/${notice.slug}`,
        lastModified: notice.updatedAt,
        changeFrequency: "monthly",
        priority: 0.65,
      });
    }

    for (const album of albums) {
      if (!SAFE_SLUG_PATTERN.test(album.slug)) continue;
      registerEntry({
        url: `${baseUrl}/gallery/${album.slug}`,
        lastModified: album.updatedAt,
        changeFrequency: "monthly",
        priority: 0.65,
      });
    }

    for (const member of faculty) {
      if (!SAFE_SLUG_PATTERN.test(member.slug)) continue;
      registerEntry({
        url: `${baseUrl}/faculty/${member.slug}`,
        lastModified: member.updatedAt,
        changeFrequency: "monthly",
        priority: 0.6,
      });
    }

    for (const page of pages) {
      const cleanSlug = page.slug.replace(/^\/+/, "");
      if (
        !cleanSlug ||
        EXCLUDED_PAGE_SLUGS.has(cleanSlug) ||
        !SAFE_SLUG_PATTERN.test(cleanSlug)
      ) {
        continue;
      }
      const routePath = `/${cleanSlug}`;
      if (staticPaths.has(routePath) || staticPaths.has(`/edge/${cleanSlug}`)) {
        continue;
      }
      registerEntry({
        url: `${baseUrl}${routePath}`,
        lastModified: page.updatedAt,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }

    try {
      const [blogPosts, blogCategories] = await Promise.all([
        prisma.blogPost.findMany({
          where: {
            postType: "post",
            status: "PUBLISHED",
            publishedAt: { not: null, lte: now },
            noIndex: false,
            slug: { not: "" },
          },
          select: { slug: true, updatedAt: true, wpModifiedAt: true },
        }),
        prisma.blogTermTaxonomy.findMany({
          where: {
            taxonomyType: "category",
            taxonomy: { isPublic: true },
            posts: {
              some: {
                post: {
                  postType: "post",
                  status: "PUBLISHED",
                  publishedAt: { not: null, lte: now },
                },
              },
            },
          },
          select: {
            updatedAt: true,
            term: { select: { slug: true } },
          },
        }),
      ]);

      for (const post of blogPosts) {
        if (!SAFE_SLUG_PATTERN.test(post.slug)) continue;
        registerEntry({
          url: `${baseUrl}/blog/${post.slug}`,
          lastModified: post.wpModifiedAt ?? post.updatedAt,
          changeFrequency: "weekly",
          priority: 0.75,
        });
      }

      for (const cat of blogCategories) {
        const catSlug = cat.term?.slug;
        if (!catSlug || !SAFE_SLUG_PATTERN.test(catSlug)) continue;
        registerEntry({
          url: `${baseUrl}/blog/category/${catSlug}`,
          lastModified: cat.updatedAt,
          changeFrequency: "weekly",
          priority: 0.65,
        });
      }
    } catch (blogError) {
      serverLogger.error("Failed to build dynamic blog sitemap routes from database", blogError, {
        module: "sitemap",
        action: "generateBlogSitemap",
      });
    }
  } catch (error) {
    serverLogger.error("Failed to build dynamic sitemap routes from database", error, {
      module: "sitemap",
      action: "generateSitemap",
    });
  }

  // Ensure standalone SCSE landing page remains indexed in sitemap even during DB fallback
  registerEntry({
    url: `${baseUrl}/programs/school-of-computer-science-and-engineering`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.9,
  });

  return Array.from(urlMap.values());
}
