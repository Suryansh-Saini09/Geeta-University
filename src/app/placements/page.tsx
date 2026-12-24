import { getPublishedPlacementsPage } from "@/server/services/pages";
import PlacementsClientPage from "@/components/placements/PlacementsClientPage";
import { resolveParityTitle } from "@/lib/seo/parityTitles";

export const revalidate = 60; // ISR 60 seconds

export async function generateMetadata() {
  const { seo } = await getPublishedPlacementsPage();
  const title = await resolveParityTitle(
    "/placements",
    seo?.title || "Placements & Career Development Cell | Geeta University"
  );

  return {
    title,
    description:
      seo?.description ||
      "Geeta University placement records, 445+ recruiting partners, top packages up to ₹1.4 Cr, CDC training, student success stories, and recruitment drives.",
    openGraph: {
      title: title.absolute,
      description: seo?.description || "Geeta University campus placements, highest package ₹1.4 Cr, CDC support, and recruiters.",
      images: seo?.ogImage ? [{ url: seo.ogImage }] : [],
    },
  };
}

export default async function PlacementsPage() {
  const { sections, recruiters, seo } = await getPublishedPlacementsPage();

  return <PlacementsClientPage sections={sections} recruiters={recruiters} seo={seo} />;
}
