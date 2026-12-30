import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, FolderOpen, Tag } from "lucide-react";
import BlogArticleContent from "@/components/blog/BlogArticleContent";
import BlogArticleHeader from "@/components/blog/BlogArticleHeader";
import BlogFAQ from "@/components/blog/BlogFAQ";
import BlogFeaturedImage from "@/components/blog/BlogFeaturedImage";
import BlogRelatedPosts from "@/components/blog/BlogRelatedPosts";
import BlogTableOfContents from "@/components/blog/BlogTableOfContents";
import { extractValidBlogFaqs, buildBlogExcerptText, isValidBlogSlug } from "@/lib/blog/blogContent";
import { selectBlogMediaImage } from "@/lib/blog/blogMedia";
import { buildBlogPostMetadata, resolveSafeBlogSocialImageUrl } from "@/lib/blog/blogMetadata";
import { buildBlogPostJsonLdGraph, serializeSafeJsonLd, type BlogBreadcrumbItem } from "@/lib/blog/blogStructuredData";
import { sanitizeBlogHtml } from "@/lib/security/blogHtmlSanitizer";
import { getSafeSiteOrigin, resolveSafeCanonicalUrl } from "@/lib/seo/urlSafety";
import {
  getBlogSettings,
  getPublishedBlogPostBySlug,
  getPublishedRelatedBlogPosts,
} from "@/server/services/blog";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidBlogSlug(slug)) return {};

  const [post, settings] = await Promise.all([
    getPublishedBlogPostBySlug(slug),
    getBlogSettings(),
  ]);
  if (!post) return {};

  return buildBlogPostMetadata({
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    contentHtml: post.contentHtml,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
    canonicalUrl: post.canonicalUrl,
    noIndex: post.noIndex,
    noFollow: post.noFollow,
    ogTitle: post.ogTitle,
    ogDescription: post.ogDescription,
    ogImageUrl: post.ogImageUrl,
    twitterTitle: post.twitterTitle,
    twitterDescription: post.twitterDescription,
    twitterCard: post.twitterCard,
    publishedAt: post.publishedAt,
    modifiedAt: post.wpModifiedAt ?? post.updatedAt,
    authorName: post.author?.displayName ?? null,
    featuredMedia: post.featuredMedia,
    blogTitle: settings.blogTitle,
  });
}

export default async function BlogArticlePage({ params }: PageProps) {
  const { slug } = await params;
  if (!isValidBlogSlug(slug)) {
    notFound();
  }

  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) {
    notFound();
  }

  const [{ sanitizedHtml, headings }, relatedPosts] = await Promise.all([
    Promise.resolve(sanitizeBlogHtml(post.contentHtml)),
    getPublishedRelatedBlogPosts({
      excludePostId: post.id,
      categoryTermTaxonomyIds: post.categoryTermTaxonomyIds,
      limit: 3,
    }),
  ]);

  const faqs = extractValidBlogFaqs(post.structuredData);
  const showToc = headings.length >= 2;
  const heroMedia = selectBlogMediaImage(post.featuredMedia, {
    role: "hero",
    fallbackAlt: post.title,
  });

  const breadcrumbs: BlogBreadcrumbItem[] = [
    { name: "Home", href: "/" },
    { name: "Blog", href: "/blog" },
    ...(post.primaryCategory
      ? [{ name: post.primaryCategory.name, href: `/blog/category/${post.primaryCategory.slug}` }]
      : []),
    { name: post.title },
  ];

  const canonicalUrl = resolveSafeCanonicalUrl(post.canonicalUrl, `/blog/${post.slug}`);
  const socialImageUrl = resolveSafeBlogSocialImageUrl(
    post.ogImageUrl,
    post.featuredMedia,
    post.title
  );

  const jsonLd = buildBlogPostJsonLdGraph({
    title: post.seoTitle?.trim() || post.title,
    description:
      post.seoDescription?.trim() ||
      buildBlogExcerptText(post.excerpt, post.contentHtml, 160) ||
      post.title,
    canonicalUrl,
    publishedAt: post.publishedAt,
    modifiedAt: post.wpModifiedAt ?? post.updatedAt,
    authorName: post.author?.displayName ?? "Geeta University",
    authorUrl: `${getSafeSiteOrigin()}/blog`,
    imageUrl: socialImageUrl ?? null,
    categoryName: post.primaryCategory?.name ?? null,
    breadcrumbs,
    faqs,
  });

  return (
    <article className="min-h-screen bg-[#F7F9FC] text-[#1A1A2E]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(jsonLd) }}
      />

      <BlogArticleHeader post={post} breadcrumbs={breadcrumbs} />

      <section className="w-full py-10 sm:py-14">
        <div
          className={`mx-auto px-4 sm:px-6 lg:px-8 ${
            showToc ? "max-w-7xl" : "max-w-[820px]"
          }`}
        >
          <div
            className={
              showToc
                ? "grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12"
                : ""
            }
          >
            <div className={showToc ? "max-w-[820px] min-w-0" : "min-w-0"}>
              {heroMedia && (
                <div className="mb-8">
                  <BlogFeaturedImage
                    media={post.featuredMedia}
                    title={post.title}
                    categoryLabel={post.primaryCategory?.name}
                    role="hero"
                    priority
                  />
                </div>
              )}

              {showToc && <BlogTableOfContents headings={headings} />}

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8 lg:p-10">
                <BlogArticleContent sanitizedHtml={sanitizedHtml} />
              </div>

              <BlogFAQ faqs={faqs} />

              <div className="mt-8">
                <Link
                  href="/blog"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#0A1F44] transition-colors hover:text-[#E8871A]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to all blog articles
                </Link>
              </div>
            </div>


          </div>
        </div>
      </section>

      <BlogRelatedPosts posts={relatedPosts} />
    </article>
  );
}
