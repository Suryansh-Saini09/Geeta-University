const PHD_SLUG_PREFIX = "phd-";

/**
 * Explicitly non-offered Ph.D. slugs that must never resolve to a public route.
 */
const NON_OFFERED_PHD_SLUGS = new Set([
  "phd-hotel-and-tourism-management",
  "phd-hotel-tourism-management",
  "phd-hotel-management",
]);

export function isPhdSlug(slug?: string | null): boolean {
  if (!slug) return false;
  const normalized = slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  return normalized.startsWith(PHD_SLUG_PREFIX);
}

export function isDoctoralProgram(program: {
  slug?: string | null;
  level?: string | null;
}): boolean {
  if (isPhdSlug(program.slug)) return true;
  const level = (program.level || "").trim().toLowerCase();
  return level === "doctoral" || level === "ph.d." || level === "phd";
}

export interface ProgramPublicUrlInput {
  slug?: string | null;
  departmentSlug?: string | null;
  schoolSlug?: string | null;
  level?: string | null;
  href?: string | null;
}

/**
 * Single Source of Truth for public program / course URLs.
 *
 * Rules:
 * - Non-offered Ph.D. programs (e.g. Hotel & Tourism Management) return "".
 * - Active Ph.D. programs always resolve at the root domain: `/<phd-slug>`.
 * - Standard UG/PG/Diploma courses resolve under their school: `/programs/<schoolSlug>/<slug>`.
 */
export function getProgramPublicUrl(input: ProgramPublicUrlInput): string {
  const rawSlug = (input.slug || "").trim().replace(/^\/+|\/+$/g, "");
  const cleanSlug = rawSlug.toLowerCase();

  if (cleanSlug) {
    if (NON_OFFERED_PHD_SLUGS.has(cleanSlug)) {
      return "";
    }
    if (isPhdSlug(cleanSlug) || isDoctoralProgram({ slug: cleanSlug, level: input.level })) {
      return `/${cleanSlug}`;
    }
    const school = (input.departmentSlug || input.schoolSlug || "")
      .trim()
      .replace(/^\/+|\/+$/g, "");
    return school ? `/programs/${school}/${rawSlug}` : `/${rawSlug}`;
  }

  const rawHref = (input.href || "").trim();
  if (!rawHref || rawHref === "#") {
    return "";
  }

  // Normalize any nested `/programs/<school>/<phd-slug>` href to root `/<phd-slug>`
  const nestedPhdMatch = rawHref.match(/^\/programs\/[^/]+\/(phd-[^/?#]+)\/?$/i);
  if (nestedPhdMatch) {
    const phdSlug = nestedPhdMatch[1].toLowerCase();
    return NON_OFFERED_PHD_SLUGS.has(phdSlug) ? "" : `/${phdSlug}`;
  }

  return rawHref;
}

export function getProgramCanonicalUrl(
  input: ProgramPublicUrlInput,
  baseUrl = "https://geetauniversity.edu.in"
): string {
  const publicPath = getProgramPublicUrl(input);
  if (!publicPath) return "";
  return `${baseUrl.replace(/\/+$/, "")}${publicPath}`;
}
