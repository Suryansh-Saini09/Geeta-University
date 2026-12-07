#!/usr/bin/env node
/**
 * Standalone, read-only SEO URL & Title parity audit script.
 * Compares all pages discovered on OLD_SITE vs NEW_SITE via sitemaps + recursive link crawl.
 *
 * Usage:
 *   node scripts/audit-url-title-parity.mjs
 */

import fs from "node:fs";
import path from "node:path";

function getCliArg(name) {
  const prefix = `--${name}=`;
  const match = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : null;
}

const OLD_SITE = getCliArg("old-site") || "https://geetauniversity.edu.in";
const NEW_SITE = getCliArg("new-site") || "https://mediumspringgreen-buffalo-633359.hostingersite.com";
const VERIFY_CSV = getCliArg("verify-csv");

const CONCURRENCY = 6;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_REDIRECT_HOPS = 5;
const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 750;

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const OUTPUT_DIR = path.resolve(process.cwd(), getCliArg("out-dir") || "audit-reports");
const CSV_PATH = path.join(OUTPUT_DIR, "url-title-parity.csv");
const MD_PATH = path.join(OUTPUT_DIR, "url-title-parity-report.md");

const IGNORED_EXTENSIONS = new Set([
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".svg",
  ".gif",
  ".mp4",
  ".css",
  ".js",
  ".json",
  ".xml",
  ".zip",
  ".doc",
  ".docx",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".mp3",
  ".wav",
  ".avi",
  ".mov",
  ".webm",
]);

const IGNORED_PATH_PREFIXES = ["/_next/", "/wp-content/"];

const TRACKING_PARAMS = new Set(["fbclid", "gclid"]);

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  hellip: "\u2026",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
  bull: "\u2022",
  middot: "\u00B7",
  laquo: "\u00AB",
  raquo: "\u00BB",
  times: "\u00D7",
  divide: "\u00F7",
  deg: "\u00B0",
  plusmn: "\u00B1",
  euro: "\u20AC",
  pound: "\u00A3",
  yen: "\u00A5",
  inr: "\u20B9",
  rsquo2: "\u2019",
};

function decodeHtmlEntities(input) {
  if (!input) return "";
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z0-9]+);/g, (full, entity) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return full;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return full;
    }
    const lower = entity.toLowerCase();
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
      ? NAMED_ENTITIES[lower]
      : full;
  });
}

function normalizeWhitespace(str) {
  return (str || "").replace(/\s+/g, " ").trim();
}

function stripTags(html) {
  if (!html) return "";
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function normalizeHost(hostname) {
  return (hostname || "").toLowerCase().replace(/^www\./, "");
}

function isSameSiteHost(hostname, siteUrl) {
  const targetHost = normalizeHost(new URL(siteUrl).hostname);
  return normalizeHost(hostname) === targetHost;
}

function isKnownAuditHost(hostname) {
  const h = normalizeHost(hostname);
  return (
    h === normalizeHost(new URL(OLD_SITE).hostname) ||
    h === normalizeHost(new URL(NEW_SITE).hostname)
  );
}

function shouldIgnoreRawHref(rawHref) {
  if (!rawHref) return true;
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith("#")) return true;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:") ||
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("sms:")
  ) {
    return true;
  }
  return false;
}

function isNonHtmlPath(pathname) {
  const lowerPath = (pathname || "").toLowerCase();
  for (const prefix of IGNORED_PATH_PREFIXES) {
    if (
      lowerPath.startsWith(prefix) ||
      lowerPath === prefix.slice(0, -1) ||
      lowerPath.includes(prefix)
    ) {
      return true;
    }
  }
  const lastSegment = lowerPath.split("/").pop() || "";
  const dotIdx = lastSegment.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = lastSegment.slice(dotIdx);
    if (IGNORED_EXTENSIONS.has(ext)) {
      return true;
    }
  }
  return false;
}

/**
 * Normalize a URL (or relative reference) against baseUrl.
 * Returns normalized path (e.g. "/about-us" or "/programs?page=2") or null if external/ignored.
 */
function normalizeInternalPath(rawUrl, baseUrl, { allowBothSites = false } = {}) {
  if (shouldIgnoreRawHref(rawUrl)) return null;
  const decoded = decodeHtmlEntities(rawUrl.trim());
  let parsed;
  try {
    parsed = new URL(decoded, baseUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const hostOk = allowBothSites
    ? isKnownAuditHost(parsed.hostname)
    : isSameSiteHost(parsed.hostname, baseUrl);
  if (!hostOk) return null;

  parsed.hash = "";

  // Strip tracking query params (utm_*, fbclid, gclid)
  const keysToDelete = [];
  for (const key of parsed.searchParams.keys()) {
    const lk = key.toLowerCase();
    if (lk.startsWith("utm_") || TRACKING_PARAMS.has(lk)) {
      keysToDelete.push(key);
    }
  }
  for (const key of keysToDelete) {
    parsed.searchParams.delete(key);
  }
  parsed.searchParams.sort();

  let pathname = parsed.pathname || "/";
  // Collapse multiple slashes
  pathname = pathname.replace(/\/{2,}/g, "/");
  if (pathname.length > 1 && pathname.endsWith("/")) {
    pathname = pathname.slice(0, -1);
  }
  if (!pathname.startsWith("/")) {
    pathname = "/" + pathname;
  }

  if (isNonHtmlPath(pathname)) {
    return null;
  }

  const qs = parsed.searchParams.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Normalize a final resolved URL into either a clean internal path (if on siteBase's host)
 * or full URL (if redirected to another domain).
 */
function normalizeFinalResolvedLocation(finalUrl, siteBase) {
  try {
    const parsed = new URL(finalUrl);
    if (isSameSiteHost(parsed.hostname, siteBase)) {
      const p = normalizeInternalPath(finalUrl, siteBase, { allowBothSites: false });
      return p || "/";
    }
    return finalUrl;
  } catch {
    return finalUrl;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchSingleHop(url, acceptHeader) {
  let attempt = 0;
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: acceptHeader,
          "Accept-Language": "en-US,en;q=0.9",
        },
      });

      // Retry once on transient 5xx
      if (res.status >= 500 && attempt < MAX_RETRIES) {
        try {
          await res.body?.cancel();
        } catch {
          // ignore
        }
        attempt++;
        await sleep(RETRY_DELAY_MS);
        continue;
      }

      return res;
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        attempt++;
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Fetch a URL manually following up to MAX_REDIRECT_HOPS redirects.
 * Captures initial HTTP status, final HTTP status, final URL, content-type, and body (if HTML/XML).
 */
async function fetchWithRedirectTrace(
  startUrl,
  { accept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", readBody = true } = {}
) {
  let currentUrl = startUrl;
  let initialStatus = null;
  let finalStatus = null;
  let contentType = "";
  let body = "";
  let error = null;
  let redirectLoop = false;
  const visited = new Set([currentUrl]);

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    let res;
    try {
      res = await fetchSingleHop(currentUrl, accept);
    } catch (err) {
      const isTimeout =
        err?.name === "AbortError" ||
        err?.name === "TimeoutError" ||
        String(err?.message || "").toLowerCase().includes("abort");
      error = isTimeout ? "TIMEOUT" : `NETWORK_ERROR: ${err?.message || err}`;
      if (initialStatus === null) initialStatus = isTimeout ? "TIMEOUT" : "ERR";
      finalStatus = initialStatus;
      break;
    }

    if (initialStatus === null) {
      initialStatus = res.status;
    }
    finalStatus = res.status;
    contentType = res.headers.get("content-type") || "";

    const isRedirect =
      res.status === 301 ||
      res.status === 302 ||
      res.status === 303 ||
      res.status === 307 ||
      res.status === 308;

    if (isRedirect) {
      const location = res.headers.get("location");
      try {
        await res.body?.cancel();
      } catch {
        // ignore
      }
      if (!location) {
        error = "REDIRECT_WITHOUT_LOCATION";
        break;
      }
      if (hop === MAX_REDIRECT_HOPS) {
        redirectLoop = true;
        error = "MAX_REDIRECTS_EXCEEDED";
        break;
      }
      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl).toString();
      } catch {
        error = `INVALID_REDIRECT_URL: ${location}`;
        break;
      }
      if (visited.has(nextUrl)) {
        redirectLoop = true;
        error = "REDIRECT_LOOP";
        break;
      }
      visited.add(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    if (readBody && (contentType.toLowerCase().includes("text/html") || contentType.toLowerCase().includes("xml") || contentType.toLowerCase().includes("text/plain"))) {
      try {
        body = await res.text();
      } catch (err) {
        error = `BODY_READ_ERROR: ${err?.message || err}`;
      }
    } else {
      try {
        await res.body?.cancel();
      } catch {
        // ignore
      }
    }
    break;
  }

  return {
    initialStatus,
    finalStatus,
    finalUrl: currentUrl,
    contentType,
    body,
    error,
    redirectLoop,
    hops: visited.size - 1,
  };
}

function extractHtmlMetadata(html, baseUrl) {
  if (!html) {
    return { title: "", h1: "", canonicalPath: "" };
  }

  // Prefer <title> inside <head> to avoid matching inline <svg><title>...</title></svg>
  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  const headHtml = headMatch ? headMatch[1] : html.replace(/<svg\b[\s\S]*?<\/svg>/gi, " ");
  const titleMatch = headHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? normalizeWhitespace(decodeHtmlEntities(stripTags(titleMatch[1])))
    : "";

  const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1 = h1Match
    ? normalizeWhitespace(decodeHtmlEntities(stripTags(h1Match[1])))
    : "";

  let canonicalPath = "";
  const linkTags = headHtml.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    if (/\brel\s*=\s*(?:["'][^"']*\bcanonical\b[^"']*["']|canonical\b)/i.test(tag)) {
      const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (hrefMatch) {
        const rawCanonical = decodeHtmlEntities(hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? "");
        if (rawCanonical) {
          try {
            const u = new URL(rawCanonical, baseUrl);
            canonicalPath = u.pathname + u.search;
          } catch {
            canonicalPath = rawCanonical;
          }
        }
        break;
      }
    }
  }

  return { title, h1, canonicalPath };
}

function extractInternalLinks(html, pageUrl, siteBase) {
  if (!html) return [];
  const results = [];
  // Match <a ... href="..."> (double, single, or unquoted)
  const anchorRegex = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi;
  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const rawHref = match[1] ?? match[2] ?? match[3] ?? "";
    const normalized = normalizeInternalPath(rawHref, pageUrl, { allowBothSites: false });
    if (normalized) {
      // Ensure it resolves to siteBase
      if (isSameSiteHost(new URL(normalized, siteBase).hostname, siteBase)) {
        results.push(normalized);
      }
    }
  }
  return results;
}

async function runWithConcurrency(items, concurrency, worker) {
  let index = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const current = index++;
      if (current >= items.length) break;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

async function discoverSitemaps(siteBase, label) {
  const candidateSitemaps = new Set([
    `${siteBase}/sitemap.xml`,
    `${siteBase}/sitemap_index.xml`,
  ]);

  // Check robots.txt for Sitemap: entries
  const robotsRes = await fetchWithRedirectTrace(`${siteBase}/robots.txt`, {
    accept: "text/plain,*/*",
    readBody: true,
  });
  if (robotsRes.finalStatus === 200 && robotsRes.body) {
    for (const line of robotsRes.body.split(/\r?\n/)) {
      const m = line.match(/^\s*Sitemap:\s*(.+)$/i);
      if (m && m[1]) {
        const smUrl = m[1].trim();
        try {
          const parsed = new URL(smUrl, siteBase);
          if (isKnownAuditHost(parsed.hostname)) {
            candidateSitemaps.add(`${siteBase}${parsed.pathname}${parsed.search}`);
          }
        } catch {
          // ignore malformed sitemap URL
        }
      }
    }
  }

  const visitedSitemaps = new Set();
  const discoveredSlugs = new Set();
  const queue = Array.from(candidateSitemaps);

  while (queue.length > 0) {
    const smUrl = queue.shift();
    if (visitedSitemaps.has(smUrl)) continue;
    visitedSitemaps.add(smUrl);

    const res = await fetchWithRedirectTrace(smUrl, {
      accept: "application/xml,text/xml,*/*",
      readBody: true,
    });

    if (res.finalStatus !== 200 || !res.body) continue;
    const xml = res.body;

    // Nested sitemaps inside <sitemapindex>
    const sitemapBlocks = xml.match(/<sitemap\b[^>]*>[\s\S]*?<\/sitemap>/gi) || [];
    for (const block of sitemapBlocks) {
      const locMatch = block.match(/<loc>\s*([\s\S]*?)\s*<\/loc>/i);
      if (locMatch) {
        const rawLoc = decodeHtmlEntities(locMatch[1].trim());
        try {
          const parsed = new URL(rawLoc, siteBase);
          if (isKnownAuditHost(parsed.hostname)) {
            const rewritten = `${siteBase}${parsed.pathname}${parsed.search}`;
            if (!visitedSitemaps.has(rewritten)) {
              queue.push(rewritten);
            }
          }
        } catch {
          // ignore
        }
      }
    }

    // Page URLs inside <urlset>
    const urlBlocks = xml.match(/<url\b[^>]*>[\s\S]*?<\/url>/gi) || [];
    for (const block of urlBlocks) {
      const locMatch = block.match(/<loc>\s*([\s\S]*?)\s*<\/loc>/i);
      if (locMatch) {
        const rawLoc = decodeHtmlEntities(locMatch[1].trim());
        const normalized = normalizeInternalPath(rawLoc, siteBase, { allowBothSites: true });
        if (normalized) {
          discoveredSlugs.add(normalized);
        }
      }
    }
  }

  console.log(
    `[${label}] Sitemap discovery: checked ${visitedSitemaps.size} sitemap(s), found ${discoveredSlugs.size} candidate path(s).`
  );
  return discoveredSlugs;
}

async function crawlSite(siteBase, label) {
  const sitemapSlugs = await discoverSitemaps(siteBase, label);

  const visited = new Set();
  const validHtmlSlugs = new Set();
  const queue = ["/"];
  const queued = new Set(["/"]);

  for (const s of sitemapSlugs) {
    if (!queued.has(s)) {
      queued.add(s);
      queue.push(s);
    }
  }

  let processed = 0;
  let active = 0;

  await new Promise((resolve) => {
    const pump = () => {
      while (active < CONCURRENCY && queue.length > 0) {
        const slug = queue.shift();
        if (visited.has(slug)) continue;
        visited.add(slug);
        active++;

        const targetUrl = `${siteBase}${slug}`;
        fetchWithRedirectTrace(targetUrl, { readBody: true })
          .then((res) => {
            processed++;
            const isHtml = res.contentType.toLowerCase().includes("text/html");
            const isFromSitemap = sitemapSlugs.has(slug);

            if (isHtml && !res.error && res.finalStatus >= 200 && res.finalStatus < 400) {
              validHtmlSlugs.add(slug);

              // Also record normalized final path if redirected internally
              if (res.hops > 0) {
                const resolved = normalizeInternalPath(res.finalUrl, siteBase, {
                  allowBothSites: false,
                });
                if (resolved) {
                  validHtmlSlugs.add(resolved);
                }
              }

              const links = extractInternalLinks(res.body, res.finalUrl || targetUrl, siteBase);
              for (const link of links) {
                if (!visited.has(link) && !queued.has(link)) {
                  queued.add(link);
                  queue.push(link);
                }
              }
            } else if (isFromSitemap && (isHtml || res.finalStatus >= 400 || res.error)) {
              // Keep sitemap-declared entries (even if 404/broken) unless definitely non-HTML binary
              if (!res.contentType || isHtml) {
                validHtmlSlugs.add(slug);
              }
            }

            if (processed % 25 === 0 || (queue.length === 0 && active === 1)) {
              console.log(
                `[${label}] Crawl progress: ${processed} fetched | ${validHtmlSlugs.size} HTML pages | ${queue.length} queued`
              );
            }
          })
          .catch(() => {
            processed++;
          })
          .finally(() => {
            active--;
            if (queue.length === 0 && active === 0) {
              resolve();
            } else {
              pump();
            }
          });
      }
      if (queue.length === 0 && active === 0) {
        resolve();
      }
    };
    pump();
  });

  console.log(
    `[${label}] Discovery complete: ${validHtmlSlugs.size} unique HTML page path(s) discovered.`
  );
  return validHtmlSlugs;
}

function normalizeTitleForComparison(text) {
  return normalizeWhitespace(text).toLowerCase();
}

const STOP_WORDS = new Set([
  "geeta",
  "university",
  "panipat",
  "delhi",
  "ncr",
  "haryana",
  "india",
  "the",
  "and",
  "of",
  "in",
  "for",
  "to",
  "a",
  "an",
  "at",
  "on",
  "with",
  "by",
  "from",
  "is",
  "best",
  "top",
]);

function stripBrandSuffix(text) {
  if (!text) return "";
  return text
    .replace(/\s*[\|\-–—:]\s*geeta\s+university.*$/i, "")
    .replace(/\s*[\|\-–—:]\s*gu\b.*$/i, "")
    .trim();
}

function tokenize(text) {
  const cleaned = stripBrandSuffix(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned.split(/\s+/).filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function bigrams(str) {
  const s = stripBrandSuffix(str).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s.length < 2) return s ? [s] : [];
  const res = [];
  for (let i = 0; i < s.length - 1; i++) {
    res.push(s.slice(i, i + 2));
  }
  return res;
}

function diceSimilarity(a, b) {
  const bgA = bigrams(a);
  const bgB = bigrams(b);
  if (bgA.length === 0 || bgB.length === 0) return 0;
  const counts = new Map();
  for (const g of bgA) counts.set(g, (counts.get(g) || 0) + 1);
  let matches = 0;
  for (const g of bgB) {
    const c = counts.get(g) || 0;
    if (c > 0) {
      matches++;
      counts.set(g, c - 1);
    }
  }
  return (2 * matches) / (bgA.length + bgB.length);
}

function jaccardSimilarity(tokensA, tokensB) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function textSimilarity(a, b) {
  const normA = normalizeTitleForComparison(stripBrandSuffix(a));
  const normB = normalizeTitleForComparison(stripBrandSuffix(b));
  if (!normA || !normB) return 0;
  if (normA === normB) return 1.0;

  const tokSim = jaccardSimilarity(tokenize(a), tokenize(b));
  const charSim = diceSimilarity(a, b);
  return 0.6 * tokSim + 0.4 * charSim;
}

function findSuggestedNewSlug(missingRow, newOnlyRows) {
  let bestSlug = "";
  let bestScore = 0;

  for (const candidate of newOnlyRows) {
    const titleScore =
      missingRow.Old_Title && candidate.New_Title
        ? textSimilarity(missingRow.Old_Title, candidate.New_Title)
        : 0;
    const h1Score =
      missingRow.Old_H1 && candidate.New_H1
        ? textSimilarity(missingRow.Old_H1, candidate.New_H1)
        : 0;
    const crossOldTitleNewH1 =
      missingRow.Old_Title && candidate.New_H1
        ? textSimilarity(missingRow.Old_Title, candidate.New_H1)
        : 0;
    const crossOldH1NewTitle =
      missingRow.Old_H1 && candidate.New_Title
        ? textSimilarity(missingRow.Old_H1, candidate.New_Title)
        : 0;

    const contentScore = Math.max(
      titleScore,
      h1Score,
      crossOldTitleNewH1 * 0.9,
      crossOldH1NewTitle * 0.9
    );

    if (contentScore < 0.55) continue;

    // Small slug token tiebreaker
    const slugSim = jaccardSimilarity(
      tokenize(missingRow.Slug),
      tokenize(candidate.Slug)
    );
    const totalScore = contentScore + slugSim * 0.05;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestSlug = candidate.Slug;
    }
  }

  return bestSlug;
}

function classifyRow(slug, oldProbe, newProbe) {
  const oldIs5xxOrErr =
    Boolean(oldProbe.error) ||
    oldProbe.redirectLoop ||
    (typeof oldProbe.initialStatus === "number" && oldProbe.initialStatus >= 500) ||
    (typeof oldProbe.finalStatus === "number" && oldProbe.finalStatus >= 500) ||
    (oldProbe.hops > 0 && typeof oldProbe.finalStatus === "number" && oldProbe.finalStatus >= 400);

  const newIs5xxOrErr =
    Boolean(newProbe.error) ||
    newProbe.redirectLoop ||
    (typeof newProbe.initialStatus === "number" && newProbe.initialStatus >= 500) ||
    (typeof newProbe.finalStatus === "number" && newProbe.finalStatus >= 500) ||
    (newProbe.hops > 0 && typeof newProbe.finalStatus === "number" && newProbe.finalStatus >= 400);

  const oldTitle = oldProbe.meta.title;
  const newTitle = newProbe.meta.title;
  const titleMatchBool =
    oldProbe.finalStatus === 200 &&
    newProbe.finalStatus === 200 &&
    normalizeTitleForComparison(oldTitle) === normalizeTitleForComparison(newTitle);

  if (oldIs5xxOrErr || newIs5xxOrErr) {
    return {
      Status: "ERROR_OR_BROKEN",
      Title_Match: "N/A",
    };
  }

  const oldOk = oldProbe.finalStatus === 200;
  const newOk = newProbe.finalStatus === 200;
  const newRedirectedDifferent =
    (newProbe.initialStatus === 301 ||
      newProbe.initialStatus === 302 ||
      newProbe.initialStatus === 307 ||
      newProbe.initialStatus === 308) &&
    newProbe.finalPath !== slug;

  if (oldOk && newOk && newRedirectedDifferent) {
    return {
      Status: "REDIRECTED_ON_NEW",
      Title_Match: titleMatchBool ? "true" : "false",
    };
  }

  if (oldOk && newOk) {
    return {
      Status: titleMatchBool ? "EXACT_MATCH" : "TITLE_MISMATCH",
      Title_Match: titleMatchBool ? "true" : "false",
    };
  }

  if (oldOk && !newOk) {
    return {
      Status: "MISSING_ON_NEW",
      Title_Match: "N/A",
    };
  }

  if (!oldOk && newOk) {
    return {
      Status: "NEW_ONLY",
      Title_Match: "N/A",
    };
  }

  return {
    Status: "ERROR_OR_BROKEN",
    Title_Match: "N/A",
  };
}

function csvEscape(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function mdEscape(value) {
  const str = String(value ?? "");
  if (!str) return "-";
  return str.replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
}

async function probeSlug(siteBase, slug) {
  const url = `${siteBase}${slug}`;
  const res = await fetchWithRedirectTrace(url, { readBody: true });
  const isHtml = res.contentType.toLowerCase().includes("text/html");
  const meta =
    isHtml && res.body
      ? extractHtmlMetadata(res.body, res.finalUrl || url)
      : { title: "", h1: "", canonicalPath: "" };

  const finalPath = res.error
    ? res.error
    : normalizeFinalResolvedLocation(res.finalUrl || url, siteBase);

  return {
    initialStatus: res.initialStatus,
    finalStatus: res.finalStatus,
    finalPath,
    hops: res.hops,
    error: res.error,
    redirectLoop: res.redirectLoop,
    contentType: res.contentType,
    meta,
  };
}

function buildMarkdownReport(rows, stats) {
  const byStatus = {
    EXACT_MATCH: rows.filter((r) => r.Status === "EXACT_MATCH"),
    TITLE_MISMATCH: rows.filter((r) => r.Status === "TITLE_MISMATCH"),
    REDIRECTED_ON_NEW: rows.filter((r) => r.Status === "REDIRECTED_ON_NEW"),
    MISSING_ON_NEW: rows.filter((r) => r.Status === "MISSING_ON_NEW"),
    NEW_ONLY: rows.filter((r) => r.Status === "NEW_ONLY"),
    ERROR_OR_BROKEN: rows.filter((r) => r.Status === "ERROR_OR_BROKEN"),
  };

  const suggestedCount = byStatus.MISSING_ON_NEW.filter(
    (r) => r.Suggested_New_Slug
  ).length;

  const lines = [];
  lines.push("# Geeta University SEO URL & Title Parity Audit Report");
  lines.push("");
  lines.push(`- **Generated:** ${new Date().toISOString()}`);
  lines.push(`- **OLD_SITE:** ${OLD_SITE} (${stats.oldDiscovered} discovered pages)`);
  lines.push(`- **NEW_SITE:** ${NEW_SITE} (${stats.newDiscovered} discovered pages)`);
  lines.push(`- **Total Unique Slugs Audited:** ${rows.length}`);
  lines.push("");
  lines.push("## Executive Summary");
  lines.push("");
  lines.push("| Status | Count | Share |");
  lines.push("| --- | ---: | ---: |");
  const order = [
    "EXACT_MATCH",
    "TITLE_MISMATCH",
    "REDIRECTED_ON_NEW",
    "MISSING_ON_NEW",
    "NEW_ONLY",
    "ERROR_OR_BROKEN",
  ];
  for (const status of order) {
    const count = byStatus[status].length;
    const pct = rows.length ? ((count / rows.length) * 100).toFixed(1) : "0.0";
    lines.push(`| \`${status}\` | ${count} | ${pct}% |`);
  }
  lines.push("");
  lines.push(
    `- **Smart Rename Suggestions:** ${suggestedCount} of ${byStatus.MISSING_ON_NEW.length} \`MISSING_ON_NEW\` page(s) matched to a \`NEW_ONLY\` candidate.`
  );
  lines.push("");

  // MISSING_ON_NEW
  lines.push(`## MISSING_ON_NEW (${byStatus.MISSING_ON_NEW.length})`);
  lines.push("");
  if (byStatus.MISSING_ON_NEW.length === 0) {
    lines.push("None.");
  } else {
    lines.push(
      "| Slug | Old Status | New Status | Suggested_New_Slug | Old Title | Old H1 |"
    );
    lines.push("| --- | ---: | ---: | --- | --- | --- |");
    for (const r of byStatus.MISSING_ON_NEW) {
      lines.push(
        `| \`${mdEscape(r.Slug)}\` | ${mdEscape(r.Old_HTTP_Status)} | ${mdEscape(r.New_HTTP_Status)} | ${r.Suggested_New_Slug ? `\`${mdEscape(r.Suggested_New_Slug)}\`` : "-"} | ${mdEscape(r.Old_Title)} | ${mdEscape(r.Old_H1)} |`
      );
    }
  }
  lines.push("");

  // TITLE_MISMATCH
  lines.push(`## TITLE_MISMATCH (${byStatus.TITLE_MISMATCH.length})`);
  lines.push("");
  if (byStatus.TITLE_MISMATCH.length === 0) {
    lines.push("None.");
  } else {
    lines.push("| Slug | Old Title | New Title |");
    lines.push("| --- | --- | --- |");
    for (const r of byStatus.TITLE_MISMATCH) {
      lines.push(
        `| \`${mdEscape(r.Slug)}\` | ${mdEscape(r.Old_Title)} | ${mdEscape(r.New_Title)} |`
      );
    }
  }
  lines.push("");

  // REDIRECTED_ON_NEW
  lines.push(`## REDIRECTED_ON_NEW (${byStatus.REDIRECTED_ON_NEW.length})`);
  lines.push("");
  if (byStatus.REDIRECTED_ON_NEW.length === 0) {
    lines.push("None.");
  } else {
    lines.push(
      "| Old Slug | New HTTP Status | New Final Path | Title Match | Old Title | New Title |"
    );
    lines.push("| --- | ---: | --- | --- | --- | --- |");
    for (const r of byStatus.REDIRECTED_ON_NEW) {
      lines.push(
        `| \`${mdEscape(r.Slug)}\` | ${mdEscape(r.New_HTTP_Status)} | \`${mdEscape(r.New_Final_Path)}\` | ${mdEscape(r.Title_Match)} | ${mdEscape(r.Old_Title)} | ${mdEscape(r.New_Title)} |`
      );
    }
  }
  lines.push("");

  // NEW_ONLY
  lines.push(`## NEW_ONLY (${byStatus.NEW_ONLY.length})`);
  lines.push("");
  if (byStatus.NEW_ONLY.length === 0) {
    lines.push("None.");
  } else {
    lines.push("| Slug | Old Status | New Status | New Title | New H1 |");
    lines.push("| --- | ---: | ---: | --- | --- |");
    for (const r of byStatus.NEW_ONLY) {
      lines.push(
        `| \`${mdEscape(r.Slug)}\` | ${mdEscape(r.Old_HTTP_Status)} | ${mdEscape(r.New_HTTP_Status)} | ${mdEscape(r.New_Title)} | ${mdEscape(r.New_H1)} |`
      );
    }
  }
  lines.push("");

  // ERROR_OR_BROKEN
  lines.push(`## ERROR_OR_BROKEN (${byStatus.ERROR_OR_BROKEN.length})`);
  lines.push("");
  if (byStatus.ERROR_OR_BROKEN.length === 0) {
    lines.push("None.");
  } else {
    lines.push(
      "| Slug | Old Status | Old Final Path | New Status | New Final Path |"
    );
    lines.push("| --- | ---: | --- | ---: | --- |");
    for (const r of byStatus.ERROR_OR_BROKEN) {
      lines.push(
        `| \`${mdEscape(r.Slug)}\` | ${mdEscape(r.Old_HTTP_Status)} | \`${mdEscape(r.Old_Final_Path)}\` | ${mdEscape(r.New_HTTP_Status)} | \`${mdEscape(r.New_Final_Path)}\` |`
      );
    }
  }
  lines.push("");

  return lines.join("\n");
}

function parseCsvFile(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const rows = [];
  let row = [];
  let field = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQ = false;
      } else {
        field += c;
      }
    } else {
      if (c === '"') inQ = true;
      else if (c === ",") {
        row.push(field);
        field = "";
      } else if (c === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else if (c !== "\r") {
        field += c;
      }
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const hdr = rows[0] || [];
  return rows.slice(1).map((r) => Object.fromEntries(hdr.map((h, idx) => [h, r[idx] || ""])));
}

async function runVerifyCsvMode(startedAt) {
  const baselineRows = parseCsvFile(path.resolve(process.cwd(), VERIFY_CSV));
  const targetRows = baselineRows.filter(
    (r) =>
      r.Status === "TITLE_MISMATCH" ||
      r.Status === "REDIRECTED_ON_NEW" ||
      (r.Status === "MISSING_ON_NEW" && !r.Slug.startsWith("/sdg"))
  );

  console.log(
    `=== Verification Mode: checking ${targetRows.length} fixed/target slug(s) against ${NEW_SITE} ===`
  );

  let completed = 0;
  const rows = await runWithConcurrency(targetRows, CONCURRENCY, async (base) => {
    const newProbe = await probeSlug(NEW_SITE, base.Slug);
    const oldProbe = {
      initialStatus: Number(base.Old_HTTP_Status) || base.Old_HTTP_Status,
      finalStatus: base.Old_HTTP_Status === "500" ? 500 : 200,
      finalPath: base.Old_Final_Path,
      hops: 0,
      error: null,
      redirectLoop: false,
      meta: { title: base.Old_Title, h1: base.Old_H1, canonicalPath: "" },
    };

    const { Status, Title_Match } = classifyRow(base.Slug, oldProbe, newProbe);
    completed++;
    if (completed % 25 === 0 || completed === targetRows.length) {
      console.log(`[Verify] ${completed}/${targetRows.length}`);
    }

    return {
      Status,
      Slug: base.Slug,
      Old_HTTP_Status: base.Old_HTTP_Status,
      Old_Final_Path: base.Old_Final_Path,
      Old_Title: base.Old_Title,
      New_HTTP_Status: newProbe.initialStatus,
      New_Final_Path: newProbe.finalPath,
      New_Title: newProbe.meta.title,
      Title_Match,
      Suggested_New_Slug: base.Suggested_New_Slug || "",
      Old_H1: base.Old_H1,
      New_H1: newProbe.meta.h1,
    };
  });

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const csvHeaders = [
    "Status",
    "Slug",
    "Old_HTTP_Status",
    "Old_Final_Path",
    "Old_Title",
    "New_HTTP_Status",
    "New_Final_Path",
    "New_Title",
    "Title_Match",
    "Suggested_New_Slug",
    "Old_H1",
    "New_H1",
  ];
  const csvLines = [csvHeaders.join(",")];
  for (const row of rows) {
    csvLines.push(csvHeaders.map((h) => csvEscape(row[h])).join(","));
  }
  fs.writeFileSync(CSV_PATH, csvLines.join("\n") + "\n", "utf8");
  fs.writeFileSync(
    MD_PATH,
    buildMarkdownReport(rows, { oldDiscovered: targetRows.length, newDiscovered: targetRows.length }),
    "utf8"
  );

  const summary = rows.reduce((acc, r) => {
    acc[r.Status] = (acc[r.Status] || 0) + 1;
    return acc;
  }, {});
  console.log(`\nVerification finished in ${((Date.now() - startedAt) / 1000).toFixed(1)}s.`);
  console.log("Summary:", summary);
}

async function main() {
  const startedAt = Date.now();
  if (VERIFY_CSV) {
    await runVerifyCsvMode(startedAt);
    return;
  }
  console.log("=== Step 1: Discovering URLs on OLD_SITE and NEW_SITE ===");
  const [oldSlugs, newSlugs] = await Promise.all([
    crawlSite(OLD_SITE, "OLD_SITE"),
    crawlSite(NEW_SITE, "NEW_SITE"),
  ]);

  const unionSlugs = Array.from(new Set([...oldSlugs, ...newSlugs])).sort((a, b) =>
    a.localeCompare(b)
  );

  console.log(
    `\n=== Step 2: Cross-checking ${unionSlugs.length} unique slug(s) across both sites ===`
  );

  let completed = 0;
  const rows = await runWithConcurrency(unionSlugs, CONCURRENCY, async (slug) => {
    const [oldProbe, newProbe] = await Promise.all([
      probeSlug(OLD_SITE, slug),
      probeSlug(NEW_SITE, slug),
    ]);

    const { Status, Title_Match } = classifyRow(slug, oldProbe, newProbe);

    completed++;
    if (completed % 25 === 0 || completed === unionSlugs.length) {
      console.log(
        `[Parity Check] ${completed}/${unionSlugs.length} (${Math.round((completed / unionSlugs.length) * 100)}%)`
      );
    }

    return {
      Status,
      Slug: slug,
      Old_HTTP_Status: oldProbe.initialStatus,
      Old_Final_Path: oldProbe.finalPath,
      Old_Title: oldProbe.meta.title,
      New_HTTP_Status: newProbe.initialStatus,
      New_Final_Path: newProbe.finalPath,
      New_Title: newProbe.meta.title,
      Title_Match,
      Suggested_New_Slug: "",
      Old_H1: oldProbe.meta.h1,
      New_H1: newProbe.meta.h1,
    };
  });

  console.log("\n=== Step 3: Running Smart Slug Rename Detection ===");
  const newOnlyRows = rows.filter((r) => r.Status === "NEW_ONLY");
  let renameMatches = 0;
  for (const row of rows) {
    if (row.Status === "MISSING_ON_NEW") {
      const suggestion = findSuggestedNewSlug(row, newOnlyRows);
      if (suggestion) {
        row.Suggested_New_Slug = suggestion;
        renameMatches++;
      }
    }
  }
  console.log(`Matched ${renameMatches} MISSING_ON_NEW slug(s) to NEW_ONLY candidates.`);

  console.log("\n=== Step 4: Writing Reports ===");
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const csvHeaders = [
    "Status",
    "Slug",
    "Old_HTTP_Status",
    "Old_Final_Path",
    "Old_Title",
    "New_HTTP_Status",
    "New_Final_Path",
    "New_Title",
    "Title_Match",
    "Suggested_New_Slug",
    "Old_H1",
    "New_H1",
  ];
  const csvLines = [csvHeaders.join(",")];
  for (const row of rows) {
    csvLines.push(csvHeaders.map((h) => csvEscape(row[h])).join(","));
  }
  fs.writeFileSync(CSV_PATH, csvLines.join("\n") + "\n", "utf8");

  const mdContent = buildMarkdownReport(rows, {
    oldDiscovered: oldSlugs.size,
    newDiscovered: newSlugs.size,
  });
  fs.writeFileSync(MD_PATH, mdContent, "utf8");

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`\nAudit finished in ${elapsedSec}s.`);
  console.log(`CSV Report: ${CSV_PATH}`);
  console.log(`Markdown Report: ${MD_PATH}`);

  const summary = rows.reduce((acc, r) => {
    acc[r.Status] = (acc[r.Status] || 0) + 1;
    return acc;
  }, {});
  console.log("\nSummary:", summary);
}

main().catch((err) => {
  console.error("Fatal audit error:", err);
  process.exit(1);
});
