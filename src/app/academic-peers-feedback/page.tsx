import type { Metadata } from "next";
import AcademicPeerFeedbackClient from "@/components/feedback/AcademicPeerFeedbackClient";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export const metadata: Metadata = {
  title: resolveStaticParityTitle("/academic-peers-feedback", "Academic Peers Feedback | Quality Enhancement at GU"),
  description: "Share academic peer feedback on curriculum, research trends, and teaching-learning practices at Geeta University.",
};

export default function Page() {
  return <AcademicPeerFeedbackClient />;
}
