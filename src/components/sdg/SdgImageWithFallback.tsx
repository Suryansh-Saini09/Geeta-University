"use client";

import React, { useState } from "react";
import { getSdgImageUrl } from "@/data/sdgData";

interface SdgImageWithFallbackProps {
  imagePath: string;
  goalNumber: number;
  goalColor: string;
  alt: string;
  className?: string;
}

export default function SdgImageWithFallback({
  imagePath,
  goalNumber,
  goalColor,
  alt,
  className = "",
}: SdgImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl text-white font-bold select-none ${className}`}
        style={{ backgroundColor: goalColor }}
        aria-label={alt}
      >
        <span className="text-xs uppercase tracking-wider opacity-90">SDG</span>
        <span className="text-3xl leading-none mt-1">{goalNumber}</span>
      </div>
    );
  }

  return (
    <img
      src={getSdgImageUrl(imagePath)}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
