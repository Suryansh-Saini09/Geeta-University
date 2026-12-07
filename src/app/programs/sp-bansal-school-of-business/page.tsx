import type { Metadata } from "next";
import ProgramPage from "@/components/programs/ProgramPage";
import { spBansalSchool } from "@/data/programs/schools/spBansal";
import { getProgramBySlug } from "@/lib/programs/programRepository";
import { getLocale } from "@/lib/i18n/getLocale";
import { resolveParityTitle } from "@/lib/seo/parityTitles";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const program = await getProgramBySlug("sp-bansal-school-of-business", locale);
  const data = program || spBansalSchool;
  return {
    title: await resolveParityTitle(
      "/programs/sp-bansal-school-of-business",
      data.seo?.title || spBansalSchool.seo.title
    ),
    description: data.seo?.description || spBansalSchool.seo.description,
    keywords: data.seo?.keywords || spBansalSchool.seo.keywords,
  };
}

export const dynamic = "force-dynamic";

export default async function SPBansalSchoolOfBusinessPage() {
  const locale = await getLocale();
  const program = await getProgramBySlug("sp-bansal-school-of-business", locale);
  return <ProgramPage data={program || spBansalSchool} />;
}
