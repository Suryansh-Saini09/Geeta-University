import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Compass, ExternalLink, MapPin } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import ContactMapSection from "@/components/contact-us/ContactMapSection";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  MAP_DEFAULT,
  MIGRATED_PAGES_DATA,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "map")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("map", PAGE_DEF.seo);
}

export default async function MapPage() {
  const { sections } = await getPublishedInstitutionalPage("map");
  const hero = sections.hero || MAP_DEFAULT.hero;
  const map = sections.map || MAP_DEFAULT.map;
  const campusDetails = sections.campusDetails || MAP_DEFAULT.campusDetails;
  const legacyEcosystem =
    sections.legacy_ecosystem || MAP_DEFAULT.legacyEcosystem;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={MAP_DEFAULT.hero} />

      <ContactMapSection map={map} />

      <section className="pb-12 md:pb-20">
        <div className="gu-container">
          <div className="mx-auto flex max-w-4xl flex-col justify-between gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E8871A]/15 text-[#E8871A]">
                <MapPin className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0A1F44]">
                  Campus Address
                </h2>
                <p className="mt-1 text-base text-slate-600">
                  {campusDetails.address || MAP_DEFAULT.campusDetails.address}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={
                  campusDetails.directionsUrl ||
                  MAP_DEFAULT.campusDetails.directionsUrl
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#0A1F44] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#14346e]"
              >
                <Compass className="h-4 w-4" />
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Link
                href="/how-to-reach-us"
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-[#0A1F44] transition hover:border-[#E8871A] hover:text-[#E8871A]"
              >
                <span>Transit Guide</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
