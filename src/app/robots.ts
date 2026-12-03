import type { MetadataRoute } from "next";
import { getSafeSiteOrigin } from "@/lib/seo/urlSafety";

/**
 * Robots policy for Geeta University.
 *
 * `/blog` and blog category archives are served natively by Next.js and
 * included in `/sitemap.xml` (tag archives emit page-level `noindex, follow`).
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSafeSiteOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/api/",
        ],
      },
      {
        userAgent: "GPTBot",
        disallow: ["/admin/", "/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: new URL(baseUrl).host,
  };
}
