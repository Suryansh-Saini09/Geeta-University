import { getPublishedAboutPage } from "@/server/services/pages";
import { getLocale } from "@/lib/i18n/getLocale";
import AboutPageClient from "@/components/about/AboutPageClient";
import type { Metadata } from "next";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const aboutData = await getPublishedAboutPage(locale);
  const seo: any = aboutData.seo || {};

  const keywords = typeof seo.keywords === "string"
    ? seo.keywords.split(",").map((k: string) => k.trim())
    : Array.isArray(seo.keywords)
    ? seo.keywords
    : undefined;

  const canonical = "https://geetauniversity.edu.in/about-us";
  const title = resolveStaticParityTitle(
    "/about-us",
    seo.title || seo.metaTitle || "About Us | Geeta University"
  );

  return {
    title,
    description:
      seo.description ||
      seo.metaDescription ||
      "Discover the journey, vision, leadership and institutional foundation behind Geeta University.",
    keywords,
    alternates: {
      canonical,
    },
    openGraph: {
      title: title.absolute,
      description:
        seo.ogDescription ||
        seo.description ||
        "Discover the journey, vision, leadership and institutional foundation behind Geeta University.",
      url: canonical,
      images: seo.ogImage ? [{ url: seo.ogImage }] : undefined,
    },
  };
}

export default async function AboutUsPage() {
  const locale = await getLocale();
  const aboutData = await getPublishedAboutPage(locale);

  return <AboutPageClient aboutData={aboutData} />;
}
