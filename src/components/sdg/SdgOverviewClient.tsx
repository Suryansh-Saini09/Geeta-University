"use client";

import React from "react";
import Link from "next/link";
import { LayoutGrid, CheckCircle2, CalendarCheck2 } from "lucide-react";
import { SDG_GOALS } from "@/data/sdgData";
import SdgImageWithFallback from "./SdgImageWithFallback";

export default function SdgOverviewClient() {
  const scrollToMatrix = () => {
    const el = document.getElementById("goals-matrix");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="bg-[#f4f6fa] text-[#1a1a2e] min-h-screen">
      <style jsx>{`
        @keyframes sdgSlowRotate {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes sdgSlowCounterRotate {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(-360deg);
          }
        }
        .sdg-wheel-outer {
          animation: sdgSlowRotate 45s linear infinite;
          background: conic-gradient(
            #e5243b 0deg 21.2deg,
            #dda63a 21.2deg 42.4deg,
            #4c9f38 42.4deg 63.6deg,
            #c5192d 63.6deg 84.8deg,
            #ff3a21 84.8deg 106deg,
            #26bde2 106deg 127.2deg,
            #fcc30b 127.2deg 148.4deg,
            #a21942 148.4deg 169.6deg,
            #fd6925 169.6deg 190.8deg,
            #dd1367 190.8deg 212deg,
            #fd9d24 212deg 233.2deg,
            #bf8b2e 233.2deg 254.4deg,
            #3f7e44 254.4deg 275.6deg,
            #0a97d9 275.6deg 296.8deg,
            #56c02b 296.8deg 318deg,
            #00689d 318deg 339.2deg,
            #19486a 339.2deg 360deg
          );
          box-shadow: 0 0 55px rgba(255, 95, 25, 0.18), 0 18px 50px rgba(0, 0, 0, 0.18);
        }
        .sdg-wheel-inner {
          animation: sdgSlowCounterRotate 45s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .sdg-wheel-outer,
          .sdg-wheel-inner {
            animation: none;
          }
        }
      `}</style>

      {/* HERO SECTION */}
      <section
        className="relative overflow-hidden text-white py-12 md:py-16 lg:py-20"
        style={{
          background:
            "radial-gradient(circle at 85% 20%, rgba(255, 95, 25, 0.12) 0%, transparent 40%), linear-gradient(135deg, #011e38 0%, #012E55 60%, #0a4170 100%)",
        }}
      >
        {/* Decorative ring */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-44 -top-56 h-[520px] w-[520px] rounded-full border border-white/10"
          style={{
            boxShadow:
              "0 0 0 42px rgba(255,255,255,0.025), 0 0 0 84px rgba(255,255,255,0.02)",
          }}
        />

        {/* 17-SDG Spectrum Bottom Bar */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-1.5"
          style={{
            background:
              "linear-gradient(90deg, #e5243b 0%, #dda63a 6.25%, #4c9f38 12.5%, #c5192d 18.75%, #ff3a21 25%, #26bde2 31.25%, #fcc30b 37.5%, #a21942 43.75%, #fd6925 50%, #dd1367 56.25%, #fd9d24 62.5%, #bf8b2e 68.75%, #3f7e44 75%, #0a97d9 81.25%, #56c02b 87.5%, #00689d 93.75%, #19486a 100%)",
          }}
        />

        <div className="relative z-10 mx-auto max-w-[1280px] px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
            <div className="lg:col-span-7 max-w-[760px]">
              <h1 className="font-sans text-3xl sm:text-4xl lg:text-[3.25rem] font-extrabold leading-[1.12] text-white mb-5">
                Advancing Sustainability Through Knowledge &amp; Action
              </h1>

              <p className="text-white/85 text-base sm:text-lg leading-relaxed max-w-[590px] mb-8">
                Explore Geeta University’s Sustainable Development Goals initiatives and activity records. Discover the programmes, outreach, and institutional efforts documented across our schools and departments.
              </p>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={scrollToMatrix}
                  className="inline-flex items-center justify-center gap-2.5 rounded-[10px] bg-[#FF5F19] hover:bg-[#e04e0d] text-white font-bold text-xs sm:text-sm uppercase tracking-wider px-6 py-3.5 min-h-[50px] shadow-[0_4px_15px_rgba(255,95,25,0.35)] hover:shadow-[0_6px_20px_rgba(255,95,25,0.45)] hover:-translate-y-0.5 transition-all cursor-pointer w-full sm:w-auto"
                >
                  <LayoutGrid className="w-4 h-4 shrink-0" />
                  <span>Explore All 17 Goals</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="relative flex flex-col items-center justify-center w-full max-w-[380px] py-8 sm:py-10">
                {/* Top-left floating pill */}
                <div className="sm:absolute sm:top-2 sm:left-0 mb-4 sm:mb-0 z-10 inline-flex items-center gap-2 rounded-xl bg-white/95 text-[#012E55] px-3.5 py-2.5 text-xs font-bold border border-white/75 shadow-[0_12px_30px_rgba(0,0,0,0.16)] backdrop-blur-md">
                  <CheckCircle2 className="w-4 h-4 text-[#FF5F19] shrink-0" />
                  <span>Activity Documentation</span>
                </div>

                {/* Circular SDG Wheel */}
                <div className="sdg-wheel-outer w-[225px] h-[225px] sm:w-[270px] sm:h-[270px] lg:w-[295px] lg:h-[295px] rounded-full p-3 sm:p-3.5 flex items-center justify-center shrink-0">
                  <div className="sdg-wheel-inner w-full h-full rounded-full bg-[#011e38] border-4 border-white flex flex-col items-center justify-center text-center p-4">
                    <strong className="font-sans text-4xl sm:text-[2.6rem] font-black text-white leading-none">
                      17
                    </strong>
                    <span className="text-[11px] font-extrabold text-[#ff7a42] uppercase tracking-[1.5px] mt-1.5">
                      UN Goals
                    </span>
                  </div>
                </div>

                {/* Bottom-right floating pill */}
                <div className="sm:absolute sm:bottom-2 sm:right-0 mt-4 sm:mt-0 z-10 inline-flex items-center gap-2 rounded-xl bg-white/95 text-[#012E55] px-3.5 py-2.5 text-xs font-bold border border-white/75 shadow-[0_12px_30px_rgba(0,0,0,0.16)] backdrop-blur-md">
                  <CalendarCheck2 className="w-4 h-4 text-[#FF5F19] shrink-0" />
                  <span>Reporting Period · 2024–2026</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION: ABOUT & VISION */}
      <section className="py-12 md:py-16" id="about">
        <div className="mx-auto max-w-[1280px] px-6 md:px-10 space-y-8">
          <div className="bg-white text-[#012E55] border border-[#e2e8f0] rounded-2xl p-6 sm:p-10 md:px-14 shadow-[0_15px_40px_rgba(1,46,85,0.08)]">
            <h2 className="font-sans text-2xl sm:text-3xl font-bold text-center text-[#012E55] mb-5">
              About Geeta University
            </h2>
            <p className="text-sm sm:text-base text-[#354052] leading-relaxed mb-4">
              Geeta University is a private university at NH-71, Naultha, Panipat, Haryana, on a 40-acre campus. It was established in 2022 as part of the Geeta Group of Institutions, which began in 1985. It has 11 schools and institutes and more than 70 Diploma, undergraduate, postgraduate and Ph.D. programmes, with students and staff from 31 countries and 22 states.
            </p>
            <p className="text-sm sm:text-base text-[#354052] leading-relaxed">
              The records for our SDG activity workbooks are maintained by the Dean of Student Welfare (DSW) in collaboration with respective schools: SOHHM (Hospitality), SOAS (Agriculture), SHAS (Nutrition &amp; Dietetics), and the Internal Complaints Committee (ICC).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#e2e8f0] rounded-[14px] p-7 sm:p-8 shadow-[0_10px_30px_rgba(1,46,85,0.06)] hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(1,46,85,0.12)] hover:border-[#FF5F19] transition-all">
              <h3 className="font-sans text-lg font-extrabold text-[#012E55] mb-3">
                Our Vision
              </h3>
              <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed">
                &ldquo;To reach the pinnacle of academic excellence and nurture students into well-rounded technocrats, professionals, scientists, leaders and entrepreneurs dedicated to nation-building.&rdquo;
              </p>
            </div>

            <div className="bg-white border border-[#e2e8f0] rounded-[14px] p-7 sm:p-8 shadow-[0_10px_30px_rgba(1,46,85,0.06)] hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(1,46,85,0.12)] hover:border-[#FF5F19] transition-all">
              <h3 className="font-sans text-lg font-extrabold text-[#FF5F19] mb-3">
                Our Mission
              </h3>
              <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed">
                &ldquo;To inspire academic excellence through a student-centred, outcome-based process; to develop knowledge, skills, behaviour and attitude; to promote interdisciplinary research; to build strong industry-academia connections; and to nurture entrepreneurship.&rdquo;
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION: 17 UN GOALS INTERACTIVE MATRIX */}
      <section className="bg-white py-12 md:py-16 border-t border-[#e2e8f0]" id="goals-matrix">
        <div className="mx-auto max-w-[1280px] px-6 md:px-10">
          <div className="text-center max-w-[680px] mx-auto mb-10 md:mb-12">
            <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#012E55] leading-tight mb-3">
              17 Sustainable Development Goals
            </h2>
            <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed">
              Explore the 17 Sustainable Development Goals and discover Geeta University&apos;s sustainability initiatives, activities, and available documentation.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {SDG_GOALS.map((goal) => (
              <Link
                key={goal.slug}
                href={`/sdg/${goal.slug}`}
                aria-label={`Explore SDG ${goal.number}: ${goal.name}`}
                style={{ "--goal-color": goal.color } as React.CSSProperties}
                className="group bg-white border border-[#e2e8f0] rounded-xl p-4 sm:p-5 text-center flex flex-col justify-between items-center transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_12px_30px_rgba(1,46,85,0.12)] hover:border-[var(--goal-color)]"
              >
                <div className="w-full max-w-[125px] h-[125px] mx-auto mb-3 flex items-center justify-center">
                  <SdgImageWithFallback
                    imagePath={goal.image}
                    goalNumber={goal.number}
                    goalColor={goal.color}
                    alt={`SDG ${goal.number}: ${goal.name}`}
                    className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <h3 className="font-sans text-xs sm:text-[13.5px] font-bold text-[#012E55] leading-snug">
                  Goal {goal.number}: {goal.name}
                </h3>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
