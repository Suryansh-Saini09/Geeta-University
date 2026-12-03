import Link from "next/link";
import { ArrowRight, Calendar, User } from "lucide-react";
import { buildBlogExcerptText, formatBlogDate } from "@/lib/blog/blogContent";
import type { PublicBlogPostListItem } from "@/server/services/blog";
import BlogFeaturedImage from "./BlogFeaturedImage";

interface BlogPostCardProps {
  post: PublicBlogPostListItem;
}

export default function BlogPostCard({ post }: BlogPostCardProps) {
  const formattedDate = formatBlogDate(post.publishedAt);
  const excerptText = buildBlogExcerptText(post.excerpt, post.contentHtml, 150);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={`/blog/${post.slug}`}
        className="block overflow-hidden"
        aria-label={`Read ${post.title}`}
      >
        <BlogFeaturedImage
          media={post.featuredMedia}
          title={post.title}
          categoryLabel={post.primaryCategory?.name}
          role="card"
        />
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {post.primaryCategory ? (
              <Link
                href={`/blog/category/${post.primaryCategory.slug}`}
                className="inline-flex items-center rounded-full bg-[#0A1F44]/8 px-2.5 py-1 font-semibold text-[#1A3A6B] transition-colors hover:bg-[#E8871A]/15 hover:text-[#B45E06]"
              >
                {post.primaryCategory.name}
              </Link>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-[#64748B]">
                Article
              </span>
            )}
            {formattedDate && (
              <time
                dateTime={post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined}
                className="inline-flex items-center gap-1 text-[#64748B]"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {formattedDate}
              </time>
            )}
          </div>

          <h2 className="font-serif text-xl font-bold leading-snug text-[#0A1F44]">
            <Link
              href={`/blog/${post.slug}`}
              className="line-clamp-3 transition-colors hover:text-[#E8871A]"
            >
              {post.title}
            </Link>
          </h2>

          {excerptText && (
            <p className="line-clamp-3 text-sm leading-relaxed text-[#475569]">
              {excerptText}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 text-sm">
          {post.author?.displayName ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              {post.author.displayName}
            </span>
          ) : (
            <span />
          )}

          <Link
            href={`/blog/${post.slug}`}
            className="inline-flex items-center gap-1 font-semibold text-[#0A1F44] transition-colors hover:text-[#E8871A]"
          >
            Read more
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
