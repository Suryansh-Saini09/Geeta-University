import type { Metadata } from "next";
import ProgramPage from "@/components/programs/ProgramPage";
import { computerScienceSchool } from "@/data/programs/schools/computerScience";
import { getProgramBySlug } from "@/lib/programs/programRepository";
import { getLocale } from "@/lib/i18n/getLocale";
import { resolveParityTitle } from "@/lib/seo/parityTitles";

const departmentSlug = "school-of-computer-science-and-engineering";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const program = await getProgramBySlug(departmentSlug, locale);
  const data = program || computerScienceSchool;

  const canonical = `https://geetauniversity.edu.in/programs/${departmentSlug}`;
  const title = await resolveParityTitle(
    `/programs/${departmentSlug}`,
    data.seo?.title || data.name
  );

  return {
    title,
    description: data.seo?.description || data.hero?.description,
    keywords: data.seo?.keywords,
    alternates: {
      canonical,
    },
    openGraph: {
      title: title.absolute,
      description: data.seo?.description || data.hero?.description,
      images: data.hero?.image ? [{ url: data.hero.image }] : undefined,
    },
  };
}

export default async function SchoolOfComputerSciencePage() {
  const locale = await getLocale();
  const program = await getProgramBySlug(departmentSlug, locale);

  return <ProgramPage data={program || computerScienceSchool} />;
}
