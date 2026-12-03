import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import BlogArchiveView from "@/components/blog/BlogArchiveView";
import { parseBlogPageNumber } from "@/lib/blog/blogContent";
import { buildBlogIndexMetadata } from "@/lib/blog/blogMetadata";
import { getBlogSettings, getPublishedBlogPosts } from "@/server/services/blog";
import { getPublicBlogCategories } from "@/server/services/blogTaxonomy";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ number: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { number } = await params;
  const page = parseBlogPageNumber(number);
  if (!page || page === 1) return {};

  const settings = await getBlogSettings();
  const paginated = await getPublishedBlogPosts({
    page,
    pageSize: settings.postsPerPage,
  });
  if (paginated.outOfRange) return {};

  return buildBlogIndexMetadata({
    blogTitle: settings.blogTitle,
    seoTitle: settings.seoTitle,
    seoDescription: settings.seoDescription,
    blogDescription: settings.blogDescription,
    ogImageUrl: settings.ogImageUrl,
    heroMedia: settings.heroMedia,
    page,
  });
}

export default async function BlogPaginatedPage({ params }: PageProps) {
  const { number } = await params;
  const page = parseBlogPageNumber(number);
  if (!page) {
    notFound();
  }
  if (page === 1) {
    permanentRedirect("/blog");
  }

  const settings = await getBlogSettings();
  const [paginated, categories] = await Promise.all([
    getPublishedBlogPosts({ page, pageSize: settings.postsPerPage }),
    getPublicBlogCategories(),
  ]);

  if (paginated.outOfRange) {
    notFound();
  }

  const description =
    settings.seoDescription?.trim() ||
    (settings.blogDescription &&
    settings.blogDescription.trim() !== "Geeta University Official Logo"
      ? settings.blogDescription.trim()
      : "Insights on university programs, admissions, academic research, and career paths at Geeta University.");

  return (
    <BlogArchiveView
      eyebrow={`Page ${page} of ${paginated.totalPages}`}
      title={settings.blogTitle}
      description={description}
      breadcrumbs={[
        { name: "Home", href: "/" },
        { name: "Blog", href: "/blog" },
        { name: `Page ${page}` },
      ]}
      categories={categories}
      paginated={paginated}
      basePath="/blog"
    />
  );
}
