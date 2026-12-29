import React from "react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe2,
  Landmark,
  Mail,
  MapPin,
  Sparkles,
  Users,
} from "lucide-react";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedInstitutionalPage } from "@/server/services/pages";
import { buildMigratedPageMetadata } from "@/lib/seo/migratedPageMetadata";
import {
  SUSTAIN_AI_DEFAULT,
  SUSTAIN_AI_PAGE_RECORD,
} from "@/data/sustainAiData";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return buildMigratedPageMetadata(
    "sustain-ai-international-conference",
    SUSTAIN_AI_PAGE_RECORD.seo
  );
}

interface PersonCardItem {
  name: string;
  designation: string;
  image: string;
  badge?: string;
}

function PeopleGridSection({
  id,
  eyebrow,
  heading,
  items,
  bgClass = "bg-white",
  columnsClass = "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  showBadge = false,
}: {
  id: string;
  eyebrow: string;
  heading: string;
  items: PersonCardItem[];
  bgClass?: string;
  columnsClass?: string;
  showBadge?: boolean;
}) {
  return (
    <section id={id} className={`py-12 md:py-16 lg:py-20 ${bgClass}`}>
      <div className="gu-container">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
            <Users className="h-3.5 w-3.5" />
            <span>{eyebrow}</span>
          </span>
          <h2 className="mt-4 font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
            {heading}
          </h2>
        </div>

        <div className={`mt-10 grid gap-6 ${columnsClass}`}>
          {items.map((person, idx) => (
            <article
              key={`${person.name}-${idx}`}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md"
            >
              <div className="relative aspect-[4/4] w-full overflow-hidden bg-slate-100">
                <Image
                  src={person.image}
                  alt={person.name}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover object-top"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                {showBadge && person.badge && (
                  <span className="mb-2 inline-flex self-start rounded-full bg-[#0A1F44]/8 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#0A1F44]">
                    {person.badge}
                  </span>
                )}
                <h3 className="font-serif text-lg font-bold leading-snug text-[#0A1F44]">
                  {person.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {person.designation}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default async function SustainAiConferencePage() {
  const { sections } = await getPublishedInstitutionalPage(
    "sustain-ai-international-conference"
  );

  const hero = { ...SUSTAIN_AI_DEFAULT.hero, ...(sections.hero || {}) };
  const aboutUniversity = {
    ...SUSTAIN_AI_DEFAULT.aboutUniversity,
    ...(sections.aboutUniversity || {}),
  };
  const aboutSchool = {
    ...SUSTAIN_AI_DEFAULT.aboutSchool,
    ...(sections.aboutSchool || {}),
  };
  const aboutConference = {
    ...SUSTAIN_AI_DEFAULT.aboutConference,
    ...(sections.aboutConference || {}),
  };
  const focusAreas = {
    ...SUSTAIN_AI_DEFAULT.focusAreas,
    ...(sections.focusAreas || {}),
  };
  const callForPapers = {
    ...SUSTAIN_AI_DEFAULT.callForPapers,
    ...(sections.callForPapers || {}),
  };
  const submissionGuidelines = {
    ...SUSTAIN_AI_DEFAULT.submissionGuidelines,
    ...(sections.submissionGuidelines || {}),
  };
  const speakers = {
    ...SUSTAIN_AI_DEFAULT.speakers,
    ...(sections.speakers || {}),
  };
  const panelists = {
    ...SUSTAIN_AI_DEFAULT.panelists,
    ...(sections.panelists || {}),
  };
  const sessionChairs = {
    ...SUSTAIN_AI_DEFAULT.sessionChairs,
    ...(sections.sessionChairs || {}),
  };
  const importantDates = {
    ...SUSTAIN_AI_DEFAULT.importantDates,
    ...(sections.importantDates || {}),
  };
  const registrationFees = {
    ...SUSTAIN_AI_DEFAULT.registrationFees,
    ...(sections.registrationFees || {}),
  };
  const committee = {
    ...SUSTAIN_AI_DEFAULT.committee,
    ...(sections.committee || {}),
  };
  const contactInfo = {
    ...SUSTAIN_AI_DEFAULT.contactInfo,
    ...(sections.contactInfo || {}),
  };
  const legacyEcosystem =
    sections.legacy_ecosystem || SUSTAIN_AI_DEFAULT.legacyEcosystem;

  const collaborations: string[] = Array.isArray(hero.collaborations)
    ? hero.collaborations
    : SUSTAIN_AI_DEFAULT.hero.collaborations;
  const focusList: Array<{ number?: string; title: string; description: string }> =
    Array.isArray(focusAreas.items)
      ? focusAreas.items
      : SUSTAIN_AI_DEFAULT.focusAreas.items;
  const pubList: string[] = Array.isArray(submissionGuidelines.publicationList)
    ? submissionGuidelines.publicationList
    : SUSTAIN_AI_DEFAULT.submissionGuidelines.publicationList;
  const speakerItems: PersonCardItem[] = Array.isArray(speakers.items)
    ? speakers.items
    : SUSTAIN_AI_DEFAULT.speakers.items;
  const panelistItems: PersonCardItem[] = Array.isArray(panelists.items)
    ? panelists.items
    : SUSTAIN_AI_DEFAULT.panelists.items;
  const chairItems: PersonCardItem[] = Array.isArray(sessionChairs.items)
    ? sessionChairs.items
    : SUSTAIN_AI_DEFAULT.sessionChairs.items;
  const dateItems: Array<{ label: string; date: string }> = Array.isArray(
    importantDates.items
  )
    ? importantDates.items
    : SUSTAIN_AI_DEFAULT.importantDates.items;
  const feeRows: Array<{ category: string; inr: string; usd: string }> =
    Array.isArray(registrationFees.feeRows)
      ? registrationFees.feeRows
      : SUSTAIN_AI_DEFAULT.registrationFees.feeRows;
  const whyAttendBenefits: string[] = Array.isArray(
    registrationFees.whyAttendBenefits
  )
    ? registrationFees.whyAttendBenefits
    : SUSTAIN_AI_DEFAULT.registrationFees.whyAttendBenefits;
  const regDetails: string[] = Array.isArray(
    registrationFees.registrationDetails
  )
    ? registrationFees.registrationDetails
    : SUSTAIN_AI_DEFAULT.registrationFees.registrationDetails;
  const patronItems: PersonCardItem[] = Array.isArray(committee.patrons)
    ? committee.patrons
    : SUSTAIN_AI_DEFAULT.committee.patrons;
  const advisoryItems: PersonCardItem[] = Array.isArray(committee.advisoryBoard)
    ? committee.advisoryBoard
    : SUSTAIN_AI_DEFAULT.committee.advisoryBoard;
  const organizingItems: PersonCardItem[] = Array.isArray(
    committee.organizingCommittee
  )
    ? committee.organizingCommittee
    : SUSTAIN_AI_DEFAULT.committee.organizingCommittee;

  return (
    <main className="min-h-screen overflow-x-hidden bg-white text-[#0A1F44]">
      {/* ── 1. Conference Hero ── */}
      <section
        id="hero"
        className="relative overflow-hidden bg-[#0A1F44] pt-28 pb-16 text-white sm:pt-32 sm:pb-20 md:pt-36 md:pb-24"
      >
        <div className="absolute inset-0 z-0">
          <Image
            src={hero.heroImage}
            alt={hero.heroImageAlt}
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-20"
          />
        </div>

        <div className="gu-container relative z-10">
          <div className="mx-auto max-w-4xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F7B267] sm:text-sm">
              {hero.organizerLabel}
            </p>

            <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-white">
              <Globe2 className="h-3.5 w-3.5 text-[#F7B267]" />
              <span>{hero.conferenceType}</span>
            </span>

            <h1 className="mt-4 font-serif text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl md:text-[56px]">
              {hero.title}
            </h1>

            <h2 className="mx-auto mt-4 max-w-3xl font-serif text-xl font-semibold leading-snug text-slate-100 sm:text-2xl">
              {hero.subtitle}
            </h2>

            {hero.tagline && (
              <p className="mt-3 text-base font-medium italic text-[#F7B267] sm:text-lg">
                {hero.tagline}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm text-slate-200">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5">
                <CalendarDays className="h-4 w-4 text-[#F7B267]" />
                <span>{hero.datesLabel}</span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5">
                <MapPin className="h-4 w-4 text-[#F7B267]" />
                <span>{hero.venueLabel}</span>
              </span>
            </div>

            {collaborations.length > 0 && (
              <div className="mt-8 rounded-2xl border border-white/15 bg-white/5 px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
                  {hero.collaborationsLabel}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2.5">
                  {collaborations.map((partner) => (
                    <span
                      key={partner}
                      className="rounded-lg border border-white/15 bg-[#0A1F44]/60 px-3 py-1.5 text-xs font-medium text-slate-100 sm:text-sm"
                    >
                      {partner}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <a
                href={hero.ctaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#E8871A] px-7 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#d4760f]"
              >
                <span>{hero.ctaLabel}</span>
                <ExternalLink className="h-4 w-4" />
              </a>
              <a
                href={hero.secondaryCtaHref}
                className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <span>{hero.secondaryCtaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. About Geeta University ── */}
      <section id="university" className="bg-white py-12 md:py-16 lg:py-20">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                <Image
                  src={aboutUniversity.image}
                  alt={aboutUniversity.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
                {aboutUniversity.heading}
              </h2>
              <div className="space-y-3.5 text-base leading-relaxed text-slate-700">
                {(aboutUniversity.paragraphs as string[]).map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              <div className="pt-2">
                <Link
                  href={aboutUniversity.readMoreHref || "/about-geeta-university"}
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#E8871A] hover:underline"
                >
                  <span>Read More</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. About the School ── */}
      <section id="school" className="bg-[#F8FAFC] py-12 md:py-16 lg:py-20 border-y border-slate-200/70">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="lg:col-span-7 space-y-4 order-2 lg:order-1">
              <h2 className="font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
                {aboutSchool.heading}
              </h2>
              <p className="text-base font-semibold text-[#E8871A] sm:text-lg">
                {aboutSchool.subheading}
              </p>
              <div className="space-y-3.5 text-base leading-relaxed text-slate-700">
                {(aboutSchool.paragraphs as string[]).map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              <div className="pt-2">
                <Link
                  href={
                    aboutSchool.readMoreHref ||
                    "/programs/school-of-commerce-and-business-management"
                  }
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#E8871A] hover:underline"
                >
                  <span>Read More</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="lg:col-span-5 order-1 lg:order-2">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                <Image
                  src={aboutSchool.image}
                  alt={aboutSchool.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. About The Conference ── */}
      <section id="about" className="bg-white py-12 md:py-16 lg:py-20">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                <Image
                  src={aboutConference.image}
                  alt={aboutConference.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
                {aboutConference.heading}
              </h2>
              <div className="space-y-3.5 text-base leading-relaxed text-slate-700">
                {(aboutConference.paragraphs as string[]).map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Key Focus Areas ── */}
      <section id="focus" className="bg-[#F8FAFC] py-12 md:py-16 lg:py-20 border-y border-slate-200/70">
        <div className="gu-container">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Thematic Tracks</span>
            </span>
            <h2 className="mt-4 font-serif text-3xl font-bold leading-tight text-[#0A1F44] sm:text-4xl">
              {focusAreas.heading}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {focusList.map((track, idx) => (
              <article
                key={`${track.title}-${idx}`}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-shadow hover:shadow-md"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A1F44] text-xs font-bold text-[#F7B267]">
                  {track.number || String(idx + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-4 font-serif text-xl font-bold leading-snug text-[#0A1F44]">
                  {track.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  {track.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── 6. Call For Papers ── */}
      <section id="cfp" className="bg-white pt-12 pb-6 md:pt-16 md:pb-8">
        <div className="gu-container">
          <div className="rounded-3xl bg-[#0A1F44] p-8 text-white sm:p-10 md:p-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E8871A]/40 bg-[#E8871A]/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#F7B267]">
              <FileText className="h-3.5 w-3.5" />
              <span>Original Research</span>
            </span>
            <h2 className="mt-4 font-serif text-3xl font-bold text-white sm:text-4xl">
              {callForPapers.heading}
            </h2>
            <p className="mt-4 max-w-4xl text-base leading-relaxed text-slate-200 sm:text-[17px]">
              {callForPapers.description}
            </p>
          </div>
        </div>
      </section>

      {/* ── 7. Submission Guidelines ── */}
      <section id="submission" className="bg-white pt-6 pb-12 md:pt-8 md:pb-16 lg:pb-20">
        <div className="gu-container">
          <div className="mb-8">
            <h2 className="font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
              {submissionGuidelines.heading}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-7 space-y-3">
              <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                {submissionGuidelines.submissionFormatTitle}
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 sm:text-[15px]">
                {submissionGuidelines.abstractFormat}
              </p>
              <p className="text-sm leading-relaxed text-slate-700 sm:text-[15px]">
                {submissionGuidelines.fullPaperFormat}
              </p>
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-900">
                {submissionGuidelines.formatNote}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-7 space-y-3">
              <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                {submissionGuidelines.reviewProcessTitle}
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 sm:text-[15px]">
                {submissionGuidelines.reviewProcessText}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-7">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#E8871A]" />
                <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                  {submissionGuidelines.publicationTitle}
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5">
                {pubList.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 sm:text-[15px]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E8871A]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-7 space-y-4">
              <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                {submissionGuidelines.linksTitle}
              </h3>
              <div className="space-y-3 text-sm sm:text-[15px]">
                <p>
                  <strong className="text-[#0A1F44]">Paper Submission Email: </strong>
                  <a
                    href={`mailto:${submissionGuidelines.submissionEmail}`}
                    className="font-semibold text-[#0A1F44] underline decoration-[#E8871A] underline-offset-2"
                  >
                    {submissionGuidelines.submissionEmail}
                  </a>
                </p>
                <p>
                  <strong className="text-[#0A1F44]">Conference Website: </strong>
                  <Link
                    href="/sustain-ai-international-conference"
                    className="font-medium text-slate-700 underline underline-offset-2"
                  >
                    geetauniversity.edu.in/sustain-ai-international-conference
                  </Link>
                </p>
              </div>
              <div className="pt-2">
                <a
                  href={submissionGuidelines.submitPaperUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#0A1F44] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#13326b]"
                >
                  <span>Submit Paper</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 8. Keynote Speakers ── */}
      <PeopleGridSection
        id="speakers"
        eyebrow="Distinguished Voices"
        heading={speakers.heading}
        items={speakerItems}
        bgClass="bg-[#F8FAFC] border-t border-slate-200/70"
        columnsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      />

      {/* ── 9. Panelists ── */}
      <PeopleGridSection
        id="panelists"
        eyebrow="Global Academic & Industry Panel"
        heading={panelists.heading}
        items={panelistItems}
        bgClass="bg-white border-t border-slate-200/70"
        columnsClass="grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      />

      {/* ── 10. Session Chairs ── */}
      <PeopleGridSection
        id="chairs"
        eyebrow="Technical Tracks Leadership"
        heading={sessionChairs.heading}
        items={chairItems}
        bgClass="bg-[#F8FAFC] border-y border-slate-200/70"
        columnsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      />

      {/* ── 11. Important Dates ── */}
      <section id="dates" className="bg-[#0A1F44] py-12 text-white md:py-16 lg:py-20">
        <div className="gu-container">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E8871A]/35 bg-[#E8871A]/15 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-[#F7B267]">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Schedule &amp; Milestones</span>
            </span>
            <h2 className="mt-4 font-serif text-3xl font-bold text-white sm:text-4xl">
              {importantDates.heading}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dateItems.map((item, idx) => (
              <div
                key={`${item.label}-${idx}`}
                className="rounded-2xl border border-white/15 bg-white/5 p-6"
              >
                <p className="text-sm font-medium text-slate-300">{item.label}</p>
                <p className="mt-2 font-serif text-xl font-bold text-[#F7B267]">
                  {item.date}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 12. Registration & Fees ── */}
      <section id="fees" className="bg-white py-12 md:py-16 lg:py-20">
        <div className="gu-container space-y-10">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E8871A]/15 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-[#b66107]">
              <Award className="h-3.5 w-3.5" />
              <span>Delegate Registration</span>
            </span>
            <h2 className="mt-4 font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
              {registrationFees.heading}
            </h2>
          </div>

          {/* Fee Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
            <table className="w-full border-collapse text-left text-sm sm:text-base">
              <thead>
                <tr className="bg-[#0A1F44] text-white">
                  <th className="px-5 py-3.5 font-semibold">Category</th>
                  <th className="px-5 py-3.5 font-semibold">
                    Indian Participants (INR)
                  </th>
                  <th className="px-5 py-3.5 font-semibold">
                    Foreign Delegates (USD)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {feeRows.map((row, idx) => (
                  <tr
                    key={`${row.category}-${idx}`}
                    className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/70"}
                  >
                    <td className="px-5 py-3.5 font-semibold text-[#0A1F44]">
                      {row.category}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{row.inr}</td>
                    <td className="px-5 py-3.5 text-slate-700">{row.usd}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Why Attend */}
          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-8">
            <h3 className="font-serif text-2xl font-bold text-[#0A1F44]">
              {registrationFees.whyAttendHeading}
            </h3>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {whyAttendBenefits.map((benefit, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E8871A]" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Registration Details & Payment Details */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-7 space-y-3">
              <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                {registrationFees.registrationDetailsHeading}
              </h3>
              <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700 sm:text-[15px]">
                {regDetails.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0A1F44]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="pt-2 text-sm text-slate-600">
                {registrationFees.refundNote}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-[#E8871A]" />
                <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                  {registrationFees.paymentDetailsHeading}
                </h3>
              </div>
              <dl className="grid grid-cols-1 gap-2 text-sm text-slate-700 sm:grid-cols-2 sm:text-[15px]">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Account Holder
                  </dt>
                  <dd className="font-semibold text-[#0A1F44]">
                    {registrationFees.paymentAccountHolder}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Account Number
                  </dt>
                  <dd className="font-mono font-semibold text-[#0A1F44]">
                    {registrationFees.paymentAccountNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Bank
                  </dt>
                  <dd className="font-semibold text-[#0A1F44]">
                    {registrationFees.paymentBank}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    IFSC Code
                  </dt>
                  <dd className="font-mono font-semibold text-[#0A1F44]">
                    {registrationFees.paymentIfsc}
                  </dd>
                </div>
              </dl>
              <div className="pt-2">
                <a
                  href={registrationFees.registrationFormUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#E8871A] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#d4760f]"
                >
                  <span>Fill Out the Registration Form</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 13. Conference Committee ── */}
      <section id="committee" className="bg-[#F8FAFC] py-12 md:py-16 lg:py-20 border-t border-slate-200/70">
        <div className="gu-container space-y-12">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="font-serif text-3xl font-bold text-[#0A1F44] sm:text-4xl">
              {committee.heading}
            </h2>
          </div>

          {/* Patrons */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {patronItems.map((person, idx) => (
              <article
                key={`${person.name}-${idx}`}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="relative aspect-[4/4] w-full bg-slate-100">
                  <Image
                    src={person.image}
                    alt={person.name}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-top"
                  />
                </div>
                <div className="p-5">
                  {person.badge && (
                    <span className="mb-2 inline-flex rounded-full bg-[#E8871A]/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-[#b66107]">
                      {person.badge}
                    </span>
                  )}
                  <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                    {person.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {person.designation}
                  </p>
                </div>
              </article>
            ))}
          </div>

          {/* Advisory Board */}
          <div>
            <h3 className="mb-6 text-center font-serif text-2xl font-bold text-[#0A1F44]">
              {committee.advisoryBoardHeading}
            </h3>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {advisoryItems.map((person, idx) => (
                <article
                  key={`${person.name}-${idx}`}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                >
                  <div className="relative aspect-[4/4] w-full bg-slate-100">
                    <Image
                      src={person.image}
                      alt={person.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover object-top"
                    />
                  </div>
                  <div className="p-5">
                    <h4 className="font-serif text-lg font-bold text-[#0A1F44]">
                      {person.name}
                    </h4>
                    <p className="mt-1 text-sm text-slate-600">
                      {person.designation}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Organizing Committee */}
          <div>
            <h3 className="mb-6 text-center font-serif text-2xl font-bold text-[#0A1F44]">
              {committee.organizingCommitteeHeading}
            </h3>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {organizingItems.map((person, idx) => (
                <article
                  key={`${person.name}-${idx}`}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                >
                  <div className="relative aspect-[4/4] w-full bg-slate-100">
                    <Image
                      src={person.image}
                      alt={person.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover object-top"
                    />
                  </div>
                  <div className="p-5">
                    {person.badge && (
                      <span className="mb-2 inline-flex rounded-full bg-[#0A1F44]/8 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0A1F44]">
                        {person.badge}
                      </span>
                    )}
                    <h4 className="font-serif text-lg font-bold text-[#0A1F44]">
                      {person.name}
                    </h4>
                    <p className="mt-1 text-sm text-slate-600">
                      {person.designation}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── 14. Contact Us & Media Partner ── */}
      <section id="contact" className="bg-[#0A1F44] py-12 text-white md:py-16">
        <div className="gu-container">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8 space-y-4">
              <h2 className="font-serif text-3xl font-bold text-white sm:text-4xl">
                {contactInfo.heading}
              </h2>
              <p className="text-base text-slate-200">{contactInfo.subtitle}</p>
              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                <div className="rounded-xl border border-white/15 bg-white/5 p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F7B267]">
                    <Mail className="h-4 w-4" />
                    <span>Email</span>
                  </div>
                  <a
                    href={`mailto:${contactInfo.email}`}
                    className="mt-2 block break-all text-base font-semibold text-white hover:underline"
                  >
                    {contactInfo.email}
                  </a>
                </div>

                <div className="rounded-xl border border-white/15 bg-white/5 p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F7B267]">
                    <MapPin className="h-4 w-4" />
                    <span>Venue</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">
                    {contactInfo.venue}
                  </p>
                </div>
              </div>
            </div>

            {contactInfo.partnerImage && (
              <div className="lg:col-span-4 flex justify-start lg:justify-end">
                <a
                  href={contactInfo.partnerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={contactInfo.partnerName || "Conference Alerts"}
                  className="inline-block overflow-hidden rounded-2xl border border-white/20 bg-white p-4 shadow-md transition hover:scale-[1.02]"
                >
                  <Image
                    src={contactInfo.partnerImage}
                    alt={contactInfo.partnerName || "Conference Alerts"}
                    width={220}
                    height={90}
                    className="h-auto w-48 object-contain"
                  />
                </a>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── 15. Legacy & Ecosystem ── */}
      <LegacyEcosystem id="legacy-ecosystem" data={legacyEcosystem} />
    </main>
  );
}
