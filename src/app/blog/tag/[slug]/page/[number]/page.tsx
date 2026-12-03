import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import BlogArchiveView from "@/components/blog/BlogArchiveView";
import { isValidBlogSlug, parseBlogPageNumber } from "@/lib/blog/blogContent";
import { buildBlogTagMetadata } from "@/lib/blog/blogMetadata";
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

  const [tag, settings] = await Promise.all([
    getPublicBlogTaxonomyTerm("post_tag", slug),
    getBlogSettings(),
  ]);
  if (!tag) return {};

  const paginated = await getPublishedBlogPosts({
    page,
    pageSize: settings.postsPerPage,
    tagSlug: tag.slug,
  });
  if (paginated.outOfRange) return {};

  return buildBlogTagMetadata({
    name: tag.name,
    slug: tag.slug,
    description: tag.description,
    page,
    blogTitle: settings.blogTitle,
  });
}

export default async function BlogTagPaginatedPage({ params }: PageProps) {
  const { slug, number } = await params;
  if (!isValidBlogSlug(slug)) {
    notFound();
  }
  const page = parseBlogPageNumber(number);
  if (!page) {
    notFound();
  }
  if (page === 1) {
    permanentRedirect(`/blog/tag/${slug}`);
  }

  const [tag, settings, categories] = await Promise.all([
    getPublicBlogTaxonomyTerm("post_tag", slug),
    getBlogSettings(),
    getPublicBlogCategories(),
  ]);
  if (!tag) {
    notFound();
  }

  const paginated = await getPublishedBlogPosts({
    page,
    pageSize: settings.postsPerPage,
    tagSlug: tag.slug,
  });

  if (paginated.outOfRange) {
    notFound();
  }

  return (
    <BlogArchiveView
      eyebrow={`Tag • Page ${page} of ${paginated.totalPages}`}
      title={`#${tag.name}`}
      description={tag.description || `Articles tagged with ${tag.name}.`}
      breadcrumbs={[
        { name: "Home", href: "/" },
        { name: "Blog", href: "/blog" },
        { name: `#${tag.name}`, href: `/blog/tag/${tag.slug}` },
        { name: `Page ${page}` },
      ]}
      categories={categories}
      paginated={paginated}
      basePath={`/blog/tag/${tag.slug}`}
    />
  );
}
