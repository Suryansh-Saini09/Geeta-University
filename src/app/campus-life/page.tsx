import { getPublishedCampusLifePage } from "@/server/services/pages";
import CampusLifeClientPage from "@/components/campus-life/CampusLifeClientPage";
import { resolveParityTitle } from "@/lib/seo/parityTitles";

export const revalidate = 60; // ISR 60 seconds

export async function generateMetadata() {
  const { seo } = await getPublishedCampusLifePage();
  const title = await resolveParityTitle(
    "/campus-life",
    seo?.title || "Campus Life at Geeta University | Student Facilities & Events"
  );

  return {
    title,
    description:
      seo?.description ||
      "Explore vibrant campus life, modern infrastructure, sports complex, hostel facilities, and student events at Geeta University Panipat.",
    openGraph: {
      title: title.absolute,
      description: seo?.description || "Explore vibrant campus life, modern infrastructure, sports complex, and events at Geeta University.",
      images: seo?.ogImage ? [{ url: seo.ogImage }] : [],
    },
  };
}

export default async function CampusLifePage() {
  const { sections, seo } = await getPublishedCampusLifePage();

  return <CampusLifeClientPage sections={sections} seo={seo} />;
}
