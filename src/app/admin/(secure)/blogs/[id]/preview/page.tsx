import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Eye,
  FolderOpen,
  Pencil,
  ShieldCheck,
  Tag,
} from "lucide-react";

import BlogArticleContent from "@/components/blog/BlogArticleContent";
import BlogArticleHeader from "@/components/blog/BlogArticleHeader";
import BlogFAQ from "@/components/blog/BlogFAQ";
import BlogFeaturedImage from "@/components/blog/BlogFeaturedImage";
import BlogTableOfContents from "@/components/blog/BlogTableOfContents";
import {
  buildBlogExcerptText,
  extractValidBlogFaqs,
} from "@/lib/blog/blogContent";
import { selectBlogMediaImage } from "@/lib/blog/blogMedia";
import type { BlogBreadcrumbItem } from "@/lib/blog/blogStructuredData";
import { sanitizeBlogHtml } from "@/lib/security/blogHtmlSanitizer";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { getAdminBlogPostForPreview } from "@/server/services/adminBlogEditor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Draft Preview",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

interface BlogPreviewPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminBlogPreviewPage({
  params,
}: BlogPreviewPageProps) {
  const [{ id }, session] = await Promise.all([params, requireAdminSession()]);
  if (!hasPermission(session.user.role, "manageContent")) {
    notFound();
  }

  const result = await getAdminBlogPostForPreview(id);
  if (!result.schemaReady) {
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
          <p className="font-bold">
            Blog tables are not deployed in this database environment.
          </p>
        </div>
      </div>
    );
  }

  const post = result.post;
  if (!post) {
    notFound();
  }

  const { sanitizedHtml, headings } = sanitizeBlogHtml(post.contentHtml);
  const faqs = extractValidBlogFaqs(post.structuredData);
  const showToc = headings.length >= 2;
  const heroMedia = selectBlogMediaImage(post.featuredMedia, {
    role: "hero",
    fallbackAlt: post.title,
  });

  const breadcrumbs: BlogBreadcrumbItem[] = [
    { name: "Home", href: "/" },
    { name: "Blog", href: "/blog" },
    ...(post.primaryCategory
      ? [
          {
            name: post.primaryCategory.name,
            href: `/blog/category/${post.primaryCategory.slug}`,
          },
        ]
      : []),
    { name: post.title },
  ];

  const previewSeoTitle =
    post.seoTitle?.trim() || `${post.title} - Geeta University Blog`;
  const previewSeoDesc =
    post.seoDescription?.trim() ||
    buildBlogExcerptText(post.excerpt, post.contentHtml, 160);

  return (
    <div className="space-y-5 pb-12">
      {/* Admin Private Preview Control Bar */}
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-amber-950">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A1F44] px-3 py-1 font-bold text-white">
              <Eye className="h-3.5 w-3.5" />
              ADMIN PREVIEW ({post.status.replaceAll("_", " ")})
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-amber-900">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              Authenticated &amp; protected (<code>noindex, nofollow</code>) —
              viewing does not alter publication status.
            </span>
            {post.status === "SCHEDULED" && post.scheduledFor ? (
              <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold text-blue-900">
                Scheduled:{" "}
                {post.scheduledFor.toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/admin/blogs/${post.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1F44] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1A3A6B]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Post</span>
            </Link>
            {post.isPubliclyVisible ? (
              <Link
                href={`/blog/${post.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>View Live</span>
              </Link>
            ) : null}
          </div>
        </div>

        {/* SEO Metadata Preview Summary */}
        <div className="mt-3 grid gap-2 border-t border-amber-200/80 pt-2.5 text-xs text-amber-900 sm:grid-cols-2">
          <div>
            <span className="font-bold">SEO Title:</span> {previewSeoTitle}
          </div>
          <div>
            <span className="font-bold">Slug:</span>{" "}
            <code>/blog/{post.slug}</code>
          </div>
          {previewSeoDesc ? (
            <div className="sm:col-span-2">
              <span className="font-bold">Meta Description:</span>{" "}
              {previewSeoDesc}
            </div>
          ) : null}
        </div>
      </div>

      {/* Exact Public Article Rendering Surface */}
      <article className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] text-[#1A1A2E] shadow-sm">
        <BlogArticleHeader post={post} breadcrumbs={breadcrumbs} />

        <section className="w-full py-10 sm:py-14">
          <div
            className={`mx-auto px-4 sm:px-6 lg:px-8 ${
              showToc ? "max-w-7xl" : "max-w-[820px]"
            }`}
          >
            <div
              className={
                showToc
                  ? "grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12"
                  : ""
              }
            >
              <div className={showToc ? "max-w-[820px] min-w-0" : "min-w-0"}>
                {heroMedia ? (
                  <div className="mb-8">
                    <BlogFeaturedImage
                      media={post.featuredMedia}
                      title={post.title}
                      categoryLabel={post.primaryCategory?.name}
                      role="hero"
                      priority
                    />
                  </div>
                ) : null}

                {showToc ? (
                  <BlogTableOfContents headings={headings} variant="mobile" />
                ) : null}

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8 lg:p-10">
                  <BlogArticleContent sanitizedHtml={sanitizedHtml} />
                </div>

                {post.categories.length > 0 || post.tags.length > 0 ? (
                  <footer className="mt-8 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
                    {post.categories.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                          <FolderOpen
                            className="h-3.5 w-3.5 text-[#E8871A]"
                            aria-hidden="true"
                          />
                          Categories:
                        </span>
                        {post.categories.map((cat) => (
                          <span
                            key={cat.slug}
                            className="rounded-full bg-[#0A1F44]/8 px-3 py-1 text-xs font-semibold text-[#1A3A6B]"
                          >
                            {cat.name}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {post.tags.length > 0 ? (
                      <div
                        className={`flex flex-wrap items-center gap-2 ${
                          post.categories.length > 0
                            ? "mt-4 border-t border-[#E2E8F0] pt-4"
                            : ""
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                          <Tag
                            className="h-3.5 w-3.5 text-[#E8871A]"
                            aria-hidden="true"
                          />
                          Tags:
                        </span>
                        {post.tags.map((tag) => (
                          <span
                            key={tag.slug}
                            className="rounded-full border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-1 text-xs font-medium text-[#475569]"
                          >
                            #{tag.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </footer>
                ) : null}

                <BlogFAQ faqs={faqs} />
              </div>

              {showToc ? (
                <BlogTableOfContents headings={headings} variant="desktop" />
              ) : null}
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}
