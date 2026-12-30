"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BlogPostStatus } from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FolderOpen,
  History,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Tag,
  Trash2,
  User,
  X,
} from "lucide-react";

import { slugify } from "@/lib/cms/htmlSanitizer";
import {
  createBlogPostAction,
  restoreBlogRevisionAction,
  retryBlogSearchSyncAction,
  updateBlogPostAction,
} from "@/features/admin/blogs/actions";
import type {
  AdminBlogAuthorOption,
  AdminBlogEditorPostData,
  AdminBlogTermOption,
} from "@/server/services/adminBlogEditor";
import { BLOG_ALLOWED_STATUS_TRANSITIONS } from "@/validations/blog";
import {
  deleteBlogTagAction,
  saveBlogTagAction,
} from "@/features/admin/blogs/taxonomyActions";
import {
  BlogMediaPickerModal,
  type SelectedBlogMediaPayload,
} from "./BlogMediaPickerModal";
import { BlogRichTextEditor } from "./BlogRichTextEditor";
import { BlogSeoPanel, type BlogSeoFormValues } from "./BlogSeoPanel";
import { BlogFaqEditor } from "./BlogFaqEditor";

interface BlogPostFormProps {
  mode: "create" | "edit";
  initialPost?: AdminBlogEditorPostData;
  authors: AdminBlogAuthorOption[];
  categories: AdminBlogTermOption[];
  tags: AdminBlogTermOption[];
  canPublish: boolean;
  canDelete: boolean;
  initialNotice?: string | null;
  initialSearchSyncWarning?: string | null;
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white";

function toDateTimeLocalValue(date: Date | null | undefined): string {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function BlogPostForm({
  mode,
  initialPost,
  authors,
  categories,
  tags,
  canPublish,
  canDelete,
  initialNotice,
  initialSearchSyncWarning,
}: BlogPostFormProps) {
  const router = useRouter();
  const isLegacyPost = Boolean(initialPost?.wpPostId);
  const storageDraftKey = `gu_blog_autosave_${initialPost?.id ?? "new"}`;

  // Core state
  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [slug, setSlug] = useState(initialPost?.slug ?? "");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(mode === "edit");
  const [excerpt, setExcerpt] = useState(initialPost?.excerpt ?? "");
  const [contentHtml, setContentHtml] = useState(
    initialPost?.contentHtml ?? "<p></p>"
  );
  const [isContentDirty, setIsContentDirty] = useState(mode === "create");
  const [status, setStatus] = useState<BlogPostStatus>(
    initialPost?.status ?? BlogPostStatus.DRAFT
  );
  const [commentStatus, setCommentStatus] = useState<"" | "open" | "closed">(
    mode === "create"
      ? "open"
      : initialPost?.commentStatus === "open"
      ? "open"
      : initialPost?.commentStatus === "closed"
      ? "closed"
      : ""
  );
  const [authorId, setAuthorId] = useState(initialPost?.authorId ?? "");
  const [publishedAtStr, setPublishedAtStr] = useState(
    toDateTimeLocalValue(initialPost?.publishedAt)
  );
  const [scheduledForStr, setScheduledForStr] = useState(
    toDateTimeLocalValue(initialPost?.scheduledFor)
  );

  // Featured media
  const [featuredMediaId, setFeaturedMediaId] = useState<string | null>(
    initialPost?.featuredMediaId ?? null
  );
  const [featuredMediaUrl, setFeaturedMediaUrl] = useState(
    initialPost?.featuredMedia?.publicUrl ?? ""
  );
  const [featuredImageAlt, setFeaturedImageAlt] = useState(
    initialPost?.featuredMedia?.altText ?? ""
  );
  const [featuredImageCaption, setFeaturedImageCaption] = useState(
    initialPost?.featuredMedia?.caption ?? ""
  );
  const [isFeaturedModalOpen, setIsFeaturedModalOpen] = useState(false);

  // Taxonomies
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    initialPost?.categoryIds ?? []
  );
  const [primaryCategoryId, setPrimaryCategoryId] = useState<string>(
    initialPost?.primaryCategoryId ?? ""
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    initialPost?.tagIds ?? []
  );
  const [tagSearch, setTagSearch] = useState("");

  // SEO & FAQs
  const [seoValues, setSeoValues] = useState<BlogSeoFormValues>({
    focusKeyword: (initialPost as { focusKeyword?: string | null } | undefined)?.focusKeyword ?? "",
    seoTitle: initialPost?.seoTitle ?? "",
    seoDescription: initialPost?.seoDescription ?? "",
    canonicalUrl: initialPost?.canonicalUrl ?? "",
    noIndex: initialPost?.noIndex ?? false,
    noFollow: initialPost?.noFollow ?? false,
    ogTitle: initialPost?.ogTitle ?? "",
    ogDescription: initialPost?.ogDescription ?? "",
    ogImageUrl: initialPost?.ogImageUrl ?? "",
    twitterTitle: initialPost?.twitterTitle ?? "",
    twitterDescription: initialPost?.twitterDescription ?? "",
    twitterImageUrl: initialPost?.twitterImageUrl ?? "",
    twitterCard: initialPost?.twitterCard ?? "summary_large_image",
  });
  const [faqs, setFaqs] = useState(
    initialPost?.faqs.map((f) => ({
      question: f.question,
      answerHtml: f.answerHtml,
    })) ?? []
  );
  const [revisionNote, setRevisionNote] = useState("");

  // Concurrency & form lifecycle
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(
    initialPost?.updatedAt.toISOString() ?? ""
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [isRestoringRev, setIsRestoringRev] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error" | "conflict";
    message: string;
    retryPostId?: string;
  } | null>(
    initialSearchSyncWarning && initialPost?.id
      ? {
          type: "warning",
          message: initialSearchSyncWarning,
          retryPostId: initialPost.id,
        }
      : initialNotice
      ? { type: "success", message: initialNotice }
      : null
  );
  const [autosaveMessage, setAutosaveMessage] = useState<string | null>(null);
  const [localDraftRecovery, setLocalDraftRecovery] = useState<{
    title: string;
    excerpt: string;
    contentHtml: string;
    savedAt: string;
  } | null>(null);

  const formSubmitRef = useRef<(overrideStatus?: BlogPostStatus) => void>(() => {});

  // Check localStorage autosave on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageDraftKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        title?: string;
        excerpt?: string;
        contentHtml?: string;
        savedAt?: string;
        baseUpdatedAt?: string;
      };
      if (
        parsed.contentHtml &&
        parsed.savedAt &&
        (!initialPost ||
          (parsed.baseUpdatedAt === initialPost.updatedAt.toISOString() &&
            parsed.contentHtml !== initialPost.contentHtml))
      ) {
        setLocalDraftRecovery({
          title: parsed.title ?? "",
          excerpt: parsed.excerpt ?? "",
          contentHtml: parsed.contentHtml,
          savedAt: parsed.savedAt,
        });
      }
    } catch {
      // Ignore storage errors
    }
  }, [storageDraftKey, initialPost]);

  // Periodic localStorage autosave when dirty
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      try {
        const nowStr = new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        });
        localStorage.setItem(
          storageDraftKey,
          JSON.stringify({
            title,
            excerpt,
            contentHtml,
            savedAt: nowStr,
            baseUpdatedAt: expectedUpdatedAt,
          })
        );
        setAutosaveMessage(`Local backup saved at ${nowStr}`);
      } catch {
        // Ignore quota errors
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [isDirty, title, excerpt, contentHtml, expectedUpdatedAt, storageDraftKey]);

  // Unsaved changes browser navigation warning
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        formSubmitRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const [availableTags, setAvailableTags] = useState<AdminBlogTermOption[]>(tags);
  const [creatingTag, setCreatingTag] = useState(false);
  const [deletingTagId, setDeletingTagId] = useState<string | null>(null);

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return availableTags.slice(0, 40);
    return availableTags
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [availableTags, tagSearch]);

  const selectedTagsList = useMemo(() => {
    const map = new Map(availableTags.map((t) => [t.id, t]));
    return selectedTagIds
      .map((id) => map.get(id))
      .filter((t): t is AdminBlogTermOption => Boolean(t));
  }, [availableTags, selectedTagIds]);

  const trimmedTagQuery = tagSearch.trim();
  const canCreateTag =
    trimmedTagQuery.length > 0 &&
    !availableTags.some(
      (t) => t.name.toLowerCase() === trimmedTagQuery.toLowerCase()
    );

  const handleCreateTag = async () => {
    if (!canCreateTag || creatingTag) return;
    setCreatingTag(true);
    try {
      const slug = trimmedTagQuery
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const res = await saveBlogTagAction({
        name: trimmedTagQuery,
        slug,
        description: null,
        seoTitle: null,
        seoDescription: null,
      });
      if (res.success && res.id) {
        const newTag: AdminBlogTermOption = {
          id: res.id,
          name: trimmedTagQuery,
          slug: res.affectedSlugs?.[0] || slug,
          parentId: null,
          postCount: 0,
        };
        setAvailableTags((prev) =>
          prev.some((t) => t.id === newTag.id) ? prev : [newTag, ...prev]
        );
        setSelectedTagIds((prev) =>
          prev.includes(newTag.id) ? prev : [...prev, newTag.id]
        );
        setTagSearch("");
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Failed to create tag.",
        });
      }
    } finally {
      setCreatingTag(false);
    }
  };

  const handleDeleteTag = async (tag: AdminBlogTermOption) => {
    if (deletingTagId) return;
    setDeletingTagId(tag.id);
    try {
      const res = await deleteBlogTagAction(tag.id);
      if (res.success) {
        setAvailableTags((prev) => prev.filter((t) => t.id !== tag.id));
        setSelectedTagIds((prev) => prev.filter((id) => id !== tag.id));
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Failed to delete tag.",
        });
      }
    } finally {
      setDeletingTagId(null);
    }
  };

  const allowedStatusOptions = useMemo(() => {
    const current = initialPost?.status ?? BlogPostStatus.DRAFT;
    const validTargets =
      mode === "edit"
        ? BLOG_ALLOWED_STATUS_TRANSITIONS[current]
        : [
            BlogPostStatus.DRAFT,
            BlogPostStatus.PENDING_REVIEW,
            BlogPostStatus.SCHEDULED,
            BlogPostStatus.PUBLISHED,
            BlogPostStatus.PRIVATE,
          ];

    return validTargets.filter((target) => {
      if (target === current && mode === "edit") return true;
      const needsPublish =
        target === BlogPostStatus.PUBLISHED ||
        target === BlogPostStatus.SCHEDULED ||
        target === BlogPostStatus.PRIVATE ||
        current === BlogPostStatus.PUBLISHED ||
        current === BlogPostStatus.SCHEDULED ||
        current === BlogPostStatus.PRIVATE;
      if (needsPublish && !canPublish) return false;

      const needsDelete =
        target === BlogPostStatus.ARCHIVED ||
        target === BlogPostStatus.TRASHED ||
        current === BlogPostStatus.ARCHIVED ||
        current === BlogPostStatus.TRASHED;
      if (needsDelete && !canDelete) return false;

      return true;
    });
  }, [initialPost?.status, mode, canPublish, canDelete]);

  const canEditCurrentPost = useMemo(() => {
    if (mode === "create") return true;
    const curr = initialPost?.status;
    if (
      (curr === BlogPostStatus.PUBLISHED ||
        curr === BlogPostStatus.SCHEDULED ||
        curr === BlogPostStatus.PRIVATE) &&
      !canPublish
    ) {
      return false;
    }
    if (
      (curr === BlogPostStatus.ARCHIVED || curr === BlogPostStatus.TRASHED) &&
      !canDelete
    ) {
      return false;
    }
    return true;
  }, [mode, initialPost?.status, canPublish, canDelete]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    setIsDirty(true);
    if (!slugManuallyEdited) {
      setSlug(slugify(val));
    }
  };

  const toggleCategory = (catId: string) => {
    setIsDirty(true);
    setSelectedCategoryIds((prev) => {
      const exists = prev.includes(catId);
      const next = exists ? prev.filter((id) => id !== catId) : [...prev, catId];
      if (!next.includes(primaryCategoryId)) {
        setPrimaryCategoryId(next[0] ?? "");
      }
      return next;
    });
  };

  const toggleTag = (tagId: string) => {
    setIsDirty(true);
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId]
    );
  };

  const handleFeaturedSelected = (media: SelectedBlogMediaPayload) => {
    setIsDirty(true);
    setFeaturedMediaId(media.blogMediaId);
    setFeaturedMediaUrl(media.url);
    setFeaturedImageAlt(media.altText);
    setFeaturedImageCaption(media.caption);
    setIsFeaturedModalOpen(false);
  };

  const savePost = async (overrideStatus?: BlogPostStatus) => {
    if (!canEditCurrentPost) return;
    const effectiveStatus = overrideStatus ?? status;

    if (
      effectiveStatus === BlogPostStatus.SCHEDULED &&
      !scheduledForStr.trim()
    ) {
      setFeedback({
        type: "error",
        message: "Select a scheduled publication date and time first.",
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const payload = {
        title,
        slug,
        excerpt: excerpt || null,
        contentHtml,
        contentDirty: isContentDirty,
        status: effectiveStatus,
        commentStatus: commentStatus === "" ? null : commentStatus,
        authorId: authorId || null,
        featuredMediaId,
        featuredImageAlt: featuredMediaId ? featuredImageAlt : null,
        featuredImageCaption: featuredMediaId ? featuredImageCaption : null,
        publishedAt: publishedAtStr ? new Date(publishedAtStr).toISOString() : null,
        scheduledFor: scheduledForStr
          ? new Date(scheduledForStr).toISOString()
          : null,
        categoryIds: selectedCategoryIds,
        primaryCategoryId: primaryCategoryId || selectedCategoryIds[0] || null,
        tagIds: selectedTagIds,
        focusKeyword: seoValues.focusKeyword || null,
        seoTitle: seoValues.seoTitle || null,
        seoDescription: seoValues.seoDescription || null,
        canonicalUrl: seoValues.canonicalUrl || null,
        noIndex: seoValues.noIndex,
        noFollow: seoValues.noFollow,
        ogTitle: seoValues.ogTitle || null,
        ogDescription: seoValues.ogDescription || null,
        ogImageUrl: seoValues.ogImageUrl || null,
        twitterTitle: seoValues.twitterTitle || null,
        twitterDescription: seoValues.twitterDescription || null,
        twitterImageUrl: seoValues.twitterImageUrl || null,
        twitterCard: seoValues.twitterCard,
        faqs: faqs
          .map((f) => ({
            question: f.question.trim(),
            answerHtml: f.answerHtml.trim(),
          }))
          .filter((f) => f.question && f.answerHtml),
        revisionNote: revisionNote.trim() || null,
      };

      const res =
        mode === "create"
          ? await createBlogPostAction(payload)
          : await updateBlogPostAction({
              id: initialPost!.id,
              expectedUpdatedAt,
              data: payload,
            });

      if (!res.success) {
        setFeedback({
          type: res.conflict ? "conflict" : "error",
          message: res.error || "Failed to save blog post.",
        });
        return;
      }

      try {
        localStorage.removeItem(storageDraftKey);
      } catch {
        // Ignore
      }
      setLocalDraftRecovery(null);
      setIsDirty(false);
      setIsContentDirty(false);
      setRevisionNote("");
      if (res.status) setStatus(res.status);
      if (res.updatedAt) setExpectedUpdatedAt(res.updatedAt);

      if (mode === "create" && res.redirectTo) {
        router.replace(res.redirectTo);
        return;
      }

      const searchFailed = Boolean(res.searchSync && !res.searchSync.ok);
      setFeedback({
        type: searchFailed ? "warning" : "success",
        message:
          res.message ||
          (searchFailed
            ? "Changes saved, but site-wide search index synchronization failed and can be retried."
            : "Changes saved."),
        retryPostId: searchFailed ? res.id ?? initialPost?.id : undefined,
      });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleRetrySearchSync = async (targetPostId: string) => {
    setIsRetryingSync(true);
    try {
      const retryRes = await retryBlogSearchSyncAction(targetPostId);
      if (retryRes.success) {
        setFeedback({
          type: "success",
          message: retryRes.message || "Site-wide search index synchronized.",
        });
      } else {
        setFeedback({
          type: "warning",
          message:
            retryRes.error ||
            "Search index synchronization failed again. You can retry or run search reindexing.",
          retryPostId: targetPostId,
        });
      }
    } finally {
      setIsRetryingSync(false);
    }
  };

  formSubmitRef.current = (overrideStatus?: BlogPostStatus) => {
    void savePost(overrideStatus);
  };

  const handleRestoreRevision = async (revId: string, revNum: number) => {
    if (!initialPost) return;
    if (
      !window.confirm(
        `Restore Revision #${revNum}? A snapshot of the current version will be saved automatically first.`
      )
    ) {
      return;
    }

    setIsRestoringRev(revId);
    setFeedback(null);
    try {
      const res = await restoreBlogRevisionAction({
        postId: initialPost.id,
        revisionId: revId,
        expectedUpdatedAt,
      });
      if (!res.success) {
        setFeedback({
          type: res.conflict ? "conflict" : "error",
          message: res.error || "Could not restore revision.",
        });
        return;
      }
      try {
        localStorage.removeItem(storageDraftKey);
      } catch {
        // Ignore
      }
      setIsDirty(false);
      setIsContentDirty(false);
      router.replace(
        `/admin/blogs/${initialPost.id}/edit?restored=${Date.now()}${
          res.searchSync && !res.searchSync.ok ? "&searchSyncFailed=1" : ""
        }`
      );
      router.refresh();
    } finally {
      setIsRestoringRev(null);
    }
  };

  const slugChangedOnPublished =
    mode === "edit" &&
    initialPost?.status === BlogPostStatus.PUBLISHED &&
    slug !== initialPost.slug;

  return (
    <div className="space-y-6 pb-14">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
            {status.replaceAll("_", " ")}
          </span>
          {isDirty ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              <Clock className="h-3 w-3" />
              Unsaved Changes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              All saved
            </span>
          )}
          {initialPost?.wpPostId ? (
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
              WP #{initialPost.wpPostId} · {initialPost.contentFormat}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "edit" && initialPost ? (
            <Link
              href={`/admin/blogs/${initialPost.id}/preview`}
              target="_blank"
              rel="noopener noreferrer"
              title={
                isDirty
                  ? "Preview shows the last saved version — click Save first to preview unsaved edits"
                  : "Open private draft preview"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0A1F44] hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview{isDirty ? " (Saved)" : ""}</span>
            </Link>
          ) : null}

          {mode === "edit" &&
          initialPost?.status === BlogPostStatus.PUBLISHED &&
          initialPost.publishedAt ? (
            <Link
              href={`/blog/${initialPost.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View Live</span>
            </Link>
          ) : null}

          {canEditCurrentPost &&
          status === BlogPostStatus.DRAFT &&
          !canPublish ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void savePost(BlogPostStatus.PENDING_REVIEW)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-900 hover:bg-orange-100 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Submit for Review</span>
            </button>
          ) : null}

          {canEditCurrentPost && canPublish && status !== BlogPostStatus.PUBLISHED ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void savePost(BlogPostStatus.PUBLISHED)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Publish Now</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={isSaving || !canEditCurrentPost}
            onClick={() => void savePost()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1A3A6B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {isSaving
                ? "Saving..."
                : mode === "create"
                ? "Create Post"
                : "Save Changes"}
            </span>
          </button>
        </div>
      </div>

      {/* Role restriction notice for Editors on published posts */}
      {!canEditCurrentPost ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
        >
          <strong>Read-Only View:</strong> This post is currently{" "}
          <strong>{initialPost?.status}</strong>. Modifying published, scheduled,
          or archived posts requires <strong>ADMIN</strong> or{" "}
          <strong>SUPER_ADMIN</strong> permissions.
        </div>
      ) : null}

      {/* Feedback & Concurrency Conflict Banner */}
      {feedback ? (
        <div
          role={feedback.type === "success" ? "status" : "alert"}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : feedback.type === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <span>{feedback.message}</span>
          <div className="flex items-center gap-2">
            {feedback.retryPostId ? (
              <button
                type="button"
                disabled={isRetryingSync}
                onClick={() => void handleRetrySearchSync(feedback.retryPostId!)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRetryingSync ? "animate-spin" : ""}`} />
                <span>{isRetryingSync ? "Retrying Sync..." : "Retry Search Sync"}</span>
              </button>
            ) : null}
            {feedback.type === "conflict" ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reload Latest Version</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* LocalStorage Draft Recovery Banner */}
      {localDraftRecovery ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
          <span>
            An unsaved local backup from{" "}
            <strong>{localDraftRecovery.savedAt}</strong> was found in this
            browser.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (localDraftRecovery.title) setTitle(localDraftRecovery.title);
                setExcerpt(localDraftRecovery.excerpt);
                setContentHtml(localDraftRecovery.contentHtml);
                setIsContentDirty(true);
                setIsDirty(true);
                setLocalDraftRecovery(null);
              }}
              className="rounded-md bg-[#0A1F44] px-3 py-1 font-bold text-white"
            >
              Restore Local Backup
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(storageDraftKey);
                } catch {}
                setLocalDraftRecovery(null);
              }}
              className="px-2 py-1 font-semibold text-blue-700"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* Two-Column Workspace */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left Main Content Column */}
        <div className="min-w-0 space-y-6">
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <label
                htmlFor="blog-title"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Blog Title (Page Primary H1) *
              </label>
              <input
                id="blog-title"
                type="text"
                required
                maxLength={512}
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Enter a clear, compelling article headline..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-serif text-xl font-bold text-[#0A1F44] outline-none focus:border-[#0A1F44] focus:bg-white"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="blog-slug"
                  className="text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  URL Slug *
                </label>
                {mode === "create" && slugManuallyEdited ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSlugManuallyEdited(false);
                      setSlug(slugify(title));
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:underline"
                  >
                    Auto-sync from title
                  </button>
                ) : null}
              </div>
              <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 focus-within:border-[#0A1F44] focus-within:bg-white">
                <span className="border-r border-slate-200 bg-slate-100 px-3 py-2 font-mono text-xs text-slate-500">
                  /blog/
                </span>
                <input
                  id="blog-slug"
                  type="text"
                  required
                  maxLength={255}
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(e.target.value.toLowerCase());
                    setIsDirty(true);
                  }}
                  placeholder="article-url-slug"
                  className="w-full bg-transparent px-3 py-2 font-mono text-xs text-slate-900 outline-none"
                />
              </div>
              {slugChangedOnPublished ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span>
                    Changing the slug of a published post changes its live URL.
                    Ensure a redirect exists if this URL is indexed.
                  </span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="blog-excerpt"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Short Excerpt / Summary
              </label>
              <textarea
                id="blog-excerpt"
                rows={3}
                maxLength={5000}
                value={excerpt}
                onChange={(e) => {
                  setExcerpt(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Brief summary shown on blog cards and used as default SEO description..."
                className={inputClass}
              />
            </div>
          </section>

          {/* Tiptap Rich-Text Editor */}
          <BlogRichTextEditor
            articleTitle={title}
            initialHtml={initialPost?.contentHtml ?? "<p></p>"}
            contentFormat={initialPost?.contentFormat}
            hasShortcodes={initialPost?.hasShortcodes}
            detectedShortcodes={initialPost?.detectedShortcodes}
            detectedBlocks={initialPost?.detectedBlocks}
            isLegacyPost={isLegacyPost}
            isContentDirty={isContentDirty}
            onChange={(html, dirty) => {
              setContentHtml(html);
              setIsContentDirty(dirty);
              if (dirty) setIsDirty(true);
            }}
            autosaveMessage={autosaveMessage}
          />

          {/* FAQ Editor */}
          <BlogFaqEditor
            faqs={faqs}
            onChange={(next) => {
              setFaqs(next);
              setIsDirty(true);
            }}
          />

          {/* SEO & Social Configuration */}
          <BlogSeoPanel
            articleTitle={title}
            articleSlug={slug}
            articleExcerpt={excerpt}
            featuredImageUrl={featuredMediaUrl}
            values={seoValues}
            onChange={(patch) => {
              setSeoValues((prev) => ({ ...prev, ...patch }));
              setIsDirty(true);
            }}
          />
        </div>

        {/* Right Sidebar Column */}
        <aside className="space-y-5">
          {/* Publishing Settings */}
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
              Publishing
            </h3>

            <div>
              <label
                htmlFor="blog-status"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Status
              </label>
              <select
                id="blog-status"
                value={status}
                disabled={!canEditCurrentPost}
                onChange={(e) => {
                  setStatus(e.target.value as BlogPostStatus);
                  setIsDirty(true);
                }}
                className={inputClass}
              >
                {allowedStatusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </div>

            {status === BlogPostStatus.SCHEDULED ? (
              <div>
                <label
                  htmlFor="blog-scheduled-for"
                  className="mb-1 block text-xs font-bold text-blue-800"
                >
                  Schedule Publication Date &amp; Time *
                </label>
                <input
                  id="blog-scheduled-for"
                  type="datetime-local"
                  value={scheduledForStr}
                  onChange={(e) => {
                    setScheduledForStr(e.target.value);
                    setIsDirty(true);
                  }}
                  className={inputClass}
                />
              </div>
            ) : null}

            {status === BlogPostStatus.PUBLISHED && canPublish ? (
              <div>
                <label
                  htmlFor="blog-published-at"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Publication Date &amp; Time
                </label>
                <input
                  id="blog-published-at"
                  type="datetime-local"
                  value={publishedAtStr}
                  onChange={(e) => {
                    setPublishedAtStr(e.target.value);
                    setIsDirty(true);
                  }}
                  className={inputClass}
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor="blog-comment-status"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Comments Policy (Admin / Archive Metadata)
              </label>
              <select
                id="blog-comment-status"
                value={commentStatus}
                disabled={!canEditCurrentPost}
                onChange={(e) => {
                  setCommentStatus(
                    e.target.value as "" | "open" | "closed"
                  );
                  setIsDirty(true);
                }}
                className={inputClass}
              >
                {mode === "edit" && !initialPost?.commentStatus ? (
                  <option value="">Unset (Preserve Imported)</option>
                ) : null}
                <option value="open">Open (Comments Enabled)</option>
                <option value="closed">Closed (Comments Disabled)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="blog-revision-note"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Revision Note (optional)
              </label>
              <input
                id="blog-revision-note"
                type="text"
                maxLength={512}
                value={revisionNote}
                onChange={(e) => setRevisionNote(e.target.value)}
                placeholder="e.g. Updated admission deadlines"
                className={inputClass}
              />
            </div>
          </section>

          {/* Featured Image */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                Featured Image
              </h3>
              {featuredMediaId ? (
                <button
                  type="button"
                  onClick={() => {
                    setFeaturedMediaId(null);
                    setFeaturedMediaUrl("");
                    setFeaturedImageAlt("");
                    setFeaturedImageCaption("");
                    setIsDirty(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove</span>
                </button>
              ) : null}
            </div>

            {featuredMediaUrl ? (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={featuredMediaUrl}
                  alt={featuredImageAlt || title || "Featured preview"}
                  className="aspect-[16/9] w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-[16/9] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                <ImageIcon className="mb-1.5 h-7 w-7" />
                <span>No featured image selected</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsFeaturedModalOpen(true)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-[#0A1F44] transition hover:bg-slate-100"
            >
              {featuredMediaId ? "Replace Featured Image" : "Choose or Upload Image"}
            </button>

            {featuredMediaId ? (
              <div className="space-y-2.5 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Image Alt Text
                  </label>
                  <input
                    type="text"
                    value={featuredImageAlt}
                    onChange={(e) => {
                      setFeaturedImageAlt(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Describe featured image..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Image Caption (optional)
                  </label>
                  <input
                    type="text"
                    value={featuredImageCaption}
                    onChange={(e) => {
                      setFeaturedImageCaption(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Optional photo credit / caption"
                    className={inputClass}
                  />
                </div>
              </div>
            ) : null}
          </section>

          {/* Author */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-[#E8871A]" />
              <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                Author
              </h3>
            </div>
            <select
              aria-label="Blog author"
              value={authorId}
              onChange={(e) => {
                setAuthorId(e.target.value);
                setIsDirty(true);
              }}
              className={inputClass}
            >
              <option value="">Default / Unassigned</option>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName === "GU" ? "Geeta University" : a.displayName}
                </option>
              ))}
            </select>
          </section>

          {/* Categories */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-[#E8871A]" />
              <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                Categories ({selectedCategoryIds.length})
              </h3>
            </div>

            {categories.length === 0 ? (
              <p className="text-xs text-slate-500">No categories available yet.</p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {categories.map((cat) => {
                  const checked = selectedCategoryIds.includes(cat.id);
                  return (
                    <label
                      key={cat.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-slate-50"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat.id)}
                          className="accent-[#0A1F44]"
                        />
                        <span className="truncate font-medium text-slate-700">
                          {cat.name}
                        </span>
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {cat.postCount}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {selectedCategoryIds.length > 1 ? (
              <div className="border-t border-slate-100 pt-2.5">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Primary Category
                </label>
                <select
                  value={primaryCategoryId}
                  onChange={(e) => {
                    setPrimaryCategoryId(e.target.value);
                    setIsDirty(true);
                  }}
                  className={inputClass}
                >
                  {categories
                    .filter((c) => selectedCategoryIds.includes(c.id))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : null}
          </section>

          {/* Tags */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#E8871A]" />
              <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                Tags ({selectedTagIds.length})
              </h3>
            </div>

            {selectedTagsList.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedTagsList.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800"
                  >
                    <span>#{tag.name}</span>
                    <button
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      aria-label={`Remove tag ${tag.name}`}
                      className="text-slate-500 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={tagSearch}
                onChange={(e) => setTagSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canCreateTag) {
                    e.preventDefault();
                    void handleCreateTag();
                  }
                }}
                placeholder="Search or create tag..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#0A1F44]"
              />
            </div>

            {canCreateTag && (
              <button
                type="button"
                disabled={creatingTag}
                onClick={() => void handleCreateTag()}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#0A1F44]/40 bg-[#0A1F44]/5 px-3 py-1.5 text-xs font-semibold text-[#0A1F44] transition-colors hover:bg-[#0A1F44]/10 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {creatingTag
                  ? `Creating "#${trimmedTagQuery}"...`
                  : `Create "#${trimmedTagQuery}"`}
              </button>
            )}

            <div className="max-h-44 space-y-1 overflow-y-auto pr-1 text-xs">
              {filteredTags.map((tag) => {
                const checked = selectedTagIds.includes(tag.id);
                return (
                  <label
                    key={tag.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-slate-50"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTag(tag.id)}
                        className="accent-[#0A1F44]"
                      />
                      <span className="truncate text-slate-700">#{tag.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">
                        {tag.postCount}
                      </span>
                      <button
                        type="button"
                        disabled={deletingTagId === tag.id}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleDeleteTag(tag);
                        }}
                        title={`Delete #${tag.name}`}
                        aria-label={`Delete #${tag.name}`}
                        className="cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* Revisions History (Edit Mode) */}
          {mode === "edit" && initialPost ? (
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#E8871A]" />
                <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                  Revisions ({initialPost.revisions.length})
                </h3>
              </div>

              {initialPost.revisions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  A revision snapshot will be created automatically on save.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {initialPost.revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0A1F44]">
                          Rev #{rev.revisionNumber}
                          {rev.wpRevisionId ? ` (WP #${rev.wpRevisionId})` : ""}
                        </span>
                        {canEditCurrentPost ? (
                          <button
                            type="button"
                            disabled={isRestoringRev !== null}
                            onClick={() =>
                              void handleRestoreRevision(
                                rev.id,
                                rev.revisionNumber
                              )
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            {isRestoringRev === rev.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3 w-3" />
                            )}
                            <span>Restore</span>
                          </button>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-600">
                        {rev.note || rev.title}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {rev.authorName || "System"} ·{" "}
                        {(rev.wpModifiedAt ?? rev.createdAt).toLocaleDateString(
                          "en-IN",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {initialPost.postMetaCount > 0 ? (
                <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <strong>{initialPost.postMetaCount}</strong> preserved
                  WordPress metadata rows remain untouched on save.
                </p>
              ) : null}
            </section>
          ) : null}
        </aside>
      </div>

      <BlogMediaPickerModal
        isOpen={isFeaturedModalOpen}
        purpose="featured"
        onClose={() => setIsFeaturedModalOpen(false)}
        onSelect={handleFeaturedSelected}
      />
    </div>
  );
}
