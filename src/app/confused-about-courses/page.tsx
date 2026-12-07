import React from "react";
import type { Metadata } from "next";
import ConfusedHero from "@/components/confused-about-courses/ConfusedHero";
import ConfusedContentSections from "@/components/confused-about-courses/ConfusedContentSections";
import LegacyEcosystem from "@/components/about/LegacyEcosystem";
import { getPublishedAdmissionsPage } from "@/server/services/pages";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedAdmissionsPage("confused-about-courses");
  const title = resolveStaticParityTitle(
    "/confused-about-courses",
    seo?.title || "Are You Confused About Courses? | Geeta University Career Guidance"
  );
  return {
    title,
    description:
      seo?.description ||
      "Confused about courses? Geeta University guides you to the best programs in engineering, management, law, and more. Find your perfect career fit now!",
    openGraph: {
      title: title.absolute,
      description:
        seo?.description ||
        "Confused about courses? Geeta University guides you to the best programs in engineering, management, law, and more. Find your perfect career fit now!",
      url: seo?.canonical || "https://geetauniversity.edu.in/confused-about-courses",
      type: "website",
      images: seo?.ogImage ? [seo.ogImage] : ["/courses/confused-banner.png"],
    },
  };
}

export default async function ConfusedAboutCoursesPage() {
  const { sections } = await getPublishedAdmissionsPage("confused-about-courses");

  const heroData = sections.hero;

  return (
    <div className="min-w-0 overflow-x-hidden bg-white text-[#0A1F44]">
      {/* 1. Full-Width Career Guidance Hero Banner */}
      <ConfusedHero data={heroData} />

      {/* 2. Structured Decision Framework & Institutional Guidance */}
      <ConfusedContentSections
        statisticsReality={sections.statistics_reality}
        decisionFramework={sections.decision_framework}
        firstDecisionCourse={sections.first_decision_course}
        secondDecisionInstitution={sections.second_decision_institution}
      />

      {/* 3. Shared Legacy & Ecosystem Section */}
      <LegacyEcosystem
        id="legacy-ecosystem"
        contextText={sections.legacy_ecosystem?.contextText || "Students at Geeta University benefit from the integrated ecosystem of:"}
      />
    </div>
  );
}
