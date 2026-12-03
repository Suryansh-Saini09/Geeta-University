import { unstable_cache } from "next/cache";
import { CACHE_TAGS, DEFAULT_CACHE_TTL } from "@/server/cache/tags";
import { prisma } from "@/server/db/client";
import { serverLogger } from "@/lib/security/logger";
import {
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
  isValidBlogSlug,
  stripHtmlToPlainText,
} from "@/lib/blog/blogContent";
import { buildPublicBlogPostWhere } from "./blog";

export interface PublicBlogCategoryNavItem {
  id: string;
  name: string;
  slug: string;
  publishedCount: number;
}

export interface PublicBlogTaxonomyTerm {
  id: string;
  taxonomyType: "category" | "post_tag";
  name: string;
  slug: string;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

const getCachedPublicBlogCategories = unstable_cache(
  async (): Promise<PublicBlogCategoryNavItem[]> => {
    try {
      const now = new Date();
      const rows = await prisma.blogTermTaxonomy.findMany({
        where: {
          taxonomyType: "category",
          taxonomy: { isPublic: true },
        },
        select: {
          id: true,
          description: true,
          term: {
            select: {
              name: true,
              slug: true,
            },
          },
          _count: {
            select: {
              posts: {
                where: {
                  post: buildPublicBlogPostWhere(now),
                },
              },
            },
          },
        },
        orderBy: [{ count: "desc" }, { term: { name: "asc" } }],
      });

      return rows
        .filter((r) => r.term && isValidBlogSlug(r.term.slug) && r._count.posts > 0)
        .map((r) => ({
          id: r.id,
          name: decodeBlogHtmlEntities(r.term.name),
          slug: r.term.slug,
          publishedCount: r._count.posts,
        }));
    } catch (error) {
      serverLogger.error("Failed to fetch public blog categories", error, {
        module: "blogTaxonomyService",
        action: "getPublicBlogCategories",
      });
      throw error;
    }
  },
  ["blog-public-categories"],
  { revalidate: DEFAULT_CACHE_TTL, tags: [CACHE_TAGS.blogCategories] }
);

export async function getPublicBlogCategories(): Promise<PublicBlogCategoryNavItem[]> {
  return getCachedPublicBlogCategories();
}

export async function getPublicBlogTaxonomyTerm(
  taxonomyType: "category" | "post_tag",
  slug: string
): Promise<PublicBlogTaxonomyTerm | null> {
  if (!isValidBlogSlug(slug)) {
    return null;
  }

  try {
    const row = await prisma.blogTermTaxonomy.findFirst({
      where: {
        taxonomyType,
        taxonomy: { isPublic: true },
        term: { slug: slug.trim() },
      },
      select: {
        id: true,
        taxonomyType: true,
        description: true,
        seoTitle: true,
        seoDescription: true,
        term: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    });

    if (!row || !row.term || !isValidBlogSlug(row.term.slug)) {
      return null;
    }

    return {
      id: row.id,
      taxonomyType: row.taxonomyType === "category" ? "category" : "post_tag",
      name: decodeBlogHtmlEntities(row.term.name),
      slug: row.term.slug,
      description: row.description ? stripHtmlToPlainText(row.description) || null : null,
      seoTitle: decodeOptionalBlogText(row.seoTitle),
      seoDescription: decodeOptionalBlogText(row.seoDescription),
    };
  } catch (error) {
    serverLogger.error("Failed to fetch blog taxonomy term", error, {
      module: "blogTaxonomyService",
      action: "getPublicBlogTaxonomyTerm",
    });
    throw error;
  }
}
