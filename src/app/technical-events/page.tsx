import React from "react";
import Image from "next/image";
import type { Metadata } from "next";
import { Cpu } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  MIGRATED_PAGES_DATA,
  TECHNICAL_EVENTS_DEFAULT,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "technical-events")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("technical-events", PAGE_DEF.seo);
}

interface TechnicalEventItem {
  title: string;
  image: string;
  paragraphs: string[];
}

export default async function TechnicalEventsPage() {
  const { sections } = await getPublishedInstitutionalPage("technical-events");
  const hero = sections.hero || TECHNICAL_EVENTS_DEFAULT.hero;
  const eventsData = sections.events || TECHNICAL_EVENTS_DEFAULT.events;
  const legacyEcosystem =
    sections.legacy_ecosystem || TECHNICAL_EVENTS_DEFAULT.legacyEcosystem;

  const items: TechnicalEventItem[] = Array.isArray(eventsData.items)
    ? eventsData.items
    : TECHNICAL_EVENTS_DEFAULT.events.items;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero
        hero={hero}
        fallback={TECHNICAL_EVENTS_DEFAULT.hero}
      />

      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="mx-auto mb-12 max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
              <Cpu className="h-4 w-4" />
              <span>Hands-On Technical Learning</span>
            </div>
            <h2 className="mt-4 font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
              {eventsData.heading || "Workshops, Seminars & Competitions"}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((ev, idx) => (
              <article
                key={idx}
                className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="relative aspect-[16/10] w-full bg-slate-100">
                  <Image
                    src={ev.image}
                    alt={ev.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <h3 className="font-serif text-xl font-bold leading-snug text-[#0A1F44]">
                    {ev.title}
                  </h3>
                  <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                    {(ev.paragraphs || []).map((p, pIdx) => (
                      <p key={pIdx}>{p}</p>
                    ))}
                  </div>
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
