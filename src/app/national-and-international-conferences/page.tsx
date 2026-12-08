import React from "react";
import Image from "next/image";
import type { Metadata } from "next";
import { CalendarDays, CheckCircle2, Globe2, MapPin } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  CONFERENCES_DEFAULT,
  MIGRATED_PAGES_DATA,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find(
  (p) => p.slug === "national-and-international-conferences"
)!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata(
    "national-and-international-conferences",
    PAGE_DEF.seo
  );
}

export default async function ConferencesPage() {
  const { sections } = await getPublishedInstitutionalPage(
    "national-and-international-conferences"
  );
  const hero = sections.hero || CONFERENCES_DEFAULT.hero;
  const featured =
    sections.featuredConference || CONFERENCES_DEFAULT.featuredConference;
  const overview =
    sections.conferenceOverview || CONFERENCES_DEFAULT.conferenceOverview;
  const series =
    sections.conferenceSeries || CONFERENCES_DEFAULT.conferenceSeries;
  const legacyEcosystem =
    sections.legacy_ecosystem || CONFERENCES_DEFAULT.legacyEcosystem;

  const featuredParagraphs: string[] = Array.isArray(featured.paragraphs)
    ? featured.paragraphs
    : CONFERENCES_DEFAULT.featuredConference.paragraphs;
  const themes: string[] = Array.isArray(overview.themes)
    ? overview.themes
    : CONFERENCES_DEFAULT.conferenceOverview.themes;
  const archiveItems: Array<{
    title: string;
    image: string;
    secondaryImage?: string;
    alt?: string;
    caption?: string;
  }> = Array.isArray(series.items)
    ? series.items
    : CONFERENCES_DEFAULT.conferenceSeries.items;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={CONFERENCES_DEFAULT.hero} />

      {/* ── Featured Conference: ICCSM-2023 ── */}
      <section className="py-12 md:py-20">
        <div className="gu-container">
          <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 bg-slate-100">
                <div className="relative aspect-[16/10] w-full">
                  <Image
                    src={
                      featured.image ||
                      CONFERENCES_DEFAULT.featuredConference.image
                    }
                    alt={featured.imageAlt || featured.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 p-6 sm:p-8 md:p-10">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>
                    {featured.badge || "Flagship International Conference"}
                  </span>
                </span>

                <h2 className="mt-4 font-serif text-2xl font-bold leading-tight text-[#0A1F44] sm:text-3xl">
                  {featured.title || "International Conference 2023"}
                </h2>
                {featured.subtitle && (
                  <p className="mt-2 text-sm font-semibold text-[#E8871A] sm:text-base">
                    {featured.subtitle}
                  </p>
                )}

                <div className="mt-4 space-y-3 text-base leading-relaxed text-slate-700">
                  {featuredParagraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* ── Objectives, Themes & Host City ── */}
      <section className="border-y border-slate-200 bg-white py-12 md:py-20">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0A1F44]/5 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#0A1F44]">
                <Globe2 className="h-4 w-4 text-[#E8871A]" />
                <span>Academic Discourse & Objectives</span>
              </div>
              <h2 className="font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
                {overview.heading || "Conferences"}
              </h2>
              <p className="text-base leading-relaxed text-slate-700 sm:text-[17px]">
                {overview.description ||
                  CONFERENCES_DEFAULT.conferenceOverview.description}
              </p>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-8">
                <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                  Focus Research Areas
                </h3>
                <ul className="mt-4 space-y-3">
                  {themes.map((t, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm font-medium text-slate-700 sm:text-base"
                    >
                      <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#E8871A]" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {overview.hostCityNote && (
                <div className="rounded-2xl border border-slate-200 bg-[#0A1F44] p-6 text-white sm:p-8">
                  <div className="flex items-center gap-2 text-[#F7B267]">
                    <MapPin className="h-5 w-5" />
                    <h3 className="font-serif text-xl font-bold text-white">
                      Historic Host City: Panipat
                    </h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-200 sm:text-base">
                    {overview.hostCityNote}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Past Conference Series ── */}
      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="mx-auto mb-10 max-w-3xl text-center">
            <h2 className="font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
              {series.heading || "Past Conferences"}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {archiveItems.map((conf, idx) => (
              <article
                key={idx}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative aspect-[16/10] w-full bg-slate-100">
                  <Image
                    src={conf.image}
                    alt={conf.alt || conf.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <div className="p-6 sm:p-8">
                  <h3 className="font-serif text-2xl font-bold text-[#0A1F44]">
                    {conf.title}
                  </h3>
                  {conf.caption && (
                    <p className="mt-2 text-base leading-relaxed text-slate-600">
                      {conf.caption}
                    </p>
                  )}
                  {conf.secondaryImage && (
                    <div className="relative mt-5 aspect-[16/10] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                      <Image
                        src={conf.secondaryImage}
                        alt={`${conf.title} highlights`}
                        fill
                        sizes="(max-width: 768px) 100vw, 45vw"
                        className="object-cover"
                      />
                    </div>
                  )}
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
