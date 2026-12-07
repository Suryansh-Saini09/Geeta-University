import type { Metadata } from "next";
import ProgramPage from "@/components/programs/ProgramPage";
import { spBansalSchool } from "@/data/programs/schools/spBansal";
import { getProgramBySlug } from "@/lib/programs/programRepository";
import { getLocale } from "@/lib/i18n/getLocale";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const program = await getProgramBySlug("sp-bansal-school-of-business", locale);
  const data = program || spBansalSchool;
  return {
    title: resolveStaticParityTitle("/spbsb", data.seo?.title || spBansalSchool.seo.title),
    description: data.seo?.description || spBansalSchool.seo.description,
    keywords: data.seo?.keywords || spBansalSchool.seo.keywords,
  };
}

export const dynamic = "force-dynamic";

export default async function SPBSBPage() {
  const locale = await getLocale();
  const program = await getProgramBySlug("sp-bansal-school-of-business", locale);
  return <ProgramPage data={program || spBansalSchool} />;
}
