import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BlogArchiveView from "@/components/blog/BlogArchiveView";
import { isValidBlogSlug } from "@/lib/blog/blogContent";
import { buildBlogTagMetadata } from "@/lib/blog/blogMetadata";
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

  const [tag, settings] = await Promise.all([
    getPublicBlogTaxonomyTerm("post_tag", slug),
    getBlogSettings(),
  ]);
  if (!tag) return {};

  return buildBlogTagMetadata({
    name: tag.name,
    slug: tag.slug,
    description: tag.description,
    page: 1,
    blogTitle: settings.blogTitle,
  });
}

export default async function BlogTagPage({ params }: PageProps) {
  const { slug } = await params;
  if (!isValidBlogSlug(slug)) {
    notFound();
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
    page: 1,
    pageSize: settings.postsPerPage,
    tagSlug: tag.slug,
  });

  return (
    <BlogArchiveView
      eyebrow="Tag"
      title={`#${tag.name}`}
      description={tag.description || `Articles tagged with ${tag.name}.`}
      breadcrumbs={[
        { name: "Home", href: "/" },
        { name: "Blog", href: "/blog" },
        { name: `#${tag.name}` },
      ]}
      categories={categories}
      paginated={paginated}
      basePath={`/blog/tag/${tag.slug}`}
      emptyTitle={`No articles tagged #${tag.name}`}
      emptyDescription="There are currently no published articles assigned to this tag."
    />
  );
}
