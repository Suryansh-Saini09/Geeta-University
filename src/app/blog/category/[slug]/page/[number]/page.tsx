import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import BlogArchiveView from "@/components/blog/BlogArchiveView";
import { isValidBlogSlug, parseBlogPageNumber } from "@/lib/blog/blogContent";
import { buildBlogCategoryMetadata } from "@/lib/blog/blogMetadata";
import { getBlogSettings, getPublishedBlogPosts } from "@/server/services/blog";
import {
  getPublicBlogCategories,
  getPublicBlogTaxonomyTerm,
} from "@/server/services/blogTaxonomy";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string; number: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, number } = await params;
  const page = parseBlogPageNumber(number);
  if (!isValidBlogSlug(slug) || !page || page === 1) return {};

  const [category, settings] = await Promise.all([
    getPublicBlogTaxonomyTerm("category", slug),
    getBlogSettings(),
  ]);
  if (!category) return {};

  const paginated = await getPublishedBlogPosts({
    page,
    pageSize: settings.postsPerPage,
    categorySlug: category.slug,
  });
  if (paginated.outOfRange) return {};

  return buildBlogCategoryMetadata({
    name: category.name,
    slug: category.slug,
    description: category.description,
    seoTitle: category.seoTitle,
    seoDescription: category.seoDescription,
    hasPublishedPosts: paginated.totalCount > 0,
    page,
    blogTitle: settings.blogTitle,
  });
}

export default async function BlogCategoryPaginatedPage({ params }: PageProps) {
  const { slug, number } = await params;
  if (!isValidBlogSlug(slug)) {
    notFound();
  }
  const page = parseBlogPageNumber(number);
  if (!page) {
    notFound();
  }
  if (page === 1) {
    permanentRedirect(`/blog/category/${slug}`);
  }

  const [category, settings, categories] = await Promise.all([
    getPublicBlogTaxonomyTerm("category", slug),
    getBlogSettings(),
    getPublicBlogCategories(),
  ]);
  if (!category) {
    notFound();
  }

  const paginated = await getPublishedBlogPosts({
    page,
    pageSize: settings.postsPerPage,
    categorySlug: category.slug,
  });

  if (paginated.outOfRange) {
    notFound();
  }

  return (
    <BlogArchiveView
      eyebrow={`Category • Page ${page} of ${paginated.totalPages}`}
      title={category.name}
      description={category.description || `Browse articles filed under ${category.name}.`}
      breadcrumbs={[
        { name: "Home", href: "/" },
        { name: "Blog", href: "/blog" },
        { name: category.name, href: `/blog/category/${category.slug}` },
        { name: `Page ${page}` },
      ]}
      categories={categories}
      activeCategorySlug={category.slug}
      paginated={paginated}
      basePath={`/blog/category/${category.slug}`}
    />
  );
}
