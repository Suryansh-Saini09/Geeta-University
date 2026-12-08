import React from "react";
import Image from "next/image";
import type { Metadata } from "next";
import { Award } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  MIGRATED_PAGES_DATA,
  SKILL_CENTRE_DEFAULT,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "skill-centre")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("skill-centre", PAGE_DEF.seo);
}

interface SkillCentreItem {
  name: string;
  logo: string;
  bannerImage: string;
  description: string;
}

export default async function SkillCentrePage() {
  const { sections } = await getPublishedInstitutionalPage("skill-centre");
  const hero = sections.hero || SKILL_CENTRE_DEFAULT.hero;
  const centresData = sections.centres || SKILL_CENTRE_DEFAULT.centres;
  const legacyEcosystem =
    sections.legacy_ecosystem || SKILL_CENTRE_DEFAULT.legacyEcosystem;

  const items: SkillCentreItem[] = Array.isArray(centresData.items)
    ? centresData.items
    : SKILL_CENTRE_DEFAULT.centres.items;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={SKILL_CENTRE_DEFAULT.hero} />

      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="mx-auto mb-12 max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
              <Award className="h-4 w-4" />
              <span>Certifications & Industry Labs</span>
            </div>
            <h2 className="mt-4 font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
              {centresData.heading || "Global Industry Skill Centres"}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((centre, idx) => (
              <article
                key={idx}
                className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="relative aspect-[16/9] w-full bg-slate-100">
                  <Image
                    src={centre.bannerImage}
                    alt={`${centre.name} Skill Centre at Geeta University`}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="mb-4 flex h-14 w-fit min-w-[140px] max-w-[200px] items-center rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-xs">
                    <div className="relative h-full w-36">
                      <Image
                        src={centre.logo}
                        alt={`${centre.name} Logo`}
                        fill
                        sizes="144px"
                        className="object-contain object-left"
                      />
                    </div>
                  </div>

                  <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                    {centre.name}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                    {centre.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
