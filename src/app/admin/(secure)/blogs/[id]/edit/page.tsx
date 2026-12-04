import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { BlogPostForm } from "@/components/admin/blog/BlogPostForm";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import {
  getAdminBlogEditorBootstrap,
  getAdminBlogPostForEdit,
} from "@/server/services/adminBlogEditor";

export const dynamic = "force-dynamic";

interface EditBlogPostPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    created?: string;
    restored?: string;
    duplicated?: string;
    searchSyncFailed?: string;
  }>;
}

export default async function EditBlogPostPage({
  params,
  searchParams,
}: EditBlogPostPageProps) {
  const [{ id }, query, session] = await Promise.all([
    params,
    searchParams,
    requireAdminSession(),
  ]);

  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const [bootstrap, postResult] = await Promise.all([
    getAdminBlogEditorBootstrap(),
    getAdminBlogPostForEdit(id),
  ]);

  if (!postResult.schemaReady || !bootstrap.schemaReady) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/blogs"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A1F44]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Blog Management</span>
        </Link>
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Blog tables are not deployed in this database environment
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!postResult.post) {
    notFound();
  }

  const initialNotice = query.created
    ? "Blog post created successfully."
    : query.duplicated
    ? "Draft duplicate created successfully. Review SEO fields and publish when ready."
    : query.restored
    ? "Revision restored successfully. A snapshot of the previous state was saved."
    : null;

  const initialSearchSyncWarning = query.searchSyncFailed
    ? "Blog post was saved, but site-wide search index synchronization failed and can be retried."
    : null;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/admin/blogs"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A1F44]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Blog Management</span>
        </Link>
        <h2 className="mt-2 font-serif text-3xl font-bold text-[#0A1F44]">
          Edit Blog Post
        </h2>
      </div>

      <BlogPostForm
        key={query.restored ?? "base"}
        mode="edit"
        initialPost={postResult.post}
        authors={bootstrap.authors}
        categories={bootstrap.categories}
        tags={bootstrap.tags}
        canPublish={hasPermission(session.user.role, "publishContent")}
        canDelete={hasPermission(session.user.role, "deleteContent")}
        initialNotice={initialNotice}
        initialSearchSyncWarning={initialSearchSyncWarning}
      />
    </div>
  );
}
