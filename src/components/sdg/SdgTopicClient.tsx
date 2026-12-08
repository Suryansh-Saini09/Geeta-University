"use client";

import React from "react";
import Link from "next/link";
import {
  NEXHACK_GALLERY_IMAGES,
  getParentTopicSlug,
  getSdgTopicsForGoal,
  type SdgGoal,
  type SdgTopic,
} from "@/data/sdgData";

interface SdgTopicClientProps {
  goal: SdgGoal;
  topicSlug: string;
  topic: SdgTopic;
}

export default function SdgTopicClient({
  goal,
  topicSlug,
  topic,
}: SdgTopicClientProps) {
  const allTopics = getSdgTopicsForGoal(goal.slug);
  const parentTopicSlug = getParentTopicSlug(goal.slug, topicSlug);
  const parentTopic = parentTopicSlug ? allTopics[parentTopicSlug] : null;
  const isNexHack = topicSlug === "nexhack";

  const accentColor = goal.color || "#19486A";

  return (
    <div className="bg-[#f4f7fb] min-h-[70vh] pb-16">
      {/* HERO SECTION */}
      <section
        className="text-white py-12 md:py-14"
        style={{
          background: `linear-gradient(115deg, ${accentColor}, #17385c)`,
        }}
      >
        <div className="mx-auto max-w-[1200px] px-6 md:px-10">
          <nav
            aria-label="Breadcrumb"
            className="text-sm text-white/85 leading-relaxed flex flex-wrap items-center gap-x-2 gap-y-1 mb-3"
          >
            <Link href="/" className="text-white hover:underline">
              Home
            </Link>
            <span aria-hidden="true">›</span>
            <Link href="/sdg" className="text-white hover:underline">
              Sustainable Development Goals
            </Link>
            <span aria-hidden="true">›</span>
            <Link
              href={`/sdg/${goal.slug}`}
              className="text-white hover:underline"
            >
              SDG {goal.number}
            </Link>
            {parentTopicSlug && parentTopic && (
              <>
                <span aria-hidden="true">›</span>
                <Link
                  href={`/sdg/${goal.slug}#${parentTopicSlug}`}
                  className="text-white hover:underline"
                >
                  {parentTopic.title}
                </Link>
              </>
            )}
            <span aria-hidden="true">›</span>
            <span>{topic.title}</span>
          </nav>

          <h1 className="font-sans text-2xl sm:text-3xl md:text-[42px] font-extrabold text-white leading-tight mb-3">
            {topic.icon ? `${topic.icon} ` : ""}
            {topic.title}
          </h1>

          <p className="text-white/95 text-sm sm:text-base">
            Sustainable Development Goal {goal.number}: {goal.name}
          </p>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-[1050px] px-4 sm:px-6 mt-10">
        <div className="bg-white rounded-[14px] p-6 sm:p-10 shadow-[0_8px_30px_rgba(0,0,0,0.05)]">
          <h2 className="font-sans text-2xl font-bold text-[#10365d] mb-4">
            {topic.title}
          </h2>

          {topic.description && (
            <p className="text-[#536174] text-base sm:text-[17px] leading-[1.85]">
              {topic.description}
            </p>
          )}

          {/* HIGHLIGHT SECTION */}
          {topic.highlight && (
            <div
              className="bg-[#f4f7fb] p-6 mt-7 rounded-r-lg border-l-[5px]"
              style={{ borderLeftColor: accentColor }}
            >
              <h3 className="font-sans text-xl font-bold text-[#10365d] mb-3">
                {topic.highlight_title || "Key Information"}
              </h3>
              <p className="text-[#536174] text-base leading-[1.85]">
                {topic.highlight}
              </p>
            </div>
          )}

          {/* SDG CURRICULUM IMAGE */}
          {topic.image && (
            <section
              className="mt-9 p-5 sm:p-6 bg-[#f8fafc] border border-[#e5eaf1] rounded-xl text-center"
              aria-labelledby="sdg-curriculum-heading"
            >
              <h2
                id="sdg-curriculum-heading"
                className="font-sans text-xl sm:text-2xl font-bold text-[#10365d] mb-5"
              >
                {topic.image_heading || "Curriculum Linked with the SDGs"}
              </h2>
              <a
                href={topic.image}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
              >
                <img
                  src={topic.image}
                  alt={topic.image_alt || topic.title}
                  loading="lazy"
                  className="block w-full max-w-[900px] h-auto mx-auto rounded-lg object-contain"
                />
              </a>
            </section>
          )}

          {/* EDUCATIONAL OUTREACH ACTIVITIES */}
          {topic.activities && topic.activities.length > 0 && (
            <section
              className="grid gap-7 mt-9"
              aria-label="Educational outreach activities"
            >
              {topic.activities.map((activity, idx) => (
                <article
                  key={idx}
                  className="p-5 sm:p-6 bg-white border border-[#e5eaf1] rounded-xl shadow-[0_5px_18px_rgba(0,0,0,0.04)]"
                >
                  <h2 className="font-sans text-xl sm:text-[23px] font-bold text-[#10365d] mb-3.5">
                    {activity.title || "Activity"}
                  </h2>
                  {activity.description && (
                    <p className="text-[#536174] text-base leading-[1.85]">
                      {activity.description}
                    </p>
                  )}
                  {activity.images && activity.images.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-5">
                      {activity.images.map(
                        (imgUrl, imgIdx) =>
                          imgUrl && (
                            <a
                              key={imgIdx}
                              href={imgUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open photograph for ${
                                activity.title || "activity"
                              }`}
                              className="group block overflow-hidden aspect-[4/3] rounded-[10px] bg-[#f1f5f9]"
                            >
                              <img
                                src={imgUrl}
                                alt={
                                  activity.title ||
                                  "Educational outreach activity"
                                }
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            </a>
                          )
                      )}
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}

          {/* REPORTS & DOCUMENTS */}
          {topic.reports && topic.reports.length > 0 && (
            <section
              className="mt-9 p-6 sm:p-7 bg-[#f8fafc] border border-[#e5eaf1] rounded-xl"
              aria-labelledby="sdg-reports-heading"
            >
              <h2
                id="sdg-reports-heading"
                className="font-sans text-2xl font-bold text-[#10365d] mb-4"
              >
                Reports &amp; Documents
              </h2>

              <div className="grid gap-3.5">
                {topic.reports.map((report, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 bg-white border border-[#e5eaf1] rounded-[10px]"
                  >
                    <div className="flex items-start gap-3 text-[#26364a] text-[15px] font-semibold leading-relaxed">
                      <span className="shrink-0 text-xl" aria-hidden="true">
                        📄
                      </span>
                      <span>{report.title}</span>
                    </div>

                    <a
                      href={report.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`View ${report.title} (opens in a new tab)`}
                      className="shrink-0 inline-block px-4 py-2.5 bg-[#10365d] hover:bg-[#19486A] text-white rounded-[7px] text-[13px] font-bold transition-all hover:-translate-y-0.5 self-start sm:self-center"
                    >
                      View Report ↗
                    </a>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* CHILD TOPIC CARDS */}
          {topic.subsections && topic.subsections.length > 0 && (
            <div className="mt-9">
              <h2 className="font-sans text-2xl font-bold text-[#10365d] mb-5">
                Explore Related Events
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {topic.subsections.map((childSlug) => {
                  const child = allTopics[childSlug];
                  if (!child) return null;

                  return (
                    <Link
                      key={childSlug}
                      href={`/sdg/${goal.slug}/${childSlug}`}
                      style={
                        { "--accent-color": accentColor } as React.CSSProperties
                      }
                      className="flex flex-col p-6 bg-white border border-[#e5eaf1] rounded-xl shadow-[0_5px_18px_rgba(0,0,0,0.04)] hover:-translate-y-1 hover:border-[var(--accent-color)] hover:shadow-[0_12px_28px_rgba(0,0,0,0.09)] transition-all"
                    >
                      <div className="text-4xl mb-3.5">
                        {child.icon || "📚"}
                      </div>
                      <h3 className="font-sans text-xl font-bold text-[#10365d] mb-2.5">
                        {child.title}
                      </h3>
                      <p className="text-[#64748b] text-[15px] leading-relaxed mb-4">
                        {child.description}
                      </p>
                      <span
                        className="text-sm font-bold mt-auto"
                        style={{ color: accentColor }}
                      >
                        Explore Details →
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* NEXHACK 1.0 DETAILS */}
          {isNexHack && (
            <div className="mt-8">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-7">
                <div className="bg-[#f4f7fb] p-5 rounded-[10px] text-center">
                  <strong className="block text-[#10365d] text-2xl font-extrabold">
                    160+
                  </strong>
                  <span className="block text-[#68778a] text-[13px] mt-1">
                    Participating Teams
                  </span>
                </div>
                <div className="bg-[#f4f7fb] p-5 rounded-[10px] text-center">
                  <strong className="block text-[#10365d] text-2xl font-extrabold">
                    23+
                  </strong>
                  <span className="block text-[#68778a] text-[13px] mt-1">
                    States Represented
                  </span>
                </div>
                <div className="bg-[#f4f7fb] p-5 rounded-[10px] text-center">
                  <strong className="block text-[#10365d] text-2xl font-extrabold">
                    24 Hours
                  </strong>
                  <span className="block text-[#68778a] text-[13px] mt-1">
                    Hackathon Duration
                  </span>
                </div>
              </div>

              <div className="inline-block bg-[#eaf1f8] text-[#10365d] px-4 py-2 rounded-full text-sm font-bold mb-4">
                🎮 Theme: Hack the Next Dimension
              </div>

              <p className="text-[#536174] text-base sm:text-[17px] leading-[1.85] mb-4">
                Inspired by <strong>Minecraft</strong> and themed{" "}
                <strong>“Hack the Next Dimension”</strong>, NexHack 1.0 was a
                national-level 24-hour hackathon organised by Geeta Technical
                Hub and the School of Computer Science and Engineering, powered
                by CodeForge Society.
              </p>

              <p className="text-[#536174] text-base sm:text-[17px] leading-[1.85]">
                The 2025 edition brought together{" "}
                <strong>160+ teams from 23+ states</strong>, creating a platform
                for coding, prototyping, and creative problem-solving.
                Participants explored technology-focused tracks and presented
                innovative solutions, with teams representing institutes
                including IIT Delhi, NSUT, ABES, Galgotias University, and
                Chandigarh University.
              </p>

              <div className="mt-10">
                <h2 className="font-sans text-2xl font-bold text-[#10365d] mb-5">
                  Glimpses of NexHack 1.0
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {NEXHACK_GALLERY_IMAGES.map((photo) => (
                    <a
                      key={photo.url}
                      href={photo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block overflow-hidden rounded-xl bg-[#eef2f7]"
                    >
                      <img
                        src={photo.url}
                        alt={photo.alt}
                        loading="lazy"
                        className="w-full h-[240px] object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </a>
                  ))}
                </div>

                <p className="text-[#68778a] text-[13px] mt-3">
                  Moments from the 2025 edition of NexHack 1.0. Click any
                  photograph to view it in full size.
                </p>
              </div>
            </div>
          )}

          {/* BACK BUTTON */}
          <Link
            href={
              parentTopicSlug
                ? `/sdg/${goal.slug}#${parentTopicSlug}`
                : `/sdg/${goal.slug}`
            }
            className="inline-block mt-8 px-5 py-3 bg-[#10365d] hover:opacity-90 text-white rounded-[7px] font-bold text-sm transition-all hover:-translate-y-0.5"
          >
            ← Back to {parentTopic ? parentTopic.title : `SDG ${goal.number}`}
          </Link>
        </div>
      </div>
    </div>
  );
}
