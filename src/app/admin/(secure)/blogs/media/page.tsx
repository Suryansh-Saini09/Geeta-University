import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { BlogAdminTabs } from "@/components/admin/blog/BlogAdminTabs";
import { BlogMediaLibraryManager } from "@/components/admin/blog/BlogMediaLibraryManager";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import {
  getAdminBlogMediaOverview,
  type BlogMediaLibraryFilter,
} from "@/server/media/blogAdminMediaService";

export const dynamic = "force-dynamic";

interface AdminBlogMediaPageProps {
  searchParams: Promise<{
    q?: string;
    filter?: string;
    page?: string;
  }>;
}

export default async function AdminBlogMediaPage({
  searchParams,
}: AdminBlogMediaPageProps) {
  const [params, session] = await Promise.all([
    searchParams,
    requireAdminSession(),
  ]);

  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const query = params.q?.trim() ?? "";
  const filter: BlogMediaLibraryFilter =
    params.filter === "cms" ||
    params.filter === "legacy" ||
    params.filter === "missing"
      ? params.filter
      : "all";
  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const canDelete = hasPermission(session.user.role, "deleteContent");
  const canManageSettings = hasPermission(session.user.role, "manageSettings");

  const overview = await getAdminBlogMediaOverview({
    query,
    filter,
    page,
    pageSize: 24,
  });

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl font-bold text-[#0A1F44]">
            Blog Media Library
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload optimized WebP images, update alt text and captions, inspect
            article usage, and audit migrated WordPress media assets.
          </p>
        </div>

        <Link
          href="/admin/media"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-[#0A1F44] shadow-2xs transition hover:bg-slate-50"
        >
          <span>University Media Library</span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
        </Link>
      </div>

      <BlogAdminTabs activeTab="media" canManageSettings={canManageSettings} />

      {!overview.schemaReady ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Blog media tables are not deployed in this environment yet
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Apply the blog database migration before managing blog media.
            </p>
          </div>
        </div>
      ) : overview.errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {overview.errorMessage}
        </div>
      ) : (
        <BlogMediaLibraryManager
          query={query}
          filter={filter}
          stats={overview.stats}
          items={overview.items}
          page={overview.page}
          totalCount={overview.totalCount}
          totalPages={overview.totalPages}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}
