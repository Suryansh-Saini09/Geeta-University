import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { BlogBreadcrumbItem } from "@/lib/blog/blogStructuredData";

interface BlogBreadcrumbsProps {
  items: BlogBreadcrumbItem[];
  variant?: "light" | "dark";
}

export default function BlogBreadcrumbs({
  items,
  variant = "light",
}: BlogBreadcrumbsProps) {
  if (!items.length) return null;

  const isDark = variant === "dark";

  return (
    <nav
      aria-label="Breadcrumb"
      className={`flex flex-wrap items-center gap-1.5 text-xs sm:text-sm ${
        isDark ? "text-slate-300" : "text-[#64748B]"
      }`}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.name}-${idx}`} className="inline-flex items-center gap-1.5">
            {idx > 0 && (
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 ${
                  isDark ? "text-slate-400" : "text-slate-400"
                }`}
                aria-hidden="true"
              />
            )}
            {item.href && !isLast ? (
              <Link
                href={item.href}
                className={`transition-colors ${
                  isDark
                    ? "hover:text-white"
                    : "hover:text-[#0A1F44]"
                }`}
              >
                {item.name}
              </Link>
            ) : (
              <span
                aria-current={isLast ? "page" : undefined}
                className={`line-clamp-1 font-medium ${
                  isDark ? "text-[#F5A623]" : "text-[#0A1F44]"
                }`}
              >
                {item.name}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
