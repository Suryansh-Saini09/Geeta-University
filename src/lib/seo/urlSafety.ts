export const OFFICIAL_SITE_ORIGIN = "https://geetauniversity.edu.in";

const LEGACY_TEMP_MEDIA_HOSTS = new Set([
  "mediumspringgreen-buffalo-633359.hostingersite.com",
]);

function normalizePathname(rawPath: string): string {
  const collapsed = rawPath.replace(/\/{2,}/g, "/");
  if (!collapsed.startsWith("/")) {
    return `/${collapsed}`;
  }
  if (collapsed.length > 1 && collapsed.endsWith("/")) {
    return collapsed.slice(0, -1);
  }
  return collapsed;
}

/**
 * Returns the official canonical site origin (`https://geetauniversity.edu.in`).
 * Prevents accidental temporary Hostinger domains or local/preview hosts from
 * overriding canonical metadata, sitemap URLs, or robots directives.
 */
export function getSafeSiteOrigin(): string {
  const rawEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!rawEnv) {
    return OFFICIAL_SITE_ORIGIN;
  }

  try {
    const parsed = new URL(rawEnv);
    if (
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === "geetauniversity.edu.in" &&
      !parsed.port &&
      !parsed.username &&
      !parsed.password
    ) {
      return OFFICIAL_SITE_ORIGIN;
    }
  } catch {
    // Fall through to official origin
  }

  return OFFICIAL_SITE_ORIGIN;
}

/**
 * Safely normalizes media URLs originating from the temporary Hostinger domain
 * (`mediumspringgreen-buffalo-633359.hostingersite.com/uploads/...`) into
 * domain-independent relative `/uploads/...` paths at read/render time.
 *
 * Leaves all other relative and external URLs untouched.
 */
export function normalizeLegacyTempMediaUrl(
  input: string | null | undefined
): string | undefined {
  if (!input || typeof input !== "string") {
    return undefined;
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return undefined;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const isHttp = parsed.protocol === "https:" || parsed.protocol === "http:";
    if (
      isHttp &&
      LEGACY_TEMP_MEDIA_HOSTS.has(parsed.hostname.toLowerCase()) &&
      parsed.pathname.startsWith("/uploads/")
    ) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Return original value if not a full URL
  }

  return trimmed;
}

/**
 * Validates and normalizes a canonical URL candidate against the approved official
 * origin (`https://geetauniversity.edu.in`).
 *
 * - Accepts valid relative paths (e.g. `/about-us`)
 * - Accepts approved `https://geetauniversity.edu.in` URLs
 * - Rejects temporary Hostinger domains, unrelated third-party hosts,
 *   protocol-relative URLs (`//...`), backslash bypasses, and malformed URLs
 * - Normalizes trailing slashes consistently (non-root trailing `/` removed)
 */
export function resolveSafeCanonicalUrl(
  candidate: string | null | undefined,
  fallbackPath: string
): string {
  const safeFallbackPath = normalizePathname(
    fallbackPath.startsWith("/") ? fallbackPath : `/${fallbackPath}`
  );
  const fallbackUrl =
    safeFallbackPath === "/"
      ? OFFICIAL_SITE_ORIGIN
      : `${OFFICIAL_SITE_ORIGIN}${safeFallbackPath}`;

  if (!candidate || typeof candidate !== "string") {
    return fallbackUrl;
  }

  const trimmed = candidate.trim();
  if (
    !trimmed ||
    /\s/.test(trimmed) ||
    trimmed.includes("\\") ||
    trimmed.startsWith("//")
  ) {
    return fallbackUrl;
  }

  if (trimmed.startsWith("/")) {
    try {
      const parsed = new URL(trimmed, OFFICIAL_SITE_ORIGIN);
      if (parsed.origin !== OFFICIAL_SITE_ORIGIN) {
        return fallbackUrl;
      }
      const normPath = normalizePathname(parsed.pathname);
      return normPath === "/"
        ? OFFICIAL_SITE_ORIGIN
        : `${OFFICIAL_SITE_ORIGIN}${normPath}`;
    } catch {
      return fallbackUrl;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname.toLowerCase() !== "geetauniversity.edu.in" ||
      parsed.port !== "" ||
      parsed.username !== "" ||
      parsed.password !== ""
    ) {
      return fallbackUrl;
    }

    const normPath = normalizePathname(parsed.pathname);
    return normPath === "/"
      ? OFFICIAL_SITE_ORIGIN
      : `${OFFICIAL_SITE_ORIGIN}${normPath}`;
  } catch {
    return fallbackUrl;
  }
}
