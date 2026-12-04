"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BlogMediaCopyStatus } from "@prisma/client";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  Image as ImageIcon,
  Info,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  deleteBlogMediaAction,
  inspectBlogMediaUsageAction,
  updateBlogMediaMetadataAction,
  uploadBlogMediaAction,
} from "@/features/admin/blogs/mediaActions";
import type {
  AdminBlogMediaManagerItem,
  BlogMediaLibraryFilter,
  BlogMediaUsageInspectionResult,
} from "@/server/media/blogAdminMediaService";

interface BlogMediaLibraryManagerProps {
  query: string;
  filter: BlogMediaLibraryFilter;
  stats: {
    totalCount: number;
    readyCount: number;
    cmsUploadsCount: number;
    legacyCount: number;
    missingCount: number;
  };
  items: AdminBlogMediaManagerItem[];
  page: number;
  totalCount: number;
  totalPages: number;
  canDelete: boolean;
}

const FILTER_OPTIONS: Array<{
  key: BlogMediaLibraryFilter;
  label: string;
}> = [
  { key: "all", label: "All Media" },
  { key: "cms", label: "New CMS Uploads" },
  { key: "legacy", label: "Migrated WordPress" },
  { key: "missing", label: "Missing Source" },
];

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function BlogMediaLibraryManager({
  query,
  filter,
  stats,
  items,
  page,
  totalCount,
  totalPages,
  canDelete,
}: BlogMediaLibraryManagerProps) {
  const router = useRouter();
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingItem, setEditingItem] =
    useState<AdminBlogMediaManagerItem | null>(null);
  const [editAlt, setEditAlt] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  const [usageModalItem, setUsageModalItem] =
    useState<AdminBlogMediaManagerItem | null>(null);
  const [usageResult, setUsageResult] =
    useState<BlogMediaUsageInspectionResult | null>(null);
  const [isCheckingUsage, setIsCheckingUsage] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const buildPageUrl = (
    nextFilter: BlogMediaLibraryFilter,
    nextQuery: string,
    nextPage: number
  ) => {
    const sp = new URLSearchParams();
    if (nextFilter !== "all") sp.set("filter", nextFilter);
    if (nextQuery.trim()) sp.set("q", nextQuery.trim());
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return `/admin/blogs/media${qs ? `?${qs}` : ""}`;
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    setIsUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.set("file", uploadFile);
      fd.set("purpose", "content");
      if (uploadAlt.trim()) fd.set("altText", uploadAlt.trim());
      if (uploadCaption.trim()) fd.set("caption", uploadCaption.trim());

      const res = await uploadBlogMediaAction(fd);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to upload blog image.",
        });
        return;
      }

      setUploadFile(null);
      setUploadAlt("");
      setUploadCaption("");
      setFeedback({
        type: "success",
        message: `Uploaded & optimized "${res.media?.fileName ?? "image"}" to blog media library.`,
      });
      router.refresh();
    } finally {
      setIsUploading(false);
    }
  };

  const openMetadataEditor = (item: AdminBlogMediaManagerItem) => {
    setEditingItem(item);
    setEditAlt(item.altText ?? "");
    setEditCaption(item.caption ?? "");
    setEditDescription(item.description ?? "");
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    setIsSavingMeta(true);
    setFeedback(null);
    try {
      const res = await updateBlogMediaMetadataAction({
        id: editingItem.id,
        altText: editAlt || null,
        caption: editCaption || null,
        description: editDescription || null,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not update media metadata.",
        });
        return;
      }

      setEditingItem(null);
      setFeedback({
        type: "success",
        message: res.message || "Media metadata updated.",
      });
      router.refresh();
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleInspectUsage = async (item: AdminBlogMediaManagerItem) => {
    setUsageModalItem(item);
    setUsageResult(null);
    setIsCheckingUsage(true);
    try {
      const res = await inspectBlogMediaUsageAction(item.id);
      setUsageResult(res);
    } finally {
      setIsCheckingUsage(false);
    }
  };

  const handleCopyPath = async (item: AdminBlogMediaManagerItem) => {
    const pathToCopy = item.previewUrl || item.publicPath || "";
    if (!pathToCopy) return;
    try {
      await navigator.clipboard.writeText(pathToCopy);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDelete = async (item: AdminBlogMediaManagerItem) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Delete unused CMS blog media "${item.fileName}"? This permanently removes the DB record and unreferenced CMS file.`
      )
    ) {
      return;
    }

    setDeletingId(item.id);
    setFeedback(null);
    try {
      const res = await deleteBlogMediaAction(item.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not delete media item.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: res.message || "Media item deleted.",
      });
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Assets
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#0A1F44]">
            {stats.totalCount.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Verified / Ready
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-emerald-900">
            {stats.readyCount.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            CMS Uploads
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-blue-900">
            {stats.cmsUploadsCount.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Migrated WP
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-slate-900">
            {stats.legacyCount.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Missing Source
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-amber-900">
            {stats.missingCount.toLocaleString()}
          </p>
        </div>
      </div>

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

      {/* Upload Box */}
      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-end gap-4">
          <label className="min-w-[230px] flex-1 space-y-1 text-xs font-semibold text-slate-700">
            <span>Upload Blog Image (JPEG, PNG, WebP, GIF, SVG · Max 15 MB)</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
              onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0A1F44] file:px-3 file:py-1 file:text-xs file:font-bold file:text-white"
            />
          </label>

          <label className="min-w-[180px] flex-1 space-y-1 text-xs font-semibold text-slate-700">
            <span>Alt Text (SEO)</span>
            <input
              type="text"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="Describe the visual content..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white"
            />
          </label>

          <label className="min-w-[180px] flex-1 space-y-1 text-xs font-semibold text-slate-700">
            <span>Caption (Optional)</span>
            <input
              type="text"
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
              placeholder="Optional display caption..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white"
            />
          </label>

          <button
            type="submit"
            disabled={!uploadFile || isUploading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1A3A6B] disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>{isUploading ? "Optimizing..." : "Upload WebP"}</span>
          </button>
        </div>
      </form>

      {/* Filter & Search Bar */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <Link
                  key={opt.key}
                  href={buildPageUrl(opt.key, query, 1)}
                  className={[
                    "rounded-lg px-3 py-1.5 text-xs font-bold transition",
                    active
                      ? "bg-[#0A1F44] text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-600 hover:text-[#0A1F44]",
                  ].join(" ")}
                >
                  {opt.label}
                </Link>
              );
            })}
          </div>

          <form
            method="GET"
            action="/admin/blogs/media"
            className="flex min-w-[240px] flex-1 items-center gap-2 sm:max-w-sm"
          >
            {filter !== "all" ? (
              <input type="hidden" name="filter" value={filter} />
            ) : null}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                name="q"
                defaultValue={query}
                placeholder="Search file, alt text, or path..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-[#0A1F44]"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Search
            </button>
          </form>
        </div>

        {/* Grid */}
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
            No blog media items matched the selected filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => {
              const isWp = item.wpAttachmentId !== null;
              const isMissing =
                item.copyStatus === BlogMediaCopyStatus.MISSING_SOURCE;
              const canSafeDelete =
                canDelete &&
                !isWp &&
                item.featuredPostCount === 0 &&
                item.usedAsHeroCount === 0 &&
                deletingId !== item.id;

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                >
                  <div className="relative aspect-[16/10] w-full bg-slate-100">
                    {item.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.previewUrl}
                        alt={item.altText || item.fileName}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-1 text-amber-700">
                        <FileWarning className="h-7 w-7" />
                        <span className="text-[11px] font-bold">
                          {item.copyStatus}
                        </span>
                      </div>
                    )}

                    <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                      <span
                        className={[
                          "rounded px-1.5 py-0.5 text-[10px] font-bold shadow-2xs",
                          isWp
                            ? "bg-slate-900/80 text-white"
                            : "bg-blue-700/90 text-white",
                        ].join(" ")}
                      >
                        {isWp ? `WP #${item.wpAttachmentId}` : "CMS Upload"}
                      </span>
                      {isMissing ? (
                        <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Missing Source
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2 p-3 text-xs">
                    <div className="space-y-1">
                      <p
                        className="truncate font-bold text-slate-900"
                        title={item.fileName}
                      >
                        {item.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.width && item.height
                          ? `${item.width}×${item.height}`
                          : "—×—"}{" "}
                        · {formatBytes(item.sizeBytes)}
                      </p>
                      <p className="truncate text-[11px] text-slate-600">
                        Alt:{" "}
                        {item.altText ? (
                          <span className="text-slate-800">{item.altText}</span>
                        ) : (
                          <span className="italic text-amber-700">Missing</span>
                        )}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        Featured in {item.featuredPostCount} post
                        {item.featuredPostCount === 1 ? "" : "s"}
                        {item.usedAsHeroCount > 0 ? " · Index Hero" : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => openMetadataEditor(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-bold text-[#0A1F44] hover:bg-slate-50"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleInspectUsage(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Info className="h-3 w-3" />
                        <span>Usage</span>
                      </button>

                      {item.previewUrl ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyPath(item)}
                          title="Copy public image path"
                          className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : null}

                      {canDelete ? (
                        <button
                          type="button"
                          disabled={!canSafeDelete}
                          onClick={() => void handleDelete(item)}
                          title={
                            isWp
                              ? "Migrated WordPress media is protected"
                              : item.featuredPostCount > 0 || item.usedAsHeroCount > 0
                              ? "Referenced media cannot be deleted"
                              : "Delete unused CMS media"
                          }
                          className="ml-auto rounded-md border border-rose-200 p-1 text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages} ({totalCount.toLocaleString()} items)
            </span>
            <div className="flex gap-2">
              {page > 1 ? (
                <Link
                  href={buildPageUrl(filter, query, page - 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1 font-bold text-[#0A1F44] hover:bg-slate-50"
                >
                  Previous
                </Link>
              ) : null}
              {page < totalPages ? (
                <Link
                  href={buildPageUrl(filter, query, page + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1 font-bold text-[#0A1F44] hover:bg-slate-50"
                >
                  Next
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* Edit Metadata Modal */}
      {editingItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Blog Media Metadata"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveMetadata}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0A1F44]">
                <ImageIcon className="h-4 w-4 text-[#E8871A]" />
                <span>Edit Image Metadata</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="truncate text-xs font-semibold text-slate-500">
              {editingItem.fileName}
            </p>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Alt Text</span>
              <input
                type="text"
                value={editAlt}
                onChange={(e) => setEditAlt(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A1F44]"
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Caption</span>
              <textarea
                rows={2}
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A1F44]"
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Description</span>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A1F44]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingMeta}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A3A6B] disabled:opacity-50"
              >
                {isSavingMeta ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span>Save Metadata</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Usage Modal */}
      {usageModalItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspect Blog Media Usage"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                Usage Inspector
              </h3>
              <button
                type="button"
                onClick={() => setUsageModalItem(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="truncate text-xs font-bold text-slate-700">
              {usageModalItem.fileName}
            </p>

            {isCheckingUsage || !usageResult ? (
              <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Scanning blog posts and settings...</span>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {usageResult.isProtectedWpMedia ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                    Protected migrated WordPress attachment (WP #
                    {usageModalItem.wpAttachmentId}).
                  </p>
                ) : null}

                {usageResult.usedAsHeroSettings ? (
                  <p className="rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-blue-900">
                    Currently assigned as <strong>Blog Index Hero Media</strong>{" "}
                    in Blog Settings.
                  </p>
                ) : null}

                <div>
                  <p className="font-bold text-slate-700">
                    Featured Image In ({usageResult.featuredInPosts.length} post
                    {usageResult.featuredInPosts.length === 1 ? "" : "s"}):
                  </p>
                  {usageResult.featuredInPosts.length === 0 ? (
                    <p className="mt-1 text-slate-500">None</p>
                  ) : (
                    <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto rounded border border-slate-100 p-2">
                      {usageResult.featuredInPosts.map((p) => (
                        <li key={p.id}>
                          <Link
                            href={`/admin/blogs/${p.id}/edit`}
                            className="font-medium text-[#0A1F44] hover:underline"
                          >
                            {p.title}
                          </Link>{" "}
                          <span className="text-[10px] text-slate-400">
                            ({p.status})
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="font-bold text-slate-700">
                    Embedded Inside Content HTML ({usageResult.inlineContentPosts.length}{" "}
                    post{usageResult.inlineContentPosts.length === 1 ? "" : "s"}):
                  </p>
                  {usageResult.inlineContentPosts.length === 0 ? (
                    <p className="mt-1 text-slate-500">None detected</p>
                  ) : (
                    <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto rounded border border-slate-100 p-2">
                      {usageResult.inlineContentPosts.map((p) => (
                        <li key={p.id}>
                          <Link
                            href={`/admin/blogs/${p.id}/edit`}
                            className="font-medium text-[#0A1F44] hover:underline"
                          >
                            {p.title}
                          </Link>{" "}
                          <span className="text-[10px] text-slate-400">
                            ({p.status})
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
