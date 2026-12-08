"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Menu, ChevronDown, ExternalLink, FileText } from "lucide-react";
import {
  SDG_GOALS,
  SDG_2_GALLERY_IMAGES,
  getAdditionalSdgSectionsForGoal,
  getSdgIntro,
  getSdgTopicsForGoal,
  SDG_NARRATIVES,
  SDG_REPORT_CATALOG,
  type SdgGoal,
} from "@/data/sdgData";
import SdgImageWithFallback from "./SdgImageWithFallback";

interface SdgMenuItem {
  title: string;
  icon: string;
  id: string;
}

interface SdgGoalClientProps {
  goal: SdgGoal;
}

const SECTION_MAP_BASE: Record<string, string> = {
  about: "overview-section",
  commitment: "overview-section",
  "research-projects": "research-section",
  publications: "research-section",
  "survey-overview": "survey-section",
  "survey-results": "survey-section",
  faculty: "staff-section",
  staff: "staff-section",
  "academic-freedom": "academic-freedom-section",
  "student-initiatives": "students-section",
  "student-engagement": "students-section",
  "ug-courses": "courses-section",
  "pg-courses": "courses-section",
  curriculum: "courses-section",
  programs: "initiatives-section",
  collaborations: "initiatives-section",
  workshops: "activities-section",
  campaigns: "activities-section",
  outreach: "activities-section",
  gallery: "gallery-section",
  outcomes: "impact-section",
  policies: "policies-section",
  guidelines: "policies-section",
  reports: "reports-section",
  documents: "reports-section",
};

export default function SdgGoalClient({ goal }: SdgGoalClientProps) {
  const sdgNumber = goal.number;
  const introContent = getSdgIntro(goal);
  const narrative = SDG_NARRATIVES[sdgNumber];
  const reports = SDG_REPORT_CATALOG[sdgNumber] ?? [];
  const allTopics = getSdgTopicsForGoal(goal.slug);
  const additionalSections = useMemo(
    () => getAdditionalSdgSectionsForGoal(goal.slug),
    [goal.slug]
  );

  const menuItems = useMemo<SdgMenuItem[]>(() => {
    const items: SdgMenuItem[] = [
      { title: "Overview", icon: "◉", id: "about" },
      { title: "Research Aligned with SDGs", icon: "⌕", id: "research-projects" },
      { title: "Sustainability Literacy Survey", icon: "▤", id: "survey-overview" },
      { title: "Teaching & Non-Teaching Staff", icon: "♙", id: "faculty" },
      { title: "Students", icon: "♧", id: "student-initiatives" },
      { title: "Courses Linked with SDGs", icon: "▣", id: "ug-courses" },
      { title: "University Initiatives", icon: "✦", id: "programs" },
      { title: "Activities & Events", icon: "▦", id: "workshops" },
      { title: "Photo Gallery", icon: "▧", id: "gallery" },
      { title: "Impact & Outcomes", icon: "↗", id: "outcomes" },
      { title: "Policy and Guidelines", icon: "▤", id: "policies" },
      { title: "Reports", icon: "▧", id: "reports" },
    ];

    if (sdgNumber === 16) {
      items.push({ title: "Academic Freedom", icon: "⚖", id: "academic-freedom" });
    }

    for (const [topicSlug, section] of additionalSections) {
      items.push({
        title: section.title,
        icon: section.icon || "•",
        id: topicSlug,
      });
    }

    return items;
  }, [sdgNumber, additionalSections]);

  const sectionMap = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = { ...SECTION_MAP_BASE };
    for (const [topicSlug] of additionalSections) {
      map[topicSlug] = `${topicSlug}-section`;
    }
    return map;
  }, [additionalSections]);

  const [activeLinkId, setActiveLinkId] = useState<string>("about");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.slice(1);
      if (!hash) {
        setActiveLinkId("about");
        return;
      }
      if (sectionMap[hash]) {
        setActiveLinkId(hash);
        return;
      }
      if (hash.endsWith("-section")) {
        const stripped = hash.slice(0, -"-section".length);
        if (sectionMap[stripped]) {
          setActiveLinkId(stripped);
        }
      }
    };

    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [sectionMap]);

  const activePanelId = sectionMap[activeLinkId] || "overview-section";

  const handleSelectSection = (linkId: string) => {
    setActiveLinkId(linkId);
    setMobileMenuOpen(false);
    window.history.replaceState(null, "", `#${linkId}`);

    const targetPanelId = sectionMap[linkId] || linkId;
    requestAnimationFrame(() => {
      const panelEl = document.getElementById(targetPanelId);
      if (panelEl) {
        const prefersReduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        panelEl.scrollIntoView({
          behavior: prefersReduced ? "auto" : "smooth",
          block: "start",
        });
      }
    });
  };

  const handleBackToTop = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setActiveLinkId("about");
    window.history.replaceState(null, "", "#about");
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  const themeVars = {
    "--sdg-color": goal.color,
    "--sdg-light": `${goal.color}14`,
    "--sdg-border": `${goal.color}40`,
  } as React.CSSProperties;

  return (
    <div
      className="bg-[#f4f7fb] text-[#354052] min-h-screen"
      id="sdg-page-top"
      style={themeVars}
    >
      <style>{`
        @media (min-width: 768px) {
          .sdg-sticky-sidebar {
            position: sticky;
            top: calc(var(--navbar-height, 118px) + 16px);
            max-height: calc(100vh - var(--navbar-height, 118px) - 32px);
            overflow-y: auto;
            overscroll-behavior: contain;
            scrollbar-width: thin;
            scrollbar-color: #cbd5e1 transparent;
          }
        }
      `}</style>
      {/* HERO SECTION */}
      <section
        className="relative overflow-hidden text-white py-8 md:py-10"
        style={{
          background: `linear-gradient(115deg, ${goal.color}, #17385c)`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -bottom-52 w-[340px] h-[340px] rounded-full border-[55px] border-white/10"
        />

        <div className="relative z-10 mx-auto max-w-[1320px] px-6 md:px-10">
          <nav
            aria-label="Breadcrumb"
            className="mb-5 text-[13px] text-white/90 flex flex-wrap items-center gap-x-2 gap-y-1"
          >
            <Link href="/" className="text-white hover:underline">
              Home
            </Link>
            <span aria-hidden="true">›</span>
            <Link href="/sdg" className="text-white hover:underline">
              Sustainable Development Goals
            </Link>
            <span aria-hidden="true">›</span>
            <span>
              Goal {sdgNumber}: {goal.name}
            </span>
          </nav>

          <div className="grid grid-cols-[82px_minmax(0,1fr)] md:grid-cols-[142px_minmax(0,1fr)] items-center gap-4 md:gap-7">
            <div className="w-[82px] h-[82px] md:w-[142px] md:h-[142px] p-1.5 md:p-2 bg-white rounded-[13px] shadow-[0_10px_30px_rgba(0,0,0,0.15)] flex items-center justify-center">
              <SdgImageWithFallback
                imagePath={goal.image}
                goalNumber={sdgNumber}
                goalColor={goal.color}
                alt={`SDG ${sdgNumber} icon`}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <div className="mb-2 text-xs font-extrabold tracking-[1.8px] uppercase opacity-90">
                Sustainable Development Goal {sdgNumber}
              </div>
              <h1 className="font-sans text-2xl sm:text-3xl md:text-[42px] font-extrabold leading-[1.15] text-white mb-3">
                {goal.name}
              </h1>
              <p className="max-w-[800px] text-white/95 text-sm md:text-base leading-relaxed">
                {goal.description}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN LAYOUT */}
      <div className="mx-auto max-w-[1320px] px-6 md:px-10 py-6 md:py-9 pb-14">
        <div className="grid grid-cols-1 md:grid-cols-[245px_minmax(0,1fr)] lg:grid-cols-[285px_minmax(0,1fr)] items-start gap-5 lg:gap-7">
          {/* Mobile Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="sdg-sidebar"
            className="md:hidden flex items-center justify-between w-full px-4 py-3.5 bg-white border border-[#e5eaf0] rounded-lg text-[#10365d] font-bold text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <Menu className="w-4 h-4" />
              Explore this SDG
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${
                mobileMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* SIDEBAR */}
          <aside
            id="sdg-sidebar"
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            className={`${
              mobileMenuOpen ? "block" : "hidden"
            } md:block sdg-sticky-sidebar p-3.5 bg-white border border-[#e3e9f0] rounded-[14px] shadow-[0_8px_28px_rgba(16,43,78,0.07)]`}
          >
            <h2 className="font-sans text-[11px] font-extrabold uppercase tracking-[0.8px] text-[#10365d] px-2.5 pt-2 pb-3">
              Explore This SDG
            </h2>

            <div className="space-y-1">
              {menuItems.map((item) => {
                const isActive = activeLinkId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    className={`flex items-center gap-2.5 w-full px-2.5 py-2.5 rounded-[7px] text-left text-[13px] leading-snug font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[var(--sdg-light)] text-[var(--sdg-color)]"
                        : "text-[#354052] hover:bg-[var(--sdg-light)] hover:text-[var(--sdg-color)]"
                    }`}
                  >
                    <span className="w-5 shrink-0 text-center text-[var(--sdg-color)]">
                      {item.icon}
                    </span>
                    <span>{item.title}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* MAIN CONTENT PANELS */}
          <main className="min-w-0">
            {/* 1. OVERVIEW */}
            {activePanelId === "overview-section" && (
              <section
                id="overview-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>1. Overview</span>
                </h2>

                <div id="about" className="space-y-3.5 text-sm sm:text-[15px] text-[#5c6676] leading-relaxed">
                  <p>{introContent.intro}</p>
                  <p>{narrative.overview}</p>
                  <p>
                    This page presents activity information drawn from the university&apos;s available SDG documentation. The report links below provide the underlying records for further details.
                  </p>
                </div>

                <div
                  id="commitment"
                  className="mt-5 p-5 border-l-4 border-[var(--sdg-color)] rounded-r-[9px] bg-[var(--sdg-light)] space-y-2.5"
                >
                  <h3 className="font-sans text-[17px] font-bold text-[#10365d]">
                    Geeta University&apos;s Commitment
                  </h3>
                  <p className="text-sm text-[#5c6676] leading-relaxed">
                    {introContent.commitment}
                  </p>
                  <p className="text-sm text-[#5c6676] leading-relaxed">
                    {narrative.initiatives}
                  </p>
                </div>

                {reports.length > 0 && (
                  <div className="mt-6">
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Official SDG Activity Report
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed mb-4">
                      Read or download the official Geeta University activity report associated with this goal.
                    </p>

                    <div className="space-y-3">
                      {reports.map((report, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-4 border border-[#e5eaf0] rounded-[9px]"
                        >
                          <div className="flex items-center gap-3.5 flex-1 min-w-0">
                            <div className="grid place-items-center w-11 h-11 shrink-0 rounded-lg bg-[var(--sdg-light)] text-[var(--sdg-color)] text-xl">
                              ▤
                            </div>
                            <div className="min-w-0">
                              <strong className="block text-sm font-bold text-[#10365d] mb-0.5">
                                {report.title}
                              </strong>
                              <small className="text-xs text-[#6b7280]">
                                {report.year} · PDF
                              </small>
                            </div>
                          </div>
                          {report.url && (
                            <a
                              href={report.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center px-3.5 py-2.5 rounded-md bg-[var(--sdg-color)] text-white text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-center"
                            >
                              View / Download PDF ↗
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 2. RESEARCH */}
            {activePanelId === "research-section" && (
              <section
                id="research-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>2. Research Aligned with SDGs</span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed mb-5">
                  {narrative.research}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="research-projects"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      01
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Research Projects
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.research}
                    </p>
                  </article>

                  <article
                    id="publications"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      02
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Research Publications
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.research}
                    </p>
                  </article>
                </div>
              </section>
            )}

            {/* 3. SUSTAINABILITY LITERACY SURVEY */}
            {activePanelId === "survey-section" && (
              <section
                id="survey-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>3. Sustainability Literacy Survey</span>
                </h2>

                <div id="survey-overview" className="mb-5">
                  <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                    Survey Overview
                  </h3>
                  <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed">
                    {narrative.survey}
                  </p>
                </div>

                <div
                  id="survey-results"
                  className="p-5 border-l-4 border-[var(--sdg-color)] rounded-r-[9px] bg-[var(--sdg-light)]"
                >
                  <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                    Survey Results
                  </h3>
                  <p className="text-sm text-[#5c6676] leading-relaxed">
                    {narrative.survey} No numerical survey findings are supplied in the current page material, so figures or percentages should not be inferred.
                  </p>
                </div>
              </section>
            )}

            {/* 4. TEACHING & NON-TEACHING STAFF */}
            {activePanelId === "staff-section" && (
              <section
                id="staff-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>4. Teaching &amp; Non-Teaching Staff</span>
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="faculty"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Faculty Participation
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.staff}
                    </p>
                  </article>

                  <article
                    id="staff"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Staff Participation
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.staff}
                    </p>
                  </article>
                </div>
              </section>
            )}

            {/* ACADEMIC FREEDOM (SDG 16 ONLY) */}
            {sdgNumber === 16 && activePanelId === "academic-freedom-section" && (
              <section
                id="academic-freedom-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Academic Freedom</span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed mb-5">
                  Academic freedom is important for a fair, inclusive and intellectually open university environment. It encourages faculty members to teach, research, exchange ideas and contribute to scholarly discussions, while enabling students to ask questions, explore diverse perspectives and develop independent thinking. These freedoms are exercised alongside academic responsibilities, professional ethics and respect for the rights of others.
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-4 border border-[#e5eaf0] rounded-[9px]">
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <div className="grid place-items-center w-11 h-11 shrink-0 rounded-lg bg-[var(--sdg-light)] text-[var(--sdg-color)] text-xl">
                      📘
                    </div>
                    <div className="min-w-0">
                      <strong className="block text-sm font-bold text-[#10365d] mb-0.5">
                        Geeta University Faculty Handbook
                      </strong>
                      <small className="text-xs text-[#6b7280]">
                        Faculty handbook reference document
                      </small>
                    </div>
                  </div>
                  <a
                    href="/uploads/all/3116/Faculty-Hand-Book-final-draft.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-3.5 py-2.5 rounded-md bg-[var(--sdg-color)] text-white text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-center"
                  >
                    View Report ↗
                  </a>
                </div>
              </section>
            )}

            {/* 5. STUDENTS */}
            {activePanelId === "students-section" && (
              <section
                id="students-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>5. Students</span>
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="student-initiatives"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Student Initiatives
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.students}
                    </p>
                  </article>

                  <article
                    id="student-engagement"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Community Engagement
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.students}
                    </p>
                  </article>
                </div>
              </section>
            )}

            {/* 6. COURSES */}
            {activePanelId === "courses-section" && (
              <section
                id="courses-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>6. Courses Linked with SDGs</span>
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="ug-courses"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Undergraduate Courses
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.courses}
                    </p>
                  </article>

                  <article
                    id="pg-courses"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Postgraduate Courses
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.courses}
                    </p>
                  </article>
                </div>

                <div
                  id="curriculum"
                  className="mt-5 p-5 border-l-4 border-[var(--sdg-color)] rounded-r-[9px] bg-[var(--sdg-light)]"
                >
                  <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                    Curriculum Mapping
                  </h3>
                  <p className="text-sm text-[#5c6676] leading-relaxed">
                    {narrative.courses}
                  </p>
                </div>
              </section>
            )}

            {/* 7. UNIVERSITY INITIATIVES */}
            {activePanelId === "initiatives-section" && (
              <section
                id="initiatives-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>7. University Initiatives</span>
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="programs"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      01
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Programs &amp; Campaigns
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.initiatives}
                    </p>
                  </article>

                  <article
                    id="collaborations"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      02
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Collaborations &amp; Partnerships
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.initiatives}
                    </p>
                  </article>
                </div>
              </section>
            )}

            {/* 8. ACTIVITIES & EVENTS */}
            {activePanelId === "activities-section" && (
              <section
                id="activities-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>8. Activities &amp; Events</span>
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="workshops"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      01
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Workshops &amp; Seminars
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.activities}
                    </p>
                  </article>

                  <article
                    id="campaigns"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      02
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Awareness Campaigns
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.activities}
                    </p>
                  </article>

                  <article
                    id="outreach"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                      03
                    </div>
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Community Outreach
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.activities}
                    </p>
                  </article>
                </div>
              </section>
            )}

            {/* ADDITIONAL SDG-SPECIFIC SECTIONS */}
            {additionalSections.map(([topicSlug, section], idx) => {
              const panelId = `${topicSlug}-section`;
              if (activePanelId !== panelId) return null;

              return (
                <section
                  key={topicSlug}
                  id={panelId}
                  className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
                >
                  <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                    <span
                      className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {9 + idx}. {section.title}
                    </span>
                  </h2>

                  <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed mb-5">
                    {section.description}
                  </p>

                  <div className="p-5 border-l-4 border-[var(--sdg-color)] rounded-r-[9px] bg-[var(--sdg-light)]">
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      {section.highlight_title}
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {section.highlight}
                    </p>
                  </div>

                  {section.reports && section.reports.length > 0 && (
                    <div className="mt-6">
                      <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-3.5">
                        Supporting Documents
                      </h3>
                      <div className="space-y-3">
                        {section.reports.map((report, rIdx) => (
                          <a
                            key={rIdx}
                            href={report.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-4 border border-[#e5eaf0] rounded-[9px] hover:border-[var(--sdg-border)] transition-colors"
                          >
                            <div className="flex items-center gap-3.5 flex-1 min-w-0">
                              <div className="grid place-items-center w-11 h-11 shrink-0 rounded-lg bg-[var(--sdg-light)] text-[var(--sdg-color)]">
                                <FileText className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <strong className="block text-sm font-bold text-[#10365d] mb-0.5">
                                  {report.title}
                                </strong>
                                <small className="text-xs text-[#6b7280]">
                                  Document
                                </small>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--sdg-color)] text-white text-xs font-bold whitespace-nowrap self-start sm:self-center">
                              View Document
                              <ExternalLink className="w-3.5 h-3.5" />
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {section.subsections && section.subsections.length > 0 && (
                    <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {section.subsections.map((subSlug, subIdx) => {
                        const subTopic = allTopics[subSlug];
                        if (!subTopic) return null;

                        return (
                          <Link
                            key={subSlug}
                            href={`/sdg/${goal.slug}/${subSlug}`}
                            className="block p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                          >
                            <div className="grid place-items-center w-10 h-10 mb-3.5 rounded-[9px] bg-[var(--sdg-light)] text-[var(--sdg-color)] font-extrabold text-sm">
                              {String(subIdx + 1).padStart(2, "0")}
                            </div>
                            <h3 className="font-sans text-[17px] font-bold text-[#10365d]">
                              {subTopic.title}
                            </h3>
                            <span className="inline-block mt-3 text-[13px] font-bold text-[var(--sdg-color)]">
                              Explore Details →
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}

            {/* PHOTO GALLERY */}
            {activePanelId === "gallery-section" && (
              <section
                id="gallery-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Photo Gallery</span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed mb-5">
                  This photo gallery showcases Geeta University&apos;s campus food facilities, including cafés, mess areas and other dining spaces. These facilities provide students and members of the university community with spaces to access meals and refreshments during campus life. The photographs offer a visual overview of the university&apos;s food-service environment and its dining facilities.
                </p>

                {sdgNumber === 2 ? (
                  <div
                    id="gallery"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                  >
                    {SDG_2_GALLERY_IMAGES.map((imgUrl, idx) => (
                      <a
                        key={imgUrl}
                        href={imgUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open Geeta University campus photograph ${idx + 1}`}
                        className="group block overflow-hidden aspect-[4/3] rounded-[10px] bg-[#f1f5f9] shadow-[0_4px_14px_rgba(16,43,78,0.07)]"
                      >
                        <img
                          src={imgUrl}
                          alt={`Geeta University cafés, mess and campus facilities, photograph ${idx + 1}`}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </a>
                    ))}
                  </div>
                ) : (
                  <div
                    id="gallery"
                    className="p-5 border-l-4 border-[var(--sdg-color)] rounded-r-[9px] bg-[var(--sdg-light)]"
                  >
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      Only approved photographs from documented activities should appear in this gallery. Each image should have descriptive alternative text and a concise caption so that visitors can understand what is shown. If no verified photographs are currently available for this goal, the gallery should remain unpublished or display a neutral notice until suitable images are selected.
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* IMPACT & OUTCOMES */}
            {activePanelId === "impact-section" && (
              <section
                id="impact-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Impact &amp; Outcomes</span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed mb-5">
                  {narrative.impact}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="outcomes"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Key Outcomes
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.impact}
                    </p>
                  </article>

                  <article className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all">
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Supporting Evidence
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      Supporting evidence may include official activity reports, approved policy documents, event notices, attendance records, research outputs, photographs, agreements and assessment summaries. Each item should be relevant to the claim it supports and should identify its date or reporting period. Personal or confidential information should not be published, and evidence should be reviewed before it is made publicly accessible.
                    </p>
                  </article>
                </div>
              </section>
            )}

            {/* POLICIES AND GUIDELINES */}
            {activePanelId === "policies-section" && (
              <section
                id="policies-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Policy and Guidelines</span>
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <article
                    id="policies"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      University Policies
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.policy}
                    </p>
                  </article>

                  <article
                    id="guidelines"
                    className="p-5 border border-[#e4eaf0] rounded-[10px] bg-white hover:-translate-y-0.5 hover:border-[var(--sdg-border)] hover:shadow-[0_10px_25px_rgba(16,43,78,0.07)] transition-all"
                  >
                    <h3 className="font-sans text-[17px] font-bold text-[#10365d] mb-2">
                      Sustainability Guidelines
                    </h3>
                    <p className="text-sm text-[#5c6676] leading-relaxed">
                      {narrative.policy}
                    </p>
                  </article>
                </div>

                {sdgNumber === 17 && (
                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3.5 p-4 border border-[#e5eaf0] rounded-[9px]">
                    <div className="flex items-center gap-3.5 flex-1 min-w-0">
                      <div className="grid place-items-center w-11 h-11 shrink-0 rounded-lg bg-[var(--sdg-light)] text-[var(--sdg-color)] text-xl">
                        📘
                      </div>
                      <div className="min-w-0">
                        <strong className="block text-sm font-bold text-[#10365d] mb-0.5">
                          Academic Freedom Policy
                        </strong>
                        <small className="text-xs text-[#6b7280]">
                          Official University Policy Document
                        </small>
                      </div>
                    </div>
                    <a
                      href="/uploads/all/3118/Academic_Freedom_Policy_GU_Format_Edited.pdf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center px-3.5 py-2.5 rounded-md bg-[var(--sdg-color)] text-white text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-center"
                    >
                      View Policy ↗
                    </a>
                  </div>
                )}
              </section>
            )}

            {/* REPORTS */}
            {activePanelId === "reports-section" && (
              <section
                id="reports-section"
                className="bg-white border border-[#e5eaf0] rounded-[13px] p-5 sm:p-7 shadow-[0_5px_22px_rgba(16,43,78,0.035)] scroll-mt-24"
              >
                <h2 className="font-sans flex items-center gap-3 text-xl sm:text-2xl font-extrabold text-[#10365d] mb-5">
                  <span
                    className="w-[5px] h-8 rounded bg-[var(--sdg-color)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Reports</span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#5c6676] leading-relaxed mb-5">
                  The report catalogue provides the available official activity documentation for {goal.name}. Use the report to review the activities recorded for the stated reporting period. The narrative sections on this page explain the broader SDG themes; they should not be read as confirmation that every example or possible practice is currently implemented at the university.
                </p>

                <div id="reports" className="space-y-3">
                  {reports.length > 0 ? (
                    reports.map((report, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-4 border border-[#e5eaf0] rounded-[9px]"
                      >
                        <div className="flex items-center gap-3.5 flex-1 min-w-0">
                          <div className="grid place-items-center w-11 h-11 shrink-0 rounded-lg bg-[var(--sdg-light)] text-[var(--sdg-color)] text-xl">
                            ▤
                          </div>
                          <div className="min-w-0">
                            <strong className="block text-sm font-bold text-[#10365d] mb-0.5">
                              {report.title}
                            </strong>
                            <small className="text-xs text-[#6b7280]">
                              {report.year} · PDF
                            </small>
                          </div>
                        </div>
                        {report.url && (
                          <a
                            href={report.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center px-3.5 py-2.5 rounded-md bg-[var(--sdg-color)] text-white text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-center"
                          >
                            View / Download PDF ↗
                          </a>
                        )}
                      </div>
                    ))
                  ) : (
                    <div
                      id="documents"
                      className="p-5 border-l-4 border-[var(--sdg-color)] rounded-r-[9px] bg-[var(--sdg-light)]"
                    >
                      <p className="text-sm text-[#5c6676] leading-relaxed">
                        No activity report has been added for this goal yet. Reports can be added when the relevant Geeta University documentation is available.
                      </p>
                    </div>
                  )}
                </div>

                <a
                  href="#sdg-page-top"
                  onClick={handleBackToTop}
                  className="inline-block mt-4 text-[13px] font-bold text-[var(--sdg-color)] hover:underline"
                >
                  ↑ Back to top
                </a>
              </section>
            )}
          </main>
        </div>
      </div>

      {/* EXPLORE OTHER SDGS */}
      <section
        className="w-full py-9 pb-14 bg-[#f4f7fb] border-t border-[#e3e9f0]"
        aria-labelledby="sdg-other-goals-title"
      >
        <div className="mx-auto max-w-[1320px] px-6 md:px-10">
          <h2
            id="sdg-other-goals-title"
            className="font-sans text-2xl md:text-3xl font-extrabold text-[#10365d] mb-5"
          >
            Explore Other SDGs
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
            {SDG_GOALS.filter((g) => g.number !== sdgNumber).map((other) => (
              <Link
                key={other.slug}
                href={`/sdg/${other.slug}`}
                title={other.name}
                className="flex items-center gap-2.5 min-w-0 min-h-[58px] p-2.5 border border-[#e3e9f0] rounded-[9px] bg-white text-[#46546a] text-xs font-medium leading-snug transition-all hover:-translate-y-0.5 hover:bg-[var(--sdg-light)] hover:border-[var(--sdg-border)] hover:text-[var(--sdg-color)] hover:shadow-[0_5px_14px_rgba(16,43,78,0.06)]"
              >
                <span
                  className="grid place-items-center w-[30px] h-[30px] shrink-0 rounded-[7px] text-white text-xs font-extrabold"
                  style={{ backgroundColor: other.color }}
                >
                  {other.number}
                </span>
                <span className="line-clamp-2">{other.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
