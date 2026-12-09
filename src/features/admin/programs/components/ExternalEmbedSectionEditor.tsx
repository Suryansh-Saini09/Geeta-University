"use client";

import { useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { updateProgramSectionAction } from "@/features/admin/programs/actions";
import { CmsSubmitButton } from "@/components/admin/CmsSubmitButton";
import { CmsImageField } from "@/components/admin/CmsImageField";
import type { CourseExternalEmbed } from "@/data/programs/courses/types";

interface ExternalEmbedSectionEditorProps {
  programId: string;
  programName: string;
  externalEmbedData?: CourseExternalEmbed;
  saved?: boolean;
  error?: string;
}

export function ExternalEmbedSectionEditor({
  programId,
  programName,
  externalEmbedData,
  saved,
  error,
}: ExternalEmbedSectionEditorProps) {
  const [enabled, setEnabled] = useState(Boolean(externalEmbedData?.enabled ?? true));
  const [embedUrl, setEmbedUrl] = useState(externalEmbedData?.embedUrl || "");
  const [title, setTitle] = useState(externalEmbedData?.title || `${programName} Collaboration Page`);
  const [minHeight, setMinHeight] = useState(String(externalEmbedData?.minHeight ?? 1600));

  const eco = externalEmbedData?.legacyEcosystem || {};
  const [ecoHeading, setEcoHeading] = useState(eco.heading || "Legacy & Ecosystem");
  const [ecoDescription, setEcoDescription] = useState(eco.description || "");
  const [ecoContextText, setEcoContextText] = useState(eco.contextText || "");
  const [ecoFooterText, setEcoFooterText] = useState(eco.footerText || "");
  const [ecoImage, setEcoImage] = useState(eco.image || "/uploads/cms/pages/shared/campus.webp");

  const payload: CourseExternalEmbed = {
    enabled,
    embedUrl,
    title,
    minHeight: Math.max(600, Number(minHeight) || 1600),
    legacyEcosystem: {
      heading: ecoHeading,
      description: ecoDescription,
      contextText: ecoContextText,
      footerText: ecoFooterText,
      image: ecoImage,
      items:
        eco.items && eco.items.length > 0
          ? eco.items
          : [
              {
                name: "Geeta University",
                detail: "AI-enabled multidisciplinary campus",
                color: "#E85C2D",
              },
              {
                name: "Geeta Finishing School (GFS)",
                detail: "Communication & Corporate Readiness",
                color: "#07589f",
              },
              {
                name: "Geeta Technical Hub (GTH)",
                detail: "Advanced Technology, Certifications, and Industry Skills",
                color: "#013d55",
              },
            ],
    },
  };

  return (
    <div className="space-y-6">
      {saved ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          External collaboration embed and ecosystem settings saved successfully.
        </div>
      ) : null}

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
          {error}
        </div>
      ) : null}

      <form action={updateProgramSectionAction} className="space-y-6">
        <input type="hidden" name="id" value={programId} />
        <input type="hidden" name="section" value="externalEmbed" />
        <input type="hidden" name="payload" value={JSON.stringify(payload)} />

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-bold text-[#0A1F44]">
                Collaboration Embed &amp; Legacy Ecosystem
              </h3>
              <p className="text-sm text-slate-500">
                Manage the embedded partner collaboration frame and accompanying Geeta Group Legacy &amp; Ecosystem block.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0A1F44]">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="accent-[#E8871A]"
              />
              Enable Embedded Layout
            </label>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Embedded Iframe URL
              </label>
              <input
                type="url"
                value={embedUrl}
                onChange={(e) => setEmbedUrl(e.target.value)}
                placeholder="https://www.niatindia.com/external-universities/geeta-university"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Iframe Accessible Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="NIAT Collaboration Page"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Initial Min Height (px)
              </label>
              <input
                type="number"
                min={600}
                max={18000}
                value={minHeight}
                onChange={(e) => setMinHeight(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h4 className="font-serif text-lg font-bold text-[#0A1F44]">
              Legacy &amp; Ecosystem Block
            </h4>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Section Heading
                </label>
                <input
                  type="text"
                  value={ecoHeading}
                  onChange={(e) => setEcoHeading(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Context Line
                </label>
                <input
                  type="text"
                  value={ecoContextText}
                  onChange={(e) => setEcoContextText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Description Paragraph
                </label>
                <textarea
                  rows={2}
                  value={ecoDescription}
                  onChange={(e) => setEcoDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Footer Summary Line
                </label>
                <input
                  type="text"
                  value={ecoFooterText}
                  onChange={(e) => setEcoFooterText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0A1F44] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <CmsImageField
                  label="Ecosystem Campus Image"
                  value={ecoImage}
                  onChange={setEcoImage}
                  contentArea="programs"
                  section="niat-upskilling"
                  profile="content"
                  placeholder="Select or upload campus image..."
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <CmsSubmitButton label="Save Collaboration Embed" />
          </div>
        </div>
      </form>
    </div>
  );
}
