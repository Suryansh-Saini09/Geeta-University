"use client";

import React, { useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Check,
  Pencil,
  Trash2,
} from "lucide-react";
import type { BlogImageAlign } from "./BlogFigureImageExtension";

const WIDTH_PRESETS = ["25%", "50%", "75%", "100%"] as const;

export function BlogFigureImageNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: NodeViewProps) {
  const src = String(node.attrs.src || "");
  const alt = String(node.attrs.alt || "");
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const width = typeof node.attrs.width === "string" ? node.attrs.width : "";
  const align = (node.attrs.align as BlogImageAlign) || "center";

  const [editingMeta, setEditingMeta] = useState(false);
  const [draftAlt, setDraftAlt] = useState(alt);
  const [draftCaption, setDraftCaption] = useState(caption);

  const wrapperAlignClass =
    align === "left"
      ? "mr-auto text-left"
      : align === "right"
      ? "ml-auto text-right"
      : align === "full"
      ? "w-full mx-auto text-center"
      : "mx-auto text-center";

  const handleSaveMeta = () => {
    updateAttributes({
      alt: draftAlt.trim(),
      caption: draftCaption.trim() || null,
    });
    setEditingMeta(false);
  };

  return (
    <NodeViewWrapper
      className={`my-4 rounded-xl transition ${
        selected ? "ring-2 ring-[#E8871A] ring-offset-2" : ""
      }`}
      data-align={align}
    >
      {/* Inline Image Controls when selected */}
      {selected ? (
        <div
          contentEditable={false}
          className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs shadow-xs"
        >
          <div className="flex items-center gap-1">
            <span className="mr-1 font-semibold text-slate-500">Align:</span>
            {(
              [
                { val: "left", icon: AlignLeft, label: "Left" },
                { val: "center", icon: AlignCenter, label: "Center" },
                { val: "right", icon: AlignRight, label: "Right" },
                { val: "full", icon: AlignJustify, label: "Full width" },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.val}
                  type="button"
                  title={btn.label}
                  onClick={() => updateAttributes({ align: btn.val })}
                  className={`rounded p-1 transition ${
                    align === btn.val
                      ? "bg-[#0A1F44] text-white"
                      : "text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="mr-1 font-semibold text-slate-500">Size:</span>
            {WIDTH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => updateAttributes({ width: preset })}
                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition ${
                  width === preset
                    ? "bg-[#0A1F44] text-white"
                    : "text-slate-600 hover:bg-slate-200"
                }`}
              >
                {preset}
              </button>
            ))}
            <button
              type="button"
              onClick={() => updateAttributes({ width: null })}
              className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-200"
            >
              Auto
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setDraftAlt(alt);
                setDraftCaption(caption);
                setEditingMeta((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Pencil className="h-3 w-3" />
              <span>Alt &amp; Caption</span>
            </button>
            <button
              type="button"
              onClick={deleteNode}
              title="Remove image"
              className="rounded p-1 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {editingMeta ? (
        <div
          contentEditable={false}
          className="mb-2 grid gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-sm sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Alt Text (SEO &amp; Accessibility)
            </label>
            <input
              type="text"
              value={draftAlt}
              onChange={(e) => setDraftAlt(e.target.value)}
              placeholder="Describe the image"
              className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#0A1F44]"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Image Caption (optional)
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={draftCaption}
                onChange={(e) => setDraftCaption(e.target.value)}
                placeholder="Displayed below image"
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#0A1F44]"
              />
              <button
                type="button"
                onClick={handleSaveMeta}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-[#0A1F44] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1A3A6B]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Apply</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <figure className={`max-w-full ${wrapperAlignClass}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          style={{
            width: width || undefined,
            maxWidth: "100%",
          }}
          className="mx-auto block h-auto rounded-lg border border-slate-200"
        />
        {caption ? (
          <figcaption className="mt-1.5 text-center text-xs text-slate-500">
            {caption}
          </figcaption>
        ) : null}
      </figure>
    </NodeViewWrapper>
  );
}
