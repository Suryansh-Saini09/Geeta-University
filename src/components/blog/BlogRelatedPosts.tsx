import type { PublicBlogPostListItem } from "@/server/services/blog";
import BlogPostCard from "./BlogPostCard";

interface BlogRelatedPostsProps {
  posts: PublicBlogPostListItem[];
}

export default function BlogRelatedPosts({ posts }: BlogRelatedPostsProps) {
  if (!posts.length) return null;

  return (
    <section
      aria-labelledby="related-articles-heading"
      className="w-full border-t border-[#E2E8F0] bg-white py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2
            id="related-articles-heading"
            className="font-serif text-2xl font-bold text-[#0A1F44] sm:text-3xl"
          >
            Related Articles
          </h2>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Explore more insights from this academic category.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
          {posts.map((post) => (
            <BlogPostCard key={post.id} post={post} />
          ))}
        </div>
      </div>
    </section>
  );
}
