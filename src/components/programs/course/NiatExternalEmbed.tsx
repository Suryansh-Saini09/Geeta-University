"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

interface NiatExternalEmbedProps {
  embedUrl: string;
  title?: string;
  minHeight?: number;
}

const MAX_SAFE_IFRAME_HEIGHT = 28000;

/**
 * Renders the external NIAT collaboration microsite edge-to-edge (`w-full`)
 * without double container margins, while guarding against Framer `100vh`
 * ResizeObserver height feedback loops.
 */
export function NiatExternalEmbed({
  embedUrl,
  title = "NIAT Collaboration Page",
  minHeight = 1600,
}: NiatExternalEmbedProps) {
  const safeInitialHeight = Math.max(600, Math.min(minHeight, MAX_SAFE_IFRAME_HEIGHT));
  const [height, setHeight] = useState<number>(safeInitialHeight);
  const [overflowClipped, setOverflowClipped] = useState(false);

  const heightRef = useRef(safeInitialHeight);
  const consecutiveIncrementsRef = useRef(0);
  const lastViewportWidthRef = useRef<number>(0);

  const allowedOrigin = useMemo(() => {
    try {
      return new URL(embedUrl).origin;
    } catch {
      return "";
    }
  }, [embedUrl]);

  useEffect(() => {
    lastViewportWidthRef.current = window.innerWidth;

    function handleResize() {
      if (Math.abs(window.innerWidth - lastViewportWidthRef.current) > 4) {
        lastViewportWidthRef.current = window.innerWidth;
        consecutiveIncrementsRef.current = 0;
        setOverflowClipped(false);
      }
    }

    function handleMessage(event: MessageEvent) {
      if (allowedOrigin && event.origin !== allowedOrigin) {
        return;
      }

      const nextRaw = event.data?.iframeHeight;
      if (typeof nextRaw !== "number" || !Number.isFinite(nextRaw) || nextRaw <= 0) {
        return;
      }

      if (nextRaw > MAX_SAFE_IFRAME_HEIGHT) {
        heightRef.current = MAX_SAFE_IFRAME_HEIGHT;
        setHeight(MAX_SAFE_IFRAME_HEIGHT);
        setOverflowClipped(true);
        return;
      }

      const clamped = Math.max(600, Math.round(nextRaw));
      const prev = heightRef.current;

      if (clamped <= prev) {
        if (prev - clamped > 16) {
          consecutiveIncrementsRef.current = 0;
          heightRef.current = clamped;
          setHeight(clamped);
        }
        return;
      }

      const delta = clamped - prev;
      if (delta <= 4) {
        return;
      }

      consecutiveIncrementsRef.current += 1;
      // Ignore small steady upward ticks caused by `min-height: 100vh` feedback inside Framer
      if (consecutiveIncrementsRef.current > 6 && delta < 300) {
        return;
      }

      heightRef.current = clamped;
      setHeight(clamped);
    }

    window.addEventListener("resize", handleResize);
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("message", handleMessage);
    };
  }, [allowedOrigin]);

  return (
    <section className="w-full overflow-x-hidden bg-white">
      <iframe
        id="dynamicIframe"
        src={embedUrl}
        title={title}
        scrolling={overflowClipped ? "auto" : "no"}
        className="block w-full max-w-full border-0"
        style={{
          height: `${height}px`,
          minHeight: "600px",
        }}
      />
    </section>
  );
}
