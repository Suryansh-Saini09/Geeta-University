"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { slugify } from "@/lib/cms/htmlSanitizer";
import {
  deleteBlogAuthorAction,
  saveBlogAuthorAction,
} from "@/features/admin/blogs/authorActions";
import type {
  AdminBlogAuthorRow,
  AdminLinkableUserOption,
} from "@/server/services/adminBlogAuthors";
import {
  BlogMediaPickerModal,
  type SelectedBlogMediaPayload,
} from "./BlogMediaPickerModal";

interface BlogAuthorsManagerProps {
  authors: AdminBlogAuthorRow[];
  adminUsers: AdminLinkableUserOption[];
  canManageAccountLinks: boolean;
  canDelete: boolean;
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A1F44] focus:bg-white";

export function BlogAuthorsManager({
  authors,
  adminUsers,
  canManageAccountLinks,
  canDelete,
}: BlogAuthorsManagerProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [adminUserId, setAdminUserId] = useState("");
  const [isLegacyOnly, setIsLegacyOnly] = useState(false);

  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setDisplayName("");
    setSlug("");
    setSlugTouched(false);
    setFirstName("");
    setLastName("");
    setEmail("");
    setBio("");
    setAvatarUrl("");
    setWebsiteUrl("");
    setAdminUserId("");
    setIsLegacyOnly(false);
  };

  const startEdit = (author: AdminBlogAuthorRow) => {
    setEditingId(author.id);
    setDisplayName(author.displayName);
    setSlug(author.slug);
    setSlugTouched(true);
    setFirstName(author.firstName ?? "");
    setLastName(author.lastName ?? "");
    setEmail(author.email ?? "");
    setBio(author.bio ?? "");
    setAvatarUrl(author.avatarUrl ?? "");
    setWebsiteUrl(author.websiteUrl ?? "");
    setAdminUserId(author.adminUserId ?? "");
    setIsLegacyOnly(author.isLegacyOnly);
    setFeedback(null);
  };

  const handleAvatarSelected = (media: SelectedBlogMediaPayload) => {
    setAvatarUrl(media.url);
    setIsAvatarPickerOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveBlogAuthorAction({
        id: editingId,
        displayName,
        slug,
        firstName: firstName || null,
        lastName: lastName || null,
        email: canManageAccountLinks ? email || null : null,
        bio: bio || null,
        avatarUrl: avatarUrl || null,
        websiteUrl: websiteUrl || null,
        adminUserId: canManageAccountLinks ? adminUserId || null : null,
        isLegacyOnly,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to save author.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: res.message || "Author profile saved.",
      });
      resetForm();
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (author: AdminBlogAuthorRow) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Delete author "${author.displayName}"? This action is audited and permanent.`
      )
    ) {
      return;
    }

    setDeletingId(author.id);
    setFeedback(null);
    try {
      const res = await deleteBlogAuthorAction(author.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Could not delete author.",
        });
        return;
      }

      if (editingId === author.id) resetForm();
      setFeedback({
        type: "success",
        message: res.message || "Author deleted.",
      });
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredAuthors = q
    ? authors.filter(
        (a) =>
          a.displayName.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          (a.bio ?? "").toLowerCase().includes(q)
      )
    : authors;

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
          className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0A1F44]">
              <User className="h-4 w-4 text-[#E8871A]" />
              <span>{editingId ? "Edit Author Profile" : "Add Author Profile"}</span>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
              <span>Display Name *</span>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                placeholder="e.g. Dr. Meera Sharma"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
              <span>Author Slug *</span>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="dr-meera-sharma"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>First Name</span>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>Last Name</span>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          {/* Avatar picker + URL */}
          <div className="space-y-1.5 text-xs font-semibold text-slate-700">
            <span>Author Avatar Image</span>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={displayName || "Author avatar preview"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-5 w-5 text-slate-400" />
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <input
                  type="text"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="/blog/wp-content/uploads/... or https://..."
                  className={inputClass}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAvatarPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A1F44] hover:bg-slate-50"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#E8871A]" />
                    <span>Pick or Upload Avatar</span>
                  </button>
                  {avatarUrl ? (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl("")}
                      className="text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Bio / Editorial Designation</span>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short author biography displayed at the bottom of published articles..."
              className={inputClass}
            />
          </label>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Profile Website URL (Optional)</span>
            <input
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://geetauniversity.edu.in/faculty/..."
              className={inputClass}
            />
          </label>

          {canManageAccountLinks ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0A1F44]" />
                <span>Admin Account &amp; Contact (Restricted)</span>
              </p>

              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Editorial Contact Email (never shown publicly)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="author@geetauniversity.edu.in"
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Linked CMS Admin Account</span>
                <select
                  value={adminUserId}
                  onChange={(e) => setAdminUserId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">None (Standalone editorial byline)</option>
                  {adminUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role}) — {u.email}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isLegacyOnly}
                  onChange={(e) => setIsLegacyOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0A1F44]"
                />
                <span>Legacy / Historical Byline Only</span>
              </label>
            </div>
          ) : (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              Linking CMS admin user accounts and viewing/editing author email
              addresses requires ADMIN or SUPER_ADMIN permissions.
            </p>
          )}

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
            <span>{editingId ? "Update Author" : "Create Author"}</span>
          </button>
        </form>

        {/* Authors List */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search authors by name, slug, or bio..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0A1F44]"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {filteredAuthors.length} author{filteredAuthors.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredAuthors.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-slate-500">
                No blog authors match your search.
              </div>
            ) : (
              filteredAuthors.map((author) => {
                const deleteDisabled =
                  !canDelete ||
                  deletingId === author.id ||
                  author.wpUserId !== null ||
                  author.totalPostCount > 0 ||
                  author.revisionCount > 0;

                return (
                  <div
                    key={author.id}
                    className={[
                      "flex flex-wrap items-start justify-between gap-4 p-4 transition hover:bg-slate-50/60",
                      editingId === author.id ? "bg-amber-50/40" : "",
                    ].join(" ")}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                        {author.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={author.avatarUrl}
                            alt={author.displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-5 w-5 text-slate-400" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-bold text-slate-900">
                            {author.displayName}
                          </h4>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {author.slug}
                          </code>
                          {author.wpUserId ? (
                            <span
                              title={`Migrated WP User #${author.wpUserId} (${author.wpUserLogin ?? "legacy"})`}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600"
                            >
                              WP #{author.wpUserId}
                            </span>
                          ) : null}
                          {author.isLegacyOnly ? (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                              Legacy Byline
                            </span>
                          ) : null}
                        </div>

                        {author.bio ? (
                          <p className="line-clamp-2 text-xs text-slate-600">
                            {author.bio}
                          </p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>
                            Posts:{" "}
                            <strong className="text-slate-700">
                              {author.publishedPostCount}
                            </strong>{" "}
                            pub / {author.totalPostCount} total
                          </span>
                          {author.adminUserName ? (
                            <span>
                              CMS Link:{" "}
                              <strong className="text-slate-700">
                                {author.adminUserName}
                              </strong>
                            </span>
                          ) : null}
                          {author.websiteUrl ? (
                            <a
                              href={author.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#0A1F44] hover:underline"
                            >
                              <span>Profile Link</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(author)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-bold text-[#0A1F44] hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      {canDelete ? (
                        <button
                          type="button"
                          disabled={deleteDisabled}
                          onClick={() => void handleDelete(author)}
                          title={
                            author.wpUserId
                              ? "Migrated WordPress authors are protected"
                              : author.totalPostCount > 0 || author.revisionCount > 0
                              ? "Reassign posts before deleting author"
                              : "Delete author"
                          }
                          className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {deletingId === author.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <BlogMediaPickerModal
        isOpen={isAvatarPickerOpen}
        purpose="featured"
        onClose={() => setIsAvatarPickerOpen(false)}
        onSelect={handleAvatarSelected}
      />
    </div>
  );
}
