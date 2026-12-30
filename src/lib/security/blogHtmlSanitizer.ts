import sanitizeHtml from "sanitize-html";

export interface BlogHeadingItem {
  id: string;
  text: string;
  level: 2 | 3 | 4;
}

export interface SanitizedBlogHtmlResult {
  sanitizedHtml: string;
  headings: BlogHeadingItem[];
}

const TRUSTED_LEGACY_BLOG_HOSTS = new Set([
  "geetauniversity.edu.in",
  "www.geetauniversity.edu.in",
  "blog.geetauniversity.edu.in",
]);

const YOUTUBE_EMBED_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const SAFE_HEX_COLOR_REGEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const SAFE_RGB_COLOR_REGEX =
  /^rgb\(\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*\)$/i;
const SAFE_TEXT_ALIGN_REGEX = /^(?:left|center|right|justify)$/i;
const SAFE_IMG_WIDTH_STYLE_REGEX = /^(?:[1-9]\d{1,3}px|(?:100|[1-9]?\d)%)$/i;
const SAFE_MAX_WIDTH_STYLE_REGEX = /^100%$/i;

const ALLOWED_IMAGE_AND_FIGURE_CLASSES = new Set([
  "gu-align-left",
  "gu-align-center",
  "gu-align-right",
  "gu-align-full",
  "alignleft",
  "aligncenter",
  "alignright",
  "alignnone",
  "alignfull",
  "alignwide",
  "wp-block-image",
]);

const ALLOWED_DATA_ALIGN_VALUES = new Set(["left", "center", "right", "full"]);

const EZ_TOC_SHORTCODE_REGEX = /\[ez-toc(?:\s+[^\]]*)?\]/gi;
const HEADING_TAG_REGEX = /<(h([2-4]))([^>]*)>([\s\S]*?)<\/\1>/gi;

/**
 * Removes legacy WordPress `[ez-toc]` shortcodes before rendering while leaving
 * ordinary editorial square brackets (`[VERIFY]`, `[Company Name]`, etc.) intact.
 */
export function stripEzTocShortcodes(rawHtml: string): string {
  if (!rawHtml) return "";
  return rawHtml.replace(EZ_TOC_SHORTCODE_REGEX, "");
}

/**
 * Validates and normalizes YouTube / YouTube-nocookie embed URLs to canonical HTTPS embed URLs.
 * Rejects non-YouTube domains, arbitrary paths, unsafe schemes, and malformed IDs.
 */
export function normalizeSafeYouTubeEmbedUrl(
  rawSrc: string | null | undefined
): string | null {
  if (!rawSrc || typeof rawSrc !== "string") return null;
  const trimmed = rawSrc.trim();
  if (
    !trimmed ||
    /[\x00-\x1f\x7f\\]/.test(trimmed) ||
    trimmed.startsWith("//")
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  if (parsed.username || parsed.password || parsed.port) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_EMBED_HOSTS.has(host)) {
    return null;
  }

  let videoId: string | null = null;
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    if (segments.length === 1 && YOUTUBE_VIDEO_ID_REGEX.test(segments[0])) {
      videoId = segments[0];
    }
  } else if (
    segments.length === 2 &&
    (segments[0] === "embed" || segments[0] === "shorts") &&
    YOUTUBE_VIDEO_ID_REGEX.test(segments[1])
  ) {
    videoId = segments[1];
  } else if (parsed.pathname === "/watch") {
    const vParam = parsed.searchParams.get("v");
    if (vParam && YOUTUBE_VIDEO_ID_REGEX.test(vParam)) {
      videoId = vParam;
    }
  }

  if (!videoId) {
    return null;
  }

  const embedHost =
    host === "youtube-nocookie.com" || host === "www.youtube-nocookie.com"
      ? "www.youtube-nocookie.com"
      : "www.youtube.com";

  const embedUrl = new URL(`https://${embedHost}/embed/${videoId}`);
  const startRaw =
    parsed.searchParams.get("start") ?? parsed.searchParams.get("t");
  if (startRaw && /^\d{1,5}$/.test(startRaw.trim())) {
    const seconds = Number.parseInt(startRaw.trim(), 10);
    if (seconds > 0 && seconds <= 86400) {
      embedUrl.searchParams.set("start", String(seconds));
    }
  }

  return embedUrl.toString();
}

/**
 * Normalizes and validates image URLs inside imported WordPress and CMS blog HTML.
 * Converts trusted geetauniversity.edu.in / blog.geetauniversity.edu.in blog upload
 * URLs to same-origin `/blog/wp-content/uploads/...` or `/uploads/...` paths, and
 * rejects arbitrary remote domains or unsafe URL schemes.
 */
export function normalizeTrustedBlogImageUrl(
  rawSrc: string | null | undefined
): string | null {
  if (!rawSrc || typeof rawSrc !== "string") return null;
  const trimmed = rawSrc.trim();
  if (
    !trimmed ||
    /[\x00-\x1f\x7f\\]/.test(trimmed) ||
    trimmed.startsWith("//")
  ) {
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("blob:")
  ) {
    return null;
  }

  if (trimmed.startsWith("/")) {
    let pathname: string;
    try {
      const parsed = new URL(trimmed, "https://geetauniversity.edu.in");
      pathname = parsed.pathname;
    } catch {
      return null;
    }
    if (pathname.includes("..")) return null;
    if (
      pathname.startsWith("/blog/wp-content/uploads/") ||
      pathname.startsWith("/uploads/")
    ) {
      return pathname;
    }
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (!TRUSTED_LEGACY_BLOG_HOSTS.has(host)) {
      return null;
    }
    if (parsed.pathname.includes("..")) {
      return null;
    }
    if (parsed.pathname.startsWith("/blog/wp-content/uploads/")) {
      return parsed.pathname;
    }
    if (
      host === "blog.geetauniversity.edu.in" &&
      parsed.pathname.startsWith("/wp-content/uploads/")
    ) {
      return `/blog${parsed.pathname}`;
    }
    if (
      (host === "geetauniversity.edu.in" ||
        host === "www.geetauniversity.edu.in") &&
      parsed.pathname.startsWith("/uploads/")
    ) {
      return parsed.pathname;
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidSafeBlogColor(
  color: string | null | undefined
): boolean {
  if (!color || typeof color !== "string") return false;
  const trimmed = color.trim();
  return (
    SAFE_HEX_COLOR_REGEX.test(trimmed) || SAFE_RGB_COLOR_REGEX.test(trimmed)
  );
}

function filterAllowedClasses(
  rawClass: string | undefined,
  allowedSet: Set<string>
): string | undefined {
  if (!rawClass || typeof rawClass !== "string") return undefined;
  const tokens = rawClass
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => allowedSet.has(t));
  if (tokens.length === 0) return undefined;
  return Array.from(new Set(tokens)).join(" ");
}

function sanitizeImageSrcset(
  rawSrcset: string | undefined
): string | undefined {
  if (!rawSrcset || typeof rawSrcset !== "string") return undefined;
  const cleanedCandidates: string[] = [];

  for (const candidate of rawSrcset.split(",")) {
    const parts = candidate.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) continue;
    const normalizedSrc = normalizeTrustedBlogImageUrl(parts[0]);
    if (!normalizedSrc) continue;
    const descriptor =
      parts[1] && /^(\d+w|\d+(?:\.\d+)?x)$/.test(parts[1])
        ? ` ${parts[1]}`
        : "";
    cleanedCandidates.push(`${normalizedSrc}${descriptor}`);
  }

  return cleanedCandidates.length > 0
    ? cleanedCandidates.join(", ")
    : undefined;
}

function sanitizeNumericDimension(
  val: string | undefined
): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!/^\d{1,5}$/.test(trimmed)) return undefined;
  const num = Number.parseInt(trimmed, 10);
  return num > 0 ? String(num) : undefined;
}

function isSafeLinkHref(href: string | undefined): string | null {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();
  if (
    !trimmed ||
    /[\x00-\x1f\x7f\\]/.test(trimmed) ||
    trimmed.startsWith("//")
  ) {
    return null;
  }
  if (trimmed.startsWith("#")) {
    return /^#[a-zA-Z0-9_\-:.]+$/.test(trimmed) ? trimmed : null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed.includes("..") ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (
      proto === "http:" ||
      proto === "https:"
    ) {
      const host = parsed.hostname.toLowerCase();
      if (
        TRUSTED_LEGACY_BLOG_HOSTS.has(host) &&
        !parsed.username &&
        !parsed.password &&
        !parsed.port
      ) {
        if (parsed.pathname.includes("..")) {
          return null;
        }
        if (host === "blog.geetauniversity.edu.in") {
          const basePath =
            parsed.pathname === "/blog" || parsed.pathname.startsWith("/blog/")
              ? parsed.pathname
              : parsed.pathname === "/"
                ? "/blog"
                : `/blog${parsed.pathname}`;
          return `${basePath}${parsed.search}${parsed.hash}`;
        }
        return `${parsed.pathname || "/"}${parsed.search}${parsed.hash}`;
      }
      return trimmed;
    }
    if (proto === "mailto:" || proto === "tel:") {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

const BLOG_NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "\u2019",
  lsquo: "\u2018",
  rdquo: "\u201D",
  ldquo: "\u201C",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
};

/**
 * Decodes WordPress HTML entities stored in plain-text fields (titles, taxonomy names, SEO tags)
 * in a single pass so React/Next metadata rendering never double-escapes `&amp;` into `&amp;amp;`.
 */
export function decodeBlogHtmlEntities(input: string): string {
  if (!input || !input.includes("&")) return input;
  return input.replace(
    /&([a-z]+|#\d+|#x[0-9a-f]+);/gi,
    (match, token: string) => {
      if (token.startsWith("#x") || token.startsWith("#X")) {
        const code = Number.parseInt(token.slice(2), 16);
        if (
          Number.isFinite(code) &&
          code > 0 &&
          code <= 0x10ffff &&
          !(code >= 0xd800 && code <= 0xdfff)
        ) {
          return String.fromCodePoint(code);
        }
        return match;
      }
      if (token.startsWith("#")) {
        const code = Number.parseInt(token.slice(1), 10);
        if (
          Number.isFinite(code) &&
          code > 0 &&
          code <= 0x10ffff &&
          !(code >= 0xd800 && code <= 0xdfff)
        ) {
          return String.fromCodePoint(code);
        }
        return match;
      }
      const mapped = BLOG_NAMED_HTML_ENTITIES[token.toLowerCase()];
      return mapped !== undefined ? mapped : match;
    }
  );
}

function toHeadingSlug(text: string): string {
  const normalized = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "section";
}

function injectUniqueHeadingIds(sanitizedHtml: string): SanitizedBlogHtmlResult {
  const headings: BlogHeadingItem[] = [];
  const usedIds = new Set<string>();

  const htmlWithIds = sanitizedHtml.replace(
    HEADING_TAG_REGEX,
    (
      fullMatch,
      tagName: string,
      levelStr: string,
      attrsStr: string,
      innerHtml: string
    ) => {
      const plainText = decodeBlogHtmlEntities(
        innerHtml.replace(/<[^>]+>/g, " ")
      )
        .replace(/\s+/g, " ")
        .trim();

      if (!plainText) {
        return fullMatch;
      }

      const baseId = toHeadingSlug(plainText);
      let candidateId = baseId;
      let suffix = 2;
      while (usedIds.has(candidateId)) {
        candidateId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedIds.add(candidateId);

      const level = Number.parseInt(levelStr, 10) as 2 | 3 | 4;
      headings.push({ id: candidateId, text: plainText, level });

      const cleanAttrs = attrsStr.replace(
        /\s+id\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
        ""
      );
      return `<${tagName}${cleanAttrs} id="${candidateId}">${innerHtml}</${tagName}>`;
    }
  );

  return {
    sanitizedHtml: htmlWithIds,
    headings,
  };
}

const ALIGNMENT_STYLE_SPEC = {
  "text-align": [SAFE_TEXT_ALIGN_REGEX],
};

const BLOG_SANITIZER_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "hr",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "b",
    "strong",
    "i",
    "em",
    "u",
    "s",
    "sub",
    "sup",
    "small",
    "mark",
    "span",
    "ul",
    "ol",
    "li",
    "dl",
    "dt",
    "dd",
    "blockquote",
    "pre",
    "code",
    "table",
    "caption",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "a",
    "figure",
    "figcaption",
    "img",
    "div",
    "iframe",
  ],
  allowedAttributes: {
    p: ["style"],
    h1: ["style"],
    h2: ["id", "style"],
    h3: ["id", "style"],
    h4: ["id", "style"],
    h5: ["style"],
    h6: ["style"],
    blockquote: ["style"],
    li: ["style"],
    span: ["style"],
    mark: ["style", "data-color"],
    a: ["href", "title", "target", "rel"],
    th: ["colspan", "rowspan", "scope", "style"],
    td: ["colspan", "rowspan", "style"],
    figure: ["class", "data-align"],
    img: [
      "src",
      "srcset",
      "alt",
      "title",
      "width",
      "height",
      "loading",
      "decoding",
      "class",
      "data-align",
      "style",
    ],
    div: ["class", "data-youtube-video"],
    iframe: [
      "src",
      "title",
      "width",
      "height",
      "allow",
      "allowfullscreen",
      "referrerpolicy",
      "loading",
    ],
  },
  allowedStyles: {
    p: ALIGNMENT_STYLE_SPEC,
    h1: ALIGNMENT_STYLE_SPEC,
    h2: ALIGNMENT_STYLE_SPEC,
    h3: ALIGNMENT_STYLE_SPEC,
    h4: ALIGNMENT_STYLE_SPEC,
    h5: ALIGNMENT_STYLE_SPEC,
    h6: ALIGNMENT_STYLE_SPEC,
    blockquote: ALIGNMENT_STYLE_SPEC,
    li: ALIGNMENT_STYLE_SPEC,
    th: ALIGNMENT_STYLE_SPEC,
    td: ALIGNMENT_STYLE_SPEC,
    span: {
      color: [SAFE_HEX_COLOR_REGEX, SAFE_RGB_COLOR_REGEX],
    },
    mark: {
      "background-color": [SAFE_HEX_COLOR_REGEX, SAFE_RGB_COLOR_REGEX],
      color: [SAFE_HEX_COLOR_REGEX, SAFE_RGB_COLOR_REGEX, /^inherit$/i],
    },
    img: {
      width: [SAFE_IMG_WIDTH_STYLE_REGEX],
      "max-width": [SAFE_MAX_WIDTH_STYLE_REGEX],
    },
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: {
    img: ["http", "https"],
    iframe: ["https"],
  },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  exclusiveFilter: (frame) => {
    if (frame.tag === "img" && !frame.attribs.src) {
      return true;
    }
    if (frame.tag === "iframe" && !frame.attribs.src) {
      return true;
    }
    return false;
  },
  transformTags: {
    a: (tagName, attribs) => {
      const safeHref = isSafeLinkHref(attribs.href);
      const nextAttribs: Record<string, string> = {};
      if (safeHref) {
        nextAttribs.href = safeHref;
      }
      if (attribs.title) {
        nextAttribs.title = attribs.title;
      }

      const isExternalHttp = Boolean(
        safeHref && /^https?:\/\//i.test(safeHref)
      );
      const isBlank = attribs.target === "_blank";
      if (isBlank || isExternalHttp) {
        if (isBlank) {
          nextAttribs.target = "_blank";
        }
        const relTokens = (attribs.rel || "")
          .split(/\s+/)
          .map((t) => t.toLowerCase())
          .filter(Boolean);
        if (!relTokens.includes("noopener")) relTokens.push("noopener");
        if (!relTokens.includes("noreferrer")) relTokens.push("noreferrer");
        nextAttribs.rel = relTokens.join(" ");
      }

      return {
        tagName,
        attribs: nextAttribs,
      };
    },
    mark: (tagName, attribs) => {
      const nextAttribs: Record<string, string> = {};
      if (attribs.style) {
        nextAttribs.style = attribs.style;
      }
      if (attribs["data-color"] && isValidSafeBlogColor(attribs["data-color"])) {
        nextAttribs["data-color"] = attribs["data-color"].trim();
      }
      return { tagName, attribs: nextAttribs };
    },
    figure: (tagName, attribs) => {
      const nextAttribs: Record<string, string> = {};
      const safeClass = filterAllowedClasses(
        attribs.class,
        ALLOWED_IMAGE_AND_FIGURE_CLASSES
      );
      if (safeClass) nextAttribs.class = safeClass;

      const dataAlign = attribs["data-align"]?.trim().toLowerCase();
      if (dataAlign && ALLOWED_DATA_ALIGN_VALUES.has(dataAlign)) {
        nextAttribs["data-align"] = dataAlign;
      }
      return { tagName, attribs: nextAttribs };
    },
    img: (tagName, attribs) => {
      const normalizedSrc = normalizeTrustedBlogImageUrl(attribs.src);
      if (!normalizedSrc) {
        return { tagName, attribs: {} };
      }

      const nextAttribs: Record<string, string> = {
        src: normalizedSrc,
        alt: typeof attribs.alt === "string" ? attribs.alt : "",
        loading: attribs.loading === "eager" ? "eager" : "lazy",
        decoding: "async",
      };

      const safeSrcset = sanitizeImageSrcset(attribs.srcset);
      if (safeSrcset) {
        nextAttribs.srcset = safeSrcset;
      }

      const width = sanitizeNumericDimension(attribs.width);
      const height = sanitizeNumericDimension(attribs.height);
      if (width) nextAttribs.width = width;
      if (height) nextAttribs.height = height;
      if (attribs.title) nextAttribs.title = attribs.title;
      if (attribs.style) nextAttribs.style = attribs.style;

      const safeClass = filterAllowedClasses(
        attribs.class,
        ALLOWED_IMAGE_AND_FIGURE_CLASSES
      );
      if (safeClass) nextAttribs.class = safeClass;

      const dataAlign = attribs["data-align"]?.trim().toLowerCase();
      if (dataAlign && ALLOWED_DATA_ALIGN_VALUES.has(dataAlign)) {
        nextAttribs["data-align"] = dataAlign;
      }

      return {
        tagName,
        attribs: nextAttribs,
      };
    },
    div: (tagName, attribs) => {
      const nextAttribs: Record<string, string> = {};
      if ("data-youtube-video" in attribs) {
        nextAttribs["data-youtube-video"] = "";
      }
      const cls = attribs.class
        ?.split(/\s+/)
        .map((c) => c.trim())
        .filter((c) => c === "gu-youtube-embed");
      if (cls && cls.length > 0) {
        nextAttribs.class = "gu-youtube-embed";
      }
      return { tagName, attribs: nextAttribs };
    },
    iframe: (tagName, attribs) => {
      const safeEmbedUrl = normalizeSafeYouTubeEmbedUrl(attribs.src);
      if (!safeEmbedUrl) {
        const emptyAttribs: sanitizeHtml.Attributes = {};
        return { tagName, attribs: emptyAttribs };
      }

      const width = sanitizeNumericDimension(attribs.width) ?? "640";
      const height = sanitizeNumericDimension(attribs.height) ?? "360";
      const title =
        typeof attribs.title === "string" && attribs.title.trim()
          ? attribs.title.trim().slice(0, 180)
          : "YouTube video player";

      return {
        tagName,
        attribs: {
          src: safeEmbedUrl,
          title,
          width,
          height,
          allow:
            "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
          allowfullscreen: "true",
          referrerpolicy: "strict-origin-when-cross-origin",
          loading: "lazy",
        },
      };
    },
  },
};

/**
 * Dedicated strict HTML sanitizer for blog articles (migrated WordPress HTML and Tiptap CMS HTML).
 * Never mutates or weakens `src/lib/security/htmlSanitizer.ts`.
 * Strips `[ez-toc]`, scripts, event handlers, arbitrary CSS, SVG, and non-YouTube iframes,
 * while strictly allowing validated alignment, hex/rgb colors, image sizing/alignment,
 * and YouTube/YouTube-nocookie embeds, plus deterministic ToC heading IDs.
 */
export function sanitizeBlogHtml(
  dirtyHtml: string | null | undefined
): SanitizedBlogHtmlResult {
  if (!dirtyHtml || typeof dirtyHtml !== "string") {
    return { sanitizedHtml: "", headings: [] };
  }

  const withoutEzToc = stripEzTocShortcodes(dirtyHtml);
  const sanitizedHtml = sanitizeHtml(withoutEzToc, BLOG_SANITIZER_OPTIONS);
  return injectUniqueHeadingIds(sanitizedHtml);
}

/**
 * Sanitizes CMS-authored HTML for database storage without stripping `[ez-toc]`
 * or injecting transient ToC `id` attributes.
 */
export function sanitizeBlogHtmlForStorage(
  dirtyHtml: string | null | undefined
): string {
  if (!dirtyHtml || typeof dirtyHtml !== "string") return "";
  return sanitizeHtml(dirtyHtml, BLOG_SANITIZER_OPTIONS);
}

/**
 * Sanitizes short HTML snippets such as FAQ answer content without generating ToC headings.
 */
export function sanitizeBlogFragmentHtml(
  dirtyHtml: string | null | undefined
): string {
  if (!dirtyHtml || typeof dirtyHtml !== "string") return "";
  return sanitizeHtml(stripEzTocShortcodes(dirtyHtml), BLOG_SANITIZER_OPTIONS);
}
