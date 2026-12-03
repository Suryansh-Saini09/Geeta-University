import type { BlogBreadcrumbItem } from "@/lib/blog/blogStructuredData";
import { buildBlogBreadcrumbList, serializeSafeJsonLd } from "@/lib/blog/blogStructuredData";
import { getSafeSiteOrigin } from "@/lib/seo/urlSafety";
import type { PaginatedBlogPostsResult, PublicBlogPostListItem } from "@/server/services/blog";
import type { PublicBlogCategoryNavItem } from "@/server/services/blogTaxonomy";
import BlogCategoryNavigation from "./BlogCategoryNavigation";
import BlogHero from "./BlogHero";
import BlogPagination from "./BlogPagination";
import BlogPostGrid from "./BlogPostGrid";

interface BlogArchiveViewProps {
  eyebrow: string;
  title: string;
  description?: string | null;
  breadcrumbs: BlogBreadcrumbItem[];
  categories: PublicBlogCategoryNavItem[];
  activeCategorySlug?: string;
  featuredPost?: PublicBlogPostListItem | null;
  paginated: PaginatedBlogPostsResult;
  basePath: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

export default function BlogArchiveView({
  eyebrow,
  title,
  description,
  breadcrumbs,
  categories,
  activeCategorySlug,
  featuredPost,
  paginated,
  basePath,
  emptyTitle,
  emptyDescription,
}: BlogArchiveViewProps) {
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    ...buildBlogBreadcrumbList(breadcrumbs, getSafeSiteOrigin()),
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#1A1A2E]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(breadcrumbJsonLd) }}
      />

      <BlogHero
        eyebrow={eyebrow}
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
        featuredPost={featuredPost}
        totalArticlesCount={paginated.totalCount}
      />

      <BlogCategoryNavigation
        categories={categories}
        activeCategorySlug={activeCategorySlug}
      />

      <section className="w-full py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <BlogPostGrid
            posts={paginated.posts}
            emptyTitle={emptyTitle}
            emptyDescription={emptyDescription}
          />

          <BlogPagination
            basePath={basePath}
            currentPage={paginated.page}
            totalPages={paginated.totalPages}
          />
        </div>
      </section>
    </div>
  );
}
