"use client";

import React from "react";
import Image from "next/image";

interface IndustryIntegrationSectionProps {
  data?: Array<{ id: string | number; name: string; image: string }> | null;
}

const SKILL_CENTER_PARTNERS = [
  { id: 1, name: "Skill Center Partner 1", image: "/images/skill-center/image-64.webp" },
  { id: 2, name: "Skill Center Partner 2", image: "/images/skill-center/image-65.webp" },
  { id: 3, name: "Skill Center Partner 3", image: "/images/skill-center/image-66.webp" },
  { id: 4, name: "Skill Center Partner 4", image: "/images/skill-center/image-67.webp" },
  { id: 5, name: "Skill Center Partner 5", image: "/images/skill-center/image-68.webp" },
  { id: 6, name: "Skill Center Partner 6", image: "/images/skill-center/image-69.webp" },
  { id: 7, name: "Skill Center Partner 7", image: "/images/skill-center/image-70.webp" },
  { id: 8, name: "Skill Center Partner 8", image: "/images/skill-center/image-71.webp" },
  { id: 9, name: "Skill Center Partner 9", image: "/images/skill-center/image-72.webp" },
  { id: 10, name: "Skill Center Partner 10", image: "/images/skill-center/image-73.webp" },
  { id: 11, name: "Skill Center Partner 11", image: "/images/skill-center/image-74.webp" },
  { id: 12, name: "Skill Center Partner 12", image: "/images/skill-center/image-75.webp" },
  { id: 13, name: "Skill Center Partner 13", image: "/images/skill-center/image-76.webp" },
];

export default function IndustryIntegrationSection(_props: IndustryIntegrationSectionProps) {
  const duplicatedPartners = [...SKILL_CENTER_PARTNERS, ...SKILL_CENTER_PARTNERS];

  return (
    <section className="relative overflow-hidden bg-[#FAF7F2] pt-1 pb-12 md:pb-16">
      <style>{`
        @keyframes flags-scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        {/* Heading */}
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <h2 className="font-serif text-4xl font-bold leading-tight text-[#06355F] sm:text-5xl">
            Skill Centers &amp; <span className="text-[#F28C18]">Industry Integration</span>
          </h2>
          <div className="mx-auto mt-4 h-1 w-16 rounded-full bg-[#F28C18]" />
        </div>

        {/* Continuous Scrolling Logo Strip */}
        <div className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 z-10 h-full w-16 bg-gradient-to-r from-[#FAF7F2] to-transparent sm:w-28"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 z-10 h-full w-16 bg-gradient-to-l from-[#FAF7F2] to-transparent sm:w-28"
          />

          <div
            className="flex w-max items-center hover:[animation-play-state:paused]"
            style={{ animation: "flags-scroll 30s linear infinite" }}
          >
            {duplicatedPartners.map((partner, index) => (
              <div
                key={`${partner.id}-${index}`}
                className="relative mx-3 h-16 w-24 shrink-0 md:h-20 md:w-[120px]"
              >
                <Image
                  src={partner.image}
                  alt={partner.name}
                  fill
                  sizes="(max-width: 767px) 96px, 120px"
                  loading="lazy"
                  className="object-contain pointer-events-none"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
