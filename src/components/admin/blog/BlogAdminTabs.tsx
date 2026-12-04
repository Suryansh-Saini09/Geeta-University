import Link from "next/link";
import {
  FileText,
  FolderTree,
  Image as ImageIcon,
  MessageSquare,
  Settings,
  Tag,
  Users,
} from "lucide-react";

export type BlogAdminTabKey =
  | "posts"
  | "categories"
  | "tags"
  | "authors"
  | "comments"
  | "media"
  | "settings";

interface BlogAdminTabsProps {
  activeTab: BlogAdminTabKey;
  canManageSettings?: boolean;
}

const BLOG_TABS: Array<{
  key: BlogAdminTabKey;
  label: string;
  href: string;
  icon: typeof FileText;
  requiresSettings?: boolean;
}> = [
  { key: "posts", label: "All Posts", href: "/admin/blogs", icon: FileText },
  {
    key: "categories",
    label: "Categories",
    href: "/admin/blogs/categories",
    icon: FolderTree,
  },
  { key: "tags", label: "Tags", href: "/admin/blogs/tags", icon: Tag },
  { key: "authors", label: "Authors", href: "/admin/blogs/authors", icon: Users },
  {
    key: "comments",
    label: "Comments",
    href: "/admin/blogs/comments",
    icon: MessageSquare,
  },
  {
    key: "media",
    label: "Blog Media",
    href: "/admin/blogs/media",
    icon: ImageIcon,
  },
  {
    key: "settings",
    label: "Blog Settings",
    href: "/admin/blogs/settings",
    icon: Settings,
    requiresSettings: true,
  },
];

export function BlogAdminTabs({
  activeTab,
  canManageSettings = false,
}: BlogAdminTabsProps) {
  const visibleTabs = BLOG_TABS.filter(
    (tab) => !tab.requiresSettings || canManageSettings
  );

  return (
    <nav
      aria-label="Blog management sections"
      className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3"
    >
      {visibleTabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.key === activeTab;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={[
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
              active
                ? "bg-[#0A1F44] text-white shadow-2xs"
                : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-[#0A1F44]",
            ].join(" ")}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
