import type { Metadata } from "next";
import { getSafeSiteOrigin, resolveSafeCanonicalUrl } from "@/lib/seo/urlSafety";
import { getExactParityTitle } from "@/lib/seo/parityTitles";
import { buildBlogExcerptText } from "./blogContent";
import { isValidBlogCompatibilityMediaPath, selectBlogMediaImage, type BlogMediaLike } from "./blogMedia";

const ALLOWED_OG_HOSTS = new Set(["geetauniversity.edu.in", "www.geetauniversity.edu.in"]);

export function resolveSafeBlogSocialImageUrl(
  candidateUrl: string | null | undefined,
  featuredMedia: BlogMediaLike | null | undefined,
  fallbackTitle: string
): string | undefined {
  const baseUrl = getSafeSiteOrigin();

  if (candidateUrl && typeof candidateUrl === "string") {
    const trimmed = candidateUrl.trim();
    if (isValidBlogCompatibilityMediaPath(trimmed) || trimmed.startsWith("/uploads/")) {
      return `${baseUrl}${trimmed}`;
    }
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      // Deliberately reject legacy blog.geetauniversity.edu.in cached OG image URLs and untrusted hosts
      if (parsed.protocol === "https:" && ALLOWED_OG_HOSTS.has(host)) {
        if (parsed.pathname.startsWith("/blog/wp-content/uploads/")) {
          return `${baseUrl}${parsed.pathname}`;
        }
      }
    } catch {
      // Ignore malformed candidate URL
    }
  }

  const featured = selectBlogMediaImage(featuredMedia, {
    role: "og",
    fallbackAlt: fallbackTitle,
  });

  return featured ? `${baseUrl}${featured.src}` : undefined;
}

export function buildBlogIndexMetadata(params: {
  blogTitle: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  blogDescription?: string | null;
  ogImageUrl?: string | null;
  heroMedia?: BlogMediaLike | null;
  page?: number;
}): Metadata {
  const baseUrl = getSafeSiteOrigin();
  const page = params.page && params.page > 1 ? params.page : 1;
  const pageSuffix = page > 1 ? ` - Page ${page}` : "";
  const canonicalPath = page > 1 ? `/blog/page/${page}` : "/blog";
  const parityTitle = getExactParityTitle(canonicalPath);
  const title =
    parityTitle ??
    `${params.seoTitle?.trim() || `${params.blogTitle}: Courses, Admissions & Career Guides`}${pageSuffix}`;
  const description =
    params.seoDescription?.trim() ||
    "Explore the Geeta University blog for expert insights on courses, admissions, exam results, and career paths across engineering, management, law, and more.";
  const canonical = `${baseUrl}${canonicalPath}`;
  const image = resolveSafeBlogSocialImageUrl(params.ogImageUrl, params.heroMedia, params.blogTitle);

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export function buildBlogPostMetadata(params: {
  slug: string;
  title: string;
  excerpt?: string | null;
  contentHtml: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  noIndex?: boolean;
  noFollow?: boolean;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImageUrl?: string | null;
  twitterTitle?: string | null;
  twitterDescription?: string | null;
  twitterCard?: string | null;
  publishedAt?: Date | null;
  modifiedAt?: Date | null;
  authorName?: string | null;
  featuredMedia?: BlogMediaLike | null;
  blogTitle?: string;
}): Metadata {
  const resolvedTitle =
    params.seoTitle?.trim() ||
    `${params.title} - ${params.blogTitle?.trim() || "Geeta University"}`;
  const resolvedDescription =
    params.seoDescription?.trim() ||
    buildBlogExcerptText(params.excerpt, params.contentHtml, 160) ||
    `${params.title} — Geeta University Blog.`;

  const canonical = resolveSafeCanonicalUrl(params.canonicalUrl, `/blog/${params.slug}`);
  const ogTitle = params.ogTitle?.trim() || resolvedTitle;
  const ogDescription = params.ogDescription?.trim() || resolvedDescription;
  const ogImage = resolveSafeBlogSocialImageUrl(
    params.ogImageUrl,
    params.featuredMedia,
    params.title
  );

  const twitterCardType =
    params.twitterCard === "summary" ? "summary" : "summary_large_image";

  return {
    title: resolvedTitle,
    description: resolvedDescription,
    alternates: { canonical },
    robots: {
      index: !params.noIndex,
      follow: !params.noFollow,
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      type: "article",
      ...(params.publishedAt ? { publishedTime: params.publishedAt.toISOString() } : {}),
      ...(params.modifiedAt || params.publishedAt
        ? { modifiedTime: (params.modifiedAt ?? params.publishedAt)!.toISOString() }
        : {}),
      ...(params.authorName ? { authors: [params.authorName] } : {}),
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: twitterCardType,
      title: params.twitterTitle?.trim() || ogTitle,
      description: params.twitterDescription?.trim() || ogDescription,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export function buildBlogCategoryMetadata(params: {
  name: string;
  slug: string;
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  hasPublishedPosts: boolean;
  page?: number;
  blogTitle?: string;
}): Metadata {
  const baseUrl = getSafeSiteOrigin();
  const page = params.page && params.page > 1 ? params.page : 1;
  const pageSuffix = page > 1 ? ` - Page ${page}` : "";
  const categoryPath = page > 1 ? `/blog/category/${params.slug}/page/${page}` : `/blog/category/${params.slug}`;
  const parityTitle = getExactParityTitle(categoryPath);
  const title =
    parityTitle ??
    `${params.seoTitle?.trim() || `${params.name} - ${params.blogTitle || "Geeta University"}`}${pageSuffix}`;
  const description =
    params.seoDescription?.trim() ||
    params.description?.trim() ||
    `Read articles in ${params.name} from Geeta University.`;
  const canonical = `${baseUrl}${categoryPath}`;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots: {
      index: params.hasPublishedPosts,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
    },
  };
}

export function buildBlogTagMetadata(params: {
  name: string;
  slug: string;
  description?: string | null;
  page?: number;
  blogTitle?: string;
}): Metadata {
  const baseUrl = getSafeSiteOrigin();
  const page = params.page && params.page > 1 ? params.page : 1;
  const pageSuffix = page > 1 ? ` - Page ${page}` : "";
  const title = `${params.name} - ${params.blogTitle || "Geeta University Blog"}${pageSuffix}`;
  const description =
    params.description?.trim() ||
    `Articles tagged with ${params.name} on the Geeta University Blog.`;
  const canonical = `${baseUrl}${page > 1 ? `/blog/tag/${params.slug}/page/${page}` : `/blog/tag/${params.slug}`}`;

  return {
    title,
    description,
    alternates: { canonical },
    // Match WordPress Rank Math tax_post_tag_robots = ["noindex"]
    robots: {
      index: false,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
    },
  };
}
