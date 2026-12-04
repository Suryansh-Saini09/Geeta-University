"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitMerge,
  Loader2,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { slugify } from "@/lib/cms/htmlSanitizer";
import {
  deleteBlogTagAction,
  mergeBlogTagsAction,
  saveBlogTagAction,
} from "@/features/admin/blogs/taxonomyActions";
import type { AdminBlogTaxonomyRow } from "@/server/services/adminBlogTaxonomies";

interface BlogTagsManagerProps {
  tags: AdminBlogTaxonomyRow[];
  canDelete: boolean;
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white";

export function BlogTagsManager({ tags, canDelete }: BlogTagsManagerProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Merge state (ADMIN/SUPER_ADMIN)
  const [mergeSourceId, setMergeSourceId] = useState("");
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [isMerging, setIsMerging] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setDescription("");
    setSeoTitle("");
    setSeoDescription("");
  };

  const startEdit = (tag: AdminBlogTaxonomyRow) => {
    setEditingId(tag.id);
    setName(tag.name);
    setSlug(tag.slug);
    setSlugTouched(true);
    setDescription(tag.description ?? "");
    setSeoTitle(tag.seoTitle ?? "");
    setSeoDescription(tag.seoDescription ?? "");
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveBlogTagAction({
        id: editingId,
        name,
        slug,
        description: description || null,
        seoTitle: seoTitle || null,
        seoDescription: seoDescription || null,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to save tag.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: res.message || "Tag saved.",
      });
      resetForm();
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDelete || !mergeSourceId || !mergeTargetId) return;
    const src = tags.find((t) => t.id === mergeSourceId);
    const dst = tags.find((t) => t.id === mergeTargetId);
    if (!src || !dst) return;

    if (
      !window.confirm(
        `Merge tag "#${src.name}" (${src.totalPostCount} posts) into "#${dst.name}"? Post assignments move to the target tag and the source tag link will be removed.`
      )
    ) {
      return;
    }

    setIsMerging(true);
    setFeedback(null);
    try {
      const res = await mergeBlogTagsAction({
        sourceId: mergeSourceId,
        targetId: mergeTargetId,
      });
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not merge tags.",
        });
        return;
      }

      setMergeSourceId("");
      setMergeTargetId("");
      setFeedback({
        type: "success",
        message: res.message || "Tags merged successfully.",
      });
      router.refresh();
    } finally {
      setIsMerging(false);
    }
  };

  const handleDelete = async (tag: AdminBlogTaxonomyRow) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Delete unused tag "#${tag.name}"? This action is audited.`
      )
    ) {
      return;
    }

    setDeletingId(tag.id);
    setFeedback(null);
    try {
      const res = await deleteBlogTagAction(tag.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not delete tag.",
        });
        return;
      }

      if (editingId === tag.id) resetForm();
      setFeedback({
        type: "success",
        message: res.message || "Tag deleted.",
      });
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredTags = q
    ? tags.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          (t.description ?? "").toLowerCase().includes(q)
      )
    : tags;

  return (
    <div className="space-y-5">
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
        {/* Left column: Add/Edit + Merge */}
        <div className="space-y-5 lg:col-span-4">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0A1F44]">
                <Tag className="h-4 w-4 text-[#E8871A]" />
                <span>{editingId ? "Edit Tag" : "Add New Tag"}</span>
              </h3>
              {editingId ? (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-slate-500 hover:text-[#0A1F44]"
                >
                  Cancel Edit
                </button>
              ) : null}
            </div>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Name *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                placeholder="e.g. Placement Drives"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>URL Slug *</span>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="placement-drives"
                className={inputClass}
              />
              <span className="block text-[11px] font-normal text-slate-500">
                Public archive: <code>/blog/tag/{slug || "slug"}</code>{" "}
                (kept <code>noindex, follow</code> per SEO policy)
              </span>
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Description</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional editorial note or archive description..."
                className={inputClass}
              />
            </label>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Archive Labels (Optional)
              </p>
              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>SEO Title</span>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>SEO Description</span>
                <textarea
                  rows={2}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1A3A6B] disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : editingId ? (
                <Pencil className="h-3.5 w-3.5" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{editingId ? "Update Tag" : "Create Tag"}</span>
            </button>
          </form>

          {canDelete && tags.length >= 2 ? (
            <form
              onSubmit={handleMerge}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3 className="flex items-center gap-2 font-serif text-base font-bold text-[#0A1F44]">
                <GitMerge className="h-4 w-4 text-[#E8871A]" />
                <span>Merge Duplicate Tags</span>
              </h3>
              <p className="text-xs leading-relaxed text-slate-600">
                Reassign all post links from a duplicate source tag into a
                canonical target tag without losing post associations.
              </p>

              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Source Tag (will be removed)</span>
                <select
                  required
                  value={mergeSourceId}
                  onChange={(e) => setMergeSourceId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select source tag...</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.name} ({t.totalPostCount} posts)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Target Tag (posts keep this tag)</span>
                <select
                  required
                  value={mergeTargetId}
                  onChange={(e) => setMergeTargetId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select target tag...</option>
                  {tags
                    .filter((t) => t.id !== mergeSourceId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        #{t.name} ({t.totalPostCount} posts)
                      </option>
                    ))}
                </select>
              </label>

              <button
                type="submit"
                disabled={isMerging || !mergeSourceId || !mergeTargetId}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {isMerging ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitMerge className="h-3.5 w-3.5" />
                )}
                <span>Merge Into Target Tag</span>
              </button>
            </form>
          ) : null}
        </div>

        {/* Right column: Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tags by name or slug..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0A1F44]"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Showing {filteredTags.length} of {tags.length}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Tag Name</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3 text-right">Posts</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTags.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No blog tags match your search.
                    </td>
                  </tr>
                ) : (
                  filteredTags.map((tag) => {
                    const isProtectedWp =
                      tag.wpTermId !== null || tag.hasTermMeta;
                    const deleteDisabled =
                      !canDelete ||
                      deletingId === tag.id ||
                      tag.totalPostCount > 0 ||
                      isProtectedWp;

                    return (
                      <tr
                        key={tag.id}
                        className={[
                          "transition hover:bg-slate-50/70",
                          editingId === tag.id ? "bg-amber-50/40" : "",
                        ].join(" ")}
                      >
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                            <span>#{tag.name}</span>
                            {tag.wpTermId ? (
                              <span
                                title={`Migrated WP Term #${tag.wpTermId}`}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600"
                              >
                                WP
                              </span>
                            ) : null}
                          </div>
                          {tag.description ? (
                            <p className="mt-0.5 line-clamp-2 max-w-md text-[11px] text-slate-500">
                              {tag.description}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                            {tag.slug}
                          </code>
                        </td>
                        <td className="px-4 py-3 text-right align-top font-semibold text-slate-700">
                          <Link
                            href={`/admin/blogs?tag=${encodeURIComponent(tag.slug)}`}
                            className="hover:text-[#0A1F44] hover:underline"
                          >
                            {tag.publishedPostCount} pub / {tag.totalPostCount} total
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            {tag.publishedPostCount > 0 ? (
                              <Link
                                href={`/blog/tag/${tag.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="View public tag archive"
                                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0A1F44]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => startEdit(tag)}
                              className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-bold text-[#0A1F44] hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            {canDelete ? (
                              <button
                                type="button"
                                disabled={deleteDisabled}
                                onClick={() => void handleDelete(tag)}
                                title={
                                  isProtectedWp
                                    ? "Migrated WordPress tags cannot be deleted directly (use Merge instead)"
                                    : tag.totalPostCount > 0
                                    ? "Merge or detach posts before deleting"
                                    : "Delete tag"
                                }
                                className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {deletingId === tag.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
