"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BlogCommentStatus } from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquare,
  Reply,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteBlogCommentAction,
  moderateBlogCommentsAction,
  replyToBlogCommentAction,
} from "@/features/admin/blogs/commentActions";
import {
  buildAdminBlogCommentsUrl,
  type AdminBlogCommentFilters,
} from "@/lib/blog/adminBlogUrls";
import type {
  AdminBlogCommentRow,
  AdminBlogCommentStats,
} from "@/server/services/adminBlogComments";

interface BlogCommentsManagerProps {
  filters: AdminBlogCommentFilters;
  stats: AdminBlogCommentStats;
  items: AdminBlogCommentRow[];
  totalCount: number;
  page: number;
  totalPages: number;
  canViewPii: boolean;
  canModerate: boolean;
  canDelete: boolean;
}

const STATUS_BADGE: Record<
  BlogCommentStatus,
  { label: string; className: string }
> = {
  APPROVED: {
    label: "Approved",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  PENDING: {
    label: "Pending",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  SPAM: {
    label: "Spam",
    className: "border-orange-200 bg-orange-50 text-orange-800",
  },
  TRASHED: {
    label: "Trashed",
    className: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

function formatDateTime(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export function BlogCommentsManager({
  filters,
  stats,
  items,
  totalCount,
  page,
  totalPages,
  canViewPii,
  canModerate,
  canDelete,
}: BlogCommentsManagerProps) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const visibleIds = items.map((c) => c.id);
  const allSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const runModeration = async (
    commentIds: string[],
    targetStatus: BlogCommentStatus
  ) => {
    if (!canModerate || commentIds.length === 0) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await moderateBlogCommentsAction({
        commentIds,
        targetStatus,
      });
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to update comment status.",
        });
        return;
      }
      setSelectedIds((prev) => prev.filter((id) => !commentIds.includes(id)));
      setFeedback({
        type: "success",
        message: res.message || "Comment status updated.",
      });
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if (!canModerate || !replyContent.trim()) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await replyToBlogCommentAction({
        parentId,
        content: replyContent,
      });
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to submit reply.",
        });
        return;
      }
      setReplyingToId(null);
      setReplyContent("");
      setFeedback({
        type: "success",
        message: res.message || "Admin reply created.",
      });
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handlePermanentDelete = async (comment: AdminBlogCommentRow) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Permanently delete CMS comment by "${comment.authorName}"? This cannot be undone.`
      )
    ) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await deleteBlogCommentAction(comment.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not delete comment.",
        });
        return;
      }
      setSelectedIds((prev) => prev.filter((id) => id !== comment.id));
      setFeedback({
        type: "success",
        message: res.message || "Comment deleted.",
      });
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const statTabs: Array<{
    key: "ALL" | BlogCommentStatus;
    label: string;
    count: number;
  }> = [
    { key: "ALL", label: "All Comments", count: stats.total },
    { key: BlogCommentStatus.PENDING, label: "Pending", count: stats.pending },
    {
      key: BlogCommentStatus.APPROVED,
      label: "Approved",
      count: stats.approved,
    },
    { key: BlogCommentStatus.SPAM, label: "Spam", count: stats.spam },
    { key: BlogCommentStatus.TRASHED, label: "Trashed", count: stats.trashed },
  ];

  const hasActiveFilters = Boolean(
    filters.query ||
      filters.status !== "ALL" ||
      filters.origin !== "all" ||
      filters.postId
  );

  return (
    <div className="space-y-5">
      {/* KPI Filter Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {statTabs.map((tab) => {
          const active = filters.status === tab.key;
          return (
            <Link
              key={tab.key}
              href={buildAdminBlogCommentsUrl(filters, {
                status: tab.key,
                page: 1,
              })}
              className={[
                "rounded-xl border p-3.5 shadow-2xs transition",
                active
                  ? "border-[#0A1F44] bg-[#0A1F44] text-white"
                  : "border-slate-200 bg-white text-slate-800 hover:border-slate-300",
              ].join(" ")}
            >
              <p
                className={[
                  "text-[11px] font-bold uppercase tracking-wider",
                  active ? "text-slate-200" : "text-slate-500",
                ].join(" ")}
              >
                {tab.label}
              </p>
              <p className="mt-1 font-serif text-2xl font-bold">
                {tab.count.toLocaleString()}
              </p>
            </Link>
          );
        })}
      </div>

      {!canModerate ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          Read-only comment view: approving, spamming, trashing, replying, and
          viewing commenter email/IP/device details require{" "}
          <strong className="text-slate-800">ADMIN</strong> or{" "}
          <strong className="text-slate-800">SUPER_ADMIN</strong> permissions.
        </div>
      ) : null}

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

      {/* Filter & Bulk Action Card */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <form
          method="GET"
          action="/admin/blogs/comments"
          className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 bg-slate-50/70 p-4"
        >
          {filters.postId ? (
            <input type="hidden" name="postId" value={filters.postId} />
          ) : null}

          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              name="q"
              defaultValue={filters.query}
              placeholder={
                canViewPii
                  ? "Search by author, email, comment text, or article..."
                  : "Search by author, comment text, or article..."
              }
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0A1F44]"
            />
          </div>

          <select
            name="status"
            defaultValue={filters.status}
            aria-label="Filter by comment status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="ALL">All Statuses</option>
            <option value={BlogCommentStatus.PENDING}>Pending</option>
            <option value={BlogCommentStatus.APPROVED}>Approved</option>
            <option value={BlogCommentStatus.SPAM}>Spam</option>
            <option value={BlogCommentStatus.TRASHED}>Trashed</option>
          </select>

          <select
            name="origin"
            defaultValue={filters.origin}
            aria-label="Filter by comment origin"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0A1F44]"
          >
            <option value="all">All Origins</option>
            <option value="wp">Migrated WordPress</option>
            <option value="cms">CMS Admin Replies</option>
          </select>

          <button
            type="submit"
            className="rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1A3A6B]"
          >
            Apply
          </button>

          {hasActiveFilters ? (
            <Link
              href="/admin/blogs/comments"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset</span>
            </Link>
          ) : null}
        </form>

        {/* Bulk Moderation Toolbar */}
        {canModerate && items.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="h-4 w-4 accent-[#0A1F44]"
              />
              <span>
                Select Page ({selectedIds.length} selected of{" "}
                {totalCount.toLocaleString()})
              </span>
            </label>

            {selectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runModeration(selectedIds, BlogCommentStatus.APPROVED)
                  }
                  className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runModeration(selectedIds, BlogCommentStatus.PENDING)
                  }
                  className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                >
                  Mark Pending
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runModeration(selectedIds, BlogCommentStatus.SPAM)
                  }
                  className="rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800 hover:bg-orange-100 disabled:opacity-50"
                >
                  Mark Spam
                </button>
                {canDelete ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runModeration(selectedIds, BlogCommentStatus.TRASHED)
                    }
                    className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Move to Trash
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Comment List */}
        {items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <MessageSquare className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">
              No blog comments match your current filters
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Comments imported from WordPress and admin replies appear here for
              moderation.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((comment) => {
              const badge = STATUS_BADGE[comment.status];
              const isSelected = selectedIds.includes(comment.id);
              const isReplying = replyingToId === comment.id;
              const canHardDelete =
                canDelete &&
                !comment.isLegacyWpComment &&
                comment.metaCount === 0 &&
                comment.replyCount === 0 &&
                (comment.status === BlogCommentStatus.SPAM ||
                  comment.status === BlogCommentStatus.TRASHED);

              return (
                <article
                  key={comment.id}
                  className={[
                    "space-y-3 p-4 transition hover:bg-slate-50/50",
                    isSelected ? "bg-blue-50/40" : "",
                  ].join(" ")}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {canModerate ? (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOne(comment.id)}
                          aria-label={`Select comment by ${comment.authorName}`}
                          className="mt-1 h-4 w-4 accent-[#0A1F44]"
                        />
                      ) : null}

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {comment.authorName}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {comment.wpCommentId ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                              WP #{comment.wpCommentId}
                            </span>
                          ) : (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                              Admin / CMS
                            </span>
                          )}
                          {comment.metaCount > 0 ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {comment.metaCount} meta preserved
                            </span>
                          ) : null}
                        </div>

                        {canViewPii &&
                        (comment.authorEmail ||
                          comment.authorIp ||
                          comment.userAgent) ? (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                            {comment.authorEmail ? (
                              <span>Email: {comment.authorEmail}</span>
                            ) : null}
                            {comment.authorIp ? (
                              <span>IP: {comment.authorIp}</span>
                            ) : null}
                            {comment.userAgent ? (
                              <span
                                className="max-w-xs truncate"
                                title={comment.userAgent}
                              >
                                Agent: {comment.userAgent}
                              </span>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>Article:</span>
                          <Link
                            href={`/admin/blogs/${comment.postId}/edit`}
                            className="font-semibold text-[#0A1F44] hover:underline"
                          >
                            {comment.postTitle}
                          </Link>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            Comments:{" "}
                            {comment.postCommentStatus || "unset"}
                          </span>
                          <Link
                            href={buildAdminBlogCommentsUrl(filters, {
                              postId: comment.postId,
                              page: 1,
                            })}
                            className="text-slate-400 hover:text-[#0A1F44] hover:underline"
                          >
                            Filter post thread
                          </Link>
                        </div>
                      </div>
                    </div>

                    <div className="text-right text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(comment.commentedAt)}
                      </span>
                    </div>
                  </div>

                  {comment.parentId && comment.parentAuthorName ? (
                    <div className="ml-7 rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                      <span className="font-semibold">
                        In reply to {comment.parentAuthorName}:
                      </span>{" "}
                      <span>{comment.parentContentSnippet}</span>
                    </div>
                  ) : null}

                  <p className="ml-7 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                    {comment.contentText || (
                      <span className="italic text-slate-400">
                        (Empty comment content)
                      </span>
                    )}
                  </p>

                  {canModerate ? (
                    <div className="ml-7 flex flex-wrap items-center gap-1.5 pt-1">
                      {comment.status !== BlogCommentStatus.APPROVED ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runModeration(
                              [comment.id],
                              BlogCommentStatus.APPROVED
                            )
                          }
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          Approve
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runModeration(
                              [comment.id],
                              BlogCommentStatus.PENDING
                            )
                          }
                          className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                        >
                          Unapprove
                        </button>
                      )}

                      {comment.status !== BlogCommentStatus.SPAM ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runModeration(
                              [comment.id],
                              BlogCommentStatus.SPAM
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-orange-200 px-2.5 py-1 text-[11px] font-semibold text-orange-700 hover:bg-orange-50"
                        >
                          <ShieldAlert className="h-3 w-3" />
                          <span>Spam</span>
                        </button>
                      ) : null}

                      {canDelete && comment.status !== BlogCommentStatus.TRASHED ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runModeration(
                              [comment.id],
                              BlogCommentStatus.TRASHED
                            )
                          }
                          className="rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Trash
                        </button>
                      ) : null}

                      {comment.status !== BlogCommentStatus.SPAM &&
                      comment.status !== BlogCommentStatus.TRASHED ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setReplyingToId(isReplying ? null : comment.id);
                            setReplyContent("");
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#0A1F44] hover:bg-slate-100"
                        >
                          <Reply className="h-3 w-3" />
                          <span>{isReplying ? "Cancel Reply" : "Reply"}</span>
                        </button>
                      ) : null}

                      <Link
                        href={`/blog/${comment.postSlug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                      >
                        <span>View Post</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>

                      {canDelete ? (
                        <button
                          type="button"
                          disabled={!canHardDelete || isBusy}
                          onClick={() => void handlePermanentDelete(comment)}
                          title={
                            comment.isLegacyWpComment
                              ? "Migrated WordPress comments are preserved and cannot be permanently deleted"
                              : comment.metaCount > 0 || comment.replyCount > 0
                              ? "Comments with metadata or replies cannot be deleted permanently"
                              : !canHardDelete
                              ? "Move comment to Spam or Trashed first"
                              : "Permanently delete CMS comment"
                          }
                          className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete Permanently</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {isReplying ? (
                    <form
                      onSubmit={(e) => void handleReplySubmit(e, comment.id)}
                      className="ml-7 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <label className="block text-xs font-bold text-[#0A1F44]">
                        Admin Reply to {comment.authorName} (stored sanitized as
                        Approved)
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        placeholder="Write your administrative reply..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0A1F44]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReplyingToId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isBusy || !replyContent.trim()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1A3A6B] disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Reply className="h-3.5 w-3.5" />
                          )}
                          <span>Save Admin Reply</span>
                        </button>
                      </div>
                    </form>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 ? (
          <nav
            aria-label="Blog comments pagination"
            className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600"
          >
            <span>
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> (
              {totalCount.toLocaleString()} comments)
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={buildAdminBlogCommentsUrl(filters, { page: page - 1 })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-[#0A1F44] hover:bg-slate-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </Link>
              ) : null}
              {page < totalPages ? (
                <Link
                  href={buildAdminBlogCommentsUrl(filters, { page: page + 1 })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-[#0A1F44] hover:bg-slate-50"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
