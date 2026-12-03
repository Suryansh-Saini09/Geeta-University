import Link from "next/link";
import { Calendar, User } from "lucide-react";
import { formatBlogDate } from "@/lib/blog/blogContent";
import type { BlogBreadcrumbItem } from "@/lib/blog/blogStructuredData";
import type { PublicBlogPostDetail } from "@/server/services/blog";
import BlogBreadcrumbs from "./BlogBreadcrumbs";

interface BlogArticleHeaderProps {
  post: PublicBlogPostDetail;
  breadcrumbs: BlogBreadcrumbItem[];
}

export default function BlogArticleHeader({
  post,
  breadcrumbs,
}: BlogArticleHeaderProps) {
  const publishedText = formatBlogDate(post.publishedAt);
  const modifiedSource = post.wpModifiedAt ?? post.updatedAt;
  const modifiedText =
    modifiedSource &&
    post.publishedAt &&
    modifiedSource.getTime() - post.publishedAt.getTime() > 24 * 60 * 60 * 1000
      ? formatBlogDate(modifiedSource)
      : "";

  return (
    <header className="w-full border-b border-[#E2E8F0] bg-[#0A1F44] py-10 text-white sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl space-y-5">
          <BlogBreadcrumbs items={breadcrumbs} variant="dark" />

          {post.primaryCategory && (
            <div>
              <Link
                href={`/blog/category/${post.primaryCategory.slug}`}
                className="inline-flex items-center rounded-full border border-[#E8871A]/40 bg-[#E8871A]/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#F5A623] transition-colors hover:bg-[#E8871A] hover:text-white"
              >
                {post.primaryCategory.name}
              </Link>
            </div>
          )}

          <h1 className="font-serif text-3xl font-bold leading-[1.16] text-white sm:text-4xl lg:text-5xl">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="max-w-3xl text-base leading-relaxed text-slate-200 sm:text-lg">
              {post.excerpt}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-sm text-slate-300">
            {post.author?.displayName && (
              <span className="inline-flex items-center gap-2 font-medium text-white">
                <User className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                {post.author.displayName}
              </span>
            )}
            {publishedText && (
              <span className="inline-flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                <time dateTime={post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined}>
                  Published {publishedText}
                </time>
              </span>
            )}
            {modifiedText && (
              <span className="text-slate-300">Updated {modifiedText}</span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
