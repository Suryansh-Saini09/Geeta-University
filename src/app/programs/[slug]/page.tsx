import { notFound } from "next/navigation";
import type { Metadata } from "next";

import ProgramPage from "@/components/programs/ProgramPage";
import { getProgramBySlug, getAllProgramSlugs } from "@/lib/programs/programRepository";
import { getLocale } from "@/lib/i18n/getLocale";
import { resolveParityTitle } from "@/lib/seo/parityTitles";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateStaticParams() {
  const slugs = getAllProgramSlugs();

  return slugs.map((slug) => ({
    slug,
  }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();

  const program = await getProgramBySlug(slug, locale);

  if (!program) {
    return {};
  }

  const canonical = `https://geetauniversity.edu.in/programs/${slug}`;
  const title = await resolveParityTitle(
    `/programs/${slug}`,
    program.seo?.title || program.name
  );

  return {
    title,
    description: program.seo?.description || program.hero?.description,
    keywords: program.seo?.keywords,
    alternates: {
      canonical,
    },
  };
}

export default async function ProgramRoute({
  params,
}: PageProps) {
  const { slug } = await params;
  const locale = await getLocale();

  const program = await getProgramBySlug(slug, locale);

  if (!program) {
    notFound();
  }

  return <ProgramPage data={program} />;
}