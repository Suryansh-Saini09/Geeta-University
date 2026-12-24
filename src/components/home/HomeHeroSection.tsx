"use client";

import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import { motion, type Variants } from "framer-motion";

/* =========================================================
   HERO BACKGROUND DRONE SHOTS (16:9 DESKTOP + 9:16 MOBILE)
========================================================= */
const DESKTOP_HERO_VIDEO = "/videos/drone%20shot%202.mp4";
const MOBILE_HERO_VIDEO = "/videos/drone%20shot.mp4";
const LEGACY_HERO_DRONE_SHOTS = new Set([
  "/videos/hero_drone_shot1.webm",
  "/videos/hero_drone_shot2.webm",
  "/hero_drone_shot1.webm",
  "/hero_drone_shot2.webm",
]);

function getVideoMimeType(src: string): string | undefined {
  const cleanSrc = src.split("?")[0].split("#")[0].toLowerCase();
  if (cleanSrc.endsWith(".mp4")) return "video/mp4";
  if (cleanSrc.endsWith(".webm")) return "video/webm";
  if (cleanSrc.endsWith(".mov")) return "video/quicktime";
  if (cleanSrc.endsWith(".m4v")) return "video/x-m4v";
  return undefined;
}

/* =========================================================
   ANIMATION VARIANTS
========================================================= */

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.15,
    },
  },
};

const itemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 24,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.7,
      ease: [0.22, 1, 0.36, 1], // Cinematic ease-out
    },
  },
};

interface HomeHeroSectionProps {
  data?: {
    headline?: string;
    highlightedHeadline?: string;
    description?: string;
    applyPillBadge?: string;
    applyPillText?: string;
    applyPillUrl?: string;
    primaryCtaLabel?: string;
    primaryCtaUrl?: string;
    secondaryCtaLabel?: string;
    secondaryCtaUrl?: string;
    posterImage?: string;
    heroDroneShots?: string[];
    desktopHeroVideo?: string;
    mobileHeroVideo?: string;
  } | null;
}

export default function HomeHeroSection({ data }: HomeHeroSectionProps) {
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [nextVideoPreload, setNextVideoPreload] = useState(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [viewportMode, setViewportMode] = useState<"desktop" | "mobile" | null>(null);
  const [readySrc, setReadySrc] = useState<string | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  const configuredShots = (data?.heroDroneShots || [])
    .map((src) => src.trim())
    .filter(Boolean);
  const customDesktopShots = configuredShots.filter(
    (src) => !LEGACY_HERO_DRONE_SHOTS.has(src)
  );
  const desktopShots = data?.desktopHeroVideo?.trim()
    ? [data.desktopHeroVideo.trim()]
    : customDesktopShots.length > 0
      ? customDesktopShots
      : [DESKTOP_HERO_VIDEO];
  const mobileVideo = data?.mobileHeroVideo?.trim() || MOBILE_HERO_VIDEO;

  const activeShots =
    viewportMode === "mobile"
      ? [mobileVideo]
      : viewportMode === "desktop"
        ? desktopShots
        : [];
  const isSingleVideo = activeShots.length === 1;

  const poster = data?.posterImage || "/about/campus.webp";
  const headline = data?.headline || "Empowering Minds.";
  const highlightedHeadline = data?.highlightedHeadline || "Transforming Futures.";
  const description = data?.description || "Join a premier academic ecosystem designed to ignite innovation, foster global leadership, and drive impactful careers. Your legacy begins at Geeta University.";

  // Select 9:16 mobile video (< 768px) vs 16:9 desktop video (>= 768px)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateViewport = () => {
      setViewportMode(mediaQuery.matches ? "mobile" : "desktop");
      setActiveVideoIndex(0);
      setNextVideoPreload(false);
      setReadySrc(null);
    };
    updateViewport();

    mediaQuery.addEventListener("change", updateViewport);
    return () => {
      mediaQuery.removeEventListener("change", updateViewport);
    };
  }, []);

  // Defer video loading until after initial critical render, LCP image paint, and hydration
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Respect reduced-motion preferences
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    // Save-data mode check
    const connection = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) {
      return;
    }

    // Defer loading video source to browser idle time or after critical path
    if ("requestIdleCallback" in window) {
      const handle = (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
        () => setShouldLoadVideo(true),
        { timeout: 1500 }
      );
      return () => {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(handle);
      };
    } else {
      const timer = setTimeout(() => setShouldLoadVideo(true), 600);
      return () => clearTimeout(timer);
    }
  }, []);

  const activeVideoSrc = activeShots[activeVideoIndex] || null;

  // Autoplay active video safely once video source is attached
  useEffect(() => {
    if (!shouldLoadVideo || !viewportMode || !activeVideoSrc) return;
    const currentVideo = videoRefs.current[activeVideoIndex];
    if (currentVideo) {
      currentVideo.muted = true;
      currentVideo.defaultMuted = true;
      if (currentVideo.readyState >= 2) {
        setReadySrc(activeVideoSrc);
      }
      currentVideo
        .play()
        .then(() => {
          setReadySrc(activeVideoSrc);
        })
        .catch(() => {
          // Fallback gracefully if browser restricts autoplay
        });
    }
  }, [shouldLoadVideo, activeVideoIndex, viewportMode, activeVideoSrc]);

  // Intelligent preloading & seamless crossfade transition (for multi-video playlists)
  const handleTimeUpdate = (index: number) => {
    if (activeShots.length <= 1) return;
    const video = videoRefs.current[index];
    if (!video) return;

    // Preload next video metadata/stream when 3.5s remaining
    if (video.duration && video.duration - video.currentTime <= 3.5 && !nextVideoPreload) {
      setNextVideoPreload(true);
      const nextIndex = (index + 1) % activeShots.length;
      const nextVideo = videoRefs.current[nextIndex];
      if (nextVideo && nextVideo.readyState < 2) {
        nextVideo.load();
      }
    }

    // Trigger crossfade transition 1.0s before current video ends
    if (video.duration && video.duration - video.currentTime <= 1.0) {
      if (index === activeVideoIndex) {
        const nextIndex = (index + 1) % activeShots.length;
        const nextVideo = videoRefs.current[nextIndex];
        if (nextVideo && nextVideo.paused) {
          nextVideo.muted = true;
          nextVideo.defaultMuted = true;
          nextVideo.currentTime = 0;
          nextVideo.play().catch(() => { });
          setActiveVideoIndex(nextIndex);
          setNextVideoPreload(false);
        }
      }
    }
  };

  const handleVideoEnded = (index: number) => {
    if (activeShots.length <= 1) return;
    if (index === activeVideoIndex) {
      const nextIndex = (index + 1) % activeShots.length;
      const nextVideo = videoRefs.current[nextIndex];
      if (nextVideo) {
        nextVideo.muted = true;
        nextVideo.defaultMuted = true;
        nextVideo.currentTime = 0;
        nextVideo.play().catch(() => { });
      }
      setActiveVideoIndex(nextIndex);
      setNextVideoPreload(false);
    }
  };

  return (
    <section className="relative flex min-h-[calc(100dvh-var(--navbar-height,118px))] flex-col justify-center overflow-hidden bg-[#0A1F44]">
      {/* =====================================================
          CINEMATIC BACKGROUND VIDEO ARCHITECTURE (16:9 DESKTOP / 9:16 MOBILE)
      ===================================================== */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        {/* Poster Fallback Image (Primary Homepage LCP) */}
        <Image
          src={poster}
          alt="Geeta University Campus Aerial View"
          fill
          preload
          fetchPriority="high"
          className="object-cover object-[70%_center] md:object-center"
          sizes="100vw"
          unoptimized={Boolean(poster?.startsWith("http"))}
        />

        {/* Responsive Background Drone Video (Deferred to avoid blocking LCP & hydration) */}
        {shouldLoadVideo && activeShots.map((src, index) => {
          const isCurrentActive = index === activeVideoIndex;
          const isNextPreload = !isSingleVideo && index === (activeVideoIndex + 1) % activeShots.length && nextVideoPreload;
          const shouldAttachSource = isCurrentActive || isNextPreload;
          const isVisible = isCurrentActive && readySrc === src;
          const mimeType = getVideoMimeType(src);

          return (
            <video
              key={`${viewportMode}-${src}`}
              ref={(el) => {
                videoRefs.current[index] = el;
              }}
              autoPlay={index === 0}
              loop={isSingleVideo}
              muted
              playsInline
              preload={isCurrentActive ? "auto" : isNextPreload ? "metadata" : "none"}
              onCanPlay={() => {
                if (isCurrentActive) setReadySrc(src);
              }}
              onPlaying={() => {
                if (isCurrentActive) setReadySrc(src);
              }}
              onTimeUpdate={isSingleVideo ? undefined : () => handleTimeUpdate(index)}
              onEnded={isSingleVideo ? undefined : () => handleVideoEnded(index)}
              className={`absolute inset-0 h-full w-full object-cover object-center scale-[1.02] transition-opacity duration-700 ease-in-out ${
                isVisible ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              {shouldAttachSource && (
                <source src={src} type={mimeType} />
              )}
            </video>
          );
        })}

        {/* =====================================================
            CINEMATIC LAYERED GRADIENT GRADING (ART-DIRECTED)
        ===================================================== */}
        {/* Layer 1: Localized left-to-right scrim protecting text legibility while keeping the campus bright & vibrant */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-15 w-full md:w-[70%] lg:w-[60%] bg-gradient-to-r from-[#0A1F44]/75 via-[#0A1F44]/30 via-45% to-transparent" />

        {/* Layer 2: Soft mobile readability tint where text spans the full width */}
        <div className="pointer-events-none absolute inset-0 z-15 bg-[#0A1F44]/20 md:hidden" />

        {/* Layer 3: Subtle bottom edge grounding */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-15 h-24 bg-gradient-to-t from-[#0A1F44]/40 to-transparent" />
      </div>

      {/* =====================================================
          MAIN HERO CONTENT (LEFT-ALIGNED ADMISSIONS HIERARCHY)
      ===================================================== */}
      <div className="gu-container relative z-20 flex w-full flex-1 flex-col justify-center py-12 sm:py-16 lg:py-20">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="w-full max-w-3xl"
        >
          {/* 1. MAIN HEADLINE */}
          <motion.h1
            variants={itemVariants}
            className="font-serif text-[clamp(2rem,4.5vw,4.25rem)] font-bold leading-[1.1] tracking-tight drop-shadow-[0_4px_16px_rgba(10,31,68,0.7)] break-words"
          >
            <span className="text-white block">{headline}</span>
            <span className="text-white block mt-1">{highlightedHeadline}</span>
          </motion.h1>

          {/* 2. SUPPORTING DESCRIPTION */}
          <motion.p
            variants={itemVariants}
            className="mt-5 sm:mt-6 max-w-xl text-sm sm:text-base md:text-lg leading-relaxed text-slate-200 font-sans drop-shadow-[0_2px_8px_rgba(10,31,68,0.6)]"
          >
            {description}
          </motion.p>
        </motion.div>
      </div>
    </section>
  );
}
