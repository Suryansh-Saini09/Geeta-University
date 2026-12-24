"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion, type Variants } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { recruiters as defaultRecruiters } from "@/data/recruiters";

export interface RecruiterItem {
  id: string | number;
  name: string;
  logo: string;
  status?: string;
  sortOrder?: number;
}

interface TopRecruitersSectionProps {
  data?: RecruiterItem[] | null;
  title?: string;
}

const LEGACY_GREY_LOGO_UPGRADES: Record<string, string> = {
  "/recruiters/amazon.png": "/recruiters/amazon_clean.png",
  "/recruiters/capgemini.png": "/recruiters/capgemini_clean.png",
  "/recruiters/ibm.png": "/recruiters/ibm_clean.png",
  "/recruiters/tcs.png": "/recruiters/tcs_clean.png",
  "/recruiters/infosys.png": "/recruiters/infosys_clean.png",
  "/recruiters/tech_mahindra.png": "/recruiters/tech_mahindra_clean.png",
  "/recruiters/philips.png": "/recruiters/philips_clean.png",
  "/recruiters/hcl.png": "/recruiters/hcl_clean.png",
  "/recruiters/hp.png": "/recruiters/hp_clean.png",
  "/recruiters/central_park.png": "/images/recruiters/central-park.png",
};

const MOBILE_VISIBLE_COUNT = 12;
const DESKTOP_VISIBLE_COUNT = 28;

function normalizeRawLogoPath(logoUrl?: string | null): string {
  if (!logoUrl) return "";
  const trimmed = logoUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function getDesktopGridClass(count: number): string {
  if (count <= 15) return "lg:grid-cols-5";
  if (count <= 24) return "lg:grid-cols-6";
  return "lg:grid-cols-7";
}

const sectionVariants: Variants = {
  hidden: {
    opacity: 0,
  },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.6,
      staggerChildren: 0.1,
    },
  },
};

const itemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 20,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      ease: "easeOut",
    },
  },
};

function RecruiterLogoCard({
  recruiter,
  visibilityClass,
}: {
  recruiter: RecruiterItem;
  visibilityClass: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const rawNormalized = normalizeRawLogoPath(recruiter.logo);
  const preferredLogo = LEGACY_GREY_LOGO_UPGRADES[rawNormalized] ?? rawNormalized;
  const activeSrc =
    preferredLogo && failedSrc !== preferredLogo
      ? preferredLogo
      : rawNormalized && failedSrc !== rawNormalized
        ? rawNormalized
        : "";
  const isExternal = activeSrc.startsWith("http://") || activeSrc.startsWith("https://");

  return (
    <div
      title={recruiter.name}
      className={`group relative h-[74px] sm:h-[84px] lg:h-[88px] items-center justify-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 sm:px-5 sm:py-3 shadow-[0_2px_10px_-4px_rgba(10,31,68,0.08)] transition-all duration-300 hover:-translate-y-1 hover:border-[#E8871A]/50 hover:shadow-[0_14px_28px_-10px_rgba(10,31,68,0.16)] ${visibilityClass}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-full bg-gradient-to-r from-[#E8871A] to-[#0A1F44] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />

      {activeSrc ? (
        <div className="relative h-full w-full">
          <Image
            src={activeSrc}
            alt={`${recruiter.name} logo`}
            fill
            sizes="(max-width: 640px) 110px, (max-width: 1024px) 140px, 160px"
            className="object-contain pointer-events-none transition-transform duration-300 group-hover:scale-105 brightness-[1.03] contrast-[1.03] mix-blend-multiply"
            unoptimized={isExternal}
            onError={() => setFailedSrc(activeSrc)}
          />
        </div>
      ) : (
        <span className="font-serif text-xs sm:text-sm font-bold text-[#0A1F44] line-clamp-2 text-center px-1">
          {recruiter.name}
        </span>
      )}
    </div>
  );
}

export default function TopRecruitersSection({
  data,
  title = "Our Top Recruiters",
}: TopRecruitersSectionProps = {}) {
  const [showAll, setShowAll] = useState(false);
  const items = data !== undefined ? (data || []) : defaultRecruiters;

  if (!items || items.length === 0) return null;

  const visibleCountForGrid = showAll
    ? items.length
    : Math.min(items.length, DESKTOP_VISIBLE_COUNT);
  const desktopGridClass = getDesktopGridClass(visibleCountForGrid);
  const hasMobileOverflow = items.length > MOBILE_VISIBLE_COUNT;
  const hasDesktopOverflow = items.length > DESKTOP_VISIBLE_COUNT;

  return (
    <section
      aria-labelledby="top-recruiters-heading"
      className="relative overflow-hidden bg-white py-14 md:py-20"
    >
      {/* Subtle decorative ambient accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-10 h-64 w-64 rounded-full bg-[#E8871A]/5 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-10 h-64 w-64 rounded-full bg-[#0A1F44]/5 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <motion.div
          variants={sectionVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{
            once: true,
            amount: 0.05,
          }}
        >
          {/* Section heading */}
          <motion.div
            variants={itemVariants}
            className="mx-auto max-w-3xl text-center"
          >
            <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#E8871A]/25 bg-[#FFF7ED] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#C2610C]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E8871A]" />
              Campus Placement Partners
            </span>

            <h2
              id="top-recruiters-heading"
              className="font-serif text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl"
              style={{
                color: "var(--gu-navy)",
              }}
            >
              {title}
            </h2>

            <div
              className="mx-auto mt-4 h-1 w-16 rounded-full"
              style={{
                backgroundColor: "var(--gu-gold)",
              }}
            />

            <p
              className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed sm:text-base"
              style={{
                color: "var(--gu-text-muted)",
              }}
            >
              Leading global and national organizations hiring Geeta University graduates across technology, management, healthcare, and engineering.
            </p>
          </motion.div>

          {/* Multi-row Recruiter Showcase Grid (3–4 clean visible lines) */}
          <motion.div
            variants={itemVariants}
            className="mt-10 md:mt-12 rounded-3xl border border-slate-200/80 bg-gradient-to-b from-[#F8FAFC] to-[#F1F5F9]/60 p-4 sm:p-6 lg:p-8 shadow-[0_18px_50px_-24px_rgba(10,31,68,0.16)]"
          >
            <div
              className={`grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3.5 md:grid-cols-5 lg:gap-4 ${desktopGridClass}`}
            >
              {items.map((recruiter, idx) => {
                let visibilityClass = "flex";
                if (!showAll) {
                  if (idx >= DESKTOP_VISIBLE_COUNT) {
                    visibilityClass = "hidden";
                  } else if (idx >= MOBILE_VISIBLE_COUNT) {
                    visibilityClass = "hidden md:flex";
                  }
                }

                return (
                  <RecruiterLogoCard
                    key={recruiter.id || `${recruiter.name}-${idx}`}
                    recruiter={recruiter}
                    visibilityClass={visibilityClass}
                  />
                );
              })}
            </div>

            {(hasMobileOverflow || hasDesktopOverflow) && (
              <div
                className={`mt-6 flex justify-center ${
                  hasDesktopOverflow ? "" : "md:hidden"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0A1F44] shadow-xs transition-all duration-200 hover:border-[#E8871A] hover:text-[#E8871A]"
                >
                  <span>
                    {showAll
                      ? "Show Less"
                      : `View All Recruiters (${items.length})`}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      showAll ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
