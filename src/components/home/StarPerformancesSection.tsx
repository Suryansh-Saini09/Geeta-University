"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

interface StarItem {
  id: string | number;
  name: string;
  image: string;
}

interface StarPerformancesSectionProps {
  data?: Array<StarItem> | null;
  ctaData?: {
    heading?: string;
    youtubeUrl?: string;
    ctaText?: string;
  } | null;
}

export default function StarPerformancesSection({ data, ctaData }: StarPerformancesSectionProps) {
  const starList = data && data.length > 0 ? data : [];
  const headingText = ctaData?.heading || "Star Performances @GU";
  const youtubeUrl = ctaData?.youtubeUrl || "https://www.youtube.com/embed/D-TW0dcqMDA";
  const ctaBtnText = ctaData?.ctaText || "Click Here to Watch Video";

  const [showAll, setShowAll] = useState(false);

  if (starList.length === 0) {
    return null;
  }

  const hasMore = starList.length > 8;
  const visibleStars = hasMore && !showAll ? starList.slice(0, 8) : starList;

  return (
    <section
      aria-labelledby="star-performances-heading"
      className="relative overflow-hidden bg-[#050B18] py-14 md:py-20"
    >
      {/* Cool Concert-Stage Ambient Radial Glows (No Saffron) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-36 top-8 h-96 w-96 rounded-full bg-[#1E3A6E]/25 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-sky-500/10 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/3 h-96 w-[32rem] rounded-full bg-[#0A1F44]/75 blur-[140px]"
      />

      {/* Oversized Ghost Editorial Background Typography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-4 select-none overflow-hidden text-center lg:top-2"
      >
        <span className="whitespace-nowrap font-serif text-[clamp(3.25rem,11vw,9.5rem)] font-bold uppercase leading-none tracking-[0.08em] text-white/[0.03]">
          STAR NIGHTS
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10">
        {/* Split Editorial Header */}
        <div className="flex flex-col items-center justify-between gap-6 text-center lg:flex-row lg:items-end lg:text-left">
          <div>

            <h2
              id="star-performances-heading"
              className="mt-4 font-serif text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl"
            >
              {headingText}
            </h2>

            <div className="mx-auto mt-4 h-1 w-20 rounded-full bg-gradient-to-r from-white/80 via-sky-300/60 to-transparent lg:mx-0" />
          </div>

          {/* Sleek Dark Glassmorphic YouTube CTA */}
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex shrink-0 items-center gap-3 rounded-full border border-white/15 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/15"
          >
            {/* YouTube Icon */}
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M23.498 6.186a2.99 2.99 0 0 0-2.106-2.117C19.505 3.5 12 3.5 12 3.5s-7.505 0-9.392.569A2.99 2.99 0 0 0 .502 6.186C0 8.08 0 12 0 12s0 3.92.502 5.814a2.99 2.99 0 0 0 2.106 2.117C4.495 20.5 12 20.5 12 20.5s7.505 0 9.392-.569a2.99 2.99 0 0 0 2.106-2.117C24 15.92 24 12 24 12s0-3.92-.502-5.814Z"
                fill="#E63946"
              />
              <path d="M9.545 15.568 15.818 12 9.545 8.432v7.136Z" fill="white" />
            </svg>

            <span>{ctaBtnText}</span>

            <ArrowRight
              size={16}
              className="text-slate-200 transition-transform duration-300 group-hover:translate-x-1"
            />
          </a>
        </div>

        {/* Modern 9:16 Portrait Gallery Grid (Zero empty space, zero zoom, zero hover popups) */}
        <div className="mt-10 grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:mt-12 lg:grid-cols-4 lg:gap-5">
          {visibleStars.map((star, index) => {
            const isPreLabeledPoster = star.image.includes("/home/stars/");
            const showOverlayName = Boolean(star.name?.trim()) && !isPreLabeledPoster;

            return (
              <motion.div
                key={`${star.id}-${index}`}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.45,
                  delay: Math.min(index, 7) * 0.045,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative aspect-[7/11] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0A1F44]/50 shadow-[0_14px_36px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 transition-[border-color,box-shadow] duration-300 hover:border-white/25 hover:shadow-[0_20px_48px_rgba(10,31,68,0.65)]"
              >
                <Image
                  src={star.image}
                  alt={star.name || "Star performance at Geeta University"}
                  fill
                  sizes="(max-width: 640px) 46vw, (max-width: 1024px) 31vw, 285px"
                  loading="lazy"
                  unoptimized={Boolean(star.image?.startsWith("http"))}
                  className="object-cover object-center"
                />

                {/* Subtle Bottom Stage Vignette */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${
                    showOverlayName
                      ? "from-[#050B18]/85 via-[#050B18]/20 to-transparent"
                      : "from-[#050B18]/35 via-transparent to-transparent"
                  }`}
                />

                {/* Performer Name (only when not already baked into the poster image) */}
                {showOverlayName && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <p className="font-serif text-base font-bold text-white sm:text-lg">
                      {star.name}
                    </p>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* View All / Show Less Toggle for Lists > 8 */}
        {hasMore && (
          <div className="mt-10 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/10 px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white backdrop-blur-md transition-all duration-300 hover:border-white/35 hover:bg-white/15"
            >
              <span>
                {showAll ? "Show Less" : `View All Performers (${starList.length})`}
              </span>
              <ArrowRight
                size={14}
                className={`text-slate-200 transition-transform duration-300 ${
                  showAll ? "-rotate-90" : "rotate-90"
                }`}
              />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
