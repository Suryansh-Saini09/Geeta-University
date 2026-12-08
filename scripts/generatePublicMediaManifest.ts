/**
 * Build-time / CLI utility that scans `/public` and writes:
 *   1. `src/server/media/publicMediaManifest.json` (zero-runtime-I/O catalog of public/ media)
 *   2. `src/server/media/staticUsageManifest.json` (map of normalized media URL -> src/ files referencing it)
 *
 * Run via: `npm run media:manifest`
 */
import fs from "node:fs";
import path from "node:path";

export interface PublicManifestItem {
  url: string;
  fileName: string;
  directory: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  category: "IMAGE" | "PDF" | "VIDEO";
}

const MIME_MAP: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
  ico: "image/x-icon",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
};

const VALID_EXTS = new Set(Object.keys(MIME_MAP));
const VIDEO_EXTS = new Set(["mp4", "webm", "mov", "m4v"]);
const DOC_EXTS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "zip"]);

const SRC_MEDIA_REF_RE =
  /(?:https?:\/\/(?:www\.)?(?:geetauniversity\.edu\.in|mediumspringgreen-buffalo-633359\.hostingersite\.com))?(\/(?:[a-zA-Z0-9._~!$&'()*+,;=:@%-]|%[0-9a-fA-F]{2}| )+\.(?:webp|png|jpe?g|gif|svg|avif|ico|pdf|docx?|xlsx?|csv|pptx?|zip|mp4|webm|mov|m4v))/gi;

function normalizeStaticRefUrl(rawPath: string): string {
  const clean = rawPath.split("?")[0].split("#")[0].trim();
  try {
    return decodeURIComponent(clean);
  } catch {
    return clean;
  }
}

function collectFilesRecursively(dir: string, exts: Set<string>, skipNames = new Set<string>()): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(fullPath, exts, skipNames));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      if (exts.has(ext)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

export function generatePublicMediaManifest(silent = false): {
  count: number;
  staticUsageCount: number;
  outputPath: string;
} {
  const projectRoot = process.cwd();
  const publicDir = path.join(projectRoot, "public");
  const srcDir = path.join(projectRoot, "src");
  const outputPath = path.join(projectRoot, "src", "server", "media", "publicMediaManifest.json");
  const staticUsagePath = path.join(projectRoot, "src", "server", "media", "staticUsageManifest.json");

  const files = collectFilesRecursively(publicDir, VALID_EXTS);
  const items: PublicManifestItem[] = [];

  for (const filePath of files) {
    const rel = path.relative(publicDir, filePath).split(path.sep).join("/");
    const url = "/" + rel;
    const fileName = path.basename(filePath);
    const dirName = path.posix.dirname(url).replace(/^\/+/, "");
    const directory = !dirName || dirName === "." ? "(root)" : dirName;
    const extension = path.extname(fileName).slice(1).toLowerCase();
    const stat = fs.statSync(filePath);

    let category: "IMAGE" | "PDF" | "VIDEO" = "IMAGE";
    if (VIDEO_EXTS.has(extension)) {
      category = "VIDEO";
    } else if (DOC_EXTS.has(extension)) {
      category = "PDF";
    }

    items.push({
      url,
      fileName,
      directory,
      extension,
      mimeType: MIME_MAP[extension] || "application/octet-stream",
      sizeBytes: stat.size,
      category,
    });
  }

  items.sort((a, b) => a.url.localeCompare(b.url));

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(items, null, 2) + "\n", "utf-8");

  // Also scan src/ for static media references to power zero-I/O Admin Media usage tracking
  const srcExts = new Set(["ts", "tsx", "js", "jsx", "mjs", "css", "scss"]);
  const srcFiles = collectFilesRecursively(srcDir, srcExts, new Set(["node_modules", ".next"]));
  const usageMap = new Map<string, Set<string>>();

  for (const filePath of srcFiles) {
    const relSrc = path.relative(projectRoot, filePath).split(path.sep).join("/");
    if (
      relSrc === "src/server/media/mediaUsageService.ts" ||
      relSrc.endsWith(".json")
    ) {
      continue;
    }

    const content = fs.readFileSync(filePath, "utf-8");
    const isAdminFile =
      relSrc.startsWith("src/components/admin/") || relSrc.startsWith("src/features/admin/");

    // Filter out placeholder="..." hints in Admin UI files before matching
    const sanitizedContent = isAdminFile
      ? content.replace(/placeholder\s*[=:]\s*["'`][^"'`]*["'`]/g, "")
      : content;

    SRC_MEDIA_REF_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = SRC_MEDIA_REF_RE.exec(sanitizedContent)) !== null) {
      const normalizedUrl = normalizeStaticRefUrl(match[1]);
      if (!normalizedUrl || normalizedUrl.includes("${")) continue;
      let set = usageMap.get(normalizedUrl);
      if (!set) {
        set = new Set<string>();
        usageMap.set(normalizedUrl, set);
      }
      set.add(relSrc);
    }
  }

  const staticUsageObj: Record<string, string[]> = {};
  for (const [url, filesSet] of Array.from(usageMap.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    staticUsageObj[url] = Array.from(filesSet).sort();
  }

  fs.writeFileSync(staticUsagePath, JSON.stringify(staticUsageObj, null, 2) + "\n", "utf-8");

  if (!silent) {
    console.log(
      `[media:manifest] Generated ${items.length} public media items -> ${path.relative(projectRoot, outputPath)}`
    );
    console.log(
      `[media:manifest] Indexed ${Object.keys(staticUsageObj).length} static src/ media references -> ${path.relative(projectRoot, staticUsagePath)}`
    );
  }

  return {
    count: items.length,
    staticUsageCount: Object.keys(staticUsageObj).length,
    outputPath,
  };
}

if (require.main === module || process.argv[1]?.includes("generatePublicMediaManifest")) {
  generatePublicMediaManifest();
}
