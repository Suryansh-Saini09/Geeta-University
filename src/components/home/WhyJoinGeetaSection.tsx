"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface WhyJoinItem {
  id: number;
  title: string;
  description: string;
}

interface WhyJoinGeetaSectionProps {
  data?: {
    heading?: string;
    items?: WhyJoinItem[];
    image?: string;
  } | null;
}

interface SlicePalette {
  fill: string;
  depth: string;
}

const SLICE_PALETTE: SlicePalette[] = [
  { fill: "#A9C02F", depth: "#7D8F1E" },
  { fill: "#0EA47A", depth: "#097758" },
  { fill: "#1677C2", depth: "#0F568E" },
  { fill: "#184FA1", depth: "#0F3673" },
  { fill: "#8B67B0", depth: "#654786" },
  { fill: "#CE4657", depth: "#9B2F3D" },
  { fill: "#EB6223", depth: "#B54512" },
  { fill: "#DE961E", depth: "#A86E0E" },
  { fill: "#0E7490", depth: "#095266" },
  { fill: "#4F46E5", depth: "#3730A3" },
];

const CHART_SIZE = 480;
const CENTER = CHART_SIZE / 2;
const OUTER_RADIUS = 222;
const INNER_RADIUS = 82;
const INNER_ACCENT_RADIUS = 100;
const LABEL_RADIUS = 162;

const COMPOUND_PREFIXES = [
  "COUNTER",
  "INTER",
  "MULTI",
  "TRANS",
  "SUPER",
  "ULTRA",
  "MICRO",
  "MACRO",
  "EXTRA",
  "UNDER",
  "OVER",
];

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Builds an SVG donut-wedge path between innerRadius and outerRadius.
 */
function createWedgePath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startDeg: number,
  endDeg: number
): string {
  const sweep = Math.min(359.9, Math.max(0.1, endDeg - startDeg));
  const clampedEnd = startDeg + sweep;
  const largeArc = sweep > 180 ? 1 : 0;

  const outerStart = polarToCartesian(cx, cy, outerRadius, startDeg);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, clampedEnd);
  const innerEnd = polarToCartesian(cx, cy, innerRadius, clampedEnd);
  const innerStart = polarToCartesian(cx, cy, innerRadius, startDeg);

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

/**
 * Splits a single oversized word cleanly at a prefix or balanced midpoint with a hyphen,
 * never leaving tiny 1-3 character fragments.
 */
function splitOversizedWord(word: string, maxWordChars: number): string[] {
  if (word.length <= maxWordChars) return [word];

  for (const prefix of COMPOUND_PREFIXES) {
    if (
      word.startsWith(prefix) &&
      word.length - prefix.length >= 4 &&
      prefix.length + 1 <= maxWordChars &&
      word.length - prefix.length <= maxWordChars
    ) {
      return [`${prefix}-`, word.slice(prefix.length)];
    }
  }

  const mid = Math.ceil(word.length / 2);
  const splitAt = Math.min(Math.max(4, mid), word.length - 4);
  if (splitAt >= 4 && word.length - splitAt >= 4) {
    return [`${word.slice(0, splitAt)}-`, word.slice(splitAt)];
  }
  return [word];
}

/**
 * Wraps a slice title into whole uppercase lines without awkwardly chopping words.
 */
function wrapChartLabel(
  title: string,
  packLineChars = 12,
  maxWordChars = 14,
  maxLines = 4
): string[] {
  const rawTokens = title
    .toUpperCase()
    .replace(/-/g, "- ")
    .split(/\s+/)
    .filter(Boolean);

  const tokens = rawTokens.flatMap((token) => splitOversizedWord(token, maxWordChars));

  const lines: string[] = [];
  let current = "";

  for (const word of tokens) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= packLineChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;

  const trimmed = lines.slice(0, maxLines);
  const last = trimmed[maxLines - 1];
  trimmed[maxLines - 1] =
    last.length >= maxWordChars ? `${last.slice(0, maxWordChars - 1)}…` : `${last}…`;
  return trimmed;
}

/**
 * Picks a per-slice font size so the longest line always fits inside the wedge chord.
 */
function getSliceFontSize(lines: string[], sliceCount: number, wedgeDeg: number): number {
  const longestChars = Math.max(1, ...lines.map((l) => l.length));
  const halfAngleRad = ((wedgeDeg / 2) * Math.PI) / 180;
  const chordWidth = 2 * LABEL_RADIUS * Math.sin(halfAngleRad);
  const safeWidth = Math.max(chordWidth * 0.84, 80);

  // Account for uppercase bold glyph widths + 0.03em tracking inside narrower inner chord
  const fitByWidth = safeWidth / (longestChars * 0.7);
  const baseCap = sliceCount >= 10 ? 9.8 : 11;
  const lineCap = lines.length >= 4 ? 9.6 : baseCap;

  return Number(Math.max(8, Math.min(baseCap, lineCap, fitByWidth)).toFixed(2));
}

export default function WhyJoinGeetaSection({ data }: WhyJoinGeetaSectionProps) {
  const [activeItem, setActiveItem] = useState<number | null>(null);
  const [hoveredItem, setHoveredItem] = useState<number | null>(null);

  const headingText = data?.heading || "Why Join Geeta University?";
  const itemList = data?.items && data.items.length > 0 ? data.items : [];

  const handleToggle = (id: number) => {
    setActiveItem((current) => (current === id ? null : id));
  };

  const slices = (() => {
    const count = itemList.length;
    if (count === 0) return [];

    const gapDeg = count > 1 ? 2.4 : 0;
    const sectorDeg = 360 / count;
    const wedgeDeg = sectorDeg - gapDeg;
    const packChars = count >= 10 ? 10 : 12;
    const maxWordChars = count >= 10 ? 12 : 14;

    return itemList.map((item, index) => {
      const startDeg = -90 + index * sectorDeg + gapDeg / 2;
      const endDeg = -90 + (index + 1) * sectorDeg - gapDeg / 2;
      const midDeg = (startDeg + endDeg) / 2;
      const midRad = (midDeg * Math.PI) / 180;
      const ux = Math.cos(midRad);
      const uy = Math.sin(midRad);

      const palette = SLICE_PALETTE[index % SLICE_PALETTE.length];
      const labelPos = polarToCartesian(CENTER, CENTER, LABEL_RADIUS, midDeg);
      const lines = wrapChartLabel(item.title, packChars, maxWordChars, 4);
      const fontSize = getSliceFontSize(lines, count, wedgeDeg);

      return {
        item,
        index,
        palette,
        ux,
        uy,
        labelPos,
        lines,
        fontSize,
        wedgePath: createWedgePath(CENTER, CENTER, INNER_RADIUS, OUTER_RADIUS, startDeg, endDeg),
        innerHighlightPath: createWedgePath(
          CENTER,
          CENTER,
          INNER_RADIUS,
          INNER_ACCENT_RADIUS,
          startDeg,
          endDeg
        ),
      };
    });
  })();

  const activeSlice =
    activeItem !== null ? slices.find((s) => s.item.id === activeItem) || null : null;
  const hasActive = Boolean(activeSlice);

  return (
    <section className="relative overflow-hidden bg-white py-12 md:py-16">
      {/* Decorative background element */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-20 h-80 w-80 rounded-full bg-[#F28C18]/5 blur-3xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full bg-[#06355F]/5 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        {/* Section heading */}
        <div className="mx-auto mb-14 max-w-3xl text-center">
          <h2 className="font-serif text-4xl font-bold leading-tight text-[#06355F] sm:text-5xl">
            {headingText}
          </h2>

          <div className="mx-auto mt-5 h-1 w-16 rounded-full bg-[#F28C18]" />
        </div>

        {/* Main content */}
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16 xl:gap-20">
          {/* Accordion */}
          <div className="order-2 lg:order-1">
            <div className="space-y-3">
              {itemList.map((item, index) => {
                const isActive = activeItem === item.id;
                const sliceColor = SLICE_PALETTE[index % SLICE_PALETTE.length].fill;

                return (
                  <div
                    key={item.id}
                    className={`overflow-hidden rounded-2xl border transition-[border-color,background-color,box-shadow] duration-200 ${
                      isActive
                        ? "border-[#F28C18] bg-[#F8FAFC] shadow-lg"
                        : "border-[#DCE5EC] bg-white hover:border-[#9EB2C4] hover:shadow-md"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(item.id)}
                      onMouseEnter={() => setHoveredItem(item.id)}
                      onMouseLeave={() => setHoveredItem(null)}
                      aria-expanded={isActive}
                      aria-controls={`why-join-panel-${item.id}`}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4.5 text-left sm:px-6"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span
                          className={`flex h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-200 ${
                            isActive ? "scale-125" : ""
                          }`}
                          style={{
                            backgroundColor: sliceColor,
                          }}
                        />
                        {/* Title */}
                        <span
                          className={`text-sm font-bold transition-colors sm:text-base ${
                            isActive ? "text-[#06355F]" : "text-[#253B50]"
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>

                      {/* Arrow */}
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                          isActive
                            ? "rotate-180 border-[#F28C18] bg-[#F28C18] text-white"
                            : "border-[#D5E0E8] bg-white text-[#06355F]"
                        }`}
                        aria-hidden="true"
                      >
                        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                          <path
                            d="M5 7.5L10 12.5L15 7.5"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    </button>

                    {/* Accordion content */}
                    <div
                      id={`why-join-panel-${item.id}`}
                      className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
                        isActive ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                      }`}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <div className="border-t border-[#E5EBF0] px-5 pb-5 pt-4 sm:px-6">
                          <p className="text-sm leading-6 text-[#5D6F80] sm:text-base">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Z-Axis Animated Pie Chart */}
          <div className="order-1 flex justify-center lg:order-2">
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative aspect-square w-full max-w-[460px] select-none"
            >
              {/* Outer decorative rings */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full border border-[#F28C18]/20 sm:-inset-4"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-full border border-[#06355F]/10 sm:-inset-8"
              />

              {/* Visual Layered Pie Slices (pure GPU transforms, zero blur filters) */}
              <div className="relative h-full w-full">
                {slices.map((slice) => {
                  const isActive = activeItem === slice.item.id;
                  const isHovered = hoveredItem === slice.item.id;
                  const layerZIndex = isActive ? 30 : isHovered ? 20 : 10;

                  const targetX = isActive ? slice.ux * 16 : isHovered ? slice.ux * 6 : 0;
                  const targetY = isActive ? slice.uy * 16 : isHovered ? slice.uy * 6 : 0;
                  const targetScale = isActive ? 1.075 : isHovered ? 1.03 : hasActive ? 0.96 : 1;
                  const targetOpacity = hasActive && !isActive && !isHovered ? 0.78 : 1;

                  const fontSize = slice.fontSize;
                  const lineHeight = Number((fontSize * 1.24).toFixed(2));
                  const firstLineOffset = -((slice.lines.length - 1) * lineHeight) / 2;

                  return (
                    <motion.div
                      key={slice.item.id}
                      animate={{
                        x: targetX,
                        y: targetY,
                        scale: targetScale,
                        opacity: targetOpacity,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 30,
                        mass: 0.7,
                      }}
                      className="pointer-events-none absolute inset-0 will-change-transform"
                      style={{ zIndex: layerZIndex }}
                    >
                      <svg
                        viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
                        className="pointer-events-none h-full w-full overflow-visible"
                      >
                        {/* Lightweight Z-Axis Depth Shadow (no expensive CSS blur filter) */}
                        <path
                          d={slice.wedgePath}
                          fill={
                            isActive
                              ? "rgba(6, 53, 95, 0.22)"
                              : isHovered
                              ? "rgba(6, 53, 95, 0.14)"
                              : "rgba(6, 53, 95, 0.08)"
                          }
                          transform={`translate(0, ${isActive ? 14 : isHovered ? 9 : 6})`}
                        />

                        {/* 3D Z-Axis Extrusion Edge */}
                        <path
                          d={slice.wedgePath}
                          fill={slice.palette.depth}
                          transform={`translate(0, ${isActive ? 8 : isHovered ? 5 : 3})`}
                        />

                        {/* Wedge Face */}
                        <path
                          d={slice.wedgePath}
                          fill={slice.palette.fill}
                          stroke={isActive ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.28)"}
                          strokeWidth={isActive ? 2.5 : 1}
                        />

                        {/* Inner Subtle Accent Ring (matches reference graphic depth) */}
                        <path
                          d={slice.innerHighlightPath}
                          fill="rgba(255, 255, 255, 0.16)"
                        />

                        {/* Slice Title Label */}
                        <text
                          x={slice.labelPos.x}
                          y={slice.labelPos.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#FFFFFF"
                          fontSize={fontSize}
                          fontWeight={700}
                          letterSpacing="0.03em"
                          className="font-sans"
                          style={{
                            textShadow: "0 1px 2px rgba(0, 0, 0, 0.25)",
                          }}
                        >
                          {slice.lines.map((line, lineIdx) => (
                            <tspan
                              key={lineIdx}
                              x={slice.labelPos.x}
                              y={slice.labelPos.y + firstLineOffset + lineIdx * lineHeight}
                            >
                              {line}
                            </tspan>
                          ))}
                        </text>
                      </svg>
                    </motion.div>
                  );
                })}

                {/* Dedicated Flat 2D Hit-Test SVG Overlay (guarantees every slice is always clickable) */}
                <svg
                  viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
                  className="pointer-events-none absolute inset-0 z-[35] h-full w-full overflow-visible"
                >
                  {slices.map((slice) => {
                    const isActive = activeItem === slice.item.id;
                    return (
                      <path
                        key={`hit-${slice.item.id}`}
                        d={slice.wedgePath}
                        fill="transparent"
                        role="button"
                        tabIndex={0}
                        aria-pressed={isActive}
                        aria-label={`${slice.item.title} — click to inspect`}
                        onClick={() => handleToggle(slice.item.id)}
                        onMouseEnter={() => setHoveredItem(slice.item.id)}
                        onMouseLeave={() => setHoveredItem(null)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleToggle(slice.item.id);
                          }
                        }}
                        className="pointer-events-auto cursor-pointer outline-none focus-visible:stroke-[#06355F] focus-visible:stroke-[3]"
                      />
                    );
                  })}
                </svg>

                {/* Center Z-Axis Hub */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-40 h-[33%] w-[33%] -translate-x-1/2 -translate-y-1/2">
                  <motion.div
                    animate={{
                      scale: hasActive ? 1.05 : 1,
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 380,
                      damping: 30,
                    }}
                    className="flex h-full w-full items-center justify-center rounded-full border-4 border-white bg-white p-3 text-center shadow-[0_14px_34px_rgba(6,53,95,0.18)] will-change-transform sm:p-4"
                  >
                    <AnimatePresence mode="wait">
                      {activeSlice ? (
                        <motion.div
                          key={`hub-${activeSlice.item.id}`}
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.16 }}
                          className="flex flex-col items-center justify-center"
                        >
                          <span
                            className="mb-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                            style={{ backgroundColor: activeSlice.palette.fill }}
                          >
                            Pillar {String(activeSlice.index + 1).padStart(2, "0")}
                          </span>
                          <p className="line-clamp-3 font-serif text-xs font-bold leading-snug text-[#06355F] sm:text-sm">
                            {activeSlice.item.title}
                          </p>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="hub-default"
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.94 }}
                          transition={{ duration: 0.16 }}
                          className="flex flex-col items-center justify-center"
                        >
                          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F28C18]">
                            Why Join GU
                          </span>
                          <p className="mt-0.5 font-serif text-base font-bold leading-tight text-[#06355F] sm:text-lg">
                            {itemList.length} Key Pillars
                          </p>
                          <span className="mt-1 text-[10px] font-medium leading-tight text-[#64748B] sm:text-[11px]">
                            Click any slice
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}