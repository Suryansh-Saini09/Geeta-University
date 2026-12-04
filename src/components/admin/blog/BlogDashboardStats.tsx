import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileEdit,
  History,
} from "lucide-react";

import {
  ADMIN_BLOG_RECENT_DAYS,
  buildAdminBlogsUrl,
  type AdminBlogFilters,
} from "@/lib/blog/adminBlogUrls";
import type { AdminBlogDashboardStats } from "@/server/services/adminBlogs";

interface BlogDashboardStatsProps {
  stats: AdminBlogDashboardStats;
  filters: AdminBlogFilters;
}

export function BlogDashboardStats({ stats, filters }: BlogDashboardStatsProps) {
  const cards = [
    {
      key: "total",
      label: "Total Blogs",
      value: stats.total,
      subtext:
        stats.archived + stats.trashed > 0
          ? `${stats.archived} archived, ${stats.trashed} trashed`
          : "All blog articles",
      href: buildAdminBlogsUrl(filters, {
        status: "ALL",
        recentOnly: false,
        page: 1,
      }),
      isActive: filters.status === "ALL" && !filters.recentOnly,
      icon: BookOpen,
      activeClass: "border-[#0A1F44] bg-[#0A1F44]/5 ring-1 ring-[#0A1F44]",
      iconClass: "text-[#0A1F44]",
    },
    {
      key: "published",
      label: "Published",
      value: stats.published,
      subtext: "Live on /blog",
      href: buildAdminBlogsUrl(filters, {
        status: filters.status === "PUBLISHED" ? "ALL" : "PUBLISHED",
        recentOnly: false,
        page: 1,
      }),
      isActive: filters.status === "PUBLISHED" && !filters.recentOnly,
      icon: CheckCircle2,
      activeClass: "border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600",
      iconClass: "text-emerald-600",
    },
    {
      key: "draft",
      label: "Drafts",
      value: stats.draft,
      subtext:
        stats.pendingReview > 0
          ? `+ ${stats.pendingReview} pending review`
          : "Unpublished works-in-progress",
      href: buildAdminBlogsUrl(filters, {
        status: filters.status === "DRAFT" ? "ALL" : "DRAFT",
        recentOnly: false,
        page: 1,
      }),
      isActive: filters.status === "DRAFT" && !filters.recentOnly,
      icon: FileEdit,
      activeClass: "border-amber-600 bg-amber-50/60 ring-1 ring-amber-600",
      iconClass: "text-amber-600",
    },
    {
      key: "scheduled",
      label: "Scheduled",
      value: stats.scheduled,
      subtext: "Queued for future release",
      href: buildAdminBlogsUrl(filters, {
        status: filters.status === "SCHEDULED" ? "ALL" : "SCHEDULED",
        recentOnly: false,
        page: 1,
      }),
      isActive: filters.status === "SCHEDULED" && !filters.recentOnly,
      icon: Clock,
      activeClass: "border-blue-600 bg-blue-50/60 ring-1 ring-blue-600",
      iconClass: "text-blue-600",
    },
    {
      key: "recent",
      label: "Recently Updated",
      value: stats.recentlyUpdated,
      subtext: `Modified in last ${ADMIN_BLOG_RECENT_DAYS} days`,
      href: buildAdminBlogsUrl(filters, {
        status: "ALL",
        recentOnly: !filters.recentOnly,
        sort: "updated_desc",
        page: 1,
      }),
      isActive: filters.recentOnly,
      icon: History,
      activeClass: "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600",
      iconClass: "text-indigo-600",
    },
  ];

  return (
    <section
      aria-label="Blog statistics"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Link
            key={card.key}
            href={card.href}
            aria-current={card.isActive ? "true" : undefined}
            className={`flex flex-col justify-between rounded-xl border p-4 transition ${
              card.isActive
                ? card.activeClass
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 shrink-0 ${card.iconClass}`} aria-hidden="true" />
            </div>
            <span className="mt-2 font-serif text-2xl font-bold text-[#0A1F44]">
              {card.value.toLocaleString()}
            </span>
            <span className="mt-1 truncate text-[11px] text-slate-500">
              {card.subtext}
            </span>
          </Link>
        );
      })}
    </section>
  );
}
