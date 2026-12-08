#!/usr/bin/env node
/**
 * Pillar 1 & Pillar 2: Read-Only Live Pre-Cutover Deep Audit
 * Compares OLD_SITE (https://geetauniversity.edu.in) vs NEW_SITE (https://mediumspringgreen-buffalo-633359.hostingersite.com)
 *
 * Outputs into audit-reports/full-cutover-audit/:
 *   - 01-url-title-parity.csv
 *   - 02-broken-and-legacy-assets.csv
 *   - 03-old-vs-new-documents-parity.csv
 *   - raw-crawl-summary.json
 */

import fs from "node:fs";
import path from "node:path";
import { parseDocument } from "htmlparser2";

const OLD_SITE = "https://geetauniversity.edu.in";
const NEW_SITE = "https://mediumspringgreen-buffalo-633359.hostingersite.com";

const CONCURRENCY = 6;
const TIMEOUT_MS = 15000;
const RETRIES = 1;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const OUT_DIR = path.join(process.cwd(), "audit-reports", "full-cutover-audit");

const NON_HTML_EXT_RE =
  /\.(pdf|jpe?g|png|webp|svg|gif|avif|ico|mp4|webm|mov|css|js|mjs|json|xml|zip|rar|7z|docx?|xlsx?|csv|pptx?)(\?|$)/i;
const DOC_VIDEO_EXT_RE =
  /\.(pdf|xlsx?|csv|docx?|pptx?|zip|mp4|webm)(\?|$)/i;
const DOC_EXT_RE = /\.(pdf|xlsx?|csv|docx?|pptx?|zip)(\?|$)/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|svg|gif|avif|ico)(\?|$)/i;

const SEED_SLUGS = [
  "/",
  "/about-us",
  "/about-geeta-university",
  "/admissions",
  "/institutional-social-responsibility",
  "/leadership",
  "/map",
  "/national-and-international-conferences",
  "/skill-centre",
  "/technical-events",
  "/vision-and-mission",
  "/gu-incubator",
  "/incubator",
  "/incubation",
  "/iedc",
  "/sdg",
  "/phd",
  "/phd-commerce",
  "/phd-management",
  "/phd-forensic-science",
  "/phd-pharmacy",
  "/phd-nutrition-and-dietetics",
  "/phd-cse",
  "/phd-computer-application",
  "/phd-agriculture",
  "/phd-political-science",
  "/phd-psychology",
  "/phd-law",
  "/programs/school-of-commerce-and-business-management",
  "/programs/school-of-commerce-and-business-management/mba-ai-for-business",
  "/programs/school-of-commerce-and-business-management/mba-digital-marketing",
  "/programs/school-of-commerce-and-business-management/mba-entrepreneurship-family-business",
  "/programs/school-of-commerce-and-business-management/mba-finance",
  "/programs/school-of-commerce-and-business-management/mba-human-resource-management",
  "/programs/school-of-commerce-and-business-management/mba-marketing",
  "/programs/school-of-commerce-and-business-management/mba-supply-chain-management-and-logistics",
  "/programs/school-of-commerce-and-business-management/mba-pharmaceutical-management",
];

function decodeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function cleanText(str) {
  return decodeHtml(str || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function csvCell(val) {
  const s = val == null ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(headers.map((h) => csvCell(r[h])).join(","));
  }
  fs.writeFileSync(filePath, lines.join("\n"), "utf-8");
}

function normalizePath(rawHref, origin) {
  if (!rawHref || typeof rawHref !== "string") return null;
  const trimmed = rawHref.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("data:")
  ) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(trimmed, origin);
  } catch {
    return null;
  }

  if (parsed.origin !== origin) return null;

  // Strip tracking query params
  for (const k of Array.from(parsed.searchParams.keys())) {
    if (
      k.startsWith("utm_") ||
      k === "fbclid" ||
      k === "gclid" ||
      k === "mc_cid" ||
      k === "mc_eid"
    ) {
      parsed.searchParams.delete(k);
    }
  }

  let p = parsed.pathname || "/";
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);

  if (
    p.startsWith("/_next") ||
    p.startsWith("/api/") ||
    p.startsWith("/admin") ||
    p.startsWith("/wp-content") ||
    p.startsWith("/uploads") ||
    NON_HTML_EXT_RE.test(p)
  ) {
    return null;
  }

  const qs = parsed.searchParams.toString();
  return qs ? `${p}?${qs}` : p;
}

async function fetchWithRetry(url, opts = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        ...opts,
        headers: {
          "user-agent": USER_AGENT,
          accept: opts.accept || "*/*",
          ...(opts.headers || {}),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRIES) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

async function fetchPageWithChain(baseUrl, slug) {
  let currentUrl = `${baseUrl}${slug}`;
  const chain = [];
  let firstStatus = null;
  let finalRes = null;

  for (let hop = 0; hop < 6; hop++) {
    let res;
    try {
      res = await fetchWithRetry(currentUrl, {
        redirect: "manual",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      });
    } catch (err) {
      return {
        status: 0,
        finalStatus: 0,
        redirectChain: chain.join(" -> "),
        finalUrl: currentUrl,
        finalPath: slug,
        contentType: "",
        html: "",
        error: err?.message || String(err),
      };
    }

    if (firstStatus === null) firstStatus = res.status;

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      chain.push(`${res.status}:${loc || "?"}`);
      if (!loc) {
        finalRes = res;
        break;
      }
      try {
        currentUrl = new URL(loc, currentUrl).toString();
      } catch {
        finalRes = res;
        break;
      }
      continue;
    }

    finalRes = res;
    break;
  }

  const contentType = finalRes?.headers?.get("content-type") || "";
  const html =
    finalRes && contentType.includes("text/html") ? await finalRes.text() : "";

  let finalPath = slug;
  try {
    const u = new URL(currentUrl);
    finalPath = u.pathname.length > 1 && u.pathname.endsWith("/")
      ? u.pathname.slice(0, -1)
      : u.pathname || "/";
    if (u.origin !== baseUrl) {
      finalPath = currentUrl;
    }
  } catch {}

  return {
    status: firstStatus ?? 0,
    finalStatus: finalRes?.status ?? 0,
    redirectChain: chain.join(" -> "),
    finalUrl: currentUrl,
    finalPath,
    contentType,
    html,
    error: null,
  };
}

function getNodeText(node) {
  if (!node) return "";
  if (node.type === "text") return node.data || "";
  if (!Array.isArray(node.children)) return "";
  return node.children.map(getNodeText).join(" ");
}

function walkNode(node, fn) {
  if (!node) return;
  const cont = fn(node);
  if (cont === false) return;
  if (Array.isArray(node.children)) {
    for (const c of node.children) walkNode(c, fn);
  }
}

function resolveMaybeUrl(raw, pageOrigin, pageUrl) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = decodeHtml(raw).trim().replace(/^['"]|['"]$/g, "");
  if (
    !trimmed ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("#")
  ) {
    return "";
  }
  try {
    return new URL(trimmed, pageUrl || pageOrigin).toString();
  } catch {
    return "";
  }
}

function parseSrcsetUrls(srcset, pageOrigin, pageUrl) {
  const out = [];
  if (!srcset) return out;
  for (const part of srcset.split(",")) {
    const u = part.trim().split(/\s+/)[0];
    const resolved = resolveMaybeUrl(u, pageOrigin, pageUrl);
    if (resolved) out.push(resolved);
  }
  return out;
}

function extractCssUrls(styleStr, pageOrigin, pageUrl) {
  const out = [];
  if (!styleStr) return out;
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let m;
  while ((m = re.exec(styleStr)) !== null) {
    const resolved = resolveMaybeUrl(m[2], pageOrigin, pageUrl);
    if (resolved) out.push(resolved);
  }
  return out;
}

function analyzeHtml(html, siteOrigin, pageUrl) {
  const doc = parseDocument(html);
  let title = "";
  let description = "";
  let canonical = "";
  let ogUrl = "";
  let ogImage = "";
  let h1 = "";

  const internalLinks = new Set();
  const images = new Set();
  const documents = new Set();
  const videosAndFrames = new Set();

  const recordImg = (raw) => {
    const resolved = resolveMaybeUrl(raw, siteOrigin, pageUrl);
    if (!resolved) return;
    images.add(resolved);
  };

  walkNode(doc, (node) => {
    if (node.type !== "tag") return;
    const tag = node.name.toLowerCase();
    const attrs = node.attribs || {};

    if (tag === "title" && !title) {
      title = cleanText(getNodeText(node));
    } else if (tag === "h1" && !h1) {
      h1 = cleanText(getNodeText(node));
    } else if (tag === "meta") {
      const name = (attrs.name || "").toLowerCase();
      const prop = (attrs.property || "").toLowerCase();
      const content = cleanText(attrs.content || "");
      if (name === "description" && content) description = content;
      if (prop === "og:url" && content) ogUrl = content;
      if (prop === "og:image" && content) {
        ogImage = content;
        recordImg(content);
      }
    } else if (tag === "link") {
      const rel = (attrs.rel || "").toLowerCase();
      const href = attrs.href || "";
      if (rel.includes("canonical") && href) canonical = cleanText(href);
      if (rel.includes("icon") && href) recordImg(href);
    }

    if (attrs.style) {
      for (const u of extractCssUrls(attrs.style, siteOrigin, pageUrl)) {
        if (IMAGE_EXT_RE.test(u) || u.includes("/uploads/") || u.includes("/_next/image")) {
          images.add(u);
        }
      }
    }

    if (tag === "img") {
      for (const attr of ["src", "data-src", "data-lazy-src", "data-original"]) {
        if (attrs[attr]) recordImg(attrs[attr]);
      }
      for (const ss of [attrs.srcset, attrs["data-srcset"]]) {
        for (const u of parseSrcsetUrls(ss, siteOrigin, pageUrl)) {
          images.add(u);
        }
      }
    } else if (tag === "source") {
      if (attrs.src) {
        const u = resolveMaybeUrl(attrs.src, siteOrigin, pageUrl);
        if (u) {
          if (DOC_VIDEO_EXT_RE.test(u)) videosAndFrames.add(u);
          else images.add(u);
        }
      }
      for (const u of parseSrcsetUrls(attrs.srcset, siteOrigin, pageUrl)) {
        images.add(u);
      }
    } else if (tag === "video") {
      if (attrs.src) {
        const u = resolveMaybeUrl(attrs.src, siteOrigin, pageUrl);
        if (u) videosAndFrames.add(u);
      }
      if (attrs.poster) recordImg(attrs.poster);
    } else if (tag === "iframe") {
      const src = resolveMaybeUrl(attrs.src || attrs["data-src"], siteOrigin, pageUrl);
      if (src) videosAndFrames.add(src);
    } else if (tag === "a" && attrs.href) {
      const resolved = resolveMaybeUrl(attrs.href, siteOrigin, pageUrl);
      if (resolved) {
        if (DOC_EXT_RE.test(resolved)) {
          documents.add(resolved);
        } else if (/\.(mp4|webm)(\?|$)/i.test(resolved)) {
          videosAndFrames.add(resolved);
        } else {
          const norm = normalizePath(resolved, siteOrigin);
          if (norm) internalLinks.add(norm);
        }
      }
    }
  });

  // Unwrap Next.js image proxy `/_next/image?url=...` to the underlying origin image URL
  // so every unique source image is validated once rather than across 10 srcset widths.
  const cleanImages = [];
  for (const imgUrl of images) {
    try {
      const u = new URL(imgUrl);
      if (u.pathname === "/_next/image" && u.searchParams.get("url")) {
        const inner = resolveMaybeUrl(u.searchParams.get("url"), siteOrigin, pageUrl);
        if (inner) cleanImages.push(inner);
        continue;
      }
    } catch {}
    cleanImages.push(imgUrl);
  }

  // Check staging/localhost leakage in rendered HTML
  const stagingLeakInHtml =
    html.includes("mediumspringgreen-buffalo-633359.hostingersite.com") ||
    /https?:\/\/localhost(?::\d+)?/i.test(html);
  const canonicalLeaksStaging =
    canonical.includes("mediumspringgreen-buffalo-633359.hostingersite.com") ||
    canonical.includes("localhost");
  const ogUrlLeaksStaging =
    ogUrl.includes("mediumspringgreen-buffalo-633359.hostingersite.com") ||
    ogUrl.includes("localhost");
  const ogImageLeaksStaging =
    ogImage.includes("mediumspringgreen-buffalo-633359.hostingersite.com") ||
    ogImage.includes("localhost");

  return {
    title,
    description,
    canonical,
    ogUrl,
    ogImage,
    h1,
    internalLinks: Array.from(internalLinks),
    images: Array.from(new Set(cleanImages)),
    documents: Array.from(documents),
    videosAndFrames: Array.from(videosAndFrames),
    stagingLeakInHtml,
    canonicalLeaksStaging,
    ogUrlLeaksStaging,
    ogImageLeaksStaging,
  };
}

async function discoverSitemaps(origin) {
  const discoveredSitemaps = new Set();
  const visitedSitemaps = new Set();
  const pageUrls = new Set();

  // Check robots.txt
  let robotsText = "";
  try {
    const r = await fetchWithRetry(`${origin}/robots.txt`);
    if (r.ok) {
      robotsText = await r.text();
      for (const m of robotsText.matchAll(/^Sitemap:\s*(.+)$/gim)) {
        let sm = m[1].trim();
        try {
          const u = new URL(sm);
          if (origin === NEW_SITE && u.origin === OLD_SITE) {
            sm = `${NEW_SITE}${u.pathname}${u.search}`;
          }
        } catch {}
        discoveredSitemaps.add(sm);
      }
    }
  } catch {}

  for (const def of ["/sitemap.xml", "/sitemap_index.xml"]) {
    discoveredSitemaps.add(`${origin}${def}`);
  }

  const queue = Array.from(discoveredSitemaps);
  const rawSitemapLocs = [];

  while (queue.length > 0) {
    const smUrl = queue.shift();
    if (!smUrl || visitedSitemaps.has(smUrl)) continue;
    visitedSitemaps.add(smUrl);

    try {
      const res = await fetchWithRetry(smUrl);
      if (!res.ok) continue;
      const xml = await res.text();
      const locs = [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map((m) =>
        cleanText(m[1])
      );
      if (/<sitemapindex/i.test(xml)) {
        for (const l of locs) {
          let nextSm = l;
          try {
            const u = new URL(l);
            if (origin === NEW_SITE && u.origin === OLD_SITE) {
              nextSm = `${NEW_SITE}${u.pathname}${u.search}`;
            }
          } catch {}
          queue.push(nextSm);
        }
      } else {
        for (const l of locs) {
          rawSitemapLocs.push(l);
          const norm =
            normalizePath(l, origin) ??
            (origin === NEW_SITE ? normalizePath(l, OLD_SITE) : null);
          if (norm) pageUrls.add(norm);
        }
      }
    } catch {}
  }

  return {
    robotsText,
    visitedSitemaps: Array.from(visitedSitemaps),
    rawSitemapLocs,
    pageUrls,
  };
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      await worker(items[current], current);
    }
  });
  await Promise.all(runners);
}

async function crawlSite(origin, label, initialSet) {
  const discovered = new Set(initialSet);
  for (const s of SEED_SLUGS) discovered.add(s);

  const visited = new Set();
  const queue = Array.from(discovered);
  const pageData = new Map();

  let processed = 0;
  async function worker() {
    while (true) {
      const next = queue.shift();
      if (!next) return;
      if (visited.has(next)) continue;
      visited.add(next);

      const res = await fetchPageWithChain(origin, next);
      processed++;
      if (processed % 50 === 0) {
        console.log(
          `[${label}] crawled=${processed} queued=${queue.length} discovered=${discovered.size}`
        );
      }

      if (res.html) {
        const parsed = analyzeHtml(res.html, origin, res.finalUrl);
        pageData.set(next, { ...res, parsed });
        if (res.finalStatus === 200) {
          for (const link of parsed.internalLinks) {
            if (!discovered.has(link) && !link.includes("?")) {
              discovered.add(link);
              queue.push(link);
            }
          }
        }
      } else {
        pageData.set(next, { ...res, parsed: null });
      }
    }
  }

  // BFS batches so workers don't exit prematurely while queue is growing
  while (queue.length > 0) {
    const batch = queue.splice(0, queue.length);
    await runPool(batch, CONCURRENCY, async (slug) => {
      if (visited.has(slug)) return;
      visited.add(slug);

      const res = await fetchPageWithChain(origin, slug);
      processed++;
      if (processed % 50 === 0) {
        console.log(
          `[${label}] crawled=${processed} pending=${queue.length} discovered=${discovered.size}`
        );
      }

      if (res.html) {
        const parsed = analyzeHtml(res.html, origin, res.finalUrl);
        pageData.set(slug, { ...res, parsed });
        if (res.finalStatus === 200) {
          for (const link of parsed.internalLinks) {
            if (!discovered.has(link) && !link.includes("?")) {
              discovered.add(link);
              queue.push(link);
            }
          }
        }
      } else {
        pageData.set(slug, { ...res, parsed: null });
      }
    });
  }

  console.log(`[${label}] finished crawl: ${visited.size} paths inspected.`);
  return { discovered, pageData };
}

async function checkResourceStatus(url) {
  try {
    let res = await fetchWithRetry(url, { method: "HEAD", redirect: "follow" });
    if (res.status === 405 || res.status === 501) {
      res = await fetchWithRetry(url, {
        method: "GET",
        redirect: "follow",
        headers: { range: "bytes=0-1024" },
      });
    }
    return {
      url,
      status: res.status,
      contentType: res.headers.get("content-type") || "",
      finalUrl: res.url,
    };
  } catch (err) {
    return {
      url,
      status: 0,
      contentType: "",
      finalUrl: url,
      error: err?.message || String(err),
    };
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log("=== Pillar 1 & 2: Pre-Cutover Deep Crawl ===\n");

  console.log("1. Discovering sitemaps & robots.txt...");
  const [oldSm, newSm] = await Promise.all([
    discoverSitemaps(OLD_SITE),
    discoverSitemaps(NEW_SITE),
  ]);
  console.log(
    `   OLD sitemaps=${oldSm.visitedSitemaps.length} locs=${oldSm.rawSitemapLocs.length} htmlPaths=${oldSm.pageUrls.size}`
  );
  console.log(
    `   NEW sitemaps=${newSm.visitedSitemaps.length} locs=${newSm.rawSitemapLocs.length} htmlPaths=${newSm.pageUrls.size}`
  );

  console.log("\n2. Crawling OLD_SITE & NEW_SITE...");
  const [oldCrawl, newCrawl] = await Promise.all([
    crawlSite(OLD_SITE, "OLD", oldSm.pageUrls),
    crawlSite(NEW_SITE, "NEW", newSm.pageUrls),
  ]);

  const unionSlugs = Array.from(
    new Set([...oldCrawl.discovered, ...newCrawl.discovered])
  )
    .filter((s) => !s.includes("?"))
    .sort();
  console.log(`\n3. Union of unique clean slugs: ${unionSlugs.length}`);

  // Ensure every slug in union is fetched on both sites if not already visited
  const missingOnOld = unionSlugs.filter((s) => !oldCrawl.pageData.has(s));
  const missingOnNew = unionSlugs.filter((s) => !newCrawl.pageData.has(s));
  console.log(
    `   Cross-checking remaining union slugs: OLD=${missingOnOld.length}, NEW=${missingOnNew.length}`
  );

  await Promise.all([
    runPool(missingOnOld, CONCURRENCY, async (slug) => {
      const res = await fetchPageWithChain(OLD_SITE, slug);
      const parsed = res.html ? analyzeHtml(res.html, OLD_SITE, res.finalUrl) : null;
      oldCrawl.pageData.set(slug, { ...res, parsed });
    }),
    runPool(missingOnNew, CONCURRENCY, async (slug) => {
      const res = await fetchPageWithChain(NEW_SITE, slug);
      const parsed = res.html ? analyzeHtml(res.html, NEW_SITE, res.finalUrl) : null;
      newCrawl.pageData.set(slug, { ...res, parsed });
    }),
  ]);

  // Build 01-url-title-parity.csv
  console.log("\n4. Computing parity & SEO hygiene report...");
  const parityRows = [];
  const statusCounts = {};

  for (const slug of unionSlugs) {
    const o = oldCrawl.pageData.get(slug);
    const n = newCrawl.pageData.get(slug);

    const oStatus = o?.status ?? 0;
    const nStatus = n?.status ?? 0;
    const oFinal = o?.finalPath ?? slug;
    const nFinal = n?.finalPath ?? slug;
    const oTitle = o?.parsed?.title || "";
    const nTitle = n?.parsed?.title || "";
    const oH1 = o?.parsed?.h1 || "";
    const nH1 = n?.parsed?.h1 || "";
    const oCanon = o?.parsed?.canonical || "";
    const nCanon = n?.parsed?.canonical || "";

    let parityStatus = "UNKNOWN";
    if (nStatus >= 500 || oStatus >= 500 || nStatus === 0 || oStatus === 0) {
      parityStatus = "ERROR_OR_BROKEN";
    } else if (oStatus === 200 && nStatus === 404) {
      parityStatus = "MISSING_ON_NEW";
    } else if (oStatus === 404 && nStatus === 200) {
      parityStatus = "NEW_ONLY";
    } else if (
      oStatus === 200 &&
      [301, 302, 307, 308].includes(nStatus)
    ) {
      parityStatus = "REDIRECTED_ON_NEW";
    } else if (
      [301, 302, 307, 308].includes(oStatus) &&
      nStatus === 200
    ) {
      parityStatus = "REDIRECTED_ON_OLD";
    } else if (oStatus === 200 && nStatus === 200) {
      parityStatus = oTitle === nTitle ? "EXACT_MATCH" : "TITLE_MISMATCH";
    } else if (oStatus >= 300 && oStatus < 400 && nStatus >= 300 && nStatus < 400) {
      parityStatus = "BOTH_REDIRECT";
    } else if (oStatus === 404 && nStatus === 404) {
      parityStatus = "BOTH_404";
    }

    statusCounts[parityStatus] = (statusCounts[parityStatus] || 0) + 1;

    parityRows.push({
      Slug: slug,
      Parity_Status: parityStatus,
      Old_HTTP_Status: oStatus,
      Old_Final_Status: o?.finalStatus ?? 0,
      Old_Redirect_Chain: o?.redirectChain || "",
      Old_Final_Path: oFinal,
      New_HTTP_Status: nStatus,
      New_Final_Status: n?.finalStatus ?? 0,
      New_Redirect_Chain: n?.redirectChain || "",
      New_Final_Path: nFinal,
      Old_Title: oTitle,
      New_Title: nTitle,
      Title_Exact_Match: oTitle === nTitle ? "YES" : "NO",
      Old_H1: oH1,
      New_H1: nH1,
      Old_Meta_Description: o?.parsed?.description || "",
      New_Meta_Description: n?.parsed?.description || "",
      Old_Canonical: oCanon,
      New_Canonical: nCanon,
      Canonical_Leaks_Staging: n?.parsed?.canonicalLeaksStaging ? "YES" : "NO",
      OG_Leaks_Staging:
        n?.parsed?.ogUrlLeaksStaging || n?.parsed?.ogImageLeaksStaging
          ? "YES"
          : "NO",
      HTML_Contains_Staging_Domain: n?.parsed?.stagingLeakInHtml ? "YES" : "NO",
    });
  }

  writeCsv(
    path.join(OUT_DIR, "01-url-title-parity.csv"),
    [
      "Slug",
      "Parity_Status",
      "Old_HTTP_Status",
      "Old_Final_Status",
      "Old_Redirect_Chain",
      "Old_Final_Path",
      "New_HTTP_Status",
      "New_Final_Status",
      "New_Redirect_Chain",
      "New_Final_Path",
      "Old_Title",
      "New_Title",
      "Title_Exact_Match",
      "Old_H1",
      "New_H1",
      "Old_Meta_Description",
      "New_Meta_Description",
      "Old_Canonical",
      "New_Canonical",
      "Canonical_Leaks_Staging",
      "OG_Leaks_Staging",
      "HTML_Contains_Staging_Domain",
    ],
    parityRows
  );

  // Pillar 2: Collect all images, documents, videos/iframes & internal links on NEW_SITE (HTTP 200 pages)
  console.log("\n5. Extracting and checking all NEW_SITE assets & internal links...");
  const assetSourceMap = new Map(); // assetUrl -> { kind, pages: Set }
  const legacyHotlinkRows = [];
  const internalLinkSourceMap = new Map(); // targetSlug -> Set(sourceSlugs)

  for (const [slug, page] of newCrawl.pageData.entries()) {
    if (page.finalStatus !== 200 || !page.parsed) continue;
    const p = page.parsed;

    const recordAsset = (url, kind) => {
      if (!assetSourceMap.has(url)) {
        assetSourceMap.set(url, { kind, pages: new Set() });
      }
      assetSourceMap.get(url).pages.add(slug);

      if (
        url.startsWith(`${OLD_SITE}/uploads/`) ||
        url.startsWith(`${OLD_SITE}/wp-content/`) ||
        (url.startsWith(`${OLD_SITE}/`) &&
          (IMAGE_EXT_RE.test(url) || DOC_VIDEO_EXT_RE.test(url)))
      ) {
        legacyHotlinkRows.push({
          Issue_Type: "LEGACY_OLD_DOMAIN_HOTLINK",
          Asset_Kind: kind,
          Asset_URL: url,
          HTTP_Status: "HOTLINK_TO_OLD_SITE",
          Content_Type: "",
          Source_Pages: slug,
          Notes: "Breaks or stays external/stale when DNS switches; must migrate locally",
        });
      }
    };

    for (const img of p.images) recordAsset(img, "IMAGE");
    for (const doc of p.documents) recordAsset(doc, "DOCUMENT");
    for (const vid of p.videosAndFrames) {
      if (/\.(mp4|webm)(\?|$)/i.test(vid)) recordAsset(vid, "VIDEO");
    }
    for (const target of p.internalLinks) {
      const cleanT = target.split("?")[0];
      if (!internalLinkSourceMap.has(cleanT)) {
        internalLinkSourceMap.set(cleanT, new Set());
      }
      internalLinkSourceMap.get(cleanT).add(slug);
    }
  }

  // Deduplicate legacy hotlinks by URL + Source_Pages grouped
  const hotlinkByUrl = new Map();
  for (const r of legacyHotlinkRows) {
    if (!hotlinkByUrl.has(r.Asset_URL)) {
      hotlinkByUrl.set(r.Asset_URL, {
        ...r,
        pages: new Set([r.Source_Pages]),
      });
    } else {
      hotlinkByUrl.get(r.Asset_URL).pages.add(r.Source_Pages);
    }
  }

  // Validate all unique internal URLs on NEW_SITE (skipping youtube/google maps/external CDNs only for broken check, check all site + same-host images/docs/videos)
  const urlsToCheck = Array.from(assetSourceMap.keys()).filter((u) => {
    try {
      const parsed = new URL(u);
      return (
        parsed.origin === NEW_SITE ||
        parsed.origin === OLD_SITE ||
        u.includes("hostingersite.com")
      );
    } catch {
      return false;
    }
  });

  console.log(
    `   Validating ${urlsToCheck.length} NEW/OLD asset URLs found on staging pages...`
  );
  const brokenAndLegacyRows = [];
  let checkedCount = 0;

  await runPool(urlsToCheck, CONCURRENCY, async (url) => {
    const info = assetSourceMap.get(url);
    const res = await checkResourceStatus(url);
    checkedCount++;
    if (checkedCount % 100 === 0) {
      console.log(`   [ASSETS] checked=${checkedCount}/${urlsToCheck.length}`);
    }

    const isBroken = res.status >= 400 || res.status === 0;
    const wrongImageType =
      info.kind === "IMAGE" &&
      res.status === 200 &&
      res.contentType &&
      !res.contentType.startsWith("image/") &&
      !url.includes("/_next/image");
    const wrongDocType =
      info.kind === "DOCUMENT" &&
      res.status === 200 &&
      res.contentType.includes("text/html");

    if (isBroken || wrongImageType || wrongDocType) {
      const pagesList = Array.from(info.pages);
      brokenAndLegacyRows.push({
        Issue_Type: isBroken ? "BROKEN_ASSET" : "INVALID_CONTENT_TYPE",
        Asset_Kind: info.kind,
        Asset_URL: url,
        HTTP_Status: res.status,
        Content_Type: res.contentType,
        Source_Pages_Count: pagesList.length,
        Source_Pages: pagesList.slice(0, 15).join(" | "),
        Notes: res.error || (wrongImageType || wrongDocType ? `Served ${res.contentType}` : ""),
      });
    }
  });

  // Add broken internal links on NEW_SITE
  for (const [targetSlug, sources] of internalLinkSourceMap.entries()) {
    const targetData = newCrawl.pageData.get(targetSlug);
    const st = targetData?.finalStatus ?? targetData?.status ?? 0;
    if (st >= 400 || st === 0) {
      const srcArr = Array.from(sources);
      brokenAndLegacyRows.push({
        Issue_Type: "BROKEN_INTERNAL_LINK",
        Asset_Kind: "PAGE_LINK",
        Asset_URL: `${NEW_SITE}${targetSlug}`,
        HTTP_Status: st,
        Content_Type: targetData?.contentType || "",
        Source_Pages_Count: srcArr.length,
        Source_Pages: srcArr.slice(0, 15).join(" | "),
        Notes: "Internal <a href> points to non-200 route",
      });
    }
  }

  // Append unique legacy hotlinks
  for (const h of hotlinkByUrl.values()) {
    const pArr = Array.from(h.pages);
    brokenAndLegacyRows.push({
      Issue_Type: h.Issue_Type,
      Asset_Kind: h.Asset_Kind,
      Asset_URL: h.Asset_URL,
      HTTP_Status: h.HTTP_Status,
      Content_Type: "",
      Source_Pages_Count: pArr.length,
      Source_Pages: pArr.slice(0, 15).join(" | "),
      Notes: h.Notes,
    });
  }

  writeCsv(
    path.join(OUT_DIR, "02-broken-and-legacy-assets.csv"),
    [
      "Issue_Type",
      "Asset_Kind",
      "Asset_URL",
      "HTTP_Status",
      "Content_Type",
      "Source_Pages_Count",
      "Source_Pages",
      "Notes",
    ],
    brokenAndLegacyRows
  );

  // Pillar 2.3: Old-Site Document & Statutory PDF Parity
  console.log("\n6. Auditing old-site documents & PDFs against new site...");
  const oldDocsMap = new Map(); // url -> { pages: Set, fileName }
  const newDocsByFile = new Map(); // lowerFileName -> Set(url)

  for (const [slug, page] of oldCrawl.pageData.entries()) {
    if (!page.parsed) continue;
    for (const docUrl of page.parsed.documents) {
      if (!oldDocsMap.has(docUrl)) {
        const fn = decodeURIComponent(path.basename(new URL(docUrl).pathname));
        oldDocsMap.set(docUrl, { fileName: fn, pages: new Set() });
      }
      oldDocsMap.get(docUrl).pages.add(slug);
    }
  }

  for (const [, page] of newCrawl.pageData.entries()) {
    if (page.finalStatus !== 200 || !page.parsed) continue;
    for (const docUrl of page.parsed.documents) {
      try {
        const fn = decodeURIComponent(path.basename(new URL(docUrl).pathname)).toLowerCase();
        if (!newDocsByFile.has(fn)) newDocsByFile.set(fn, new Set());
        newDocsByFile.get(fn).add(docUrl);
      } catch {}
    }
  }

  // Also scan public/ and storage/media locally for document filenames
  const localFilesByLowerName = new Map();
  for (const base of ["public", path.join("storage", "media")]) {
    const absBase = path.join(process.cwd(), base);
    if (!fs.existsSync(absBase)) continue;
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const fp = path.join(d, ent.name);
        if (ent.isDirectory()) walk(fp);
        else if (DOC_EXT_RE.test(ent.name)) {
          const rel = "/" + path.relative(path.join(process.cwd(), "public"), fp).replace(/\\/g, "/");
          const lower = ent.name.toLowerCase();
          if (!localFilesByLowerName.has(lower)) localFilesByLowerName.set(lower, []);
          localFilesByLowerName.get(lower).push(base === "public" ? rel : fp);
        }
      }
    };
    walk(absBase);
  }

  const docParityRows = [];
  const oldDocUrls = Array.from(oldDocsMap.keys()).sort();

  await runPool(oldDocUrls, CONCURRENCY, async (oldDocUrl) => {
    const info = oldDocsMap.get(oldDocUrl);
    let samePathOnNewUrl = "";
    let samePathStatus = 0;
    try {
      const u = new URL(oldDocUrl);
      if (u.origin === OLD_SITE) {
        samePathOnNewUrl = `${NEW_SITE}${u.pathname}`;
        const st = await checkResourceStatus(samePathOnNewUrl);
        samePathStatus = st.status;
      }
    } catch {}

    const matchedByName = Array.from(newDocsByFile.get(info.fileName.toLowerCase()) || []);
    const localMatches = localFilesByLowerName.get(info.fileName.toLowerCase()) || [];

    // Check status of matchedByName if exists
    let newMatchedStatus = "";
    if (matchedByName.length > 0) {
      const st = await checkResourceStatus(matchedByName[0]);
      newMatchedStatus = String(st.status);
    }

    let status = "MISSING_ON_NEW";
    if (matchedByName.some((u) => u.startsWith(OLD_SITE))) {
      status = "HOTLINKED_TO_OLD_SITE";
    } else if (samePathStatus === 200 || (matchedByName.length > 0 && newMatchedStatus === "200")) {
      status = "MIGRATED_OK";
    } else if (localMatches.length > 0) {
      status = "ON_DISK_UNLINKED_OR_NEW_PATH";
    }

    docParityRows.push({
      Old_Document_URL: oldDocUrl,
      Filename: info.fileName,
      Parity_Status: status,
      Same_Path_New_Status: samePathStatus || "",
      Linked_New_Document_URLs: matchedByName.join(" | "),
      Linked_New_Status: newMatchedStatus,
      Local_Repo_Matches: localMatches.join(" | "),
      Old_Source_Pages: Array.from(info.pages).slice(0, 10).join(" | "),
    });
  });

  writeCsv(
    path.join(OUT_DIR, "03-old-vs-new-documents-parity.csv"),
    [
      "Old_Document_URL",
      "Filename",
      "Parity_Status",
      "Same_Path_New_Status",
      "Linked_New_Document_URLs",
      "Linked_New_Status",
      "Local_Repo_Matches",
      "Old_Source_Pages",
    ],
    docParityRows
  );

  // Check NEW_SITE sitemap.xml entries live
  const sitemapCheckResults = [];
  const newSmHtmlUrls = newSm.rawSitemapLocs.filter((l) => {
    try {
      return new URL(l).hostname === new URL(OLD_SITE).hostname || l.includes("hostingersite.com");
    } catch {
      return false;
    }
  });
  const sitemapLeaksHostinger = newSm.rawSitemapLocs.filter((l) =>
    l.includes("mediumspringgreen-buffalo-633359.hostingersite.com") || l.includes("localhost")
  );
  const sitemapBrokenEntries = [];
  for (const loc of newSm.rawSitemapLocs) {
    try {
      const u = new URL(loc);
      const p = u.pathname.length > 1 && u.pathname.endsWith("/") ? u.pathname.slice(0, -1) : u.pathname || "/";
      const rec = newCrawl.pageData.get(p);
      if (rec && (rec.status !== 200 || rec.finalStatus !== 200)) {
        sitemapBrokenEntries.push({ loc, status: rec.status, finalStatus: rec.finalStatus });
      }
    } catch {}
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    oldSite: OLD_SITE,
    newSite: NEW_SITE,
    oldRobotsTxt: oldSm.robotsText,
    newRobotsTxt: newSm.robotsText,
    oldSitemaps: oldSm.visitedSitemaps,
    newSitemaps: newSm.visitedSitemaps,
    newSitemapTotalUrls: newSm.rawSitemapLocs.length,
    newSitemapLeaksStagingDomainCount: sitemapLeaksHostinger.length,
    newSitemapBrokenOrRedirectCount: sitemapBrokenEntries.length,
    sitemapBrokenEntries: sitemapBrokenEntries.slice(0, 50),
    unionSlugCount: unionSlugs.length,
    parityCounts: statusCounts,
    newSiteAssetsChecked: urlsToCheck.length,
    brokenAssetCount: brokenAndLegacyRows.filter((r) => r.Issue_Type === "BROKEN_ASSET").length,
    invalidContentTypeCount: brokenAndLegacyRows.filter((r) => r.Issue_Type === "INVALID_CONTENT_TYPE").length,
    brokenInternalLinksCount: brokenAndLegacyRows.filter((r) => r.Issue_Type === "BROKEN_INTERNAL_LINK").length,
    legacyHotlinksUniqueCount: hotlinkByUrl.size,
    oldDocumentsTotal: docParityRows.length,
    oldDocumentsMissingCount: docParityRows.filter((d) => d.Parity_Status === "MISSING_ON_NEW").length,
    oldDocumentsHotlinkedCount: docParityRows.filter((d) => d.Parity_Status === "HOTLINKED_TO_OLD_SITE").length,
    oldDocumentsOkCount: docParityRows.filter((d) => d.Parity_Status === "MIGRATED_OK").length,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "raw-crawl-summary.json"),
    JSON.stringify(summary, null, 2),
    "utf-8"
  );

  console.log("\n=== Pillar 1 & 2 Complete ===");
  console.log("Parity counts:", statusCounts);
  console.log("Broken assets:", summary.brokenAssetCount, "| Broken internal links:", summary.brokenInternalLinksCount, "| Legacy hotlinks:", summary.legacyHotlinksUniqueCount);
  console.log("Old Docs:", summary.oldDocumentsTotal, "| OK:", summary.oldDocumentsOkCount, "| Missing:", summary.oldDocumentsMissingCount, "| Hotlinked:", summary.oldDocumentsHotlinkedCount);
}

main().catch((err) => {
  console.error("Crawl failed:", err);
  process.exit(1);
});
