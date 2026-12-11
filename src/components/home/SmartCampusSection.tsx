"use client";

import { motion, type Variants } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import MerittoEnquiryWidget from "@/components/integrations/MerittoEnquiryWidget";
import { useMerittoStore } from "@/components/integrations/merittoStore";

type CampusFeature = {
  id: string;
  title: string;
  detail: string;
};

const features: CampusFeature[] = [
  {
    id: "attendance",
    title: "Digital Attendance System",
    detail:
      "Experience an exciting new way to handle classrooms. Automated attendance syncs immediately with student data and provides the transparency of all.",
  },
  {
    id: "library",
    title: "Smart Library Services",
    detail:
      "Advanced digital search technology helps you find books, journals and other research materials without the exact title. Academic suggestions that are personalized for you.",
  },
  {
    id: "learning",
    title: "Advanced E-Learning Platform",
    detail:
      "Track attendance, notes and quizzes, as well as receive real time system-generated information about progress, reminders and dashboards.",
  },
  {
    id: "governance",
    title: "Integrated e-Governance",
    detail:
      "Raise tickets for hostels, IT, academics, IT and more. Smart system prioritizes issues and provides quick and trackable solutions.",
  },
  {
    id: "scholarship",
    title: "Unified Fee & Scholarship Portal",
    detail:
      "Smart-driven transparent management of the receipts, payments, scholarship eligibility and reminders. No confusion.",
  },
  {
    id: "connected",
    title: "Connected Campus Experience",
    detail:
      "Technology-enabled security and navigation, ID verification, automated helpdesks and a fully connected student experience.",
  },
];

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
    y: 24,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: "easeOut",
    },
  },
};

interface SmartCampusSectionProps {
  data?: {
    heading?: string;
    eyebrow?: string;
    description?: string;
    features?: CampusFeature[];
  } | null;
}

export default function SmartCampusSection({ data }: SmartCampusSectionProps) {
  const { activeSlot, openDrawer } = useMerittoStore();
  const heading = data?.heading || "NextGen Smart Campus";
  const eyebrowText = data?.eyebrow || "WELCOME TO THE WORLD OF GEETA UNIVERSITY";
  const descText = data?.description || "It covers 40 acres of land. Geeta University carries the powerful tradition of the Geeta Group of Institutions. Based on the tanets of Karma along with a global outlook, GU blends academic excellence with cutting-edge technology to create an advanced and future-proof learning environment. From ICT-enabled classrooms to smart classes, learning platforms, and transparent digital systems, each interaction at GU is created to be effortless, creative and centred around students. Geeta University stands as the culmination of aspiration, ambition and a commitment to an elite, technology-driven education that prepares students for the jobs of the future.";
  const featureList = data?.features && data.features.length > 0 ? data.features : features;

  return (
    <section
      aria-labelledby="smart-campus-heading"
      className="relative overflow-x-clip bg-white py-12 md:py-16"
    >
      {/* Decorative background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full opacity-30 blur-3xl"
        style={{
          backgroundColor: "var(--gu-gold)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <motion.div
          variants={sectionVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{
            once: true,
            amount: 0.1,
          }}
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-8 xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-x-12"
        >
          {/* SECTION INTRO (Top-left on desktop; first on mobile) */}
          <motion.div
            variants={itemVariants}
            className="text-center lg:col-start-1 lg:row-start-1 lg:text-left"
          >
            <h2
              id="smart-campus-heading"
              className="font-serif text-3xl font-bold leading-tight sm:text-4xl xl:text-5xl"
              style={{
                color: "var(--gu-navy)",
              }}
            >
              {heading}
            </h2>

            <div
              className="mx-auto mt-4 h-1 w-16 rounded-full lg:mx-0"
              style={{
                backgroundColor: "var(--gu-gold)",
              }}
            />

            {/* Introductory Text */}
            <div className="mt-6 lg:mt-7">
              <span
                className="text-xs font-bold uppercase tracking-[2px]"
                style={{ color: "var(--gu-gold)" }}
              >
                {eyebrowText}
              </span>

              <p
                className="mx-auto mt-3 max-w-3xl text-base leading-relaxed sm:text-[17px] sm:leading-8 lg:mx-0 lg:max-w-none"
                style={{ color: "var(--gu-text-muted)" }}
              >
                {descText}
              </p>
            </div>
          </motion.div>

          {/* ENROLYX ENQUIRY FORM (Right column on desktop; right below intro on mobile) */}
          <motion.div
            variants={itemVariants}
            className="static flex w-full justify-center lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:justify-end"
          >
            <div
              id="home-enquiry-form"
              className="w-full max-w-[430px] overflow-clip rounded-3xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-18px_rgba(16,32,58,0.22),0_2px_6px_rgba(16,32,58,0.06)] transition-all duration-300 lg:max-w-none lg:overflow-hidden"
            >
              {activeSlot !== "inline" ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#E8871A]/10 text-[#E8871A]">
                    <Sparkles className="h-6 w-6 text-[#E8871A]" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0A1F44]">
                    Application Form Active
                  </h3>
                  <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-slate-500">
                    The admissions portal is currently open in the center popup.
                  </p>
                  <button
                    type="button"
                    onClick={openDrawer}
                    className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#0A1F44] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#E8871A]"
                  >
                    <span>View Active Form</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <MerittoEnquiryWidget />
              )}
            </div>
          </motion.div>

          {/* FEATURE CARDS GRID (Bottom-left on desktop; below form on mobile) */}
          <motion.div
            variants={itemVariants}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:col-start-1 lg:row-start-2"
          >
            {featureList.map((feature, index) => (
              <motion.div
                key={feature.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                className="
                  group
                  relative
                  flex
                  flex-col
                  justify-between
                  overflow-hidden
                  rounded-2xl
                  border
                  border-slate-200/90
                  bg-slate-50/70
                  p-5
                  sm:p-6
                  shadow-xs
                  transition-all
                  duration-300
                  hover:-translate-y-1
                  hover:border-[var(--gu-gold)]/40
                  hover:bg-white
                  hover:shadow-lg
                "
              >
                <div>
                  <h3
                    className="font-serif text-lg font-bold leading-snug transition-colors duration-300 group-hover:text-[var(--gu-gold)]"
                    style={{ color: "var(--gu-navy)" }}
                  >
                    {feature.title}
                  </h3>

                  <p
                    className="mt-3 text-sm leading-relaxed"
                    style={{ color: "var(--gu-text-muted)" }}
                  >
                    {feature.detail}
                  </p>
                </div>

                <div
                  className="mt-5 h-[3px] w-0 transition-all duration-300 group-hover:w-full"
                  style={{ backgroundColor: "var(--gu-gold)" }}
                />
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}