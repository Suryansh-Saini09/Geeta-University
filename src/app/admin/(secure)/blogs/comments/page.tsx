import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { BlogAdminTabs } from "@/components/admin/blog/BlogAdminTabs";
import { BlogCommentsManager } from "@/components/admin/blog/BlogCommentsManager";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import {
  listAdminBlogComments,
  parseAdminBlogCommentFilters,
} from "@/server/services/adminBlogComments";

export const dynamic = "force-dynamic";

interface AdminBlogCommentsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminBlogCommentsPage({
  searchParams,
}: AdminBlogCommentsPageProps) {
  const [rawParams, session] = await Promise.all([
    searchParams,
    requireAdminSession(),
  ]);

  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const filters = parseAdminBlogCommentFilters(rawParams);
  const canManageSettings = hasPermission(session.user.role, "manageSettings");
  const result = await listAdminBlogComments(session.user.role, filters);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl font-bold text-[#0A1F44]">
            Blog Comments Moderation
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Admin-only moderation queue for migrated WordPress comments and
            threaded administrative replies (not displayed on public articles).
          </p>
        </div>

        <Link
          href="/blog"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-[#0A1F44] shadow-2xs transition hover:bg-slate-50"
        >
          <span>View Public Blog</span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
        </Link>
      </div>

      <BlogAdminTabs
        activeTab="comments"
        canManageSettings={canManageSettings}
      />

      {!result.schemaReady ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Blog comment tables are not deployed in this environment yet
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Apply the blog database migration before moderating blog comments.
            </p>
          </div>
        </div>
      ) : result.errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {result.errorMessage}
        </div>
      ) : (
        <BlogCommentsManager
          filters={filters}
          stats={result.stats}
          items={result.items}
          totalCount={result.totalCount}
          page={result.page}
          totalPages={result.totalPages}
          canViewPii={result.canViewPii}
          canModerate={result.canModerate}
          canDelete={result.canDelete}
        />
      )}
    </div>
  );
}
