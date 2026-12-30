"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BlogPostStatus } from "@prisma/client";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import {
  bulkBlogPostsAction,
  retryBlogSearchSyncAction,
} from "@/features/admin/blogs/actions";
import {
  ADMIN_BLOG_UNASSIGNED_AUTHOR,
  buildAdminBlogsUrl,
  type AdminBlogFilters,
  type AdminBlogSortOption,
} from "@/lib/blog/adminBlogUrls";
import type {
  AdminBlogAuthorFilterOption,
  AdminBlogListResult,
  AdminBlogTaxonomyOption,
} from "@/server/services/adminBlogs";
import type { BlogBulkActionType } from "@/validations/blog";
import { BlogQuickStatusButtons } from "./BlogQuickStatusButtons";

interface BlogPostsTableProps {
  filters: AdminBlogFilters;
  result: AdminBlogListResult;
  categories: AdminBlogTaxonomyOption[];
  tags: AdminBlogTaxonomyOption[];
  authors: AdminBlogAuthorFilterOption[];
  canManageContent: boolean;
  canPublish: boolean;
  canDelete: boolean;
}

const STATUS_BADGE_CONFIG: Record<
  BlogPostStatus,
  { label: string; className: string }
> = {
  PUBLISHED: {
    label: "Published",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  DRAFT: {
    label: "Draft",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  PENDING_REVIEW: {
    label: "Pending Review",
    className: "border-orange-200 bg-orange-50 text-orange-800",
  },
  SCHEDULED: {
    label: "Scheduled",
    className: "border-blue-200 bg-blue-50 text-blue-800",
  },
  PRIVATE: {
    label: "Private",
    className: "border-purple-200 bg-purple-50 text-purple-800",
  },
  ARCHIVED: {
    label: "Archived",
    className: "border-slate-200 bg-slate-100 text-slate-700",
  },
  TRASHED: {
    label: "Trashed",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

function toIsoDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function formatAdminBlogDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function getSortToggleUrl(
  filters: AdminBlogFilters,
  ascOption: AdminBlogSortOption,
  descOption: AdminBlogSortOption
): string {
  const nextSort = filters.sort === descOption ? ascOption : descOption;
  return buildAdminBlogsUrl(filters, { sort: nextSort, page: 1 });
}

function SortIcon({
  currentSort,
  ascOption,
  descOption,
}: {
  currentSort: AdminBlogSortOption;
  ascOption: AdminBlogSortOption;
  descOption: AdminBlogSortOption;
}) {
  if (currentSort === descOption) {
    return <ArrowDown className="h-3.5 w-3.5 text-[#0A1F44]" aria-hidden="true" />;
  }
  if (currentSort === ascOption) {
    return <ArrowUp className="h-3.5 w-3.5 text-[#0A1F44]" aria-hidden="true" />;
  }
  return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
}

export function BlogPostsTable({
  filters,
  result,
  categories,
  tags,
  authors,
  canManageContent,
  canPublish,
  canDelete,
}: BlogPostsTableProps) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<BlogBulkActionType>("MOVE_TO_DRAFT");
  const [bulkCategoryId, setBulkCategoryId] = useState<string>(categories[0]?.id ?? "");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [retryingSearch, setRetryingSearch] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<{
    type: "success" | "warning" | "error";
    message: string;
    failedItems: Array<{ id: string; slug?: string; error?: string }>;
    searchSyncFailures: Array<{ postId: string; slug?: string; error: string }>;
  } | null>(null);

  const visiblePostIdsKey = result.posts.map((p) => p.id).join(",");

  useEffect(() => {
    setSelectedIds((prev) => {
      const visible = new Set(result.posts.map((p) => p.id));
      const next = prev.filter((id) => visible.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [visiblePostIdsKey, result.posts]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    result.posts.length > 0 && result.posts.every((p) => selectedSet.has(p.id));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(result.posts.map((p) => p.id));
    }
  };

  const toggleRowSelection = (postId: string) => {
    setSelectedIds((prev) =>
      prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
    );
  };

  const handleBulkSubmit = async () => {
    if (selectedIds.length === 0) return;

    if (bulkAction === "ASSIGN_CATEGORY" && !bulkCategoryId) {
      setBulkFeedback({
        type: "error",
        message: "Select a category to assign.",
        failedItems: [],
        searchSyncFailures: [],
      });
      return;
    }

    if (
      bulkAction === "PUBLISH" ||
      bulkAction === "ARCHIVE" ||
      bulkAction === "MOVE_TO_TRASH"
    ) {
      const actionLabel =
        bulkAction === "PUBLISH"
          ? "publish"
          : bulkAction === "ARCHIVE"
          ? "archive"
          : "move to Trash";
      if (
        !window.confirm(
          `Are you sure you want to ${actionLabel} ${selectedIds.length} selected blog post(s)?`
        )
      ) {
        return;
      }
    }

    const postById = new Map(result.posts.map((p) => [p.id, p]));
    const items = selectedIds
      .map((id) => {
        const row = postById.get(id);
        return row
          ? { id: row.id, expectedUpdatedAt: toIsoDate(row.updatedAt) }
          : null;
      })
      .filter((item): item is { id: string; expectedUpdatedAt: string } => Boolean(item));

    if (items.length === 0) return;

    setBulkBusy(true);
    setBulkFeedback(null);
    try {
      const res = await bulkBlogPostsAction({
        action: bulkAction,
        items,
        ...(bulkAction === "ASSIGN_CATEGORY" ? { categoryId: bulkCategoryId } : {}),
      });

      const failedItems = res.results
        .filter((r) => !r.success)
        .map((r) => ({ id: r.id, slug: r.slug, error: r.error }));

      // Keep only failed rows selected so editors see which items still need attention
      const succeededSet = new Set(res.succeededIds);
      setSelectedIds((prev) => prev.filter((id) => !succeededSet.has(id)));

      const hasPartialOrSyncIssues =
        res.partialFailure ||
        res.searchSyncFailures.length > 0 ||
        (res.succeededCount > 0 && res.failedCount > 0);

      setBulkFeedback({
        type:
          res.succeededCount === 0
            ? "error"
            : hasPartialOrSyncIssues
            ? "warning"
            : "success",
        message:
          res.message ||
          res.error ||
          "Bulk operation could not be completed.",
        failedItems,
        searchSyncFailures: res.searchSyncFailures,
      });

      if (res.succeededCount > 0) {
        router.refresh();
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRetryFailedSearchSyncs = async () => {
    if (!bulkFeedback || bulkFeedback.searchSyncFailures.length === 0) return;
    setRetryingSearch(true);
    try {
      const remainingFailures: Array<{
        postId: string;
        slug?: string;
        error: string;
      }> = [];
      let fixedCount = 0;

      for (const fail of bulkFeedback.searchSyncFailures) {
        const retryRes = await retryBlogSearchSyncAction(fail.postId);
        if (retryRes.success) {
          fixedCount++;
        } else {
          remainingFailures.push({
            postId: fail.postId,
            slug: fail.slug,
            error: retryRes.error ?? "Retry failed.",
          });
        }
      }

      setBulkFeedback((prev) =>
        prev
          ? {
              ...prev,
              type:
                remainingFailures.length === 0 && prev.failedItems.length === 0
                  ? "success"
                  : "warning",
              message:
                remainingFailures.length === 0
                  ? `Search index synchronized for ${fixedCount} post(s).`
                  : `Synchronized ${fixedCount} post(s); ${remainingFailures.length} still failed.`,
              searchSyncFailures: remainingFailures,
            }
          : null
      );
    } finally {
      setRetryingSearch(false);
    }
  };

  const hasActiveFilters = Boolean(
    filters.query ||
      filters.status !== "ALL" ||
      filters.category ||
      filters.tag ||
      filters.author ||
      filters.contentFormat ||
      filters.verifyOnly ||
      filters.shortcodesOnly ||
      filters.missingMediaOnly ||
      filters.recentOnly ||
      filters.sort !== "published_desc"
  );

  const startIndex =
    result.totalCount === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const endIndex = Math.min(result.totalCount, result.page * result.pageSize);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Search, Filter & Sort Toolbar */}
      <form
        method="GET"
        action="/admin/blogs"
        className="space-y-3 border-b border-slate-200 bg-slate-50/70 p-4"
      >
        {filters.recentOnly ? (
          <input type="hidden" name="recent" value="1" />
        ) : null}

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              defaultValue={filters.query}
              maxLength={120}
              aria-label="Search blog posts"
              placeholder="Search by title, slug, excerpt, or author..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0A1F44]"
            />
          </div>

          <select
            name="status"
            defaultValue={filters.status}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="ALL">All Statuses</option>
            <option value={BlogPostStatus.PUBLISHED}>Published</option>
            <option value={BlogPostStatus.DRAFT}>Draft</option>
            <option value={BlogPostStatus.PENDING_REVIEW}>Pending Review</option>
            <option value={BlogPostStatus.SCHEDULED}>Scheduled</option>
            <option value={BlogPostStatus.PRIVATE}>Private</option>
            <option value={BlogPostStatus.ARCHIVED}>Archived</option>
            <option value={BlogPostStatus.TRASHED}>Trashed</option>
          </select>

          <select
            name="author"
            defaultValue={filters.author ?? ""}
            aria-label="Filter by author"
            className="max-w-[190px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="">All Authors ({authors.length})</option>
            <option value={ADMIN_BLOG_UNASSIGNED_AUTHOR}>Unassigned Author</option>
            {authors.map((a) => (
              <option key={a.id} value={a.slug}>
                {a.displayName} ({a.postCount})
              </option>
            ))}
          </select>

          <select
            name="format"
            defaultValue={filters.contentFormat ?? ""}
            aria-label="Filter by content format"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="">All Formats</option>
            <option value="wordpress-html">WordPress HTML</option>
            <option value="tiptap-html">Tiptap HTML</option>
          </select>

          <select
            name="category"
            defaultValue={filters.category}
            aria-label="Filter by category"
            className="max-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="">All Categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name} ({cat.postCount})
              </option>
            ))}
          </select>

          <select
            name="tag"
            defaultValue={filters.tag}
            aria-label="Filter by tag"
            className="max-w-[190px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="">All Tags ({tags.length})</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.slug}>
                #{tag.name} ({tag.postCount})
              </option>
            ))}
          </select>

          <select
            name="sort"
            defaultValue={filters.sort}
            aria-label="Sort blog posts"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="published_desc">Sort: Published (Newest)</option>
            <option value="published_asc">Sort: Published (Oldest)</option>
            <option value="updated_desc">Sort: Recently Updated</option>
            <option value="updated_asc">Sort: Oldest Updated</option>
            <option value="title_asc">Sort: Title (A–Z)</option>
            <option value="title_desc">Sort: Title (Z–A)</option>
          </select>

          <button
            type="submit"
            className="rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1A3A6B]"
          >
            Apply
          </button>

          {hasActiveFilters ? (
            <Link
              href="/admin/blogs"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Link>
          ) : null}
        </div>

        {/* Editorial Review Flag Filters */}
        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
          <span className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
            Review Flags:
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              name="verify"
              value="1"
              defaultChecked={Boolean(filters.verifyOnly)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#0A1F44] focus:ring-[#0A1F44]"
            />
            <span>Contains [VERIFY]</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              name="shortcodes"
              value="1"
              defaultChecked={Boolean(filters.shortcodesOnly)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#0A1F44] focus:ring-[#0A1F44]"
            />
            <span>Has Shortcodes</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              name="missingMedia"
              value="1"
              defaultChecked={Boolean(filters.missingMediaOnly)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#0A1F44] focus:ring-[#0A1F44]"
            />
            <span>Missing Featured Media</span>
          </label>
        </div>
      </form>

      {/* Bulk Feedback Banner */}
      {bulkFeedback ? (
        <div
          role={bulkFeedback.type === "success" ? "status" : "alert"}
          className={`border-b px-4 py-3 text-xs ${
            bulkFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : bulkFeedback.type === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              {bulkFeedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{bulkFeedback.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {bulkFeedback.searchSyncFailures.length > 0 ? (
                <button
                  type="button"
                  disabled={retryingSearch}
                  onClick={() => void handleRetryFailedSearchSyncs()}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${retryingSearch ? "animate-spin" : ""}`}
                  />
                  <span>
                    {retryingSearch
                      ? "Retrying Search Sync..."
                      : `Retry Search Sync (${bulkFeedback.searchSyncFailures.length})`}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setBulkFeedback(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          </div>

          {bulkFeedback.failedItems.length > 0 ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[11px]">
              {bulkFeedback.failedItems.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <strong>{item.slug || item.id}:</strong>{" "}
                  {item.error || "Operation failed."}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Bulk Action Toolbar */}
      {canManageContent && selectedIds.length > 0 ? (
        <div
          aria-label="Bulk editorial actions"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-bold text-[#0A1F44]">
              {selectedIds.length} post{selectedIds.length === 1 ? "" : "s"} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="font-semibold text-slate-600 hover:text-slate-900 underline"
            >
              Clear selection
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkAction}
              onChange={(e) =>
                setBulkAction(e.target.value as BlogBulkActionType)
              }
              aria-label="Choose bulk action"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#0A1F44]"
            >
              <option value="ASSIGN_CATEGORY">Assign Category</option>
              <option value="MOVE_TO_DRAFT">Move to Draft</option>
              {canPublish ? <option value="PUBLISH">Publish</option> : null}
              {canDelete ? <option value="ARCHIVE">Archive</option> : null}
              {canDelete ? (
                <option value="MOVE_TO_TRASH">Move to Trash</option>
              ) : null}
            </select>

            {bulkAction === "ASSIGN_CATEGORY" ? (
              <select
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
                aria-label="Choose category to assign"
                className="max-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#0A1F44]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkSubmit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1A3A6B] disabled:opacity-60"
            >
              {bulkBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>{bulkBusy ? "Applying..." : "Run Bulk Action"}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Results Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 text-xs text-slate-500">
        <span>
          {result.totalCount === 0 ? (
            "0 matching blog posts"
          ) : (
            <>
              Showing <strong className="text-slate-800">{startIndex}–{endIndex}</strong> of{" "}
              <strong className="text-slate-800">{result.totalCount.toLocaleString()}</strong>{" "}
              matching blog post{result.totalCount === 1 ? "" : "s"}
            </>
          )}
          {filters.recentOnly ? " · Modified in last 7 days" : ""}
        </span>
        <span>
          Page <strong className="text-slate-700">{result.page}</strong> of{" "}
          <strong className="text-slate-700">{result.totalPages}</strong>
        </span>
      </div>

      {/* Blog Posts Table */}
      {result.posts.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-bold text-slate-700">
            {result.schemaReady
              ? "No blog posts match your filters"
              : "No blog records available"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {result.schemaReady
              ? "Try adjusting your search query, status, author, format, review flag, category, or tag filters."
              : "Blog tables have not been populated in this database environment yet."}
          </p>
          {hasActiveFilters ? (
            <Link
              href="/admin/blogs"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A3A6B]"
            >
              Clear Filters
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1140px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                {canManageContent ? (
                  <th className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      aria-label="Select all visible blog posts"
                      className="h-4 w-4 rounded border-slate-300 text-[#0A1F44] focus:ring-[#0A1F44]"
                    />
                  </th>
                ) : null}
                <th className="w-20 px-4 py-3">Image</th>
                <th className="px-4 py-3">
                  <Link
                    href={getSortToggleUrl(filters, "title_asc", "title_desc")}
                    className="inline-flex items-center gap-1 hover:text-[#0A1F44]"
                  >
                    <span>Blog Title &amp; Slug</span>
                    <SortIcon
                      currentSort={filters.sort}
                      ascOption="title_asc"
                      descOption="title_desc"
                    />
                  </Link>
                </th>
                <th className="px-4 py-3">Author</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Tags</th>
                <th className="px-4 py-3">Status</th>
                <th className="whitespace-nowrap px-4 py-3">
                  <Link
                    href={getSortToggleUrl(filters, "published_asc", "published_desc")}
                    className="inline-flex items-center gap-1 hover:text-[#0A1F44]"
                  >
                    <span>Published</span>
                    <SortIcon
                      currentSort={filters.sort}
                      ascOption="published_asc"
                      descOption="published_desc"
                    />
                  </Link>
                </th>
                <th className="whitespace-nowrap px-4 py-3">
                  <Link
                    href={getSortToggleUrl(filters, "updated_asc", "updated_desc")}
                    className="inline-flex items-center gap-1 hover:text-[#0A1F44]"
                  >
                    <span>Updated</span>
                    <SortIcon
                      currentSort={filters.sort}
                      ascOption="updated_asc"
                      descOption="updated_desc"
                    />
                  </Link>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.posts.map((post) => {
                const statusMeta = STATUS_BADGE_CONFIG[post.status];
                const primaryCategory = post.categories[0] ?? null;
                const extraCategoriesCount = Math.max(0, post.categories.length - 1);
                const visibleTags = post.tags.slice(0, 3);
                const extraTagsCount = Math.max(0, post.tags.length - 3);
                const isSelected = selectedSet.has(post.id);

                return (
                  <tr
                    key={post.id}
                    className={`align-top transition-colors ${
                      isSelected ? "bg-blue-50/40" : "hover:bg-slate-50/70"
                    }`}
                  >
                    {canManageContent ? (
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRowSelection(post.id)}
                          aria-label={`Select ${post.title}`}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0A1F44] focus:ring-[#0A1F44]"
                        />
                      </td>
                    ) : null}

                    {/* Featured Image */}
                    <td className="px-4 py-3">
                      {post.thumbnail ? (
                        <div className="relative h-11 w-16 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          <Image
                            src={post.thumbnail.src}
                            alt={post.thumbnail.alt}
                            width={64}
                            height={44}
                            sizes="64px"
                            unoptimized={post.thumbnail.src.toLowerCase().endsWith(".svg")}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          title={
                            post.hasMissingMediaSource
                              ? "Legacy media source missing on disk"
                              : "No featured image"
                          }
                          className="flex h-11 w-16 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400"
                        >
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                    </td>

                    {/* Title & Slug */}
                    <td className="max-w-xs px-4 py-3">
                      {post.slug ? (
                        <Link
                          href={`/blog/${post.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="line-clamp-2 text-sm font-bold leading-snug text-[#0A1F44] transition-colors hover:text-[#E8871A] hover:underline"
                        >
                          {post.title}
                        </Link>
                      ) : (
                        <p className="line-clamp-2 text-sm font-bold leading-snug text-[#0A1F44]">
                          {post.title}
                        </p>
                      )}
                      <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                        /blog/{post.slug || "(empty-slug)"}
                      </p>
                      {(post.wpPostId ||
                        post.contentFormat ||
                        post.hasShortcodes ||
                        post.hasVerifyMarker ||
                        post.isMissingFeaturedMedia) && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {post.wpPostId ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                              WP #{post.wpPostId}
                            </span>
                          ) : null}
                          {post.contentFormat === "tiptap-html" ? (
                            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
                              Tiptap
                            </span>
                          ) : post.contentFormat === "wordpress-html" ? (
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              WP HTML
                            </span>
                          ) : null}
                          {post.hasVerifyMarker ? (
                            <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                              [VERIFY]
                            </span>
                          ) : null}
                          {post.hasShortcodes ? (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              Shortcodes
                            </span>
                          ) : null}
                          {post.isMissingFeaturedMedia ? (
                            <span className="rounded border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800">
                              No Media
                            </span>
                          ) : null}
                        </div>
                      )}
                    </td>

                    {/* Author */}
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">
                      {post.author?.displayName ?? (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>

                    {/* Category */}
                    <td className="px-4 py-3">
                      {primaryCategory ? (
                        <div className="flex flex-wrap items-center gap-1">
                          <Link
                            href={buildAdminBlogsUrl(filters, {
                              category: primaryCategory.slug,
                              page: 1,
                            })}
                            className="inline-flex rounded-full bg-[#0A1F44]/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#1A3A6B] hover:bg-[#0A1F44]/15"
                          >
                            {primaryCategory.name}
                          </Link>
                          {extraCategoriesCount > 0 ? (
                            <span className="text-[11px] font-medium text-slate-500">
                              +{extraCategoriesCount}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>

                    {/* Tags */}
                    <td className="max-w-[200px] px-4 py-3">
                      {visibleTags.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {visibleTags.map((tag) => (
                            <Link
                              key={tag.id}
                              href={buildAdminBlogsUrl(filters, {
                                tag: tag.slug,
                                page: 1,
                              })}
                              className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
                            >
                              #{tag.name}
                            </Link>
                          ))}
                          {extraTagsCount > 0 ? (
                            <span className="text-[11px] font-medium text-slate-500">
                              +{extraTagsCount}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    {/* Publication Date */}
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {post.status === BlogPostStatus.SCHEDULED && post.scheduledFor ? (
                        <div>
                          <span className="font-medium text-blue-700">
                            {formatAdminBlogDate(post.scheduledFor)}
                          </span>
                          <p className="text-[10px] text-slate-400">Scheduled</p>
                        </div>
                      ) : (
                        formatAdminBlogDate(post.publishedAt)
                      )}
                    </td>

                    {/* Updated Date */}
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatAdminBlogDate(post.effectiveUpdatedAt)}
                    </td>

                    {/* Actions */}
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canManageContent ? (
                          <>
                            <Link
                              href={`/admin/blogs/${post.id}/edit`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0A1F44] transition hover:border-[#0A1F44] hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </Link>

                            <Link
                              href={`/admin/blogs/${post.id}/preview`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Preview ${post.title}`}
                              title="Admin draft preview"
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-[#0A1F44] hover:text-[#0A1F44]"
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </Link>

                            <BlogQuickStatusButtons
                              id={post.id}
                              title={post.title}
                              status={post.status}
                              updatedAtIso={toIsoDate(post.updatedAt)}
                              canPublish={canPublish}
                              canDelete={canDelete}
                              isCmsOnlyPost={Boolean(post.isCmsOnlyPost)}
                            />
                          </>
                        ) : (
                          <span
                            title="Content editing permission required"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-400"
                          >
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}

                        {post.isPubliclyVisible ? (
                          <Link
                            href={`/blog/${post.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View live article: ${post.title}`}
                            title="View live blog post"
                            className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50/60 p-1.5 text-emerald-700 transition hover:bg-emerald-100"
                          >
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Server-side Pagination */}
      {result.totalPages > 1 ? (
        <nav
          aria-label="Blog listing pagination"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3.5 text-xs sm:text-sm"
        >
          <span className="text-xs text-slate-500">
            Page <strong className="text-slate-800">{result.page}</strong> of{" "}
            <strong className="text-slate-800">{result.totalPages}</strong>
          </span>

          <div className="flex items-center gap-2">
            {result.page > 1 ? (
              <Link
                href={buildAdminBlogsUrl(filters, { page: result.page - 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A1F44] transition hover:bg-slate-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-400">
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </span>
            )}

            {result.page < result.totalPages ? (
              <Link
                href={buildAdminBlogsUrl(filters, { page: result.page + 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A1F44] transition hover:bg-slate-50"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-400">
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            )}
          </div>
        </nav>
      ) : null}
    </section>
  );
}
