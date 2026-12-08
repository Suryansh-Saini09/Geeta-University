#!/usr/bin/env node
/**
 * Scrape the 9 remaining non-SDG missing pages from https://geetauniversity.edu.in
 * Outputs: audit-reports/missing-9-pages-scraped.json
 */

import fs from "node:fs";
import path from "node:path";
import { parseDocument } from "htmlparser2";

const OLD_SITE = "https://geetauniversity.edu.in";

const TARGET_PAGES = [
  {
    slug: "/about-geeta-university",
    expectedTitle: "About Geeta University | Excellence in Education",
  },
  {
    slug: "/admissions",
    expectedTitle:
      "Admissions - Best Private University in Haryana Delhi NCR - Geeta University",
  },
  {
    slug: "/institutional-social-responsibility",
    expectedTitle:
      "Institutional Social Responsibility at Geeta University | Impactful Initiatives",
  },
  {
    slug: "/leadership",
    expectedTitle:
      "Leadership at Geeta University | Guiding Excellence in Education",
  },
  {
    slug: "/map",
    expectedTitle:
      "MAP - Best Private University in Haryana Delhi NCR - Geeta University",
  },
  {
    slug: "/national-and-international-conferences",
    expectedTitle:
      "National & International Conferences - Geeta University",
  },
  {
    slug: "/skill-centre",
    expectedTitle: "Skill Centre - Geeta University",
  },
  {
    slug: "/technical-events",
    expectedTitle:
      "Technical Events at Geeta University | Innovate, Compete & Learn",
  },
  {
    slug: "/vision-and-mission",
    expectedTitle:
      "Vision & Mission of Geeta University | Shaping Future Leaders",
  },
];

function decodeHtmlEntities(str) {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function cleanText(text) {
  return decodeHtmlEntities(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getText(node) {
  if (!node) return "";
  if (node.type === "text") return node.data || "";
  if (node.name === "script" || node.name === "style" || node.name === "noscript")
    return "";
  if (!Array.isArray(node.children)) return "";
  return node.children.map(getText).join(" ");
}

function resolveUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim().replace(/^['"]|['"]$/g, "");
  if (
    !trimmed ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("#")
  ) {
    return trimmed;
  }
  try {
    return new URL(trimmed, OLD_SITE).toString();
  } catch {
    return trimmed;
  }
}

function extractCssUrls(styleStr) {
  const urls = [];
  if (!styleStr) return urls;
  const regex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let m;
  while ((m = regex.exec(styleStr)) !== null) {
    const resolved = resolveUrl(m[2]);
    if (resolved && !resolved.startsWith("data:")) {
      urls.push(resolved);
    }
  }
  return urls;
}

function walk(node, visitor) {
  if (!node) return;
  const keepGoing = visitor(node);
  if (keepGoing === false) return;
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walk(child, visitor);
    }
  }
}

function extractMeta(doc) {
  let title = "";
  let description = "";
  let keywords = "";
  let canonical = "";
  const ogImages = [];

  walk(doc, (node) => {
    if (node.type !== "tag") return;
    if (node.name === "title" && !title) {
      title = cleanText(getText(node));
    }
    if (node.name === "meta") {
      const name = (node.attribs?.name || "").toLowerCase();
      const prop = (node.attribs?.property || "").toLowerCase();
      const content = cleanText(node.attribs?.content || "");
      if (name === "description" && content) description = content;
      if (name === "keywords" && content) keywords = content;
      if (prop === "og:image" && content) ogImages.push(resolveUrl(content));
    }
    if (node.name === "link") {
      const rel = (node.attribs?.rel || "").toLowerCase();
      if (rel.includes("canonical") && node.attribs?.href) {
        canonical = resolveUrl(node.attribs.href);
      }
    }
  });

  return { title, description, keywords, canonical, ogImages };
}

function sliceMainBodyHtml(fullHtml) {
  // Old GU HTML does not wrap main in <main>; extract strictly between </header> and <footer
  let working = fullHtml;
  const bodyStart = working.search(/<body[^>]*>/i);
  if (bodyStart !== -1) working = working.slice(bodyStart);

  const headerEnd = working.search(/<\/header>/i);
  if (headerEnd !== -1) {
    working = working.slice(headerEnd + "</header>".length);
  }

  const footerStart = working.search(/<footer[\s>]/i);
  if (footerStart !== -1) {
    working = working.slice(0, footerStart);
  }

  // Strip embedded modal forms / scripts / floating sidebars / sticky inquiry widgets
  return working;
}

function extractNodeContent(rootNode) {
  const headings = [];
  const paragraphs = [];
  const listItems = [];
  const tables = [];
  const links = [];
  const pdfs = [];
  const images = [];
  const iframes = [];
  const blocks = [];

  const seenImages = new Set();
  const seenPdfs = new Set();

  const recordImage = (rawUrl, alt = "") => {
    const resolved = resolveUrl(rawUrl);
    if (!resolved || resolved.startsWith("data:") || resolved.startsWith("#"))
      return;
    // Skip tiny UI icons / flags if obviously generic or non-image
    if (!/\.(webp|png|jpe?g|gif|svg|avif)(\?|$)/i.test(resolved) && !resolved.includes("/uploads/")) {
      return;
    }
    if (!seenImages.has(resolved)) {
      seenImages.add(resolved);
      images.push({ url: resolved, alt: cleanText(alt) });
    }
  };

  walk(rootNode, (node) => {
    if (node.type !== "tag") return;
    const tag = node.name.toLowerCase();
    const cls = (node.attribs?.class || "").toLowerCase();
    const id = (node.attribs?.id || "").toLowerCase();

    // Skip noise elements: modals, scripts, styles, floating enquiry / social bars
    if (
      tag === "script" ||
      tag === "style" ||
      tag === "noscript" ||
      tag === "nav" ||
      cls.includes("modal") ||
      id.includes("modal") ||
      cls.includes("sticky") ||
      cls.includes("floating") ||
      cls.includes("npf_") ||
      cls.includes("offcanvas")
    ) {
      return false;
    }

    // Background image styles on any element
    if (node.attribs?.style) {
      for (const bgUrl of extractCssUrls(node.attribs.style)) {
        recordImage(bgUrl, node.attribs?.title || "");
      }
    }

    if (/^h[1-6]$/.test(tag)) {
      const txt = cleanText(getText(node));
      if (txt) {
        headings.push({ level: tag, text: txt });
        blocks.push({ type: "heading", level: tag, text: txt });
      }
    } else if (tag === "p") {
      const txt = cleanText(getText(node));
      if (txt) {
        paragraphs.push(txt);
        blocks.push({ type: "paragraph", text: txt });
      }
    } else if (tag === "li") {
      const txt = cleanText(getText(node));
      if (txt) {
        listItems.push(txt);
        blocks.push({ type: "listItem", text: txt });
      }
    } else if (tag === "table") {
      const rows = [];
      walk(node, (tr) => {
        if (tr.type === "tag" && tr.name.toLowerCase() === "tr") {
          const cells = [];
          walk(tr, (cell) => {
            if (
              cell.type === "tag" &&
              (cell.name.toLowerCase() === "th" ||
                cell.name.toLowerCase() === "td")
            ) {
              const cellLinks = [];
              walk(cell, (a) => {
                if (a.type === "tag" && a.name.toLowerCase() === "a" && a.attribs?.href) {
                  cellLinks.push({
                    label: cleanText(getText(a)),
                    href: resolveUrl(a.attribs.href),
                  });
                }
              });
              cells.push({
                tag: cell.name.toLowerCase(),
                text: cleanText(getText(cell)),
                links: cellLinks.length > 0 ? cellLinks : undefined,
              });
              return false;
            }
          });
          if (cells.length > 0) rows.push(cells);
          return false;
        }
      });
      if (rows.length > 0) {
        tables.push(rows);
        blocks.push({ type: "table", rows });
      }
      return false;
    } else if (tag === "img") {
      const candidates = [
        node.attribs?.src,
        node.attribs?.["data-src"],
        node.attribs?.["data-lazy-src"],
        node.attribs?.["data-original"],
      ].filter(Boolean);
      const srcset = node.attribs?.srcset || node.attribs?.["data-srcset"] || "";
      if (srcset) {
        const parts = srcset
          .split(",")
          .map((s) => s.trim().split(/\s+/)[0])
          .filter(Boolean);
        if (parts.length > 0) candidates.push(parts[parts.length - 1]);
      }
      for (const c of candidates) {
        recordImage(c, node.attribs?.alt || node.attribs?.title || "");
      }
    } else if (tag === "iframe") {
      const src = resolveUrl(node.attribs?.src || node.attribs?.["data-src"] || "");
      if (src) {
        iframes.push({
          src,
          title: cleanText(node.attribs?.title || ""),
        });
        blocks.push({ type: "iframe", src, title: cleanText(node.attribs?.title || "") });
      }
    } else if (tag === "a") {
      const rawHref = node.attribs?.href || "";
      const href = resolveUrl(rawHref);
      const label = cleanText(getText(node));
      if (href && !href.startsWith("javascript:") && !href.startsWith("#")) {
        links.push({ label, href });
        if (/\.pdf(\?|$)/i.test(href) && !seenPdfs.has(href)) {
          seenPdfs.add(href);
          pdfs.push({ label: label || path.basename(href), url: href });
        }
      }
    }
  });

  const h1 = headings.find((h) => h.level === "h1")?.text || "";

  // Extract section-level groupings too (sections or top-level container divs)
  const sections = [];
  if (Array.isArray(rootNode.children)) {
    for (const child of rootNode.children) {
      if (child.type !== "tag") continue;
      const tag = child.name.toLowerCase();
      if (tag === "section" || tag === "div") {
        const cls = (child.attribs?.class || "").toLowerCase();
        if (
          cls.includes("modal") ||
          cls.includes("sticky") ||
          cls.includes("floating") ||
          cls.includes("offcanvas")
        ) {
          continue;
        }
        const subText = cleanText(getText(child));
        if (subText.length > 10 || /<img|<iframe/i.test(JSON.stringify(child.attribs || {}))) {
          const subImages = [];
          walk(child, (n) => {
            if (n.type === "tag" && n.name.toLowerCase() === "img") {
              const s = n.attribs?.["data-src"] || n.attribs?.src;
              if (s) subImages.push({ url: resolveUrl(s), alt: cleanText(n.attribs?.alt || "") });
            }
            if (n.type === "tag" && n.attribs?.style) {
              for (const u of extractCssUrls(n.attribs.style)) {
                subImages.push({ url: u, alt: "" });
              }
            }
          });
          sections.push({
            tag,
            id: child.attribs?.id || "",
            className: child.attribs?.class || "",
            headings: (() => {
              const hs = [];
              walk(child, (n) => {
                if (n.type === "tag" && /^h[1-6]$/.test(n.name.toLowerCase())) {
                  const t = cleanText(getText(n));
                  if (t) hs.push({ level: n.name.toLowerCase(), text: t });
                }
              });
              return hs;
            })(),
            textPreview: subText.slice(0, 600),
            fullText: subText,
            imageCount: subImages.length,
            images: subImages,
          });
        }
      }
    }
  }

  return {
    h1,
    headings,
    paragraphs,
    listItems,
    tables,
    links,
    pdfs,
    images,
    iframes,
    blocks,
    sections,
  };
}

async function scrapePage(target) {
  const url = `${OLD_SITE}${target.slug}`;
  const res = await fetch(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
  });

  const html = await res.text();
  const fullDoc = parseDocument(html);
  const meta = extractMeta(fullDoc);

  const mainHtml = sliceMainBodyHtml(html);
  const mainDoc = parseDocument(`<div>${mainHtml}</div>`);
  const content = extractNodeContent(mainDoc.children[0]);

  return {
    slug: target.slug,
    expectedTitle: target.expectedTitle,
    sourceUrl: url,
    finalUrl: res.url,
    httpStatus: res.status,
    titleMatch: meta.title === target.expectedTitle,
    meta,
    ...content,
    stats: {
      headingCount: content.headings.length,
      paragraphCount: content.paragraphs.length,
      listItemCount: content.listItems.length,
      tableCount: content.tables.length,
      imageCount: content.images.length,
      pdfCount: content.pdfs.length,
      iframeCount: content.iframes.length,
      sectionCount: content.sections.length,
    },
  };
}

async function main() {
  const results = [];
  for (const target of TARGET_PAGES) {
    process.stdout.write(`Scraping ${target.slug} ... `);
    const data = await scrapePage(target);
    results.push(data);
    console.log(
      `HTTP ${data.httpStatus} | titleMatch=${data.titleMatch} | imgs=${data.stats.imageCount} pdfs=${data.stats.pdfCount} tables=${data.stats.tableCount} iframes=${data.stats.iframeCount} sections=${data.stats.sectionCount}`
    );
  }

  const outPath = path.join(
    process.cwd(),
    "audit-reports",
    "missing-9-pages-scraped.json"
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), "utf-8");
  console.log(`\nSaved scrape results to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
