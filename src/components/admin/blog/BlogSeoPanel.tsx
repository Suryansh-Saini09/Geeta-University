"use client";

import React from "react";
import { Globe } from "lucide-react";
import { CmsImageField } from "@/components/admin/CmsImageField";

export interface BlogSeoFormValues {
  focusKeyword: string;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  noIndex: boolean;
  noFollow: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string;
  twitterCard: "summary_large_image" | "summary";
}

interface BlogSeoPanelProps {
  articleTitle: string;
  articleSlug: string;
  articleExcerpt: string;
  featuredImageUrl: string;
  values: BlogSeoFormValues;
  onChange: (next: Partial<BlogSeoFormValues>) => void;
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white";

export function BlogSeoPanel({
  articleTitle,
  articleSlug,
  articleExcerpt,
  featuredImageUrl,
  values,
  onChange,
}: BlogSeoPanelProps) {
  const effectiveTitle =
    values.seoTitle.trim() ||
    (articleTitle.trim()
      ? `${articleTitle.trim()} - Geeta University Blog`
      : "Blog Title - Geeta University Blog");

  const effectiveDesc =
    values.seoDescription.trim() ||
    articleExcerpt.trim() ||
    "Add a concise meta description (140–160 characters) to improve search engine click-through rates.";

  const effectiveCanonical =
    values.canonicalUrl.trim() ||
    `https://geetauniversity.edu.in/blog/${articleSlug.trim() || "your-post-slug"}`;

  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
            SEO, Robots &amp; Social Sharing
          </h3>
          <p className="text-xs text-slate-500">
            Leave fields blank to use automatic defaults from title, excerpt, and
            featured image.
          </p>
        </div>
      </div>

      {/* Live Google SERP Preview */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <Globe className="h-3.5 w-3.5" />
          <span>Google Search Result Preview</span>
        </div>
        <p className="truncate text-xs text-emerald-700">{effectiveCanonical}</p>
        <p className="mt-0.5 line-clamp-1 text-base font-medium text-[#1a0dab]">
          {effectiveTitle}
        </p>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
          {effectiveDesc}
        </p>
      </div>

      {/* Core SEO Fields */}
      <div className="grid gap-4">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="focusKeyword"
              className="text-xs font-bold text-[#0A1F44]"
            >
              Focus Keyword
            </label>
            <span className="text-[11px] text-slate-400">
              Primary target keyword
            </span>
          </div>
          <input
            id="focusKeyword"
            type="text"
            maxLength={255}
            value={values.focusKeyword}
            onChange={(e) => onChange({ focusKeyword: e.target.value })}
            placeholder="e.g. best private university in haryana"
            className={inputClass}
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="seoTitle"
              className="text-xs font-bold text-[#0A1F44]"
            >
              SEO Title
            </label>
            <span className="text-[11px] text-slate-400">
              {values.seoTitle.length}/60 recommended
            </span>
          </div>
          <input
            id="seoTitle"
            type="text"
            maxLength={512}
            value={values.seoTitle}
            onChange={(e) => onChange({ seoTitle: e.target.value })}
            placeholder={
              articleTitle ? `${articleTitle} - Geeta University Blog` : "SEO Title"
            }
            className={inputClass}
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="seoDescription"
              className="text-xs font-bold text-[#0A1F44]"
            >
              Meta Description
            </label>
            <span className="text-[11px] text-slate-400">
              {values.seoDescription.length}/160 recommended
            </span>
          </div>
          <textarea
            id="seoDescription"
            rows={3}
            maxLength={2000}
            value={values.seoDescription}
            onChange={(e) => onChange({ seoDescription: e.target.value })}
            placeholder={articleExcerpt || "Enter search engine meta description..."}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="canonicalUrl"
            className="mb-1 block text-xs font-bold text-[#0A1F44]"
          >
            Canonical URL Override (optional)
          </label>
          <input
            id="canonicalUrl"
            type="text"
            maxLength={512}
            value={values.canonicalUrl}
            onChange={(e) => onChange({ canonicalUrl: e.target.value })}
            placeholder={`https://geetauniversity.edu.in/blog/${articleSlug || "slug"}`}
            className={inputClass}
          />
        </div>

        <div className="flex flex-wrap gap-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <label className="inline-flex items-center gap-2 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={values.noIndex}
              onChange={(e) => onChange({ noIndex: e.target.checked })}
              className="accent-[#E8871A]"
            />
            <span>
              <strong>noindex</strong> — Exclude from search engines &amp; sitemap
            </span>
          </label>
          <label className="inline-flex items-center gap-2 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={values.noFollow}
              onChange={(e) => onChange({ noFollow: e.target.checked })}
              className="accent-[#E8871A]"
            />
            <span>
              <strong>nofollow</strong> — Do not follow outbound links
            </span>
          </label>
        </div>
      </div>

      {/* Open Graph & Twitter Overrides */}
      <details className="rounded-lg border border-slate-200 bg-slate-50/40 p-4">
        <summary className="cursor-pointer text-xs font-bold text-[#0A1F44]">
          Open Graph &amp; Twitter Card Overrides
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Open Graph Title
            </label>
            <input
              type="text"
              maxLength={512}
              value={values.ogTitle}
              onChange={(e) => onChange({ ogTitle: e.target.value })}
              placeholder={effectiveTitle}
              className={inputClass}
            />
          </div>
          <div>
            <CmsImageField
              label="Open Graph Image (og:image)"
              value={values.ogImageUrl}
              onChange={(url) => onChange({ ogImageUrl: url })}
              contentArea="seo"
              section="blog"
              profile="banner"
              placeholder={featuredImageUrl || "Select or upload a social sharing image..."}
              compact
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Open Graph Description
            </label>
            <textarea
              rows={2}
              maxLength={2000}
              value={values.ogDescription}
              onChange={(e) => onChange({ ogDescription: e.target.value })}
              placeholder={effectiveDesc}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Twitter Title
            </label>
            <input
              type="text"
              maxLength={512}
              value={values.twitterTitle}
              onChange={(e) => onChange({ twitterTitle: e.target.value })}
              placeholder={values.ogTitle || effectiveTitle}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Twitter Card Type
            </label>
            <select
              value={values.twitterCard}
              onChange={(e) =>
                onChange({
                  twitterCard:
                    e.target.value === "summary"
                      ? "summary"
                      : "summary_large_image",
                })
              }
              className={inputClass}
            >
              <option value="summary_large_image">Summary Large Image</option>
              <option value="summary">Summary</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Twitter Description
            </label>
            <textarea
              rows={2}
              maxLength={2000}
              value={values.twitterDescription}
              onChange={(e) => onChange({ twitterDescription: e.target.value })}
              placeholder={values.ogDescription || effectiveDesc}
              className={inputClass}
            />
          </div>
        </div>
      </details>
    </section>
  );
}
