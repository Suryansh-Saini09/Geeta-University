import type { Metadata } from "next";
import BlogArchiveView from "@/components/blog/BlogArchiveView";
import { buildBlogIndexMetadata } from "@/lib/blog/blogMetadata";
import { getBlogSettings, getPublishedBlogPosts } from "@/server/services/blog";
import { getPublicBlogCategories } from "@/server/services/blogTaxonomy";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getBlogSettings();
  return buildBlogIndexMetadata({
    blogTitle: settings.blogTitle,
    seoTitle: settings.seoTitle,
    seoDescription: settings.seoDescription,
    blogDescription: settings.blogDescription,
    ogImageUrl: settings.ogImageUrl,
    heroMedia: settings.heroMedia,
    page: 1,
  });
}

export default async function BlogIndexPage() {
  const settings = await getBlogSettings();
  const [paginated, categories] = await Promise.all([
    getPublishedBlogPosts({ page: 1, pageSize: settings.postsPerPage }),
    getPublicBlogCategories(),
  ]);

  const description =
    settings.seoDescription?.trim() ||
    (settings.blogDescription &&
    settings.blogDescription.trim() !== "Geeta University Official Logo"
      ? settings.blogDescription.trim()
      : "Insights on university programs, admissions, academic research, and career paths at Geeta University.");

  return (
    <BlogArchiveView
      eyebrow="University Editorial"
      title={settings.blogTitle}
      description={description}
      breadcrumbs={[{ name: "Home", href: "/" }, { name: "Blog" }]}
      categories={categories}
      featuredPost={settings.featuredPost}
      paginated={paginated}
      basePath="/blog"
    />
  );
}
