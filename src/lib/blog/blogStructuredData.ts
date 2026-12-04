import { getSafeSiteOrigin } from "@/lib/seo/urlSafety";
import type { BlogFaqItem } from "./blogContent";

export interface BlogBreadcrumbItem {
  name: string;
  href?: string;
}

/**
 * Serializes JSON-LD safely for inline `<script type="application/ld+json">` injection
 * so content containing `</script>` or HTML delimiters cannot break out of the script element.
 */
export function serializeSafeJsonLd(payload: unknown): string {
  return JSON.stringify(payload)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function toAbsoluteUrl(href: string, baseUrl: string): string {
  if (/^https?:\/\//i.test(href)) return href;
  return `${baseUrl}${href.startsWith("/") ? href : `/${href}`}`;
}

export function buildBlogBreadcrumbList(items: BlogBreadcrumbItem[], baseUrl = getSafeSiteOrigin()) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      ...(item.href ? { item: toAbsoluteUrl(item.href, baseUrl) } : {}),
    })),
  };
}

export function buildBlogPostJsonLdGraph(params: {
  title: string;
  description: string;
  canonicalUrl: string;
  publishedAt: Date | null;
  modifiedAt: Date | null;
  authorName: string | null;
  authorUrl?: string | null;
  imageUrl?: string | null;
  categoryName?: string | null;
  breadcrumbs: BlogBreadcrumbItem[];
  faqs: BlogFaqItem[];
}) {
  const baseUrl = getSafeSiteOrigin();
  const orgId = `${baseUrl}/#organization`;

  const graph: Array<Record<string, unknown>> = [
    {
      "@type": "Organization",
      "@id": orgId,
      name: "Geeta University",
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/uploads/all/754/GU-Logo-PNG-(1).webp`,
      },
    },
    {
      "@type": "BlogPosting",
      "@id": `${params.canonicalUrl}#article`,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": params.canonicalUrl,
      },
      headline: params.title,
      description: params.description,
      ...(params.publishedAt ? { datePublished: params.publishedAt.toISOString() } : {}),
      ...(params.modifiedAt || params.publishedAt
        ? { dateModified: (params.modifiedAt ?? params.publishedAt)!.toISOString() }
        : {}),
      ...(params.imageUrl ? { image: [toAbsoluteUrl(params.imageUrl, baseUrl)] } : {}),
      ...(params.categoryName ? { articleSection: params.categoryName } : {}),
      author: params.authorName
        ? {
            "@type": "Person",
            name: params.authorName,
            ...(params.authorUrl ? { url: params.authorUrl } : {}),
          }
        : { "@id": orgId },
      publisher: { "@id": orgId },
      inLanguage: "en-IN",
    },
    buildBlogBreadcrumbList(params.breadcrumbs, baseUrl),
  ];

  if (params.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${params.canonicalUrl}#faq`,
      mainEntity: params.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answerText,
        },
      })),
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
