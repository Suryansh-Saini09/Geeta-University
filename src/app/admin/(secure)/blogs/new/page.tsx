import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { BlogPostForm } from "@/components/admin/blog/BlogPostForm";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { getAdminBlogEditorBootstrap } from "@/server/services/adminBlogEditor";

export const dynamic = "force-dynamic";

export default async function NewBlogPostPage() {
  const session = await requireAdminSession();
  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const bootstrap = await getAdminBlogEditorBootstrap();
  const canPublish = hasPermission(session.user.role, "publishContent");
  const canDelete = hasPermission(session.user.role, "deleteContent");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/admin/blogs"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A1F44]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Blog Management</span>
          </Link>
          <h2 className="mt-2 font-serif text-3xl font-bold text-[#0A1F44]">
            Create New Blog Post
          </h2>
        </div>
      </div>

      {!bootstrap.schemaReady ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Blog tables are not deployed in this database environment
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Blog creation requires the blog database schema to be migrated
              first.
            </p>
          </div>
        </div>
      ) : (
        <BlogPostForm
          mode="create"
          authors={bootstrap.authors}
          categories={bootstrap.categories}
          tags={bootstrap.tags}
          canPublish={canPublish}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}
