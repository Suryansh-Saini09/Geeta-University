import React from "react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Compass, HeartHandshake, Rocket, ShieldCheck, Sparkles } from "lucide-react";
import InstitutionalPageHero from "@/components/institutional/InstitutionalPageHero";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  ABOUT_GEETA_UNIVERSITY_DEFAULT,
  MIGRATED_PAGES_DATA,
} from "@/data/migratedInstitutionalPages";

export const revalidate = 60;

const PAGE_DEF = MIGRATED_PAGES_DATA.find((p) => p.slug === "about-geeta-university")!;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata("about-geeta-university", PAGE_DEF.seo);
}

const VALUE_ICONS = [Sparkles, ShieldCheck, Rocket, Compass];

export default async function AboutGeetaUniversityPage() {
  const { sections } = await getPublishedInstitutionalPage("about-geeta-university");
  const hero = sections.hero || ABOUT_GEETA_UNIVERSITY_DEFAULT.hero;
  const aboutStory = sections.aboutStory || ABOUT_GEETA_UNIVERSITY_DEFAULT.aboutStory;
  const identity = sections.identity || ABOUT_GEETA_UNIVERSITY_DEFAULT.identity;
  const coreValues = sections.coreValues || ABOUT_GEETA_UNIVERSITY_DEFAULT.coreValues;
  const legacyEcosystem =
    sections.legacy_ecosystem || ABOUT_GEETA_UNIVERSITY_DEFAULT.legacyEcosystem;

  const paragraphs: string[] = Array.isArray(aboutStory.paragraphs)
    ? aboutStory.paragraphs
    : ABOUT_GEETA_UNIVERSITY_DEFAULT.aboutStory.paragraphs;
  const galleryImages: Array<{ image: string; alt: string; caption?: string }> =
    Array.isArray(aboutStory.galleryImages)
      ? aboutStory.galleryImages
      : ABOUT_GEETA_UNIVERSITY_DEFAULT.aboutStory.galleryImages;
  const colors: Array<{ name: string; hex: string; description: string }> =
    Array.isArray(identity.colors)
      ? identity.colors
      : ABOUT_GEETA_UNIVERSITY_DEFAULT.identity.colors;
  const values: Array<{ title: string; description: string }> =
    Array.isArray(coreValues.values)
      ? coreValues.values
      : ABOUT_GEETA_UNIVERSITY_DEFAULT.coreValues.values;

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0A1F44]">
      <InstitutionalPageHero hero={hero} fallback={ABOUT_GEETA_UNIVERSITY_DEFAULT.hero} />

      {/* ── About Story & Campus Gallery ── */}
      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0A1F44]/5 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#0A1F44]">
                <HeartHandshake className="h-4 w-4 text-[#E8871A]" />
                <span>Empowering Education, Empowering Minds</span>
              </div>
              <h2 className="font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
                {aboutStory.heading || "About"}{" "}
                <span className="text-[#E8871A]">
                  {aboutStory.highlight || "Geeta University"}
                </span>
              </h2>
              <div className="space-y-4 text-base leading-relaxed text-slate-700 sm:text-[17px]">
                {paragraphs.map((p, idx) => (
                  <p
                    key={idx}
                    className={
                      idx === paragraphs.length - 1
                        ? "pt-2 font-serif text-lg font-bold tracking-wide text-[#0A1F44]"
                        : ""
                    }
                  >
                    {p}
                  </p>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
              {galleryImages.slice(0, 3).map((item, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="relative aspect-[16/10] w-full bg-slate-100">
                    <Image
                      src={item.image}
                      alt={item.alt || "Geeta University Campus"}
                      fill
                      sizes="(max-width: 1024px) 100vw, 42vw"
                      className="object-cover"
                    />
                  </div>
                  {item.caption && (
                    <p className="px-4 py-3 text-sm font-medium text-slate-700">
                      {item.caption}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {galleryImages.length > 3 && (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {galleryImages.slice(3).map((item, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="relative aspect-[16/9] w-full bg-slate-100">
                    <Image
                      src={item.image}
                      alt={item.alt || "Geeta University Campus"}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>
                  {item.caption && (
                    <p className="px-5 py-3 text-sm font-medium text-slate-700">
                      {item.caption}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Our Identity ── */}
      <section className="border-y border-slate-200 bg-white py-12 md:py-20">
        <div className="gu-container">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
              {identity.heading || "Our Identity"}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              {identity.subtitle}
            </p>
            {identity.introLabel && (
              <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-[#E8871A]">
                {identity.introLabel}
              </p>
            )}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {colors.map((c, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-8"
              >
                <div className="flex items-center gap-4">
                  <span
                    className="h-12 w-12 shrink-0 rounded-xl shadow-inner"
                    style={{ backgroundColor: c.hex || "#E8871A" }}
                    aria-hidden="true"
                  />
                  <h3 className="font-serif text-2xl font-bold text-[#0A1F44]">
                    {c.name}
                  </h3>
                </div>
                <p className="text-base leading-relaxed text-slate-700">
                  {c.description}
                </p>
              </div>
            ))}
          </div>

          {identity.crestStatement && (
            <div className="mx-auto mt-8 max-w-4xl rounded-2xl border border-[#0A1F44]/10 bg-[#0A1F44] p-6 text-center text-white sm:p-8">
              <p className="text-base leading-relaxed text-slate-100 sm:text-lg">
                {identity.crestStatement}
              </p>
              <div className="mt-6">
                <Link
                  href="/xedge"
                  className="inline-flex items-center gap-2 rounded-full bg-[#E8871A] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d27512]"
                >
                  <span>Discover XEDGE at Geeta University</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Core Values ── */}
      <section className="py-12 md:py-20">
        <div className="gu-container">
          <div className="mx-auto mb-10 max-w-3xl text-center">
            <h2 className="font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
              {coreValues.heading || "Core Values Of Geeta University"}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((val, idx) => {
              const Icon = VALUE_ICONS[idx % VALUE_ICONS.length];
              return (
                <article
                  key={idx}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8871A]/15 text-[#E8871A]">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-xl font-bold leading-snug text-[#0A1F44]">
                    {val.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                    {val.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <LegacyEcosystem data={legacyEcosystem} />
    </main>
  );
}
