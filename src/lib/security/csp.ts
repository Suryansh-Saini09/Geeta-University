export function contentSecurityPolicy(nonce: string) {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://enrolyx.in https://*.enrolyx.in https://v093rne98r.in6.widgets.nopaperforms.com https://widgets.in6.nopaperforms.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://enrolyx.in https://*.enrolyx.in",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://images.unsplash.com https://geetauniversity.edu.in https://spbsb.vercel.app https://i.ytimg.com https://img.youtube.com https://enrolyx.in https://*.enrolyx.in",
    "connect-src 'self' https://script.google.com https://script.googleusercontent.com https://enrolyx.in https://*.enrolyx.in",
    "frame-src 'self' https://enrolyx.in https://*.enrolyx.in https://v093rne98r.in6.widgets.nopaperforms.com https://widgets.in6.nopaperforms.com https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com https://www.niatindia.com https://niatindia.com https://*.niatindia.com",
    "script-src-attr 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://script.google.com https://enrolyx.in https://*.enrolyx.in",
    "frame-ancestors 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
