import {
  decodeBlogHtmlEntities,
  sanitizeBlogFragmentHtml,
  stripEzTocShortcodes,
} from "@/lib/security/blogHtmlSanitizer";

export { decodeBlogHtmlEntities };

export const BLOG_SAFE_SLUG_REGEX = /^[a-z0-9-]+$/i;
export const BLOG_DEFAULT_POSTS_PER_PAGE = 12;
export const BLOG_MAX_PAGE_NUMBER = 1000;

export interface BlogFaqItem {
  question: string;
  answerHtml: string;
  answerText: string;
}

export function isValidBlogSlug(slug: string | null | undefined): slug is string {
  return Boolean(slug && typeof slug === "string" && BLOG_SAFE_SLUG_REGEX.test(slug.trim()));
}

/**
 * Parses pagination route `[number]` safely.
 * Rejects non-digits, zero, negative numbers, decimals, and excessively large integers.
 */
export function parseBlogPageNumber(raw: string | undefined | null): number | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^[1-9]\d{0,3}$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > BLOG_MAX_PAGE_NUMBER) {
    return null;
  }
  return parsed;
}

export function normalizePostsPerPage(configured: number | null | undefined): number {
  if (
    typeof configured === "number" &&
    Number.isSafeInteger(configured) &&
    configured >= 1 &&
    configured <= 48
  ) {
    return configured;
  }
  return BLOG_DEFAULT_POSTS_PER_PAGE;
}

export function decodeOptionalBlogText(value: string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null;
  const decoded = decodeBlogHtmlEntities(value).trim();
  return decoded || null;
}

export function stripHtmlToPlainText(rawHtml: string | null | undefined): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";
  const textOnly = stripEzTocShortcodes(rawHtml)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeBlogHtmlEntities(textOnly).replace(/\s+/g, " ").trim();
}

export function buildBlogExcerptText(
  excerpt: string | null | undefined,
  contentHtml: string | null | undefined,
  maxLength = 165
): string {
  const base = stripHtmlToPlainText(excerpt) || stripHtmlToPlainText(contentHtml);
  if (!base) return "";
  if (base.length <= maxLength) return base;
  const sliced = base.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

export function formatBlogDate(date: Date | string | null | undefined): string {
  if (!date) return "";
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Runtime type guard extracting verified FAQPage items from `BlogPost.structuredData`
 * without trusting arbitrary JSON shapes.
 */
export function extractValidBlogFaqs(structuredData: unknown): BlogFaqItem[] {
  if (!structuredData || typeof structuredData !== "object" || Array.isArray(structuredData)) {
    return [];
  }

  const root = structuredData as Record<string, unknown>;
  if (root["@type"] !== "FAQPage" || !Array.isArray(root.mainEntity)) {
    return [];
  }

  const faqs: BlogFaqItem[] = [];
  for (const item of root.mainEntity) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const qObj = item as Record<string, unknown>;
    if (qObj["@type"] !== undefined && qObj["@type"] !== "Question") continue;

    const rawQuestion = typeof qObj.name === "string" ? qObj.name.trim() : "";
    if (!rawQuestion) continue;

    const answerObj =
      qObj.acceptedAnswer &&
      typeof qObj.acceptedAnswer === "object" &&
      !Array.isArray(qObj.acceptedAnswer)
        ? (qObj.acceptedAnswer as Record<string, unknown>)
        : null;

    if (!answerObj) continue;
    if (answerObj["@type"] !== undefined && answerObj["@type"] !== "Answer") continue;

    const rawAnswer = typeof answerObj.text === "string" ? answerObj.text.trim() : "";
    if (!rawAnswer) continue;

    const sanitizedAnswerHtml = sanitizeBlogFragmentHtml(rawAnswer);
    const plainAnswerText = stripHtmlToPlainText(sanitizedAnswerHtml);
    if (!plainAnswerText) continue;

    faqs.push({
      question: stripHtmlToPlainText(rawQuestion) || rawQuestion,
      answerHtml: sanitizedAnswerHtml,
      answerText: plainAnswerText,
    });
  }

  return faqs;
}
