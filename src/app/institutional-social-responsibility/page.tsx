import React from "react";
import Image from "next/image";
import type { Metadata } from "next";
import { CheckCircle2, Leaf, Quote } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  ISR_DEFAULT,
  MIGRATED_PAGES_DATA,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find(
  (p) => p.slug === "institutional-social-responsibility"
)!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata(
    "institutional-social-responsibility",
    PAGE_DEF.seo
  );
}

interface IsrInitiative {
  title: string;
  image: string;
  imageAlt?: string;
  paragraphs: string[];
  bullets?: string[];
}

export default async function InstitutionalSocialResponsibilityPage() {
  const { sections } = await getPublishedInstitutionalPage(
    "institutional-social-responsibility"
  );
  const hero = sections.hero || ISR_DEFAULT.hero;
  const intro = sections.intro || ISR_DEFAULT.intro;
  const initiativesData = sections.initiatives || ISR_DEFAULT.initiatives;
  const legacyEcosystem =
    sections.legacy_ecosystem || ISR_DEFAULT.legacyEcosystem;

  const items: IsrInitiative[] = Array.isArray(initiativesData.items)
    ? initiativesData.items
    : ISR_DEFAULT.initiatives.items;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={ISR_DEFAULT.hero} />

      {/* ── Opening Commitment Statement ── */}
      <section className="pt-12 pb-6 md:pt-20 md:pb-10">
        <div className="gu-container">
          <div className="mx-auto max-w-5xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
            <div className="flex items-center gap-3 text-[#E8871A]">
              <Quote className="h-7 w-7" />
              <span className="text-xs font-bold uppercase tracking-widest">
                Our Commitment to Society
              </span>
            </div>
            <p className="mt-4 text-base leading-relaxed text-slate-700 sm:text-lg">
              {intro.quote || ISR_DEFAULT.intro.quote}
            </p>
          </div>
        </div>
      </section>

      {/* ── 7 Major ISR Initiatives ── */}
      <section className="py-10 md:py-16">
        <div className="gu-container space-y-8 md:space-y-10">
          {items.map((item, idx) => {
            const reverse = idx % 2 === 1;
            return (
              <article
                key={idx}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-center">
                  <div
                    className={`lg:col-span-5 ${
                      reverse ? "lg:order-2" : "lg:order-1"
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full bg-slate-100">
                      <Image
                        src={item.image}
                        alt={item.imageAlt || item.title}
                        fill
                        sizes="(max-width: 1024px) 100vw, 42vw"
                        className="object-cover"
                      />
                    </div>
                  </div>

                  <div
                    className={`lg:col-span-7 p-6 sm:p-8 md:p-10 ${
                      reverse ? "lg:order-1" : "lg:order-2"
                    }`}
                  >
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#0A1F44]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#0A1F44]">
                      <Leaf className="h-3.5 w-3.5 text-[#E8871A]" />
                      <span>ISR Initiative {String(idx + 1).padStart(2, "0")}</span>
                    </div>

                    <h2 className="mt-3 font-serif text-2xl font-bold leading-snug text-[#0A1F44] sm:text-3xl">
                      {item.title}
                    </h2>

                    <div className="mt-4 space-y-3 text-base leading-relaxed text-slate-700">
                      {(item.paragraphs || []).map((p, pIdx) => (
                        <p key={pIdx}>{p}</p>
                      ))}
                    </div>

                    {Array.isArray(item.bullets) && item.bullets.length > 0 && (
                      <ul className="mt-5 space-y-2.5">
                        {item.bullets.map((b, bIdx) => (
                          <li
                            key={bIdx}
                            className="flex items-start gap-2.5 text-sm font-medium leading-relaxed text-slate-700 sm:text-base"
                          >
                            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#E8871A]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
