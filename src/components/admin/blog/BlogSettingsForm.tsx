"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Image as ImageIcon,
  Loader2,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import { updateBlogSettingsAction } from "@/features/admin/blogs/settingsActions";
import type { AdminBlogSettingsBootstrap } from "@/server/services/adminBlogSettings";
import {
  BlogMediaPickerModal,
  type SelectedBlogMediaPayload,
} from "./BlogMediaPickerModal";

interface BlogSettingsFormProps {
  bootstrap: AdminBlogSettingsBootstrap;
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white";

export function BlogSettingsForm({ bootstrap }: BlogSettingsFormProps) {
  const router = useRouter();
  const initial = bootstrap.settings;

  const [blogTitle, setBlogTitle] = useState(initial.blogTitle);
  const [blogDescription, setBlogDescription] = useState(
    initial.blogDescription ?? ""
  );
  const [postsPerPage, setPostsPerPage] = useState(
    String(initial.postsPerPage)
  );
  const [featuredPostId, setFeaturedPostId] = useState(
    initial.featuredPostId ?? ""
  );
  const [featuredCategoryId, setFeaturedCategoryId] = useState(
    initial.featuredCategoryId ?? ""
  );
  const [heroMediaId, setHeroMediaId] = useState<string | null>(
    initial.heroMediaId
  );
  const [heroMediaUrl, setHeroMediaUrl] = useState(
    initial.heroMediaPreviewUrl ?? ""
  );
  const [heroMediaName, setHeroMediaName] = useState(
    initial.heroMediaFileName ?? ""
  );
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(
    initial.seoDescription ?? ""
  );
  const [ogImageUrl, setOgImageUrl] = useState(initial.ogImageUrl ?? "");

  const [isHeroPickerOpen, setIsHeroPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleHeroSelected = (media: SelectedBlogMediaPayload) => {
    setHeroMediaId(media.blogMediaId);
    setHeroMediaUrl(media.url);
    setHeroMediaName(media.fileName);
    setIsHeroPickerOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const parsedPerPage = Number.parseInt(postsPerPage, 10);
      const res = await updateBlogSettingsAction({
        blogTitle,
        blogDescription: blogDescription || null,
        postsPerPage: Number.isNaN(parsedPerPage) ? 12 : parsedPerPage,
        heroMediaId,
        featuredPostId: featuredPostId || null,
        featuredCategoryId: featuredCategoryId || null,
        seoTitle: seoTitle || null,
        seoDescription: seoDescription || null,
        ogImageUrl: ogImageUrl || null,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not update blog settings.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: res.message || "Blog settings updated.",
      });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const previewTitle =
    seoTitle.trim() ||
    `${blogTitle.trim() || "Geeta University Blog"}: Courses, Admissions & Career Guides`;
  const previewDesc =
    seoDescription.trim() ||
    blogDescription.trim() ||
    "Explore the Geeta University blog for expert insights on courses, admissions, exam results, and career paths across engineering, management, law, and more.";

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={[
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          ].join(" ")}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "error" ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current/70 hover:text-current"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Main Settings */}
        <div className="space-y-6 lg:col-span-7">
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="border-b border-slate-100 pb-3 font-serif text-lg font-bold text-[#0A1F44]">
              Blog Identity &amp; Pagination
            </h3>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Blog Title *</span>
              <input
                type="text"
                required
                value={blogTitle}
                onChange={(e) => setBlogTitle(e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Blog Description / Intro Copy</span>
              <textarea
                rows={3}
                value={blogDescription}
                onChange={(e) => setBlogDescription(e.target.value)}
                placeholder="Displayed as the lead subtitle on /blog when no custom SEO meta description overrides it..."
                className={inputClass}
              />
            </label>

            <label className="block max-w-xs space-y-1 text-xs font-semibold text-slate-700">
              <span>Posts Per Archive Page (1 – 48) *</span>
              <input
                type="number"
                min={1}
                max={48}
                required
                value={postsPerPage}
                onChange={(e) => setPostsPerPage(e.target.value)}
                className={inputClass}
              />
            </label>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 border-b border-slate-100 pb-3 font-serif text-lg font-bold text-[#0A1F44]">
              <Sparkles className="h-4 w-4 text-[#E8871A]" />
              <span>Featured Blog Curation</span>
            </h3>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Featured Spotlight Article (Published posts only)</span>
              <select
                value={featuredPostId}
                onChange={(e) => setFeaturedPostId(e.target.value)}
                className={inputClass}
              >
                <option value="">None (Show chronological feed only)</option>
                {bootstrap.publishedPosts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} (/{p.slug})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Featured Category</span>
              <select
                value={featuredCategoryId}
                onChange={(e) => setFeaturedCategoryId(e.target.value)}
                className={inputClass}
              >
                <option value="">None</option>
                {bootstrap.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.postCount} published)
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2 text-xs font-semibold text-slate-700">
              <span>Blog Index Hero / Default Open Graph Media</span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-20 w-36 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  {heroMediaUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={heroMediaUrl}
                      alt={heroMediaName || "Hero preview"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1.5">
                  {heroMediaName ? (
                    <p className="text-xs font-bold text-slate-800">
                      {heroMediaName}
                    </p>
                  ) : (
                    <p className="text-xs font-normal text-slate-500">
                      No hero media selected.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsHeroPickerOpen(true)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0A1F44] hover:bg-slate-50"
                    >
                      Select Blog Media
                    </button>
                    {heroMediaId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setHeroMediaId(null);
                          setHeroMediaUrl("");
                          setHeroMediaName("");
                        }}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right SEO & Migration Reference */}
        <div className="space-y-6 lg:col-span-5">
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 border-b border-slate-100 pb-3 font-serif text-lg font-bold text-[#0A1F44]">
              <Globe className="h-4 w-4 text-[#E8871A]" />
              <span>Blog Index (`/blog`) SEO Metadata</span>
            </h3>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span className="flex justify-between">
                <span>SEO Title Override</span>
                <span className="font-normal text-slate-400">
                  {seoTitle.length}/60 recommended
                </span>
              </span>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="Geeta University Blog: Courses, Admissions & Career Guides"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span className="flex justify-between">
                <span>SEO Meta Description</span>
                <span className="font-normal text-slate-400">
                  {seoDescription.length}/160 recommended
                </span>
              </span>
              <textarea
                rows={3}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Explicit OG Social Image URL (Optional)</span>
              <input
                type="text"
                value={ogImageUrl}
                onChange={(e) => setOgImageUrl(e.target.value)}
                placeholder="/blog/wp-content/uploads/... (defaults to Hero Media above)"
                className={inputClass}
              />
            </label>

            {/* SERP Snippet Preview */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Search Engine Preview
              </p>
              <p className="text-xs text-emerald-800">
                https://geetauniversity.edu.in/blog
              </p>
              <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-blue-800">
                {previewTitle}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                {previewDesc}
              </p>
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600">
            <p className="font-bold text-slate-800">
              Preserved Legacy Migration Reference
            </p>
            <p>
              Legacy WordPress Origin:{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-slate-800">
                {initial.legacySiteUrl || "Not recorded"}
              </code>
            </p>
            <p className="text-[11px] text-slate-500">
              Public `/blog` canonicals stay pinned to{" "}
              <code>https://geetauniversity.edu.in/blog</code> regardless of
              historical WordPress origin metadata.
            </p>
          </section>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0A1F44] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1A3A6B] disabled:opacity-50"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{isSaving ? "Saving Settings..." : "Save Blog Settings"}</span>
          </button>
        </div>
      </div>

      <BlogMediaPickerModal
        isOpen={isHeroPickerOpen}
        purpose="featured"
        onClose={() => setIsHeroPickerOpen(false)}
        onSelect={handleHeroSelected}
      />
    </form>
  );
}
