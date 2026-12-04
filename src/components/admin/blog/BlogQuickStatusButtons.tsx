"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { BlogPostStatus } from "@prisma/client";
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  Copy,
  EyeOff,
  Loader2,
  Trash2,
} from "lucide-react";
import {
  deleteBlogPostPermanentlyAction,
  duplicateBlogPostAction,
  transitionBlogStatusAction,
} from "@/features/admin/blogs/actions";

interface BlogQuickStatusButtonsProps {
  id: string;
  title: string;
  status: BlogPostStatus;
  updatedAtIso: string;
  canPublish: boolean;
  canDelete: boolean;
  isCmsOnlyPost?: boolean;
}

export function BlogQuickStatusButtons({
  id,
  title,
  status,
  updatedAtIso,
  canPublish,
  canDelete,
  isCmsOnlyPost = false,
}: BlogQuickStatusButtonsProps) {
  const router = useRouter();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);

  const canDuplicate =
    status === BlogPostStatus.PRIVATE
      ? canPublish
      : status === BlogPostStatus.TRASHED || status === BlogPostStatus.ARCHIVED
      ? canDelete
      : true;

  const canPermanentlyDelete =
    canDelete && status === BlogPostStatus.TRASHED && isCmsOnlyPost;

  const handleTransition = async (
    targetStatus: BlogPostStatus,
    confirmMessage: string
  ) => {
    if (!window.confirm(confirmMessage)) return;
    setBusyAction(targetStatus);
    try {
      const res = await transitionBlogStatusAction({
        id,
        targetStatus,
        expectedUpdatedAt: updatedAtIso,
      });
      if (!res.success) {
        window.alert(res.error || "Could not update post status.");
      } else {
        if (res.searchSync && !res.searchSync.ok) {
          window.alert(
            res.message ||
              "Post status updated, but site-wide search index synchronization failed and can be retried from the post editor."
          );
        }
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicate = async () => {
    if (
      !window.confirm(
        `Create an independent draft copy of "${title}"?`
      )
    ) {
      return;
    }
    setBusyAction("DUPLICATE");
    try {
      const res = await duplicateBlogPostAction(id);
      if (!res.success) {
        window.alert(res.error || "Could not duplicate blog post.");
      } else if (res.redirectTo) {
        router.push(res.redirectTo);
      } else {
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePermanentDelete = async () => {
    setBusyAction("PERMANENT_DELETE");
    try {
      const res = await deleteBlogPostPermanentlyAction({
        id,
        expectedUpdatedAt: updatedAtIso,
      });
      setConfirmPermanentDelete(false);
      if (!res.success) {
        window.alert(res.error || "Could not permanently delete blog post.");
      } else {
        if (res.searchSync && !res.searchSync.ok) {
          window.alert(
            res.message ||
              "Blog post deleted permanently, but site-wide search index cleanup failed."
          );
        }
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      {canPublish &&
      (status === BlogPostStatus.DRAFT ||
        status === BlogPostStatus.PENDING_REVIEW) ? (
        <button
          type="button"
          disabled={busyAction !== null}
          title="Publish post"
          onClick={() =>
            void handleTransition(
              BlogPostStatus.PUBLISHED,
              `Publish "${title}" immediately?`
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
        >
          {busyAction === BlogPostStatus.PUBLISHED ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          <span>Publish</span>
        </button>
      ) : null}

      {canPublish &&
      (status === BlogPostStatus.PUBLISHED ||
        status === BlogPostStatus.SCHEDULED) ? (
        <button
          type="button"
          disabled={busyAction !== null}
          title="Unpublish to Draft"
          onClick={() =>
            void handleTransition(
              BlogPostStatus.DRAFT,
              `Unpublish "${title}" and move it back to Draft?`
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
        >
          {busyAction === BlogPostStatus.DRAFT ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
          <span>Unpublish</span>
        </button>
      ) : null}

      {canDuplicate ? (
        <button
          type="button"
          disabled={busyAction !== null}
          aria-label={`Duplicate ${title} as draft`}
          title="Duplicate as Draft"
          onClick={() => void handleDuplicate()}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-[#0A1F44] hover:text-[#0A1F44] disabled:opacity-50"
        >
          {busyAction === "DUPLICATE" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      ) : null}

      {canDelete &&
      status !== BlogPostStatus.TRASHED &&
      status !== BlogPostStatus.ARCHIVED ? (
        <button
          type="button"
          disabled={busyAction !== null}
          title="Move post to Trash"
          onClick={() =>
            void handleTransition(
              BlogPostStatus.TRASHED,
              `Move "${title}" to Trash? Historical metadata and revisions are preserved.`
            )
          }
          className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
        >
          {busyAction === BlogPostStatus.TRASHED ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="h-4 w-4" />
          )}
        </button>
      ) : null}

      {canDelete &&
      (status === BlogPostStatus.TRASHED ||
        status === BlogPostStatus.ARCHIVED) ? (
        <button
          type="button"
          disabled={busyAction !== null}
          title="Restore to Draft"
          onClick={() =>
            void handleTransition(
              BlogPostStatus.DRAFT,
              `Restore "${title}" to Draft?`
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {busyAction === BlogPostStatus.DRAFT ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ArchiveRestore className="h-3.5 w-3.5" />
          )}
          <span>Restore</span>
        </button>
      ) : null}

      {canPermanentlyDelete ? (
        <button
          type="button"
          disabled={busyAction !== null}
          aria-label={`Permanently delete ${title}`}
          title="Permanently delete CMS-created trashed post"
          onClick={() => setConfirmPermanentDelete(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Delete</span>
        </button>
      ) : null}

      {confirmPermanentDelete ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm permanent deletion"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 text-left"
        >
          <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-5 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Permanently Delete Blog Post?
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  You are about to permanently delete the CMS-created trashed
                  post <strong className="text-slate-900">{title}</strong>. This
                  action cannot be undone. Deletion is automatically blocked on
                  the server if any comments, post metadata, WordPress provenance,
                  or Blog Settings references remain.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyAction === "PERMANENT_DELETE"}
                onClick={() => setConfirmPermanentDelete(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === "PERMANENT_DELETE"}
                onClick={() => void handlePermanentDelete()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
              >
                {busyAction === "PERMANENT_DELETE" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Confirm Permanent Delete</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
