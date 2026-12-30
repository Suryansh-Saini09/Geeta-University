import { List } from "lucide-react";
import type { BlogHeadingItem } from "@/lib/security/blogHtmlSanitizer";

interface BlogTableOfContentsProps {
  headings: BlogHeadingItem[];
  variant?: "mobile" | "desktop";
}

function buildNumberedHeadings(headings: BlogHeadingItem[]) {
  let h2 = 0;
  let h3 = 0;
  let h4 = 0;

  return headings.map((h) => {
    if (h.level <= 2) {
      h2 += 1;
      h3 = 0;
      h4 = 0;
      return { ...h, number: `${h2}.` };
    }
    if (h.level === 3) {
      if (h2 === 0) h2 = 1;
      h3 += 1;
      h4 = 0;
      return { ...h, number: `${h2}.${h3}` };
    }
    if (h2 === 0) h2 = 1;
    if (h3 === 0) h3 = 1;
    h4 += 1;
    return { ...h, number: `${h2}.${h3}.${h4}` };
  });
}

function TocLinkList({ headings }: { headings: BlogHeadingItem[] }) {
  const numberedHeadings = buildNumberedHeadings(headings);

  return (
    <ol className="list-none space-y-1.5 pl-1 text-sm leading-relaxed text-[#0066CC]">
      {numberedHeadings.map((h) => (
        <li
          key={h.id}
          className={h.level === 3 ? "ml-4" : h.level === 4 ? "ml-8" : ""}
        >
          <a
            href={`#${h.id}`}
            className="text-[#0066CC] transition-colors hover:text-[#004499] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC]"
          >
            <span className="mr-1.5 font-medium">{h.number}</span>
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
