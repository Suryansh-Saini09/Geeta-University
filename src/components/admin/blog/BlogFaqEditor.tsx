"use client";

import React from "react";
import { HelpCircle, Plus, Trash2 } from "lucide-react";
import type { BlogFaqInput } from "@/validations/blog";

interface BlogFaqEditorProps {
  faqs: BlogFaqInput[];
  onChange: (next: BlogFaqInput[]) => void;
}

export function BlogFaqEditor({ faqs, onChange }: BlogFaqEditorProps) {
  const addFaq = () => {
    onChange([...faqs, { question: "", answerHtml: "" }]);
  };

  const updateFaq = (index: number, patch: Partial<BlogFaqInput>) => {
    const next = faqs.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChange(next);
  };

  const removeFaq = (index: number) => {
    onChange(faqs.filter((_, idx) => idx !== index));
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-[#E8871A]" />
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
              Frequently Asked Questions (FAQ Schema)
            </h3>
            <p className="text-xs text-slate-500">
              Saved into <code>FAQPage</code> structured data for public FAQ
              accordions and Google rich results.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={addFaq}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0A1F44] hover:bg-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add FAQ</span>
        </button>
      </div>

      {faqs.length === 0 ? (
        <p className="text-xs text-slate-500">
          No FAQs configured on this article yet.
        </p>
      ) : (
        <div className="space-y-3">
          {faqs.map((item, idx) => (
            <div
              key={idx}
              className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-slate-400">
                  Question #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeFaq(idx)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove</span>
                </button>
              </div>
              <input
                type="text"
                value={item.question}
                onChange={(e) => updateFaq(idx, { question: e.target.value })}
                placeholder="Enter question..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0A1F44]"
              />
              <textarea
                rows={2}
                value={item.answerHtml}
                onChange={(e) =>
                  updateFaq(idx, { answerHtml: e.target.value })
                }
                placeholder="Enter answer (supports basic HTML like <p>, <strong>, <a href='...'>)..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0A1F44]"
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
