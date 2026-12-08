import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getAllSdgTopicParams,
  getSdgGoalBySlug,
  getSdgTopicsForGoal,
} from "@/data/sdgData";
import SdgTopicClient from "@/components/sdg/SdgTopicClient";

interface PageProps {
  params: Promise<{
    goal: string;
    topic: string;
  }>;
}

export async function generateStaticParams() {
  return getAllSdgTopicParams();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { goal: goalSlug, topic: topicSlug } = await params;
  const goal = getSdgGoalBySlug(goalSlug);
  const topics = getSdgTopicsForGoal(goalSlug);
  const topic = topics[topicSlug];

  if (!goal || !topic) {
    return {};
  }

  return {
    title: `${topic.title} | SDG ${goal.number} | Geeta University`,
    description: topic.description || topic.title,
    alternates: {
      canonical: `/sdg/${goal.slug}/${topicSlug}`,
    },
  };
}

export default async function SdgTopicPage({ params }: PageProps) {
  const { goal: goalSlug, topic: topicSlug } = await params;
  const goal = getSdgGoalBySlug(goalSlug);
  const topics = getSdgTopicsForGoal(goalSlug);
  const topic = topics[topicSlug];

  if (!goal || !topic) {
    notFound();
  }

  return <SdgTopicClient goal={goal} topicSlug={topicSlug} topic={topic} />;
}
