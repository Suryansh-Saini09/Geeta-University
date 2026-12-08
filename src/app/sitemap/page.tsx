import type { Metadata } from "next";
import SitemapClient from "@/components/sitemap/SitemapClient";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const metadata: Metadata = {
  title: resolveStaticParityTitle(
    "/sitemap",
    "sitemap - Best Private University in Haryana Delhi NCR - Geeta University"
  ),
  description:
    "Browse the complete Geeta University sitemap across schools, programs, admissions, campus life, and institutional resources.",
};

export default function Page() {
  return <SitemapClient />;
}
