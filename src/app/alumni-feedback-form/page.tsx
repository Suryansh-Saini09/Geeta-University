import type { Metadata } from "next";
import AlumniFeedbackClient from "@/components/feedback/AlumniFeedbackClient";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const metadata: Metadata = {
  title: resolveStaticParityTitle("/alumni-feedback-form", "Alumni Feedback | Share Your Experience with Geeta University"),
  description: "Submit alumni feedback on curriculum, career readiness, and academic experience at Geeta University.",
};

export default function Page() {
  return <AlumniFeedbackClient />;
}
