import type { Metadata } from "next";
import EmployerFeedbackClient from "@/components/feedback/EmployerFeedbackClient";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const metadata: Metadata = {
  title: resolveStaticParityTitle("/employer-feedback-form", "Employer Feedback Form | Geeta University"),
  description: "Submit employer feedback on graduate readiness, technical skills, and curriculum alignment at Geeta University.",
};

export default function Page() {
  return <EmployerFeedbackClient />;
}
