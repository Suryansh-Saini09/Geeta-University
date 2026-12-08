import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Award, ExternalLink, GraduationCap } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import MerittoEnquiryWidget from "@/components/integrations/MerittoEnquiryWidget";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  ADMISSIONS_DEFAULT,
  MIGRATED_PAGES_DATA,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "admissions")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("admissions", PAGE_DEF.seo);
}

export default async function AdmissionsPage() {
  const { sections } = await getPublishedInstitutionalPage("admissions");
  const hero = sections.hero || ADMISSIONS_DEFAULT.hero;
  const gutsGateway = sections.gutsGateway || ADMISSIONS_DEFAULT.gutsGateway;
  const legacyEcosystem =
    sections.legacy_ecosystem || ADMISSIONS_DEFAULT.legacyEcosystem;

  const paragraphs: string[] = Array.isArray(gutsGateway.paragraphs)
    ? gutsGateway.paragraphs
    : ADMISSIONS_DEFAULT.gutsGateway.paragraphs;
  const quickPaths: Array<{ title: string; description: string; href: string }> =
    Array.isArray(gutsGateway.quickPaths)
      ? gutsGateway.quickPaths
      : ADMISSIONS_DEFAULT.gutsGateway.quickPaths;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={ADMISSIONS_DEFAULT.hero} />

      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            {/* ── Left Column: GUTS Gateway & Academic Pathways ── */}
            <div className="lg:col-span-7 space-y-8">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 md:p-10">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
                  <Award className="h-4 w-4" />
                  <span>{gutsGateway.eyebrow || "Geeta University Test of Scholars"}</span>
                </div>

                <h2 className="mt-4 font-serif text-2xl font-bold leading-tight text-[#0A1F44] sm:text-3xl">
                  {gutsGateway.heading || "GUTS IS THE GATEWAY TO FUTURE"}
                </h2>
                <p className="mt-2 text-base font-semibold text-[#E8871A]">
                  {gutsGateway.subheading || "GUTS is Geeta University Test of Scholars"}
                </p>

                <div className="mt-5 space-y-4 text-base leading-relaxed text-slate-700">
                  {paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    href={gutsGateway.ctaHref || "/programs-after-12th"}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0A1F44] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#133269]"
                  >
                    <span>{gutsGateway.ctaLabel || "Explore Programs"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a
                    href="https://admissions.geetauniversity.edu.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-[#E8871A] px-6 py-3 text-sm font-semibold text-[#b66107] transition hover:bg-[#E8871A] hover:text-white"
                  >
                    <span>Online Application Portal</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {quickPaths.map((item, idx) => (
                  <Link
                    key={idx}
                    href={item.href}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#E8871A]/50 hover:shadow-md"
                  >
                    <div>
                      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A1F44]/5 text-[#0A1F44] group-hover:bg-[#E8871A]/15 group-hover:text-[#E8871A]">
                        <GraduationCap className="h-5 w-5" />
                      </div>
                      <h3 className="font-serif text-lg font-bold text-[#0A1F44] group-hover:text-[#E8871A]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A1F44] group-hover:text-[#E8871A]">
                      <span>View Details</span>
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* ── Right Column: Admissions Enquiry Form ── */}
            <aside className="lg:col-span-5">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <h2 className="font-serif text-2xl font-bold text-[#0A1F44]">
                  Admissions Enquiry 2026–27
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Connect with our Admissions Counseling Desk for program eligibility, GUTS registration, and scholarship guidance.
                </p>
                <div className="mt-6">
                  <MerittoEnquiryWidget />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
