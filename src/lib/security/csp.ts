export function contentSecurityPolicy(nonce: string) {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://enrolyx.in https://*.enrolyx.in https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com https://*.google-analytics.com https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://enrolyx.in https://*.enrolyx.in",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://images.unsplash.com https://i.ytimg.com https://img.youtube.com https://enrolyx.in https://*.enrolyx.in https://www.google.com https://www.googletagmanager.com https://www.google-analytics.com",
    "connect-src 'self' https://script.google.com https://script.googleusercontent.com https://enrolyx.in https://*.enrolyx.in https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://www.google.com https://challenges.cloudflare.com",
    "frame-src 'self' https://enrolyx.in https://*.enrolyx.in https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com https://www.niatindia.com https://niatindia.com https://*.niatindia.com",
    "script-src-attr 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://script.google.com https://enrolyx.in https://*.enrolyx.in",
    "frame-ancestors 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/**
 * Static Content-Security-Policy-Report-Only header for cacheable public routes.
 * Omits per-request nonces so Next.js static prerendering, ISR, and Cloudflare edge caching stay active.
 */
export function publicReportOnlyContentSecurityPolicy() {
  return [
    "default-src 'self'",
    "script-src 'self' https://enrolyx.in https://*.enrolyx.in https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com https://*.google-analytics.com https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://enrolyx.in https://*.enrolyx.in",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://images.unsplash.com https://i.ytimg.com https://img.youtube.com https://enrolyx.in https://*.enrolyx.in https://www.google.com https://www.googletagmanager.com https://www.google-analytics.com",
    "connect-src 'self' https://script.google.com https://script.googleusercontent.com https://enrolyx.in https://*.enrolyx.in https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://www.google.com https://challenges.cloudflare.com",
    "frame-src 'self' https://enrolyx.in https://*.enrolyx.in https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com https://www.niatindia.com https://niatindia.com https://*.niatindia.com",
    "script-src-attr 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://script.google.com https://enrolyx.in https://*.enrolyx.in",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
