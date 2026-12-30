import { List } from "lucide-react";
import type { BlogHeadingItem } from "@/lib/security/blogHtmlSanitizer";

interface BlogTableOfContentsProps {
  headings: BlogHeadingItem[];
  variant?: "mobile" | "desktop";
}

function TocLinkList({ headings }: { headings: BlogHeadingItem[] }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[#0066CC]">
      {headings.map((h) => (
        <li
          key={h.id}
          className={h.level === 3 ? "ml-3.5" : h.level === 4 ? "ml-7" : ""}
        >
          <a
            href={`#${h.id}`}
            className="text-[#0066CC] transition-colors hover:text-[#004499] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC]"
          >
            {h.text}
          </a>
        </li>
      ))}
    </ol>
  );
}

export default function BlogTableOfContents({
  headings,
}: BlogTableOfContentsProps) {
  if (headings.length < 2) return null;

  return (
    <details
      open
      className="mb-8 rounded-lg border border-slate-300 bg-white p-4 shadow-xs"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-lg font-bold text-[#0A1F44]">
        <span>Table of Content</span>
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100"
          aria-hidden="true"
        >
          <List className="h-4 w-4" />
        </span>
      </summary>
      <nav aria-label="Table of Content" className="mt-3 pt-1">
        <TocLinkList headings={headings} />
      </nav>
    </details>
  );
}
