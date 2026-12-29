import type { Metadata } from "next";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";
import type { MigratedPageSeo } from "@/data/migratedInstitutionalPages";

/**
 * Build exact-parity SEO metadata for migrated institutional pages,
 * reading live overrides from MariaDB (`Page` + `SeoMetadata`) with
 * deterministic exact `Old_Title` parity via `resolveStaticParityTitle`.
 */
export async function buildMigratedPageMetadata(
  slug: string,
  defaultSeo: MigratedPageSeo
): Promise<Metadata> {
  const { seo } = await getPublishedInstitutionalPage(slug);
  const path = `/${slug}`;
  const title = resolveStaticParityTitle(path, seo?.title || defaultSeo.title);
  const description = seo?.description || defaultSeo.description;
  const canonical =
    seo?.canonical?.trim() ||
    defaultSeo.canonical?.trim() ||
    `https://geetauniversity.edu.in/${slug}`;
  const ogImage = seo?.ogImage || defaultSeo.ogImage;

  return {
    metadataBase: new URL("https://geetauniversity.edu.in"),
    title,
    description,
    keywords: Array.isArray(seo?.keywords)
      ? (seo.keywords as string[])
      : defaultSeo.keywords,
    alternates: {
      canonical,
    },
    robots: seo?.noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      title: title.absolute,
      description,
      url: canonical,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
  };
}
