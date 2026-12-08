import type { Metadata } from "next";
import ProgramPage from "@/components/programs/ProgramPage";
import { nursingSchool } from "@/data/programs/schools/nursing";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const metadata: Metadata = {
  title: resolveStaticParityTitle("/geeta-nursing-college", nursingSchool.seo.title),
  description: nursingSchool.seo.description,
  keywords: nursingSchool.seo.keywords,
};

export const dynamic = "force-dynamic";

export default function DirectGeetaNursingCollegePage() {
  return <ProgramPage data={nursingSchool} />;
}
