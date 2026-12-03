import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface BlogPaginationProps {
  basePath: string;
  currentPage: number;
  totalPages: number;
}

function pageHref(basePath: string, page: number): string {
  const cleanBase = basePath.replace(/\/+$/, "");
  return page <= 1 ? cleanBase : `${cleanBase}/page/${page}`;
}

function buildPageWindow(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);

  return pages;
}

export default function BlogPagination({
  basePath,
  currentPage,
  totalPages,
}: BlogPaginationProps) {
  if (totalPages <= 1) return null;

  const items = buildPageWindow(currentPage, totalPages);

  return (
    <nav
      aria-label="Blog pagination"
      className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-8 sm:mt-12"
    >
      <div>
        {currentPage > 1 ? (
          <Link
            href={pageHref(basePath, currentPage - 1)}
            rel="prev"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0A1F44] transition-colors hover:border-[#0A1F44] hover:bg-[#F7F9FC]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-2 text-sm font-medium text-slate-400"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </span>
        )}
      </div>

      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        {items.map((item, idx) =>
          item === "ellipsis" ? (
            <li key={`ellipsis-${idx}`} className="px-2 text-sm text-[#64748B]" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={item}>
              {item === currentPage ? (
                <span
                  aria-current="page"
                  className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg bg-[#0A1F44] px-3 text-sm font-bold text-white"
                >
                  {item}
                </span>
              ) : (
                <Link
                  href={pageHref(basePath, item)}
                  className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm font-medium text-[#1A1A2E] transition-colors hover:border-[#0A1F44] hover:text-[#0A1F44]"
                >
                  {item}
                </Link>
              )}
            </li>
          )
        )}
      </ul>

      <div>
        {currentPage < totalPages ? (
          <Link
            href={pageHref(basePath, currentPage + 1)}
            rel="next"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0A1F44] transition-colors hover:border-[#0A1F44] hover:bg-[#F7F9FC]"
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-2 text-sm font-medium text-slate-400"
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}
