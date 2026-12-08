import type { Metadata } from "next";
import SdgOverviewClient from "@/components/sdg/SdgOverviewClient";

export const metadata: Metadata = {
  title: "Sustainable Development Goals (SDGs) | Geeta University",
  description:
    "Explore Geeta University’s commitment to the United Nations Sustainable Development Goals through sustainability initiatives, institutional activities, community outreach, and documented impact.",
  keywords: [
    "Geeta University SDGs",
    "Sustainable Development Goals",
    "sustainability initiatives",
    "SDG activities",
    "Geeta University sustainability",
  ],
  alternates: {
    canonical: "/sdg",
  },
};

export default function SdgPage() {
  return <SdgOverviewClient />;
}
