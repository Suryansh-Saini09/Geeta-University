"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight, X } from "lucide-react";

type CardSize = "short" | "tall" | "xtall";

interface StarItem {
  id: number;
  name: string;
  image: string;
  size: CardSize;
  imageStyle?: React.CSSProperties;
}

const STAR_PERFORMERS: StarItem[] = [
  {
    id: 1,
    name: "Sunanda Sharma",
    image: "/images/star-performers/1.jpg.jpeg",
    size: "tall",
    imageStyle: { transform: "scale(1.18)", transformOrigin: "center 45%" },
  },
  { id: 2, name: "Aastha Gill", image: "/images/star-performers/2.jpg.jpeg", size: "short" },
  { id: 3, name: "Asees Kaur", image: "/images/star-performers/3.jpg.jpeg", size: "tall" },
  { id: 4, name: "Jasmine Sandlas", image: "/images/star-performers/4.jpeg", size: "short" },
  { id: 5, name: "Parmish Verma", image: "/images/star-performers/5.jpeg", size: "tall" },
  { id: 6, name: "Gurnam Bhullar", image: "/images/star-performers/6.jpeg", size: "short" },
  { id: 7, name: "Afsana Khan", image: "/images/star-performers/7.jpeg", size: "tall" },
  { id: 8, name: "Akhil", image: "/images/star-performers/8.jpeg", size: "short" },
  { id: 9, name: "Kanika Kapoor", image: "/images/star-performers/9.jpeg", size: "tall" },
  { id: 10, name: "Jassi Gill & Babbal Rai", image: "/images/star-performers/10.png", size: "tall" },
  { id: 11, name: "Manoj Joshi", image: "/images/star-performers/11.png", size: "short" },
  { id: 12, name: "Kanwar Grewal", image: "/images/star-performers/12.jpeg", size: "xtall" },
  { id: 13, name: "Shipra Goyal", image: "/images/star-performers/13.jpeg", size: "tall" },
  { id: 14, name: "Harry Lathar", image: "/images/star-performers/14.jpg.jpeg", size: "tall" },
  { id: 15, name: "Amit Saini", image: "/images/star-performers/15.jpeg", size: "short" },
];

const CARD_ROW_SPAN_CLASSES: Record<CardSize, string> = {
  short: "row-span-2",
  tall: "row-span-3",
  xtall: "row-span-4",
};

interface StarPerformancesSectionProps {
  data?: Array<{ id: string | number; name: string; image: string }> | null;
  ctaData?: {
    heading?: string;
    youtubeUrl?: string;
    ctaText?: string;
  } | null;
}

export default function StarPerformancesSection({ ctaData }: StarPerformancesSectionProps) {
  const [isVideoOpen, setIsVideoOpen] = useState(false);

  const headingText = ctaData?.heading || "Star Performances @GU";
  const rawYoutubeUrl = ctaData?.youtubeUrl || "https://www.youtube.com/watch?v=D-TW0dcqMDA";
  const youtubeUrl = rawYoutubeUrl.includes("/embed/")
    ? rawYoutubeUrl.replace("/embed/", "/watch?v=").split("?autoplay=")[0]
    : rawYoutubeUrl;
  const ctaBtnText = ctaData?.ctaText || "Click Here to Watch Video";

  useEffect(() => {
    if (!isVideoOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsVideoOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVideoOpen]);

  return (
    <section
      aria-labelledby="star-performances-heading"
      className="relative overflow-hidden bg-[#050B18] py-14 md:py-20"
    >
      {/* Cool Concert-Stage Ambient Radial Glows */}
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

        {/* Dense Mosaic Grid */}
        <div className="mt-10 grid grid-cols-2 auto-rows-[95px] grid-flow-dense gap-3.5 sm:auto-rows-[105px] sm:gap-4 md:grid-cols-3 lg:mt-12 lg:grid-cols-4 lg:auto-rows-[115px] lg:gap-5">
          {STAR_PERFORMERS.map((star) => (
            <button
              key={star.id}
              type="button"
              onClick={() => setIsVideoOpen(true)}
              aria-label={`Watch Star Performances video — ${star.name}`}
              className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-[#0A1F44]/50 text-left shadow-[0_14px_36px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 transition-[border-color,box-shadow] duration-300 hover:border-white/30 hover:shadow-[0_20px_48px_rgba(10,31,68,0.75)] ${CARD_ROW_SPAN_CLASSES[star.size]}`}
            >
              <Image
                src={star.image}
                alt={star.name}
                fill
                sizes="(max-width: 640px) 46vw, (max-width: 1024px) 31vw, 285px"
                loading="lazy"
                style={star.imageStyle}
                className="object-cover object-center"
              />

              {/* Subtle Bottom Stage Vignette */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050B18]/85 via-[#050B18]/20 to-transparent"
              />

              {/* Performer Name */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                <p className="text-left text-sm font-bold text-white sm:text-base">
                  {star.name}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* YouTube Autoplay Modal */}
      {isVideoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Star Performances @GU Video"
          onClick={() => setIsVideoOpen(false)}
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#050B18] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setIsVideoOpen(false)}
              aria-label="Close video"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
            >
              <X size={18} />
            </button>
            <div className="aspect-video w-full">
              <iframe
                src="https://www.youtube.com/embed/D-TW0dcqMDA?autoplay=1"
                title="Star Performances @GU"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
