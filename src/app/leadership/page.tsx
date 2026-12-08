import React from "react";
import type { Metadata } from "next";
import { Quote } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LeadershipSection from "@/components/about/LeadershipSection";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import {
  getPublishedAboutPage,
  getPublishedInstitutionalPage,
} from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  LEADERSHIP_DEFAULT,
  MIGRATED_PAGES_DATA,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "leadership")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("leadership", PAGE_DEF.seo);
}

export default async function LeadershipPage() {
  const [{ sections }, aboutData] = await Promise.all([
    getPublishedInstitutionalPage("leadership"),
    getPublishedAboutPage(),
  ]);

  const hero = sections.hero || LEADERSHIP_DEFAULT.hero;
  const chancellorMessage =
    sections.chancellorMessage || LEADERSHIP_DEFAULT.chancellorMessage;
  const legacyEcosystem =
    sections.legacy_ecosystem || LEADERSHIP_DEFAULT.legacyEcosystem;
  const leaders = Array.isArray(aboutData?.leadership) ? aboutData.leadership : [];

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={LEADERSHIP_DEFAULT.hero} />

      {/* ── Official Chancellor's Message ── */}
      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 md:p-12">
            <div className="flex items-center gap-3 text-[#E8871A]">
              <Quote className="h-8 w-8" />
              <span className="text-xs font-bold uppercase tracking-widest">
                {chancellorMessage.heading || "Chancellor's Message"}
              </span>
            </div>

            <p className="mt-6 text-base leading-relaxed text-slate-700 sm:text-lg">
              {chancellorMessage.body || LEADERSHIP_DEFAULT.chancellorMessage.body}
            </p>

            {(chancellorMessage.quote || LEADERSHIP_DEFAULT.chancellorMessage.quote) && (
              <blockquote className="mt-6 rounded-2xl border-l-4 border-[#E8871A] bg-[#F8FAFC] p-5 font-serif text-lg italic leading-relaxed text-[#0A1F44] sm:p-6">
                {chancellorMessage.quote || LEADERSHIP_DEFAULT.chancellorMessage.quote}
              </blockquote>
            )}

            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="font-serif text-xl font-bold text-[#0A1F44]">
                {chancellorMessage.speakerName || "Sh. S. P. Bansal"}
              </p>
              <p className="text-sm font-medium text-slate-600">
                {chancellorMessage.speakerRole || "Chancellor, Geeta University"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Executive Leadership Directory (Shared with About CMS) ── */}
      {leaders.length > 0 && <LeadershipSection data={leaders} />}

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
