import { NextResponse } from "next/server";
import { serverLogger } from "@/lib/security/logger";

const ALLOWED_ORIGINS = new Set([
  "https://geetauniversity.edu.in",
  "https://www.geetauniversity.edu.in",
  "https://mediumspringgreen-buffalo-633359.hostingersite.com",
]);

function isAllowedOrigin(rawOrigin: string | null): boolean {
  if (!rawOrigin) return false;
  try {
    const parsed = new URL(rawOrigin);
    if (ALLOWED_ORIGINS.has(parsed.origin.toLowerCase())) {
      return true;
    }
    if (
      process.env.NODE_ENV !== "production" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export const PUBLIC_POST_VARY_HEADERS = {
  Vary: "Sec-Fetch-Site, Origin",
} as const;

/**
 * Enforces browser Fetch Metadata (Sec-Fetch-Site / Origin) CSRF protection
 * on public state-changing endpoints before request processing.
 */
export function verifyPublicPostCsrf(request: Request): NextResponse | null {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  const origin = request.headers.get("origin");

  if (secFetchSite) {
    if (secFetchSite === "same-origin" || secFetchSite === "same-site") {
      return null;
    }
    if (secFetchSite === "cross-site") {
      return NextResponse.json(
        {
          success: false,
          message: "Cross-site form submissions are not permitted.",
        },
        {
          status: 403,
          headers: PUBLIC_POST_VARY_HEADERS,
        }
      );
    }
    // For "none" or unrecognized Sec-Fetch-Site values, verify Origin if supplied
    if (origin && !isAllowedOrigin(origin)) {
      return NextResponse.json(
        {
          success: false,
          message: "Origin verification failed.",
        },
        {
          status: 403,
          headers: PUBLIC_POST_VARY_HEADERS,
        }
      );
    }
    return null;
  }

  // Fallback when Sec-Fetch-Site is absent: reject mismatched explicit Origin
  if (origin && !isAllowedOrigin(origin)) {
    return NextResponse.json(
      {
        success: false,
        message: "Origin verification failed.",
      },
      {
        status: 403,
        headers: PUBLIC_POST_VARY_HEADERS,
      }
    );
  }

  return null;
}

/**
 * Verifies Cloudflare Turnstile response tokens server-side when TURNSTILE_SECRET_KEY
 * is configured in environment variables. Skipped gracefully when unset.
 */
export async function verifyOptionalTurnstile(
  body: unknown,
  clientIp: string
): Promise<NextResponse | null> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return null;
  }

  const record =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const tokenRaw =
    record["cf-turnstile-response"] ??
    record["turnstileToken"] ??
    record["cfTurnstileResponse"];
  const token = typeof tokenRaw === "string" ? tokenRaw.trim() : "";

  if (!token) {
    return NextResponse.json(
      {
        success: false,
        message: "Human verification check is required. Please complete the captcha and try again.",
      },
      {
        status: 400,
        headers: PUBLIC_POST_VARY_HEADERS,
      }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", token);
    if (clientIp && clientIp !== "unknown-ip") {
      form.set("remoteip", clientIp);
    }

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form,
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      serverLogger.warn("Turnstile verification HTTP failure", {
        module: "SECURITY",
        action: "turnstileVerify",
        status: res.status,
      });
      return NextResponse.json(
        {
          success: false,
          message: "Unable to verify security check right now. Please try again.",
        },
        { status: 502, headers: PUBLIC_POST_VARY_HEADERS }
      );
    }

    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data?.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Security verification failed or expired. Please reload and try again.",
        },
        { status: 403, headers: PUBLIC_POST_VARY_HEADERS }
      );
    }
    return null;
  } catch (err) {
    serverLogger.error("Turnstile siteverify request failed", err, {
      module: "SECURITY",
      action: "turnstileVerify",
    });
    return NextResponse.json(
      {
        success: false,
        message: "Security verification timed out. Please try again.",
      },
      { status: 504, headers: PUBLIC_POST_VARY_HEADERS }
    );
  } finally {
    clearTimeout(timeout);
  }
}
