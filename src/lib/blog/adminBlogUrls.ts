import type { BlogCommentStatus, BlogPostStatus } from "@prisma/client";

export const ADMIN_BLOG_PAGE_SIZE = 15;
export const ADMIN_BLOG_MAX_PAGE = 1000;
export const ADMIN_BLOG_RECENT_DAYS = 7;

export const ADMIN_BLOG_SORT_OPTIONS = [
  "published_desc",
  "published_asc",
  "updated_desc",
  "updated_asc",
  "title_asc",
  "title_desc",
] as const;

export type AdminBlogSortOption = (typeof ADMIN_BLOG_SORT_OPTIONS)[number];

export const ADMIN_BLOG_CONTENT_FORMAT_OPTIONS = [
  "wordpress-html",
  "tiptap-html",
] as const;

export type AdminBlogContentFormatFilter =
  (typeof ADMIN_BLOG_CONTENT_FORMAT_OPTIONS)[number];

export const ADMIN_BLOG_UNASSIGNED_AUTHOR = "__unassigned__";

export interface AdminBlogFilters {
  query: string;
  status: BlogPostStatus | "ALL";
  category: string;
  tag: string;
  recentOnly: boolean;
  sort: AdminBlogSortOption;
  page: number;
  author?: string;
  contentFormat?: AdminBlogContentFormatFilter;
  verifyOnly?: boolean;
  shortcodesOnly?: boolean;
  missingMediaOnly?: boolean;
}

/**
 * Builds the canonical `/admin/blogs` URL preserving active filters while omitting defaults.
 */
export function buildAdminBlogsUrl(
  current: AdminBlogFilters,
  overrides: Partial<AdminBlogFilters> = {}
): string {
  const merged: AdminBlogFilters = { ...current, ...overrides };
  const params = new URLSearchParams();

  if (merged.query) params.set("q", merged.query);
  if (merged.status !== "ALL") params.set("status", merged.status);
  if (merged.category) params.set("category", merged.category);
  if (merged.tag) params.set("tag", merged.tag);
  if (merged.author) params.set("author", merged.author);
  if (merged.contentFormat) params.set("format", merged.contentFormat);
  if (merged.verifyOnly) params.set("verify", "1");
  if (merged.shortcodesOnly) params.set("shortcodes", "1");
  if (merged.missingMediaOnly) params.set("missingMedia", "1");
  if (merged.recentOnly) params.set("recent", "1");
  if (merged.sort !== "published_desc") params.set("sort", merged.sort);
  if (merged.page > 1) params.set("page", String(merged.page));

  const qs = params.toString();
  return qs ? `/admin/blogs?${qs}` : "/admin/blogs";
}

export type AdminBlogCommentOriginFilter = "all" | "wp" | "cms";

export interface AdminBlogCommentFilters {
  query: string;
  status: "ALL" | BlogCommentStatus;
  origin: AdminBlogCommentOriginFilter;
  postId: string;
  page: number;
}

export function buildAdminBlogCommentsUrl(
  current: AdminBlogCommentFilters,
  overrides: Partial<AdminBlogCommentFilters> = {}
): string {
  const merged = { ...current, ...overrides };
  const params = new URLSearchParams();
  if (merged.query) params.set("q", merged.query);
  if (merged.status !== "ALL") params.set("status", merged.status);
  if (merged.origin !== "all") params.set("origin", merged.origin);
  if (merged.postId) params.set("postId", merged.postId);
  if (merged.page > 1) params.set("page", String(merged.page));
  const qs = params.toString();
  return qs ? `/admin/blogs/comments?${qs}` : "/admin/blogs/comments";
}
