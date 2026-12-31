"use client";

import Script from "next/script";

const ENROLYX_CHATBOT_ID = "66c9f315-128b-4b71-8f2e-a71c38ac6abb";
const GTM_CONTAINER_ID = "GTM-PVSN84H";
const GA_MEASUREMENT_ID = "G-8XW7DLHPTQ";

export function GoogleAnalyticsScripts() {
  return (
    <>
      <Script id="ga-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){window.dataLayer.push(arguments);}
          window.gtag = window.gtag || gtag;
          window.gtag('js', new Date());
        `}
      </Script>
      <Script
        id="ga-script"
        src={`https://www.googletagmanager.com/gtm.js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
    </>
  );
}

export default function SiteIntegrations() {
  return (
    <>
      <Script id="gtm-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
          window.gtag('js', new Date());
          window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
        `}
      </Script>
      <Script
        id="gtm-script"
        src={`https://www.googletagmanager.com/gtm.js?id=${GTM_CONTAINER_ID}`}
        strategy="afterInteractive"
      />
      <Script
        id="ga-script"
        src={`https://www.googletagmanager.com/gtm.js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script
        id="enrolyx-campus-chatbot"
        src="https://app.enrolyx.in/campus-chatbot.js"
        data-chatbot={ENROLYX_CHATBOT_ID}
        strategy="afterInteractive"
      />
    </>
  );
}
