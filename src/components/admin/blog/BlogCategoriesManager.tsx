"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderTree,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { slugify } from "@/lib/cms/htmlSanitizer";
import {
  deleteBlogCategoryAction,
  saveBlogCategoryAction,
} from "@/features/admin/blogs/taxonomyActions";
import type { AdminBlogTaxonomyRow } from "@/server/services/adminBlogTaxonomies";

interface BlogCategoriesManagerProps {
  categories: AdminBlogTaxonomyRow[];
  canDelete: boolean;
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white";

export function BlogCategoriesManager({
  categories,
  canDelete,
}: BlogCategoriesManagerProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
    setParentId("");
    setSeoTitle("");
    setSeoDescription("");
  };

  const startEdit = (cat: AdminBlogTaxonomyRow) => {
    setEditingId(cat.id);
    setName(cat.name);
    setSlug(cat.slug);
    setSlugTouched(true);
    setDescription(cat.description ?? "");
    setParentId(cat.parentId ?? "");
    setSeoTitle(cat.seoTitle ?? "");
    setSeoDescription(cat.seoDescription ?? "");
    setFeedback(null);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) {
      setSlug(slugify(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveBlogCategoryAction({
        id: editingId,
        name,
        slug,
        description: description || null,
        parentId: parentId || null,
        seoTitle: seoTitle || null,
        seoDescription: seoDescription || null,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to save category.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: res.message || "Category saved.",
      });
      resetForm();
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (cat: AdminBlogTaxonomyRow) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Delete category "${cat.name}"? This action is audited and cannot be undone.`
      )
    ) {
      return;
    }

    setDeletingId(cat.id);
    setFeedback(null);
    try {
      const res = await deleteBlogCategoryAction(cat.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not delete category.",
        });
        return;
      }

      if (editingId === cat.id) resetForm();
      setFeedback({
        type: "success",
        message: res.message || "Category deleted.",
      });
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredCategories = q
    ? categories.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.slug.toLowerCase().includes(q) ||
          (c.description ?? "").toLowerCase().includes(q)
      )
    : categories;

  const availableParents = categories.filter((c) => c.id !== editingId);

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
        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0A1F44]">
              <FolderTree className="h-4 w-4 text-[#E8871A]" />
              <span>{editingId ? "Edit Category" : "Add New Category"}</span>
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
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Admissions & Scholarships"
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
              placeholder="admissions-scholarships"
              className={inputClass}
            />
            <span className="block text-[11px] font-normal text-slate-500">
              Public archive: <code>/blog/category/{slug || "slug"}</code>
            </span>
          </label>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Parent Category</span>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className={inputClass}
            >
              <option value="">None (Top-Level Category)</option>
              {availableParents.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {"— ".repeat(cat.depth)}
                  {cat.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Description</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description shown on category archive pages..."
              className={inputClass}
            />
          </label>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Category Archive SEO (Optional)
            </p>
            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>SEO Title</span>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="Custom archive title tag..."
                className={inputClass}
              />
            </label>
            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>SEO Meta Description</span>
              <textarea
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder="Custom meta description for search engines..."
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
            <span>{editingId ? "Update Category" : "Create Category"}</span>
          </button>
        </form>

        {/* Table Card */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search categories by name or slug..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0A1F44]"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Showing {filteredCategories.length} of {categories.length}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Slug / SEO</th>
                  <th className="px-4 py-3 text-right">Posts</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCategories.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No blog categories match your search.
                    </td>
                  </tr>
                ) : (
                  filteredCategories.map((cat) => {
                    const isProtectedWp =
                      cat.wpTermId !== null || cat.hasTermMeta;
                    const deleteDisabled =
                      !canDelete ||
                      deletingId === cat.id ||
                      cat.totalPostCount > 0 ||
                      cat.childCount > 0 ||
                      isProtectedWp;

                    return (
                      <tr
                        key={cat.id}
                        className={[
                          "transition hover:bg-slate-50/70",
                          editingId === cat.id ? "bg-amber-50/40" : "",
                        ].join(" ")}
                      >
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                            {cat.depth > 0 ? (
                              <span className="text-slate-400">
                                {"— ".repeat(cat.depth)}
                              </span>
                            ) : null}
                            <span>{cat.name}</span>
                            {cat.wpTermId ? (
                              <span
                                title={`Migrated WP Term #${cat.wpTermId}`}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600"
                              >
                                WP
                              </span>
                            ) : null}
                            {cat.isFeaturedCategory ? (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Featured
                              </span>
                            ) : null}
                          </div>
                          {cat.description ? (
                            <p className="mt-0.5 line-clamp-2 max-w-md text-[11px] text-slate-500">
                              {cat.description}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                            {cat.slug}
                          </code>
                          {cat.seoTitle || cat.seoDescription ? (
                            <span className="mt-1 block text-[10px] font-semibold text-emerald-700">
                              Custom SEO set
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-right align-top font-semibold text-slate-700">
                          <Link
                            href={`/admin/blogs?category=${encodeURIComponent(cat.slug)}`}
                            className="hover:text-[#0A1F44] hover:underline"
                          >
                            {cat.publishedPostCount} pub / {cat.totalPostCount} total
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            {cat.publishedPostCount > 0 ? (
                              <Link
                                href={`/blog/category/${cat.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="View public category archive"
                                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0A1F44]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => startEdit(cat)}
                              title="Edit category"
                              className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-bold text-[#0A1F44] hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            {canDelete ? (
                              <button
                                type="button"
                                disabled={deleteDisabled}
                                onClick={() => void handleDelete(cat)}
                                title={
                                  isProtectedWp
                                    ? "Migrated WordPress categories are protected"
                                    : cat.totalPostCount > 0
                                    ? "Reassign posts before deleting"
                                    : cat.childCount > 0
                                    ? "Remove child categories first"
                                    : "Delete category"
                                }
                                className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {deletingId === cat.id ? (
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
