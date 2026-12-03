import Link from "next/link";
import type { PublicBlogPostListItem } from "@/server/services/blog";
import BlogPostCard from "./BlogPostCard";

interface BlogPostGridProps {
  posts: PublicBlogPostListItem[];
  emptyTitle?: string;
  emptyDescription?: string;
}

export default function BlogPostGrid({
  posts,
  emptyTitle = "No published articles found",
  emptyDescription = "Check back soon for new updates, academic guides, and university news.",
}: BlogPostGridProps) {
  if (!posts.length) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-14 text-center">
        <h2 className="font-serif text-2xl font-bold text-[#0A1F44]">{emptyTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-base text-[#64748B]">{emptyDescription}</p>
        <div className="mt-6">
          <Link
            href="/blog"
            className="inline-flex items-center rounded-lg bg-[#0A1F44] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1A3A6B]"
          >
            Browse all articles
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
      {posts.map((post) => (
        <BlogPostCard key={post.id} post={post} />
      ))}
    </div>
  );
}
