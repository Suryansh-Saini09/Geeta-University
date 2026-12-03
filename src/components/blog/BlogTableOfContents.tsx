import { ChevronDown, List } from "lucide-react";
import type { BlogHeadingItem } from "@/lib/security/blogHtmlSanitizer";

interface BlogTableOfContentsProps {
  headings: BlogHeadingItem[];
  variant: "mobile" | "desktop";
}

function TocLinkList({ headings }: { headings: BlogHeadingItem[] }) {
  return (
    <ol className="space-y-2 text-sm leading-snug">
      {headings.map((h) => (
        <li
          key={h.id}
          className={h.level === 3 ? "pl-3.5" : h.level === 4 ? "pl-7" : ""}
        >
          <a
            href={`#${h.id}`}
            className="block rounded-md py-1 text-[#1A1A2E] transition-colors hover:text-[#E8871A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A1F44]"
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
  variant,
}: BlogTableOfContentsProps) {
  if (headings.length < 2) return null;

  if (variant === "mobile") {
    return (
      <details className="mb-8 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-serif text-base font-bold text-[#0A1F44]">
          <span className="inline-flex items-center gap-2">
            <List className="h-4 w-4 text-[#E8871A]" aria-hidden="true" />
            Table of Contents
          </span>
          <ChevronDown className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
        </summary>
        <nav aria-label="Table of contents" className="mt-4 border-t border-[#E2E8F0] pt-3">
          <TocLinkList headings={headings} />
        </nav>
      </details>
    );
  }

  return (
    <aside
      aria-label="Table of contents"
      className="hidden lg:sticky lg:top-32 lg:block lg:self-start"
    >
      <div className="max-h-[calc(100vh-160px)] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
          <List className="h-4 w-4 text-[#E8871A]" aria-hidden="true" />
          <h2 className="font-serif text-base font-bold text-[#0A1F44]">
            On This Page
          </h2>
        </div>
        <nav aria-label="Table of contents">
          <TocLinkList headings={headings} />
        </nav>
      </div>
    </aside>
  );
}
