import type { Metadata } from "next";
import NgoCivilSocietyFeedbackClient from "@/components/feedback/NgoCivilSocietyFeedbackClient";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const metadata: Metadata = {
  title: resolveStaticParityTitle("/ngos-civil-society-feedback", "NGOs & Civil Society Feedback | Geeta University"),
  description: "Share NGO and civil society feedback on community engagement and curriculum impact at Geeta University.",
};

export default function Page() {
  return <NgoCivilSocietyFeedbackClient />;
}
