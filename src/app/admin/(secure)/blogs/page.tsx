import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink, Plus } from "lucide-react";

import { BlogAdminTabs } from "@/components/admin/blog/BlogAdminTabs";
import { BlogDashboardStats } from "@/components/admin/blog/BlogDashboardStats";
import { BlogPostsTable } from "@/components/admin/blog/BlogPostsTable";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import {
  getAdminBlogDashboardStats,
  getAdminBlogFilterOptions,
  getAdminBlogPosts,
  parseAdminBlogFilters,
} from "@/server/services/adminBlogs";

export const dynamic = "force-dynamic";

interface AdminBlogsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminBlogsPage({ searchParams }: AdminBlogsPageProps) {
  const [rawParams, session] = await Promise.all([
    searchParams,
    requireAdminSession(),
  ]);

  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const filters = parseAdminBlogFilters(rawParams);
  const canManageContent = hasPermission(session.user.role, "manageContent");
  const canPublish = hasPermission(session.user.role, "publishContent");
  const canDelete = hasPermission(session.user.role, "deleteContent");
  const canManageSettings = hasPermission(session.user.role, "manageSettings");

  const [stats, filterOptions, postsResult] = await Promise.all([
    getAdminBlogDashboardStats(),
    getAdminBlogFilterOptions(),
    getAdminBlogPosts(filters),
  ]);

  const schemaReady = stats.schemaReady && postsResult.schemaReady;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl font-bold text-[#0A1F44]">
            Blog Management
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse, search, filter, and audit university blog articles across drafts,
            scheduled releases, and published posts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/blog"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-[#0A1F44] shadow-2xs transition hover:bg-slate-50"
          >
            <span>View Public Blog</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </Link>

          {canManageContent ? (
            <Link
              href="/admin/blogs/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1A3A6B]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Blog</span>
            </Link>
          ) : null}
        </div>
      </div>

      <BlogAdminTabs activeTab="posts" canManageSettings={canManageSettings} />

      {/* Role Notice */}
      {!canPublish ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          Signed in with <strong className="text-slate-800">{session.user.role}</strong>{" "}
          access: you can view and manage blog drafts; publishing, scheduling, and
          archiving require <strong className="text-slate-800">ADMIN</strong> or{" "}
          <strong className="text-slate-800">SUPER_ADMIN</strong> permissions.
        </div>
      ) : null}

      {/* Schema Not Ready Banner (e.g., before migration runs in production DB) */}
      {!schemaReady ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold">Blog database tables are not deployed in this environment yet</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              The connected database does not contain the migrated <code>BlogPost</code> /
              taxonomy tables yet. Counts below reflect zero until the blog migration is
              applied to this database environment.
            </p>
          </div>
        </div>
      ) : null}

      {postsResult.errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"
        >
          {postsResult.errorMessage}
        </div>
      ) : null}

      {/* Dashboard Statistics */}
      <BlogDashboardStats stats={stats} filters={filters} />

      {/* Server-side Paginated Listing */}
      <BlogPostsTable
        filters={filters}
        result={postsResult}
        categories={filterOptions.categories}
        tags={filterOptions.tags}
        authors={filterOptions.authors}
        canManageContent={canManageContent}
        canPublish={canPublish}
        canDelete={canDelete}
      />
    </div>
  );
}
