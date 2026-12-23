"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

import Footer from "@/components/layout/Footer";
import Navbar from "@/components/layout/Navbar";
import FloatingSocialBar from "@/components/layout/FloatingSocialBar";
import MerittoFloatingEnquiry from "@/components/integrations/MerittoFloatingEnquiry";

import type { HeaderNavigationData } from "@/server/services/navigation";

export interface SiteChromeProps {
  children: React.ReactNode;
  footer?: React.ReactNode;
  navData?: HeaderNavigationData | null;
}

export default function SiteChrome({
  children,
  footer,
  navData,
}: SiteChromeProps) {
  const pathname = usePathname();
  const isStandaloneRoute =
    pathname?.startsWith("/admin") || pathname?.startsWith("/social-links");

  useEffect(() => {
    const frame = document.getElementById("campus-chatbot-frame");
    if (frame) {
      frame.style.display = isStandaloneRoute ? "none" : "";
    }
  }, [isStandaloneRoute]);

  if (isStandaloneRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar initialNavData={navData} />
      <FloatingSocialBar />
      <main className="w-full min-w-0 flex-1">{children}</main>
      {footer ?? <Footer />}
      <MerittoFloatingEnquiry />
      <Script
        id="enrolyx-campus-chatbot"
        referrerPolicy="origin"
        src="https://app.enrolyx.in/campus-chatbot.js"
        data-chatbot="66c9f315-128b-4b71-8f2e-a71c38ac6abb"
        strategy="afterInteractive"
      />
    </>
  );
}
