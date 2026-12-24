"use client";

import React, { useState } from "react";
import { ArrowRight, GraduationCap, Microscope, BookOpen, Award, ExternalLink } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { CourseCategory } from "@/data/programs/types";

interface ProgramCoursesProps {
  title?: string;
  subtitle?: string;
  courses?: CourseCategory[];
  standalone?: boolean;
}

interface NormalizedProgramItem {
  program: string;
  duration?: string;
  href?: string;
  specialisations?: (string | { name: string; href?: string })[];
  eligibility?: string;
  details?: React.ReactNode;
}

interface NormalizedCategory {
  level: string;
  title: string;
  items: NormalizedProgramItem[];
}

export const DEFAULT_PROGRAMS_DATA: NormalizedCategory[] = [
  {
    level: "Undergraduate",
    title: "Undergraduate",
    items: [
      {
        program: "B.Tech — Computer Science & Engineering",
        duration: "4 years",
        specialisations: [
          "Artificial Intelligence & Machine Learning",
          "Cybersecurity",
          "Data Science & Business Analytics (with HCL)",
          "Full Stack Web Development",
          "Quantum Computing",
          "NIAT Upskilling",
        ],
        eligibility:
          "Passed 10+2 with Physics and Mathematics as compulsory subjects plus one technical or science subject with a minimum of 55% marks.",
      },
      {
        program: "BCA — Bachelor of Computer Applications",
        duration: "3/4 years",
        specialisations: [
          "Computer Applications",
          "Artificial Intelligence & Machine Learning",
          "Cybersecurity",
          "Data Science & Business Analytics",
        ],
        eligibility: "Passed 10+2 with a minimum of 50% marks from any recognized board.",
      },
    ],
  },
  {
    level: "Postgraduate",
    title: "Postgraduate",
    items: [
      {
        program: "M.Tech — Computer Science & Engineering",
        duration: "2 years",
        eligibility:
          "Bachelor's degree in relevant engineering or science stream with a minimum of 50% marks; Mathematics preferred at graduation level.",
      },
      {
        program: "MCA — Master of Computer Applications",
        duration: "2 years",
        eligibility:
          "BCA / B.Sc. (CS) / equivalent, or graduate degree with Mathematics at 10+2 or graduation level, and a minimum of 50% marks.",
      },
    ],
  },
  {
    level: "Doctoral (Ph.D.)",
    title: "Doctoral (Ph.D.)",
    items: [
      {
        program: "Ph.D. — Advanced Research & Doctoral Programs",
        duration: "Minimum 3 years",
        eligibility: "Relevant master's degree with a minimum of 55% marks from an approved university.",
      },
    ],
  },
];

function getCategoryIcon(index: number, level: string) {
  const l = level.toLowerCase();
  if (l.includes("under") || l.includes("ug") || l.includes("bachelor")) {
    return <GraduationCap size={18} />;
  }
  if (l.includes("post") || l.includes("pg") || l.includes("master")) {
    return <Microscope size={18} />;
  }
  if (l.includes("doc") || l.includes("ph") || l.includes("research")) {
    return <BookOpen size={18} />;
  }
  if (index === 0) return <GraduationCap size={18} />;
  if (index === 1) return <Microscope size={18} />;
  if (index === 2) return <BookOpen size={18} />;
  return <Award size={18} />;
}

export default function ProgramCourses({
  title = "Programs Offered",
  subtitle = "Geeta University Programs | Duration | Eligibility",
  courses,
  standalone = false,
}: ProgramCoursesProps) {
  const [activeTab, setActiveTab] = useState(0);

  // Normalize and consolidate courses by level
  const categories: NormalizedCategory[] = (() => {
    if (!courses || courses.length === 0) return DEFAULT_PROGRAMS_DATA;

    const map = new Map<string, NormalizedCategory>();

    courses.forEach((cat: CourseCategory) => {
      const rawLevel = cat.level || cat.title || "Academic";
      let displayLevel = rawLevel;
      if (displayLevel.toLowerCase().includes("under")) displayLevel = "Undergraduate";
      else if (displayLevel.toLowerCase().includes("post")) displayLevel = "Postgraduate";
      else if (displayLevel.toLowerCase().includes("doctor") || displayLevel.toLowerCase().includes("ph.d"))
        displayLevel = "Doctoral (Ph.D.)";

      const rawItems = cat.programs || cat.items || [];
      const items: NormalizedProgramItem[] = (rawItems.length > 0 ? rawItems : [cat]).map((prog: any) => ({
        program: prog.name || prog.program || cat.title,
        duration: (prog.duration || cat.duration || "Full Time").replace(/\bYears\b/g, "years"),
        href: prog.href,
        specialisations: prog.specialisations || prog.specialisations || prog.specialisation || prog.specialisation,
        eligibility: prog.eligibility || cat.eligibility,
        details: prog.details,
      }));

      if (map.has(displayLevel)) {
        const existing = map.get(displayLevel)!;
        existing.items.push(...items);
      } else {
        map.set(displayLevel, {
          level: displayLevel,
          title: cat.title || displayLevel,
          items,
        });
      }
    });

    return Array.from(map.values());
  })();

  const currentCategory = categories[activeTab] || categories[0];

  const renderProgramCard = (prog: NormalizedProgramItem, i: number) => {
    const cardBody = (
      <>
        {/* Top Card Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <div>
            <h3
              style={{
                fontSize: 26,
                fontWeight: 800,
                color: "#0A1F44",
                margin: "0 0 10px",
                letterSpacing: "-0.5px",
              }}
            >
              {prog.program}
            </h3>
            {prog.duration && (
              <div
                style={{
                  display: "inline-block",
                  background: "#FEF3C7",
                  color: "#92400E",
                  padding: "6px 14px",
                  borderRadius: 20,
                  fontSize: 13,
                  fontWeight: 700,
                  border: "1px solid #FDE68A",
                }}
              >
                Duration: {prog.duration?.replace(/\bYears\b/g, "years")}
              </div>
            )}
          </div>

          {/* Action Buttons - omitted in standalone mode; in standard mode only shown if no specialisations are listed */}
          {!standalone && prog.href && (!prog.specialisations || prog.specialisations.length === 0) && (
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <a
                href={prog.href}
                style={{
                  background: "#FFFFFF",
                  color: "#0A1F44",
                  border: "1.5px solid #0A1F44",
                  padding: "10px 20px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 800,
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  transition: "all 0.25s ease",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#0A1F44";
                  e.currentTarget.style.color = "#FFFFFF";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#FFFFFF";
                  e.currentTarget.style.color = "#0A1F44";
                }}
              >
                Program Details <ArrowRight size={15} />
              </a>
            </div>
          )}
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: "#F1F5F9", width: "100%", margin: "4px 0" }} />

        {/* Body Content */}
        <div style={{ fontSize: 15, color: "#475569", lineHeight: 1.75, fontWeight: 400, display: "flex", flexDirection: "column", gap: 12 }}>
          {prog.details && (
            <div style={{ fontSize: 15, color: "#475569", lineHeight: 1.75, fontWeight: 400 }}>
              {prog.details}
            </div>
          )}

          {prog.specialisations && prog.specialisations.length > 0 && (() => {
            const hasMultiLine = prog.specialisations.some((s) => {
              const name = typeof s === "object" && s !== null ? s.name : s;
              return (name || "").length > 30;
            });

            return (
              <div>
                <strong
                  style={{
                    fontSize: 14.5,
                    color: "#0A1F44",
                    fontWeight: 700,
                    display: "block",
                    marginBottom: 10,
                  }}
                >
                  Specialisations available:
                </strong>
                <ul
                  style={{
                    margin: 0,
                    padding: 0,
                    listStyle: "none",
                    display: "grid",
                    gridTemplateColumns:
                      prog.specialisations.length > 3 ? "repeat(auto-fit, minmax(270px, 1fr))" : "1fr",
                    gap: "10px 24px",
                  }}
                >
                  {prog.specialisations.map((specItem, sIdx) => {
                    const isObj = typeof specItem === "object" && specItem !== null;
                    const name = isObj ? specItem.name : specItem;
                    const rawHref = isObj && "href" in specItem ? (specItem.href || "") : prog.href || "";
                    const hasHref = !standalone && Boolean(rawHref && rawHref !== "#");

                    return (
                      <li
                        key={sIdx}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 8,
                          fontSize: 14.5,
                          lineHeight: 1.45,
                          color: "#475569",
                          minHeight: hasMultiLine ? 44 : "auto",
                        }}
                      >
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            background: "#E8871A",
                            flexShrink: 0,
                            marginTop: 7,
                          }}
                        />
                        {hasHref ? (
                          <a
                            href={rawHref}
                            className="spec-link"
                            style={{
                              color: "#0A1F44",
                              textDecoration: "none",
                              fontWeight: 600,
                              lineHeight: 1.45,
                              display: "inline-block",
                              transition: "all 0.2s ease",
                            }}
                          >
                            <span>{name}</span>
                          </a>
                        ) : (
                          <span
                            style={{
                              color: "#0A1F44",
                              fontWeight: 600,
                              lineHeight: 1.45,
                              display: "inline-block",
                            }}
                          >
                            {name}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })()}

          {prog.eligibility && (
            <div style={{ fontSize: 14.5, lineHeight: 1.7, color: "#475569" }}>
              <strong style={{ color: "#0A1F44", fontWeight: 700 }}>Eligibility:</strong>{" "}
              <span>{prog.eligibility}</span>
            </div>
          )}
        </div>
      </>
    );

    if (standalone) {
      return (
        <article
          key={i}
          className="course-program-card"
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 16,
            padding: "28px 36px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
            boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
            transition: "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease, border-color 0.3s ease",
          }}
        >
          {cardBody}
        </article>
      );
    }

    return (
      <motion.div
        key={i}
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-20px" }}
        transition={{ duration: 0.5, delay: i * 0.1 }}
        className="course-program-card"
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 16,
          padding: "28px 36px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
          transition: "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease, border-color 0.3s ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = "translateY(-4px)";
          e.currentTarget.style.boxShadow = "0 20px 40px rgba(0,0,0,0.08)";
          e.currentTarget.style.borderColor = "#E8871A";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = "none";
          e.currentTarget.style.boxShadow = "0 4px 20px rgba(0,0,0,0.03)";
          e.currentTarget.style.borderColor = "#E2E8F0";
        }}
      >
        {cardBody}
      </motion.div>
    );
  };

  if (standalone) {
    const dynamicRadioCss = categories
      .map(
        (_, idx) => `
          #scse-program-tab-${idx}:checked ~ .scse-tab-panels > [data-tab-index="${idx}"] {
            display: block;
          }
          #scse-program-tab-${idx}:checked ~ [role="tablist"] label[for="scse-program-tab-${idx}"] {
            background: #0A1F44 !important;
            color: #FFFFFF !important;
            border-color: #0A1F44 !important;
            box-shadow: 0 8px 24px rgba(10,31,68,0.25) !important;
          }
          #scse-program-tab-${idx}:checked ~ [role="tablist"] label[for="scse-program-tab-${idx}"] .scse-tab-icon {
            opacity: 1 !important;
          }
        `
      )
      .join("\n");

    return (
      <section
        id="Programs"
        className="scroll-mt-20 relative"
        style={{
          padding: "52px 0 48px",
          background: "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)",
          position: "relative",
        }}
      >
        <div id="Courses" className="absolute -top-24 pointer-events-none" />
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", position: "relative", zIndex: 1 }}>
          {/* Section Header (opacity:1 in SSR HTML) */}
          <div
            style={{
              marginBottom: 40,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 20,
            }}
          >
            <div>
              <h2
                style={{
                  fontSize: 48,
                  fontWeight: 900,
                  color: "#0A1F44",
                  margin: 0,
                  lineHeight: 1.1,
                  letterSpacing: "-1px",
                }}
              >
                {title}
              </h2>
            </div>

            <span
              style={{
                background: "#E8871A",
                color: "#FFFFFF",
                padding: "13px 28px",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 800,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                textTransform: "uppercase",
                letterSpacing: 1,
                boxShadow: "0 4px 14px rgba(232,135,26,0.3)",
                flexShrink: 0,
                cursor: "default",
                userSelect: "none",
              }}
            >
              Apply Now <ArrowRight size={16} />
            </span>
          </div>

          {/* CSS-radio + React-synced Tabs so all categories exist in SSR HTML and switch with or without JS */}
          <div className="scse-course-tabs-root">
            {categories.map((_, idx) => (
              <input
                key={`radio-${idx}`}
                type="radio"
                name="scse-program-level"
                id={`scse-program-tab-${idx}`}
                className="scse-tab-radio"
                checked={activeTab === idx}
                onChange={() => setActiveTab(idx)}
              />
            ))}

            <div
              role="tablist"
              aria-label="Program Levels"
              style={{
                display: "flex",
                gap: 16,
                borderBottom: "1px solid #E2E8F0",
                paddingBottom: 20,
                marginBottom: 40,
                overflowX: "auto",
              }}
              className="hide-scroll"
            >
              {categories.map((cat, idx) => (
                <label
                  key={idx}
                  htmlFor={`scse-program-tab-${idx}`}
                  role="tab"
                  aria-selected={activeTab === idx}
                  aria-controls={`scse-program-panel-${idx}`}
                  className="scse-tab-label"
                  style={{
                    padding: "14px 32px",
                    borderRadius: 12,
                    border: "1px solid",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <span
                    className="scse-tab-icon"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: 0.6,
                    }}
                  >
                    {getCategoryIcon(idx, cat.level)}
                  </span>
                  <span>{cat.level}</span>
                </label>
              ))}
            </div>

            <div className="scse-tab-panels">
              {categories.map((cat, catIdx) => (
                <div
                  key={catIdx}
                  id={`scse-program-panel-${catIdx}`}
                  role="tabpanel"
                  data-tab-index={catIdx}
                  className="scse-tab-panel"
                >
                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 24 }}>
                    {cat.items.map((prog, i) => renderProgramCard(prog, i))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <style>{`
          .hide-scroll::-webkit-scrollbar {
            display: none;
          }
          .hide-scroll {
            -ms-overflow-style: none;
            scrollbar-width: none;
          }
          .scse-tab-radio {
            position: absolute;
            opacity: 0;
            pointer-events: none;
            width: 1px;
            height: 1px;
          }
          .scse-tab-panel {
            display: none;
          }
          ${dynamicRadioCss}
          .scse-tab-label {
            background: #F1F5F9;
            color: #475569;
            border-color: #E2E8F0;
          }
          .scse-tab-label:hover {
            background: #E2E8F0;
            color: #0A1F44;
          }
          .course-program-card:hover {
            transform: translateY(-4px);
            box-shadow: 0 20px 40px rgba(0,0,0,0.08) !important;
            border-color: #E8871A !important;
          }
          @media (max-width: 768px) {
            .course-program-card {
              padding: 20px 20px !important;
            }
          }
        `}</style>
      </section>
    );
  }

  return (
    <section
      id="Programs"
      className="scroll-mt-20 relative"
      style={{
        padding: "52px 0 48px",
        background: "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)",
        position: "relative",
      }}
    >
      <div id="Courses" className="absolute -top-24 pointer-events-none" />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", position: "relative", zIndex: 1 }}>
        
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6 }}
          style={{
            marginBottom: 40,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 20,
          }}
        >
          <div>
            <h2
              style={{
                fontSize: 48,
                fontWeight: 900,
                color: "#0A1F44",
                margin: 0,
                lineHeight: 1.1,
                letterSpacing: "-1px",
              }}
            >
              {title}
            </h2>
            {/* <p style={{ fontSize: 16, color: "#64748B", margin: 0, letterSpacing: 0.5 }}>
              {subtitle}
            </p> */}
          </div>

          <a
            href="https://admissions.geetauniversity.edu.in/"
            target="_blank"
            rel="noreferrer"
            style={{
              background: "#E8871A",
              color: "#FFFFFF",
              padding: "13px 28px",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 800,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              transition: "all 0.3s ease",
              textTransform: "uppercase",
              letterSpacing: 1,
              boxShadow: "0 4px 14px rgba(232,135,26,0.3)",
              flexShrink: 0,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "#0A1F44";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(10,31,68,0.25)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "#E8871A";
              e.currentTarget.style.boxShadow = "0 4px 14px rgba(232,135,26,0.3)";
            }}
          >
            Apply Now <ArrowRight size={16} />
          </a>
        </motion.div>

        {/* Tab Buttons matching SCSE */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6, delay: 0.2 }}
          style={{
            display: "flex",
            gap: 16,
            borderBottom: "1px solid #E2E8F0",
            paddingBottom: 20,
            marginBottom: 40,
            overflowX: "auto",
          }}
          className="hide-scroll"
        >
          {categories.map((cat, idx) => {
            const isActive = activeTab === idx;
            return (
              <button
                key={idx}
                onClick={() => setActiveTab(idx)}
                style={{
                  padding: "14px 32px",
                  borderRadius: 12,
                  background: isActive ? "#0A1F44" : "#F1F5F9",
                  color: isActive ? "#FFFFFF" : "#475569",
                  border: "1px solid",
                  borderColor: isActive ? "#0A1F44" : "#E2E8F0",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  boxShadow: isActive ? "0 8px 24px rgba(10,31,68,0.25)" : "none",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = "#E2E8F0";
                    e.currentTarget.style.color = "#0A1F44";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = "#F1F5F9";
                    e.currentTarget.style.color = "#475569";
                  }
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: isActive ? 1 : 0.6,
                  }}
                >
                  {getCategoryIcon(idx, cat.level)}
                </div>
                {cat.level}
              </button>
            );
          })}
        </motion.div>

        {/* Content Section with animated tab change */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            {/* Courses Card Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 24 }}>
              {currentCategory.items.map((prog, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-20px" }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  className="course-program-card"
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: 16,
                    padding: "28px 36px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
                    transition: "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease, border-color 0.3s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-4px)";
                    e.currentTarget.style.boxShadow = "0 20px 40px rgba(0,0,0,0.08)";
                    e.currentTarget.style.borderColor = "#E8871A";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "none";
                    e.currentTarget.style.boxShadow = "0 4px 20px rgba(0,0,0,0.03)";
                    e.currentTarget.style.borderColor = "#E2E8F0";
                  }}
                >
                  {/* Top Card Header */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: 16,
                    }}
                  >
                    <div>
                      <h3
                        style={{
                          fontSize: 26,
                          fontWeight: 800,
                          color: "#0A1F44",
                          margin: "0 0 10px",
                          letterSpacing: "-0.5px",
                        }}
                      >
                        {prog.program}
                      </h3>
                      {prog.duration && (
                        <div
                          style={{
                            display: "inline-block",
                            background: "#FEF3C7",
                            color: "#92400E",
                            padding: "6px 14px",
                            borderRadius: 20,
                            fontSize: 13,
                            fontWeight: 700,
                            border: "1px solid #FDE68A",
                          }}
                        >
                          Duration: {prog.duration?.replace(/\bYears\b/g, "years")}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons - only shown if no specialisations are listed */}
                    {prog.href && (!prog.specialisations || prog.specialisations.length === 0) && (
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <a
                          href={prog.href}
                          style={{
                            background: "#FFFFFF",
                            color: "#0A1F44",
                            border: "1.5px solid #0A1F44",
                            padding: "10px 20px",
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 800,
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            transition: "all 0.25s ease",
                            textTransform: "uppercase",
                            letterSpacing: 0.5,
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "#0A1F44";
                            e.currentTarget.style.color = "#FFFFFF";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "#FFFFFF";
                            e.currentTarget.style.color = "#0A1F44";
                          }}
                        >
                          Program Details <ArrowRight size={15} />
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Divider */}
                  <div style={{ height: 1, background: "#F1F5F9", width: "100%", margin: "4px 0" }} />

                  {/* Body Content */}
                  <div style={{ fontSize: 15, color: "#475569", lineHeight: 1.75, fontWeight: 400, display: "flex", flexDirection: "column", gap: 12 }}>
                    {prog.details && (
                      <div style={{ fontSize: 15, color: "#475569", lineHeight: 1.75, fontWeight: 400 }}>
                        {prog.details}
                      </div>
                    )}

                    {prog.specialisations && prog.specialisations.length > 0 && (() => {
                      const hasMultiLine = prog.specialisations.some((s) => {
                        const name = typeof s === "object" && s !== null ? s.name : s;
                        return (name || "").length > 30;
                      });

                      return (
                        <div>
                          <strong
                            style={{
                              fontSize: 14.5,
                              color: "#0A1F44",
                              fontWeight: 700,
                              display: "block",
                              marginBottom: 10,
                            }}
                          >
                            Specialisations available:
                          </strong>
                          <ul
                            style={{
                              margin: 0,
                              padding: 0,
                              listStyle: "none",
                              display: "grid",
                              gridTemplateColumns:
                                prog.specialisations.length > 3 ? "repeat(auto-fit, minmax(270px, 1fr))" : "1fr",
                              gap: "10px 24px",
                            }}
                          >
                            {prog.specialisations.map((specItem, sIdx) => {
                              const isObj = typeof specItem === "object" && specItem !== null;
                              const name = isObj ? specItem.name : specItem;
                              const rawHref = isObj && "href" in specItem ? (specItem.href || "") : prog.href || "";
                              const hasHref = Boolean(rawHref && rawHref !== "#");

                              return (
                                <li
                                  key={sIdx}
                                  style={{
                                    display: "flex",
                                    alignItems: "flex-start",
                                    gap: 8,
                                    fontSize: 14.5,
                                    lineHeight: 1.45,
                                    color: "#475569",
                                    minHeight: hasMultiLine ? 44 : "auto",
                                  }}
                                >
                                  <span
                                    style={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: "50%",
                                      background: "#E8871A",
                                      flexShrink: 0,
                                      marginTop: 7,
                                    }}
                                  />
                                  {hasHref ? (
                                    <a
                                      href={rawHref}
                                      className="spec-link"
                                      style={{
                                        color: "#0A1F44",
                                        textDecoration: "none",
                                        fontWeight: 600,
                                        lineHeight: 1.45,
                                        display: "inline-block",
                                        transition: "all 0.2s ease",
                                      }}
                                    >
                                      <span>{name}</span>
                                    </a>
                                  ) : (
                                    <span
                                      style={{
                                        color: "#0A1F44",
                                        fontWeight: 600,
                                        lineHeight: 1.45,
                                        display: "inline-block",
                                      }}
                                    >
                                      {name}
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })()}

                    {prog.eligibility && (
                      <div style={{ fontSize: 14.5, lineHeight: 1.7, color: "#475569" }}>
                        <strong style={{ color: "#0A1F44", fontWeight: 700 }}>Eligibility:</strong>{" "}
                        <span>{prog.eligibility}</span>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <style>{`
        .hide-scroll::-webkit-scrollbar {
          display: none;
        }
        .hide-scroll {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .spec-link:hover {
          color: #E8871A !important;
          text-decoration: underline !important;
        }
        .spec-link:hover .spec-arrow {
          opacity: 1 !important;
          transform: translateX(3px) !important;
        }
        @media (max-width: 768px) {
          .course-program-card {
            padding: 20px 20px !important;
          }
        }
      `}</style>
    </section>
  );
}