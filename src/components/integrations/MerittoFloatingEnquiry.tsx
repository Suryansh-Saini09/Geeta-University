"use client";

import React, { useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import MerittoEnquiryWidget from "./MerittoEnquiryWidget";
import { useMerittoStore } from "./merittoStore";

export interface MerittoFloatingEnquiryProps {
  tabLabel?: string;
  autoOpenDelaySeconds?: number;
  className?: string;
}

const POPUP_STORAGE_KEY = "gu_enquiry_popup_dismissed";

export default function MerittoFloatingEnquiry({
  tabLabel = "Enquire Now!",
  autoOpenDelaySeconds = 25,
  className = "",
}: MerittoFloatingEnquiryProps) {
  const { isModalOpen, openModal, closeModal } = useMerittoStore();
  const pathname = usePathname();

  // Close modal on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isModalOpen) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem(POPUP_STORAGE_KEY, "1");
        }
        closeModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModalOpen, closeModal]);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isModalOpen]);

  // Close modal on client route transition
  useEffect(() => {
    closeModal();
  }, [pathname, closeModal]);

  // Automatic Viewport-Centered Popup Timer (20 to 30 seconds, default 25s)
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Do not auto-open if the user already interacted with or dismissed the modal in this session
    const hasDismissed = sessionStorage.getItem(POPUP_STORAGE_KEY);
    if (hasDismissed === "1") return;

    const timer = setTimeout(() => {
      const isAlreadyDismissed = sessionStorage.getItem(POPUP_STORAGE_KEY);
      if (!isAlreadyDismissed) {
        openModal();
      }
    }, autoOpenDelaySeconds * 1000);

    return () => clearTimeout(timer);
  }, [autoOpenDelaySeconds, openModal]);

  const handleDismiss = useCallback(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(POPUP_STORAGE_KEY, "1");
    }
    closeModal();
  }, [closeModal]);

  return (
    <>
      {/* 1. Slim Vertical Floating Tab Pinned Flush to Right Edge */}
      <button
        type="button"
        onClick={() => openModal()}
        aria-label="Open Admissions Enquiry Form"
        aria-haspopup="dialog"
        aria-expanded={isModalOpen}
        className={`fixed right-0 top-[55%] -translate-y-1/2 z-[9990] flex items-center justify-center rounded-l-lg bg-gradient-to-b from-[#E8871A] to-[#F04F23] px-1.5 py-2.5 sm:px-2 sm:py-3 text-white opacity-95 shadow-[-2px_0_12px_rgba(232,135,26,0.32)] transition-all duration-200 hover:pr-2.5 hover:opacity-100 hover:shadow-[-4px_0_16px_rgba(232,135,26,0.45)] focus:outline-none focus:ring-2 focus:ring-[#E8871A] focus:ring-offset-1 cursor-pointer select-none ${className}`}
      >
        <span
          className="flex items-center gap-1.5 whitespace-nowrap"
          style={{
            writingMode: "vertical-rl",
            textOrientation: "mixed",
            transform: "rotate(180deg)",
          }}
        >
          <span className="font-sans text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] leading-none text-white">
            {tabLabel}
          </span>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/90 animate-pulse" />
        </span>
      </button>

      {/* 2. Viewport-Centered Modal Dialog (Matching Old GU Website & Image 2) */}
      <AnimatePresence>
        {isModalOpen && (
          <div
            data-lenis-prevent
            className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Geeta University Admissions Enquiry Form"
          >
            {/* Backdrop with Blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={handleDismiss}
              className="fixed inset-0 bg-[#061124]/75 backdrop-blur-md"
              aria-hidden="true"
            />

            {/* Centered Modal Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-[440px] my-auto bg-white rounded-3xl overflow-hidden border border-slate-200/90 shadow-[0_24px_60px_-18px_rgba(16,32,58,0.36),0_2px_6px_rgba(16,32,58,0.08)]"
            >
              {/* Circular Close Button (Top Right over Header) */}
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close enquiry popup"
                className="absolute top-3.5 right-3.5 z-20 flex h-7.5 w-7.5 items-center justify-center rounded-full bg-black/25 text-white hover:bg-black/45 hover:rotate-90 transition-all duration-200 backdrop-blur-xs cursor-pointer border border-white/30 focus:outline-none focus:ring-2 focus:ring-white"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Official Enrolyx Student Widget */}
              <div className="w-full bg-white">
                <MerittoEnquiryWidget maxHeight="750px" />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
