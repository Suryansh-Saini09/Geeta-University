import { ChevronDown, HelpCircle } from "lucide-react";
import type { BlogFaqItem } from "@/lib/blog/blogContent";

interface BlogFAQProps {
  faqs: BlogFaqItem[];
}

export default function BlogFAQ({ faqs }: BlogFAQProps) {
  if (!faqs.length) return null;

  return (
    <section
      aria-labelledby="blog-faq-heading"
      className="mt-12 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="mb-6 flex items-center gap-2.5">
        <HelpCircle className="h-5 w-5 text-[#E8871A]" aria-hidden="true" />
        <h2
          id="blog-faq-heading"
          className="font-serif text-2xl font-bold text-[#0A1F44]"
        >
          Frequently Asked Questions
        </h2>
      </div>

      <div className="divide-y divide-[#E2E8F0]">
        {faqs.map((faq, idx) => (
          <details
            key={`${idx}-${faq.question.slice(0, 32)}`}
            className="group py-4 first:pt-0 last:pb-0"
          >
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-serif text-lg font-bold leading-snug text-[#0A1F44] transition-colors hover:text-[#E8871A]">
              <span>{faq.question}</span>
              <ChevronDown
                className="mt-1 h-5 w-5 shrink-0 text-[#64748B] transition-transform duration-200 group-open:rotate-180 group-open:text-[#E8871A]"
                aria-hidden="true"
              />
            </summary>
            <div
              className="mt-3 text-base leading-relaxed text-[#475569]"
              dangerouslySetInnerHTML={{ __html: faq.answerHtml }}
            />
          </details>
        ))}
      </div>
    </section>
  );
}
