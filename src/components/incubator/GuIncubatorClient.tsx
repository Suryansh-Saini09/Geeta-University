"use client";

import React from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Award,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Eye,
  FileText,
  FlaskConical,
  HeartPulse,
  Landmark,
  Laptop,
  Leaf,
  Lightbulb,
  Link2,
  ListChecks,
  Mail,
  Network,
  Presentation,
  Quote,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wrench,
  Zap,
  Briefcase,
} from "lucide-react";

const JOURNEY_STEPS = [
  {
    step: "01",
    title: "Discover",
    subtitle: "Explore and validate ideas",
  },
  {
    step: "02",
    title: "Develop",
    subtitle: "Learn, build and collaborate",
  },
  {
    step: "03",
    title: "Grow",
    subtitle: "Find guidance and connections",
  },
];

const STAT_ITEMS = [
  {
    icon: Lightbulb,
    title: "Ideas & Innovation",
    subtitle: "From concept to creation",
  },
  {
    icon: Users,
    title: "Expert Mentorship",
    subtitle: "Guidance that moves you forward",
  },
  {
    icon: Building2,
    title: "University Ecosystem",
    subtitle: "Spaces, labs and resources",
  },
  {
    icon: Network,
    title: "Industry Connect",
    subtitle: "Build meaningful relationships",
  },
];

const PROGRAMS = [
  {
    badge: "01 · IDEA TO CONCEPT",
    title: "Pre-Incubation",
    description:
      "Explore problems, validate ideas, understand users and develop an early-stage concept into a clearer opportunity.",
  },
  {
    badge: "02 · CONCEPT TO STARTUP",
    title: "Incubation",
    description:
      "Work towards building and testing your venture with mentoring, access to resources and startup ecosystem connections.",
  },
  {
    badge: "03 · SKILLS TO IMPACT",
    title: "Entrepreneurship Development",
    description:
      "Build entrepreneurial thinking, leadership capabilities and practical skills to turn initiative into action.",
  },
];

const STARTUP_DOMAINS = [
  {
    icon: Cpu,
    title: "Emerging Technology",
    description:
      "Artificial intelligence, robotics, deep tech and digital innovation.",
  },
  {
    icon: HeartPulse,
    title: "Health & Life Sciences",
    description:
      "Healthcare, biotech, medical technology and wellness innovation.",
  },
  {
    icon: Award,
    title: "Education & Skills",
    description:
      "EdTech, future learning and solutions for education access.",
  },
  {
    icon: Leaf,
    title: "Agriculture & Sustainability",
    description:
      "Agritech, food systems, clean technology and climate solutions.",
  },
];

const INFRASTRUCTURE_ITEMS = [
  {
    icon: Laptop,
    title: "Co-working Space",
    description: "Collaborative work areas for founders, teams and innovators.",
  },
  {
    icon: FlaskConical,
    title: "University Labs",
    description:
      "Potential access to academic and technical facilities for exploration.",
  },
  {
    icon: Presentation,
    title: "Meeting Rooms",
    description:
      "Spaces for mentoring sessions, team discussions and collaboration.",
  },
  {
    icon: Wrench,
    title: "Prototyping Support",
    description:
      "Explore ways to test concepts and develop early prototypes.",
  },
];

const SUPPORT_ITEMS = [
  {
    icon: Landmark,
    title: "Government Schemes & Grants",
    description:
      "Explore relevant public programs, schemes and grant opportunities for eligible ventures.",
  },
  {
    icon: TrendingUp,
    title: "Investor Connect",
    description:
      "Learn about investor readiness, pitching and potential connections.",
  },
  {
    icon: ShieldCheck,
    title: "IPR & Legal Support",
    description:
      "Understand intellectual property, compliance and foundational legal considerations.",
  },
  {
    icon: FileText,
    title: "Policies & Guidance",
    description:
      "Access incubation policy, NISP-related resources and application guidelines.",
  },
];

const EVENT_ITEMS = [
  {
    icon: Presentation,
    title: "Workshops",
    description: "Practical learning and founder skill-building.",
  },
  {
    icon: Trophy,
    title: "Hackathons",
    description: "Collaborative problem-solving and innovation.",
  },
  {
    icon: Zap,
    title: "Bootcamps",
    description: "Focused learning and venture development.",
  },
  {
    icon: Link2,
    title: "MoUs & Partnerships",
    description: "Institutional and industry collaboration.",
  },
];

const APPLY_CHECKLIST = [
  {
    icon: CheckCircle2,
    title: "Eligibility",
    description: "Review who can apply and the venture stages supported.",
  },
  {
    icon: ListChecks,
    title: "Application Process",
    description: "Understand the steps and information required.",
  },
  {
    icon: ClipboardCheck,
    title: "Selection Criteria",
    description: "Review the evaluation criteria before applying.",
  },
];

export default function GuIncubatorClient() {
  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="bg-[#f4f6fa] text-[#1a1a2e] min-h-screen">
      {/* ── HERO SECTION ── */}
      <section
        id="gu-home"
        className="relative overflow-hidden text-white py-14 md:py-20"
        style={{
          background:
            "linear-gradient(118deg, #011e38 0%, #012E55 57%, #0a4170 100%)",
        }}
      >
        {/* Subtle dot grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)",
            backgroundSize: "34px 34px",
          }}
        />
        {/* Decorative concentric orbit */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-44 -top-44 h-[560px] w-[560px] rounded-full border border-white/10 opacity-45"
          style={{
            boxShadow:
              "0 0 0 55px rgba(255,255,255,0.035), 0 0 0 110px rgba(255,255,255,0.025)",
          }}
        />

        <div className="relative z-10 mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
            {/* Left Copy */}
            <div className="lg:col-span-7 max-w-[620px]">
              <h1 className="font-sans text-3xl sm:text-4xl lg:text-[3.15rem] font-black uppercase leading-[1.12] text-white mb-4">
                Where ideas begin.
                <br />
                Where startups grow.
              </h1>

              <p className="text-base sm:text-lg font-semibold text-white/85 mb-3">
                Empowering innovators, entrepreneurs and changemakers.
              </p>

              <p className="text-sm sm:text-base text-white/75 leading-relaxed max-w-[570px]">
                We help transform promising ideas into sustainable businesses
                through mentorship, entrepreneurial programs, university
                resources and meaningful industry connections.
              </p>

              <div className="flex flex-wrap gap-2.5 my-6">
                <span className="inline-flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-2 rounded-md text-xs font-medium text-white/90">
                  <Lightbulb className="w-3.5 h-3.5 text-[#FF5F19]" />
                  Ideation
                </span>
                <span className="inline-flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-2 rounded-md text-xs font-medium text-white/90">
                  <Rocket className="w-3.5 h-3.5 text-[#FF5F19]" />
                  Incubation
                </span>
                <span className="inline-flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-2 rounded-md text-xs font-medium text-white/90">
                  <TrendingUp className="w-3.5 h-3.5 text-[#FF5F19]" />
                  Growth
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => scrollToSection("gu-apply")}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#FF5F19] hover:bg-[#e04e0d] text-white text-xs font-extrabold uppercase tracking-wider px-5 py-3.5 shadow-[0_7px_18px_rgba(255,95,25,0.25)] hover:-translate-y-0.5 transition-all cursor-pointer w-full sm:w-auto"
                >
                  <span>Apply for Incubation</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection("gu-startups")}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-white/40 hover:bg-white/10 hover:border-white text-white text-xs font-extrabold uppercase tracking-wider px-5 py-3.5 transition-all cursor-pointer w-full sm:w-auto"
                >
                  <span>Explore the ecosystem</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Journey Card */}
            <div className="lg:col-span-5 flex lg:justify-end">
              <div
                className="w-full max-w-[400px] rounded-xl bg-white text-[#012E55] p-6 sm:p-7 shadow-[0_24px_65px_rgba(0,0,0,0.22)] border border-white/60"
                aria-label="Incubation journey"
              >
                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#e85a1b]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>FROM CONCEPT TO COMPANY</span>
                </div>

                <div className="font-sans text-2xl sm:text-[30px] font-extrabold leading-[1.15] text-[#012E55] mt-3 mb-5">
                  Your idea.
                  <br />
                  <span className="text-[#FF5F19]">Our ecosystem.</span>
                </div>

                <div className="divide-y divide-[#e9eef3]">
                  {JOURNEY_STEPS.map((item) => (
                    <div
                      key={item.step}
                      className="flex items-center gap-3.5 py-3.5 first:border-t first:border-[#e9eef3]"
                    >
                      <span className="w-9 h-9 rounded-lg bg-[#eef4f8] text-[#012E55] font-extrabold text-xs grid place-items-center shrink-0">
                        {item.step}
                      </span>
                      <div className="flex-1 min-w-0">
                        <strong className="block text-[13px] font-bold text-[#012E55]">
                          {item.title}
                        </strong>
                        <small className="block text-[11px] text-[#748295] mt-0.5">
                          {item.subtitle}
                        </small>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#FF5F19] shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── STAT BAR ── */}
      <div className="relative z-10 mx-auto max-w-[1200px] px-6 md:px-10 -mt-5 sm:-mt-6">
        <div className="bg-white border border-[#e6ecf2] rounded-xl shadow-[0_10px_28px_rgba(1,30,56,0.06)] px-4 py-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {STAT_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="text-center px-2 py-1">
                  <Icon className="w-5 h-5 text-[#FF5F19] mx-auto mb-2" />
                  <strong className="block text-[11px] font-extrabold uppercase tracking-wider text-[#012E55]">
                    {item.title}
                  </strong>
                  <small className="block text-xs text-[#748295] mt-0.5">
                    {item.subtitle}
                  </small>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── ABOUT THE GU INCUBATOR ── */}
      <section id="gu-about" className="py-14 md:py-20 scroll-mt-24">
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="mb-6">
                <span className="block text-xs font-extrabold uppercase tracking-[1px] text-[#5a6577] mb-1">
                  About the
                </span>
                <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black uppercase text-[#012E55] leading-tight">
                  GU{" "}
                  <span className="font-serif normal-case text-[#FF5F19] font-bold">
                    Incubator
                  </span>
                </h2>
                <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 rounded-full" />
              </div>

              <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed mb-4">
                GU Incubator is envisioned as a platform for nurturing
                innovation and entrepreneurship within the Geeta University
                ecosystem. It aims to bring aspiring founders, students,
                researchers, mentors and industry professionals together to help
                ideas progress into viable ventures.
              </p>
              <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed">
                From early-stage exploration to startup development, the
                incubator&apos;s proposed support ecosystem connects innovators
                with guidance, resources, collaborative spaces and opportunities
                to learn from industry.
              </p>
            </div>

            <div className="lg:col-span-6 space-y-5">
              <div className="border-l-[3px] border-[#FF5F19] rounded bg-[#f5f8fb] border border-[#e6ebf1] p-6 text-[#012E55] font-bold text-sm sm:text-base leading-relaxed">
                <Quote className="w-6 h-6 text-[#FF5F19] mb-2" />
                Empowering innovators, entrepreneurs and changemakers to
                transform ideas into sustainable businesses.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all">
                  <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                    <Eye className="w-5 h-5" />
                  </div>
                  <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                    Our Vision
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                    Encourage a culture of innovation and entrepreneurship that
                    creates meaningful, sustainable impact.
                  </p>
                </div>

                <div className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all">
                  <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                    Our Mission
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                    Enable aspiring entrepreneurs through structured support,
                    mentorship and ecosystem access.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── TAGLINE STRIP ── */}
      <div className="bg-[#eef3f7] text-[#012E55] border-y border-[#e4ebf1] py-4 px-4 text-center font-black uppercase tracking-wider text-xs sm:text-sm">
        From a promising idea to a venture with purpose
      </div>

      {/* ── OUR PROGRAMS ── */}
      <section id="gu-programs" className="bg-white py-14 md:py-20 scroll-mt-24">
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="text-center max-w-[700px] mx-auto mb-10">
            <span className="block text-xs font-extrabold uppercase tracking-[1px] text-[#5a6577] mb-1">
              Find your starting point
            </span>
            <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black uppercase text-[#012E55] leading-tight">
              Our{" "}
              <span className="font-serif normal-case text-[#FF5F19] font-bold">
                Programs
              </span>
            </h2>
            <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 mx-auto rounded-full" />
            <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed mt-3">
              Explore the pathways designed to support innovators at different
              stages of their entrepreneurial journey.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PROGRAMS.map((program) => (
              <article
                key={program.title}
                className="flex flex-col bg-white border border-[#e6ebf1] rounded-[9px] p-6 sm:p-7 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all"
              >
                <span className="text-[11px] font-black tracking-wider text-[#FF5F19]">
                  {program.badge}
                </span>
                <h3 className="font-sans text-lg font-extrabold text-[#012E55] mt-3.5 mb-2.5">
                  {program.title}
                </h3>
                <p className="text-sm text-[#5a6577] leading-relaxed flex-1 mb-5">
                  {program.description}
                </p>
                <button
                  type="button"
                  onClick={() => scrollToSection("gu-apply")}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#012E55] hover:text-[#FF5F19] transition-colors cursor-pointer self-start"
                >
                  <span>Explore pathway</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── INNOVATION & STARTUPS ── */}
      <section
        id="gu-startups"
        className="relative overflow-hidden text-white py-14 md:py-20 scroll-mt-24"
        style={{
          background: "linear-gradient(135deg, #011e38, #012E55)",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)",
            backgroundSize: "34px 34px",
          }}
        />

        <div className="relative z-10 mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <span className="block text-xs font-extrabold uppercase tracking-[1px] text-white/60 mb-1">
                Innovation &amp; startups
              </span>
              <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight">
                <span className="font-serif text-[#FF5F19] font-bold">
                  Ideas with possibility.
                </span>
              </h2>
              <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 rounded-full" />
              <p className="text-sm sm:text-base text-white/80 leading-relaxed mt-3 mb-7">
                We welcome interdisciplinary ideas, student innovations and
                emerging ventures with the ambition to solve real-world
                challenges.
              </p>

              <button
                type="button"
                onClick={() => scrollToSection("gu-apply")}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#FF5F19] hover:bg-[#e04e0d] text-white text-xs font-extrabold uppercase tracking-wider px-5 py-3.5 shadow-[0_7px_18px_rgba(255,95,25,0.25)] hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <span>Submit your idea</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {STARTUP_DOMAINS.map((domain) => {
                  const Icon = domain.icon;
                  return (
                    <div
                      key={domain.title}
                      className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.05)] hover:-translate-y-1 transition-all"
                    >
                      <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                        {domain.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                        {domain.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── MENTORSHIP & INDUSTRY CONNECT ── */}
      <section id="gu-mentorship" className="py-14 md:py-20 scroll-mt-24">
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="max-w-[700px] mb-10">
            <span className="block text-xs font-extrabold uppercase tracking-[1px] text-[#5a6577] mb-1">
              People who help ideas move
            </span>
            <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black uppercase text-[#012E55] leading-tight">
              Mentorship &amp;{" "}
              <span className="font-serif normal-case text-[#FF5F19] font-bold">
                Industry Connect
              </span>
            </h2>
            <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 rounded-full" />
            <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed mt-3">
              Build the confidence to navigate challenges with guidance from
              people who understand innovation, business and industry.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all">
              <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                <UserCheck className="w-5 h-5" />
              </div>
              <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                Mentor Network
              </h3>
              <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                Learn from experienced founders, professionals, academicians and
                subject-matter experts.
              </p>
            </div>

            <div className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all">
              <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                <Briefcase className="w-5 h-5" />
              </div>
              <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                Industry Experts
              </h3>
              <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                Connect with industry perspectives to understand markets,
                customers and practical challenges.
              </p>
            </div>

            <div className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all flex flex-col">
              <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                <UserPlus className="w-5 h-5" />
              </div>
              <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                Become a Mentor
              </h3>
              <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed flex-1">
                Contribute your experience and help emerging innovators take
                their next step.
              </p>
              <a
                href="mailto:incubator@geetauniversity.edu.in?subject=Become%20a%20GU%20Incubator%20Mentor"
                className="inline-flex items-center gap-1.5 mt-4 text-xs font-bold text-[#FF5F19] hover:underline self-start"
              >
                <span>Express interest</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── INFRASTRUCTURE & FACILITIES ── */}
      <section
        id="gu-infrastructure"
        className="bg-white py-14 md:py-20 scroll-mt-24"
      >
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <span className="block text-xs font-extrabold uppercase tracking-[1px] text-[#5a6577] mb-1">
                The space to make things happen
              </span>
              <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black uppercase text-[#012E55] leading-tight">
                Infrastructure &amp;{" "}
                <span className="font-serif normal-case text-[#FF5F19] font-bold">
                  Facilities
                </span>
              </h2>
              <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 rounded-full" />
              <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed mt-3">
                Explore the university environment and facilities that can
                support collaboration, experimentation and venture development.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {INFRASTRUCTURE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all"
                    >
                      <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mb-4">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── FUNDING & SUPPORT ── */}
      <section
        id="gu-support"
        className="relative overflow-hidden text-white py-14 md:py-20 scroll-mt-24"
        style={{
          background: "linear-gradient(135deg, #011e38, #012E55)",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)",
            backgroundSize: "34px 34px",
          }}
        />

        <div className="relative z-10 mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="lg:col-span-5">
              <span className="block text-xs font-extrabold uppercase tracking-[1px] text-white/60 mb-1">
                Navigate the next step
              </span>
              <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight">
                <span className="font-serif text-[#FF5F19] font-bold">
                  Funding &amp; Support
                </span>
              </h2>
              <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 rounded-full" />
              <p className="text-sm sm:text-base text-white/80 leading-relaxed mt-3">
                Understand the support landscape and discover relevant pathways
                for developing and sustaining your venture.
              </p>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/15">
              {SUPPORT_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-4 py-5 first:pt-0 last:pb-0"
                  >
                    <Icon className="w-5 h-5 text-[#ff8b5b] shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-sm sm:text-base font-bold text-white mb-1">
                        {item.title}
                      </strong>
                      <span className="block text-xs sm:text-sm text-white/75 leading-relaxed">
                        {item.description}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── EVENTS & COLLABORATIONS ── */}
      <section id="gu-events" className="py-14 md:py-20 scroll-mt-24">
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="text-center max-w-[700px] mx-auto mb-10">
            <span className="block text-xs font-extrabold uppercase tracking-[1px] text-[#5a6577] mb-1">
              Connect, collaborate, create
            </span>
            <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black uppercase text-[#012E55] leading-tight">
              Events &amp;{" "}
              <span className="font-serif normal-case text-[#FF5F19] font-bold">
                Collaborations
              </span>
            </h2>
            <span className="block w-11 h-[3px] bg-[#FF5F19] mt-3 mx-auto rounded-full" />
            <p className="text-sm sm:text-base text-[#5a6577] leading-relaxed mt-3">
              A platform for learning, networking and building relationships
              across the innovation ecosystem.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {EVENT_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-white border border-[#e6ebf1] rounded-[9px] p-6 text-center shadow-[0_3px_14px_rgba(1,30,56,0.03)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(1,30,56,0.08)] transition-all"
                >
                  <div className="w-11 h-11 rounded-md bg-[#edf3f8] text-[#012E55] grid place-items-center mx-auto mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-sans text-base font-extrabold text-[#012E55] mb-2">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5a6577] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── APPLY PANEL ── */}
      <section id="gu-apply" className="bg-white py-14 md:py-20 scroll-mt-24">
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div
            className="relative overflow-hidden rounded-xl p-7 sm:p-10 md:p-12 text-white"
            style={{
              background:
                "linear-gradient(115deg, #011e38, #012E55 72%, #0a4170)",
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute right-5 -bottom-16 text-[160px] font-black text-white/[0.045] leading-none"
            >
              GU
            </div>

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-8">
                <h2 className="font-sans text-2xl sm:text-3xl md:text-4xl font-black leading-tight mb-4">
                  <span className="font-serif text-[#ff7a42] font-bold">
                    Have an idea? Let&apos;s build it.
                  </span>
                </h2>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-[600px] mb-6">
                  Take the first step towards developing your idea. Explore the
                  application process, understand the eligibility requirements
                  and connect with GU Incubator.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="mailto:incubator@geetauniversity.edu.in?subject=Application%20for%20GU%20Incubation"
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-[#FF5F19] hover:bg-[#e04e0d] text-white text-xs font-extrabold uppercase tracking-wider px-5 py-3.5 shadow-[0_7px_18px_rgba(255,95,25,0.25)] hover:-translate-y-0.5 transition-all w-full sm:w-auto"
                  >
                    <span>Apply for Incubation</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                  <a
                    href="mailto:incubator@geetauniversity.edu.in?subject=Submit%20Your%20Idea"
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-white/40 hover:bg-white/10 hover:border-white text-white text-xs font-extrabold uppercase tracking-wider px-5 py-3.5 transition-all w-full sm:w-auto"
                  >
                    <span>Submit Your Idea</span>
                    <Lightbulb className="w-4 h-4" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-4 divide-y divide-white/15">
                {APPLY_CHECKLIST.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3.5 py-4 first:pt-0 last:pb-0"
                    >
                      <Icon className="w-5 h-5 text-[#ff8b5b] shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-sm font-bold text-white mb-0.5">
                          {item.title}
                        </strong>
                        <span className="block text-xs text-white/75 leading-relaxed">
                          {item.description}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CONNECT WITH GU INCUBATOR ── */}
      <section
        id="gu-contact"
        className="bg-[#f4f6fa] py-10 md:py-16 scroll-mt-24"
      >
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <div className="bg-white border border-[#e5ebf1] border-l-4 border-l-[#FF5F19] rounded-[10px] p-6 sm:p-8 shadow-[0_8px_28px_rgba(1,30,56,0.045)] flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div>
              <h2 className="font-sans text-xl sm:text-2xl font-extrabold text-[#012E55] mb-1.5">
                Connect with GU Incubator
              </h2>
              <p className="text-xs sm:text-sm text-[#64748b]">
                Interested in incubation, mentorship or collaboration? Reach out
                to explore the next steps.
              </p>
            </div>

            <a
              href="mailto:incubator@geetauniversity.edu.in"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#FF5F19] hover:bg-[#e04e0d] text-white text-xs font-extrabold px-5 py-3.5 transition-colors shrink-0"
            >
              <Mail className="w-4 h-4" />
              <span>Contact the incubator</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
