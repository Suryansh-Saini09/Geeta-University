import type { Metadata } from "next";
import ProgramPage from "@/components/programs/ProgramPage";
import { agricultureSchool } from "@/data/programs/schools/agriculture";
import { getProgramBySlug } from "@/lib/programs/programRepository";
import { getLocale } from "@/lib/i18n/getLocale";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const program = await getProgramBySlug("school-of-agricultural-studies", locale);
  const data = program || agricultureSchool;

  const canonical =
    "https://geetauniversity.edu.in/programs/school-of-agricultural-studies";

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

export default async function SchoolOfAgriculturalStudiesPage() {
  const locale = await getLocale();
  const program = await getProgramBySlug("school-of-agricultural-studies", locale);

  return <ProgramPage data={program || agricultureSchool} />;
}
