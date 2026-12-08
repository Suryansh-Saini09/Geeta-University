import React from "react";
import type { Metadata } from "next";
import { CheckCircle2, Compass, Eye, Target } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  MIGRATED_PAGES_DATA,
  VISION_AND_MISSION_DEFAULT,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "vision-and-mission")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("vision-and-mission", PAGE_DEF.seo);
}

export default async function VisionAndMissionPage() {
  const { sections } = await getPublishedInstitutionalPage("vision-and-mission");
  const hero = sections.hero || VISION_AND_MISSION_DEFAULT.hero;
  const vm = sections.visionMission || VISION_AND_MISSION_DEFAULT.visionMission;
  const legacyEcosystem =
    sections.legacy_ecosystem || VISION_AND_MISSION_DEFAULT.legacyEcosystem;

  const missionItems: string[] = Array.isArray(vm.missionItems)
    ? vm.missionItems
    : VISION_AND_MISSION_DEFAULT.visionMission.missionItems;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={VISION_AND_MISSION_DEFAULT.hero} />

      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
            {/* ── Vision Card ── */}
            <article className="lg:col-span-5 flex flex-col justify-between rounded-3xl border border-[#0A1F44]/10 bg-[#0A1F44] p-8 text-white shadow-lg sm:p-10">
              <div>
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8871A] text-white shadow">
                  <Eye className="h-6 w-6" />
                </div>
                <h2 className="mt-6 font-serif text-3xl font-bold text-white sm:text-4xl">
                  {vm.visionHeading || "Vision"}
                </h2>
                <blockquote className="mt-6 border-l-4 border-[#E8871A] pl-5 text-lg leading-relaxed text-slate-100 sm:text-xl">
                  “{vm.visionText || VISION_AND_MISSION_DEFAULT.visionMission.visionText}”
                </blockquote>
              </div>
              <div className="mt-8 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F7B267]">
                <Compass className="h-4 w-4" />
                <span>Empowering Education, Empowering Minds</span>
              </div>
            </article>

            {/* ── Mission Card ── */}
            <article className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8871A]/15 text-[#E8871A]">
                  <Target className="h-6 w-6" />
                </div>
                <h2 className="font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
                  {vm.missionHeading || "Mission"}
                </h2>
              </div>

              <ul className="mt-8 space-y-5">
                {missionItems.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-5"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A1F44] text-xs font-bold text-white">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="flex-1">
                      <p className="text-base leading-relaxed text-slate-700 sm:text-[17px]">
                        {item}
                      </p>
                    </div>
                    <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-[#E8871A]" />
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
