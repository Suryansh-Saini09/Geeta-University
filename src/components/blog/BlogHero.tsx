import Link from "next/link";
import { ArrowRight, Calendar } from "lucide-react";
import { buildBlogExcerptText, formatBlogDate } from "@/lib/blog/blogContent";
import type { BlogBreadcrumbItem } from "@/lib/blog/blogStructuredData";
import type { PublicBlogPostListItem } from "@/server/services/blog";
import BlogBreadcrumbs from "./BlogBreadcrumbs";
import BlogFeaturedImage from "./BlogFeaturedImage";

interface BlogHeroProps {
  eyebrow: string;
  title: string;
  description?: string | null;
  breadcrumbs: BlogBreadcrumbItem[];
  featuredPost?: PublicBlogPostListItem | null;
  totalArticlesCount?: number;
}

export default function BlogHero({
  eyebrow,
  title,
  description,
  breadcrumbs,
  featuredPost,
  totalArticlesCount,
}: BlogHeroProps) {
  const featuredExcerpt = featuredPost
    ? buildBlogExcerptText(featuredPost.excerpt, featuredPost.contentHtml, 175)
    : "";
  const featuredDate = featuredPost ? formatBlogDate(featuredPost.publishedAt) : "";

  return (
    <section className="w-full border-b border-[#E2E8F0] bg-[#0A1F44] py-10 text-white sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="space-y-4">
          <BlogBreadcrumbs items={breadcrumbs} variant="dark" />
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-full border border-[#E8871A]/40 bg-[#E8871A]/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#F5A623]">
              {eyebrow}
            </span>
            {typeof totalArticlesCount === "number" && (
              <span className="text-xs font-medium text-slate-300">
                {totalArticlesCount} {totalArticlesCount === 1 ? "Article" : "Articles"}
              </span>
            )}
          </div>
          <h1 className="max-w-3xl font-serif text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
            {title}
          </h1>
          {description && (
            <p className="max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              {description}
            </p>
          )}
        </div>

        {featuredPost && (
          <article className="group mt-8 overflow-hidden rounded-2xl border border-white/15 bg-white text-[#1A1A2E] shadow-lg lg:mt-10 lg:grid lg:grid-cols-12">
            <Link
              href={`/blog/${featuredPost.slug}`}
              className="block lg:col-span-6"
              aria-label={`Read featured article: ${featuredPost.title}`}
            >
              <BlogFeaturedImage
                media={featuredPost.featuredMedia}
                title={featuredPost.title}
                categoryLabel={featuredPost.primaryCategory?.name}
                role="hero"
                priority
              />
            </Link>
            <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 lg:col-span-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  <span className="rounded-full bg-[#E8871A]/15 px-3 py-1 uppercase tracking-wide text-[#C46B08]">
                    Featured
                  </span>
                  {featuredPost.primaryCategory && (
                    <Link
                      href={`/blog/category/${featuredPost.primaryCategory.slug}`}
                      className="text-[#1A3A6B] hover:text-[#E8871A]"
                    >
                      {featuredPost.primaryCategory.name}
                    </Link>
                  )}
                  {featuredDate && (
                    <span className="inline-flex items-center gap-1 text-[#64748B]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {featuredDate}
                    </span>
                  )}
                </div>
                <h2 className="font-serif text-2xl font-bold leading-snug text-[#0A1F44] sm:text-3xl">
                  <Link
                    href={`/blog/${featuredPost.slug}`}
                    className="transition-colors hover:text-[#E8871A]"
                  >
                    {featuredPost.title}
                  </Link>
                </h2>
                {featuredExcerpt && (
                  <p className="line-clamp-3 text-base leading-relaxed text-[#475569]">
                    {featuredExcerpt}
                  </p>
                )}
              </div>
              <div>
                <Link
                  href={`/blog/${featuredPost.slug}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1A3A6B]"
                >
                  Read article
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>
        )}
      </div>
    </section>
  );
}
