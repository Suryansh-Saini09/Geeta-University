"use client";

import React, { useState } from "react";
import Image from "next/image";

interface ScholarshipHeroBannerProps {
  src: string;
  alt: string;
  fallbackSrc?: string;
}

const DEFAULT_FALLBACK_IMAGE =
  "/uploads/all/252/conversions/new-building-3-(1)-full.webp";

/**
 * Renders the scholarship hero banner with an automatic client-side fallback
 * if the primary asset path cannot be resolved at runtime.
 */
export default function ScholarshipHeroBanner({
  src,
  alt,
  fallbackSrc = DEFAULT_FALLBACK_IMAGE,
}: ScholarshipHeroBannerProps) {
  const [imgSrc, setImgSrc] = useState(src);

  return (
    <Image
      src={imgSrc}
      alt={alt}
      width={1920}
      height={620}
      priority
      sizes="100vw"
      className="w-full h-auto block"
      onError={() => {
        if (imgSrc !== fallbackSrc) {
          setImgSrc(fallbackSrc);
        }
      }}
    />
  );
}
