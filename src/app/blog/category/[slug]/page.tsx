import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BlogArchiveView from "@/components/blog/BlogArchiveView";
import { isValidBlogSlug } from "@/lib/blog/blogContent";
import { buildBlogCategoryMetadata } from "@/lib/blog/blogMetadata";
import { getBlogSettings, getPublishedBlogPosts } from "@/server/services/blog";
import {
  getPublicBlogCategories,
  getPublicBlogTaxonomyTerm,
} from "@/server/services/blogTaxonomy";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidBlogSlug(slug)) return {};

  const [category, settings] = await Promise.all([
    getPublicBlogTaxonomyTerm("category", slug),
    getBlogSettings(),
  ]);
  if (!category) return {};

  const paginated = await getPublishedBlogPosts({
    page: 1,
    pageSize: 1,
    categorySlug: category.slug,
  });

  return buildBlogCategoryMetadata({
    name: category.name,
    slug: category.slug,
    description: category.description,
    seoTitle: category.seoTitle,
    seoDescription: category.seoDescription,
    hasPublishedPosts: paginated.totalCount > 0,
    page: 1,
    blogTitle: settings.blogTitle,
  });
}

export default async function BlogCategoryPage({ params }: PageProps) {
  const { slug } = await params;
  if (!isValidBlogSlug(slug)) {
    notFound();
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
    page: 1,
    pageSize: settings.postsPerPage,
    categorySlug: category.slug,
  });

  return (
    <BlogArchiveView
      eyebrow="Category"
      title={category.name}
      description={category.description || `Browse articles filed under ${category.name}.`}
      breadcrumbs={[
        { name: "Home", href: "/" },
        { name: "Blog", href: "/blog" },
        { name: category.name },
      ]}
      categories={categories}
      activeCategorySlug={category.slug}
      paginated={paginated}
      basePath={`/blog/category/${category.slug}`}
      emptyTitle={`No articles in ${category.name} yet`}
      emptyDescription="There are currently no published articles assigned to this category."
    />
  );
}
