import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { BlogAdminTabs } from "@/components/admin/blog/BlogAdminTabs";
import { BlogAuthorsManager } from "@/components/admin/blog/BlogAuthorsManager";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { listAdminBlogAuthors } from "@/server/services/adminBlogAuthors";

export const dynamic = "force-dynamic";

export default async function AdminBlogAuthorsPage() {
  const session = await requireAdminSession();
  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const canDelete = hasPermission(session.user.role, "deleteContent");
  const canManageSettings = hasPermission(session.user.role, "manageSettings");
  const result = await listAdminBlogAuthors({ role: session.user.role });

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl font-bold text-[#0A1F44]">
            Blog Authors
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage article byline profiles, author avatars, bios, and linked
            CMS contributor accounts.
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
        activeTab="authors"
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
              Blog database tables are not deployed in this environment yet
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Apply the blog database migration before managing authors.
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
        <BlogAuthorsManager
          authors={result.authors}
          adminUsers={result.adminUsers}
          canManageAccountLinks={result.canManageAccountLinks}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}
