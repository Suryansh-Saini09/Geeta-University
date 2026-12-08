import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SDG_GOALS, getSdgGoalBySlug } from "@/data/sdgData";
import SdgGoalClient from "@/components/sdg/SdgGoalClient";

interface PageProps {
  params: Promise<{
    goal: string;
  }>;
}

export async function generateStaticParams() {
  return SDG_GOALS.map((g) => ({
    goal: g.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { goal: goalSlug } = await params;
  const goal = getSdgGoalBySlug(goalSlug);

  if (!goal) {
    return {};
  }

  return {
    title: `SDG ${goal.number}: ${goal.name} | Geeta University`,
    description:
      goal.description || `Geeta University initiatives related to ${goal.name}`,
    alternates: {
      canonical: `/sdg/${goal.slug}`,
    },
  };
}

export default async function SdgGoalPage({ params }: PageProps) {
  const { goal: goalSlug } = await params;
  const goal = getSdgGoalBySlug(goalSlug);

  if (!goal) {
    notFound();
  }

  return <SdgGoalClient goal={goal} />;
}
