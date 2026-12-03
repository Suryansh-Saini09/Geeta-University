import Link from "next/link";
import type { PublicBlogCategoryNavItem } from "@/server/services/blogTaxonomy";

interface BlogCategoryNavigationProps {
  categories: PublicBlogCategoryNavItem[];
  activeCategorySlug?: string;
}

export default function BlogCategoryNavigation({
  categories,
  activeCategorySlug,
}: BlogCategoryNavigationProps) {
  if (!categories.length) return null;

  return (
    <section
      aria-label="Blog categories"
      className="w-full border-b border-[#E2E8F0] bg-white py-5"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/blog"
            className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
              !activeCategorySlug
                ? "border-[#0A1F44] bg-[#0A1F44] text-white"
                : "border-[#E2E8F0] bg-[#F7F9FC] text-[#1A1A2E] hover:border-[#0A1F44] hover:text-[#0A1F44]"
            }`}
          >
            All Articles
          </Link>
          {categories.map((cat) => {
            const isActive = activeCategorySlug === cat.slug;
            return (
              <Link
                key={cat.id}
                href={`/blog/category/${cat.slug}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "border-[#E8871A] bg-[#E8871A] font-semibold text-white"
                    : "border-[#E2E8F0] bg-[#F7F9FC] text-[#1A1A2E] hover:border-[#0A1F44] hover:text-[#0A1F44]"
                }`}
              >
                <span>{cat.name}</span>
                <span
                  className={`text-xs ${
                    isActive ? "text-white/90" : "text-[#64748B]"
                  }`}
                >
                  ({cat.publishedCount})
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
