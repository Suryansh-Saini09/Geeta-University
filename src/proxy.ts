import { contentSecurityPolicy } from "@/lib/security/csp";
import { NextResponse, type NextRequest } from "next/server";

import { ADMIN_SESSION_COOKIE } from "@/lib/adminSession";

// Valid session tokens are 32-byte base64url strings (typically 43-44 chars, URL-safe base64)
const SESSION_TOKEN_REGEX = /^[A-Za-z0-9_-]{32,64}$/;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  if (isAdminRoute && pathname !== "/admin/login" && pathname !== "/admin/login/") {
    const sessionCookie = request.cookies.get(ADMIN_SESSION_COOKIE);
    const token = sessionCookie?.value;

    if (!token || !SESSION_TOKEN_REGEX.test(token)) {
      const response = NextResponse.redirect(new URL("/admin/login", request.url));
      if (sessionCookie) {
        response.cookies.delete(ADMIN_SESSION_COOKIE);
      }
      return response;
    }
  }

  // Always strip any client-supplied internal headers to prevent client spoofing
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-is-standalone-route");
  requestHeaders.delete("x-original-pathname");

  // Preserve original requested pathname before next.config.ts afterFiles rewrites
  requestHeaders.set("x-original-pathname", pathname);

  // Exclusively derive standalone route status from verified server-side pathname
  const isStandalone =
    isAdminRoute ||
    pathname === "/social-links" ||
    pathname.startsWith("/social-links/");

  if (isStandalone) {
    requestHeaders.set("x-is-standalone-route", "1");
  }

  const isPrivate = isAdminRoute || pathname.startsWith("/api/admin/") || pathname === "/api/db-health";
  // Only inject per-request dynamic CSP nonces on /admin routes so public pages stay edge/ISR cacheable.
  const policy = isAdminRoute
    ? contentSecurityPolicy(Buffer.from(crypto.randomUUID()).toString("base64"))
    : null;
  if (policy) {
    requestHeaders.set("Content-Security-Policy", policy);
  }
  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  if (policy) {
    response.headers.set("Content-Security-Policy", policy);
  }
  if (isPrivate) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (metadata files)
     * - uploads (static media assets)
     * - blog/wp-content/uploads (legacy blog media assets)
     * - static file extensions (svg, png, jpg, jpeg, gif, webp, ico, mp4, webm, woff, woff2, css, js)
     */
    "/((?!_next/static|_next/image|favicon.ico|uploads/|blog/wp-content/uploads/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|woff2?|css|js)$).*)",
  ],
};
