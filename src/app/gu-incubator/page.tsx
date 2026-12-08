import type { Metadata } from "next";
import GuIncubatorClient from "@/components/incubator/GuIncubatorClient";

export const metadata: Metadata = {
  title: "GU Incubator | Entrepreneurship & Innovation | Geeta University",
  description:
    "Explore GU Incubator at Geeta University — empowering innovators, entrepreneurs, and changemakers through pre-incubation, incubation, mentorship, infrastructure, and ecosystem support.",
  keywords: [
    "GU Incubator",
    "Geeta University Incubator",
    "Startup Incubation",
    "Entrepreneurship",
    "Innovation",
  ],
  alternates: {
    canonical: "/gu-incubator",
  },
};

export default function GuIncubatorPage() {
  return <GuIncubatorClient />;
}
