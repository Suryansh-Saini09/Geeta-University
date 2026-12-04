"use client";

import React, { useCallback, useEffect, useState, useTransition } from "react";
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  browseBlogMediaAction,
  promoteMediaAssetToBlogMediaAction,
  uploadBlogMediaAction,
} from "@/features/admin/blogs/mediaActions";
import type { BlogMediaBrowserItem } from "@/server/media/blogAdminMediaService";

export interface SelectedBlogMediaPayload {
  blogMediaId: string | null;
  url: string;
  fileName: string;
  altText: string;
  caption: string;
  width: number | null;
  height: number | null;
}

interface BlogMediaPickerModalProps {
  isOpen: boolean;
  purpose: "featured" | "content";
  onClose: () => void;
  onSelect: (media: SelectedBlogMediaPayload) => void;
}

export function BlogMediaPickerModal({
  isOpen,
  purpose,
  onClose,
  onSelect,
}: BlogMediaPickerModalProps) {
  const [activeTab, setActiveTab] = useState<"upload" | "blog" | "cms">("blog");
  const [blogFilter, setBlogFilter] = useState<"all" | "cms" | "legacy">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [items, setItems] = useState<BlogMediaBrowserItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<BlogMediaBrowserItem | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const loadItems = useCallback(
    (
      source: "blog" | "cms",
      query: string,
      pageNum: number,
      filter: "all" | "cms" | "legacy" = "all"
    ) => {
      setError(null);
      startTransition(async () => {
        const res = await browseBlogMediaAction({
          source,
          query,
          filter: source === "blog" ? filter : "all",
          page: pageNum,
        });
        if (res.success) {
          setItems(res.items);
          setTotalPages(res.totalPages);
          setTotalCount(res.totalCount);
          setPage(res.page);
        } else {
          setItems([]);
          setError(res.error || "Unable to load media library.");
        }
      });
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return;
    setSelectedItem(null);
    setError(null);
    setSearchQuery("");
    if (activeTab === "blog") {
      loadItems("blog", "", 1, blogFilter);
    } else if (activeTab === "cms") {
      loadItems("cms", "", 1, "all");
    }
  }, [isOpen, activeTab, blogFilter, loadItems]);

  if (!isOpen) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === "blog" || activeTab === "cms") {
      loadItems(activeTab, searchQuery, 1, blogFilter);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setError("Please choose an image file to upload.");
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("purpose", purpose);
      if (uploadAlt.trim()) formData.append("altText", uploadAlt.trim());
      if (uploadCaption.trim())
        formData.append("caption", uploadCaption.trim());

      const res = await uploadBlogMediaAction(formData);
      if (!res.success || !res.media) {
        setError(res.error || "Upload failed.");
        return;
      }

      onSelect({
        blogMediaId: res.media.id,
        url: res.media.publicPath,
        fileName: res.media.fileName,
        altText: res.media.altText || uploadAlt.trim(),
        caption: res.media.caption || uploadCaption.trim(),
        width: res.media.width,
        height: res.media.height,
      });
      setUploadFile(null);
      setUploadAlt("");
      setUploadCaption("");
      onClose();
    } finally {
      setIsUploading(false);
    }
  };

  const handleConfirmSelection = async () => {
    if (!selectedItem) return;
    setError(null);

    if (purpose === "featured" && !selectedItem.blogMediaId && selectedItem.mediaAssetId) {
      startTransition(async () => {
        const promoted = await promoteMediaAssetToBlogMediaAction(
          selectedItem.mediaAssetId!
        );
        if (!promoted.success || !promoted.media) {
          setError(
            promoted.error || "Could not prepare selected image as featured media."
          );
          return;
        }
        onSelect({
          blogMediaId: promoted.media.id,
          url: promoted.media.publicPath,
          fileName: promoted.media.fileName,
          altText: promoted.media.altText || selectedItem.altText || "",
          caption: promoted.media.caption || selectedItem.caption || "",
          width: promoted.media.width,
          height: promoted.media.height,
        });
        onClose();
      });
      return;
    }

    onSelect({
      blogMediaId: selectedItem.blogMediaId,
      url: selectedItem.publicUrl,
      fileName: selectedItem.fileName,
      altText: selectedItem.altText || "",
      caption: selectedItem.caption || "",
      width: selectedItem.width,
      height: selectedItem.height,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          purpose === "featured"
            ? "Select Featured Image"
            : "Insert Blog Image"
        }
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-[#0A1F44] p-2 text-white">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                {purpose === "featured"
                  ? "Select or Upload Featured Image"
                  : "Insert Image into Article"}
              </h3>
              <p className="text-xs text-slate-500">
                Uses existing persistent media storage and automatic WebP optimization.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-200 bg-white px-6 pt-3">
          {(
            [
              { id: "blog", label: "Blog Media Library" },
              { id: "cms", label: "University Media Library" },
              { id: "upload", label: "Upload New Image" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-2 text-xs font-bold transition ${
                activeTab === tab.id
                  ? "border-[#0A1F44] text-[#0A1F44]"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error ? (
          <div
            role="alert"
            className="mx-6 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {error}
          </div>
        ) : null}

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "upload" ? (
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center transition hover:border-[#0A1F44] hover:bg-slate-50">
                <Upload className="mb-2 h-8 w-8 text-[#0A1F44]" />
                <span className="text-sm font-bold text-[#0A1F44]">
                  {uploadFile
                    ? uploadFile.name
                    : "Click to choose JPEG, PNG, WebP, GIF, or SVG"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Max 15 MB · Automatically converted &amp; compressed to WebP
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Alt Text (recommended for SEO)
                  </label>
                  <input
                    type="text"
                    value={uploadAlt}
                    onChange={(e) => setUploadAlt(e.target.value)}
                    placeholder="Describe what the image shows"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A1F44]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Caption (optional)
                  </label>
                  <input
                    type="text"
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    placeholder="Optional caption displayed under image"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A1F44]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={!uploadFile || isUploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A1F44] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1A3A6B] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Optimizing &amp; Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      <span>Upload &amp; Use Image</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-wrap items-center gap-2"
              >
                {activeTab === "blog" ? (
                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                    {(
                      [
                        { key: "all", label: "All" },
                        { key: "cms", label: "CMS Uploads" },
                        { key: "legacy", label: "WP Legacy" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setBlogFilter(opt.key)}
                        className={[
                          "rounded-md px-2 py-1 transition",
                          blogFilter === opt.key
                            ? "bg-[#0A1F44] text-white"
                            : "text-slate-600 hover:text-slate-900",
                        ].join(" ")}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="relative min-w-48 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by file name, alt text, or path..."
                    className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-[#0A1F44]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A3A6B]"
                >
                  Search
                </button>
                <span className="text-xs text-slate-500">
                  {totalCount.toLocaleString()} item{totalCount === 1 ? "" : "s"}
                </span>
              </form>

              {isPending ? (
                <div className="flex items-center justify-center py-16 text-xs text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading images...
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-xs text-slate-500">
                  No verified images matched your search. Switch to &ldquo;Upload New Image&rdquo; to add one.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {items.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className={`group flex flex-col overflow-hidden rounded-xl border text-left transition ${
                          isSelected
                            ? "border-[#0A1F44] ring-2 ring-[#0A1F44]"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.publicUrl}
                            alt={item.altText || item.fileName}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                          {item.source === "blog" ? (
                            <span className="absolute left-2 top-2 rounded bg-slate-900/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              {item.wpAttachmentId ? "WP" : "CMS"}
                            </span>
                          ) : null}
                          {isSelected ? (
                            <span className="absolute right-2 top-2 rounded-full bg-[#0A1F44] p-1 text-white shadow">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : null}
                        </div>
                        <div className="p-2">
                          <p
                            className="truncate text-[11px] font-semibold text-slate-800"
                            title={item.fileName}
                          >
                            {item.fileName}
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {item.width && item.height
                              ? `${item.width}×${item.height}`
                              : item.publicUrl}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {totalPages > 1 ? (
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page <= 1 || isPending}
                      onClick={() =>
                        loadItems(activeTab, searchQuery, page - 1, blogFilter)
                      }
                      className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages || isPending}
                      onClick={() =>
                        loadItems(activeTab, searchQuery, page + 1, blogFilter)
                      }
                      className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Footer */}
        {activeTab !== "upload" ? (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
            <span className="truncate text-xs text-slate-500">
              {selectedItem
                ? `Selected: ${selectedItem.fileName}`
                : "Click an image above to select it"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedItem || isPending}
                onClick={handleConfirmSelection}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A3A6B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Use Selected Image</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
