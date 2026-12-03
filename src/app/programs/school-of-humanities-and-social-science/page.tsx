import type { Metadata } from "next";
import ProgramPage from "@/components/programs/ProgramPage";
import { humanitiesSchool } from "@/data/programs/schools/humanities";
import { getProgramBySlug } from "@/lib/programs/programRepository";
import { getLocale } from "@/lib/i18n/getLocale";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const program = await getProgramBySlug("school-of-humanities-and-social-science", locale);
  const data = program || humanitiesSchool;

  const canonical =
    "https://geetauniversity.edu.in/programs/school-of-humanities-and-social-science";

  return {
    title: data.seo?.title || data.name,
    description: data.seo?.description || data.hero?.description,
    keywords: data.seo?.keywords,
    alternates: {
      canonical,
    },
    openGraph: {
      title: data.seo?.title || data.name,
      description: data.seo?.description || data.hero?.description,
      images: data.hero?.image ? [{ url: data.hero.image }] : undefined,
    },
  };
}

export default async function SchoolOfHumanitiesAndSocialSciencePage() {
  const locale = await getLocale();
  const program = await getProgramBySlug("school-of-humanities-and-social-science", locale);
  return <ProgramPage data={program || humanitiesSchool} />;
}
