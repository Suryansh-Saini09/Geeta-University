import { SENSITIVE_KEY_PATTERN } from "./config";

export interface WpRawPost {
  ID: number;
  post_author: number;
  post_date: string | Date | null;
  post_date_gmt: string | Date | null;
  post_modified: string | Date | null;
  post_modified_gmt: string | Date | null;
  post_title: string;
  post_status: string;
  post_type: string;
  post_name: string;
  post_parent: number;
  guid: string;
  menu_order: number;
  comment_status: string;
  ping_status: string;
  post_mime_type: string;
  content_length: number;
  excerpt_length: number;
  post_content?: string | null;
  post_excerpt?: string | null;
}

export interface WpRawPostMeta {
  meta_id: number;
  post_id: number;
  meta_key: string | null;
  meta_value: string | null;
}

export interface WpRawTerm {
  term_id: number;
  name: string;
  slug: string;
  term_group: number;
}

export interface WpRawTermTaxonomy {
  term_taxonomy_id: number;
  term_id: number;
  taxonomy: string;
  description: string;
  parent: number;
  count: number;
}

export interface WpRawTermRelationship {
  object_id: number;
  term_taxonomy_id: number;
  term_order: number;
}

export interface WpRawTermMeta {
  meta_id: number;
  term_id: number;
  meta_key: string | null;
  meta_value: string | null;
}

export interface WpRawUser {
  ID: number;
  user_login: string;
  user_nicename: string;
  display_name: string;
  user_url: string;
  user_registered: string | Date | null;
}

export interface WpRawUserMeta {
  user_id: number;
  meta_key: string | null;
  meta_value: string | null;
}

export interface WpRawComment {
  comment_ID: number;
  comment_post_ID: number;
  comment_date_gmt: string | Date | null;
  comment_approved: string;
  comment_type: string;
  comment_parent: number;
  user_id: number;
}

export interface WpRawCommentMeta {
  meta_id: number;
  comment_id: number;
  meta_key: string | null;
  meta_value: string | null;
}

export interface WpRawOption {
  option_name: string;
  option_value: string | null;
}

export interface WordPressSourceDataset {
  sourceLabel: string;
  tablePrefix: string;
  detectedTables: string[];
  posts: WpRawPost[];
  postmeta: WpRawPostMeta[];
  terms: WpRawTerm[];
  termTaxonomy: WpRawTermTaxonomy[];
  termRelationships: WpRawTermRelationship[];
  termmeta: WpRawTermMeta[];
  users: WpRawUser[];
  usermeta: WpRawUserMeta[];
  comments: WpRawComment[];
  commentmeta: WpRawCommentMeta[];
  options: WpRawOption[];
}

export interface PostMetaKeySummary {
  metaKey: string;
  rowCount: number;
  distinctPostCount: number;
  duplicateRowCount: number;
  serializedPhpCount: number;
  maxByteLength: number;
  category:
    | "featured_image"
    | "seo"
    | "open_graph"
    | "canonical"
    | "robots"
    | "structured_data"
    | "attachment"
    | "builder_or_plugin"
    | "custom_or_unknown";
}

export interface WordPressSourceInventoryReport {
  generatedAt: string;
  sourceLabel: string;
  tablePrefix: string;
  detectedTables: string[];
  summary: {
    totalWpPostsRows: number;
    contentPostsCount: number;
    pagesCount: number;
    customPostTypesCount: number;
    attachmentsCount: number;
    revisionsCount: number;
    autosavesCount: number;
    postMetaRowsCount: number;
    distinctPostMetaKeysCount: number;
    termsCount: number;
    termTaxonomiesCount: number;
    termRelationshipsCount: number;
    termMetaRowsCount: number;
    authorsCount: number;
    commentsCount: number;
    commentMetaRowsCount: number;
    detectedSeoPlugins: string[];
  };
  posts: {
    byType: Record<string, number>;
    byStatus: Record<string, number>;
    byTypeAndStatus: Record<string, Record<string, number>>;
    gutenbergPostsCount: number;
    detectedBlocks: Record<string, number>;
    shortcodePostsCount: number;
    detectedShortcodes: Record<string, number>;
    scheduledPosts: Array<{ wpPostId: number; postType: string; slug: string; title: string; scheduledDateGmt: string | null }>;
    privatePostsCount: number;
    trashedPostsCount: number;
    emptySlugPosts: Array<{ wpPostId: number; postType: string; postStatus: string; title: string }>;
    duplicateSlugsWithinType: Array<{ postType: string; slug: string; wpPostIds: number[]; statuses: string[] }>;
    duplicateSlugsAcrossTypes: Array<{ slug: string; occurrences: Array<{ wpPostId: number; postType: string; postStatus: string }> }>;
    zeroDateAnomaliesCount: number;
    orphanedParentReferences: Array<{ wpPostId: number; postType: string; wpParentId: number }>;
    publishedDateRange: { earliestGmt: string | null; latestGmt: string | null };
    contentStats: { maxTitleLength: number; maxSlugLength: number; maxGuidLength: number; maxContentLength: number };
  };
  metadata: {
    totalRows: number;
    distinctKeys: number;
    serializedPhpRows: number;
    duplicatePostMetaPairsCount: number;
    seoPluginEvidence: Record<string, { activePluginMatch: boolean; metaKeyCount: number; matchedPrefixes: string[] }>;
    keys: PostMetaKeySummary[];
    unknownMetaKeys: string[];
    featuredImageChecks: {
      thumbnailReferencesCount: number;
      missingThumbnailTargets: Array<{ postId: number; referencedThumbnailId: string }>;
    };
  };
  taxonomies: {
    byTaxonomy: Record<string, number>;
    hierarchicalParentsCount: number;
    orphanParentTerms: Array<{ termTaxonomyId: number; taxonomy: string; missingParentTermId: number }>;
    orphanTermRelationshipsCount: number;
    orphanTermRelationshipSamples: Array<{ objectId: number; termTaxonomyId: number; reason: string }>;
    duplicateTermSlugs: Array<{ slug: string; termIds: number[] }>;
    termMetaKeys: Array<{ metaKey: string; rowCount: number; serializedPhpCount: number }>;
    termsPreview: Array<{
      wpTermId: number;
      wpTermTaxonomyId: number;
      taxonomy: string;
      name: string;
      slug: string;
      parentTermId: number;
      hasDescription: boolean;
      count: number;
    }>;
  };
  authors: {
    totalUsers: number;
    authorsWithContentCount: number;
    missingAuthorReferences: Array<{ wpPostId: number; postType: string; missingAuthorId: number }>;
    profiles: Array<{
      wpUserId: number;
      userLogin: string;
      slug: string;
      displayName: string;
      websiteUrl: string | null;
      hasBio: boolean;
      bioLength: number;
      authoredNonRevisionCount: number;
      wpRoles: string[];
    }>;
  };
  comments: {
    totalComments: number;
    byStatus: Record<string, number>;
    byType: Record<string, number>;
    threadedRepliesCount: number;
    orphanPostReferencesCount: number;
    orphanParentCommentsCount: number;
    commentMetaRows: number;
    commentMetaKeys: Array<{ metaKey: string; rowCount: number; serializedPhpCount: number }>;
  };
  revisions: {
    totalRevisions: number;
    autosavesCount: number;
    distinctParentPostsCount: number;
    orphanRevisionsCount: number;
    earliestGmt: string | null;
    latestGmt: string | null;
  };
  attachments: {
    totalAttachments: number;
    byMimeType: Record<string, number>;
    withAttachedFileCount: number;
    missingAttachedFileCount: number;
    withAttachmentMetaCount: number;
    withAltTextCount: number;
    withCaptionCount: number;
    withDescriptionCount: number;
    attachedToParentPostCount: number;
    derivativeSizesFrequency: Record<string, number>;
    inContentUploadReferencesCount: number;
    missingInContentMediaReferences: Array<{ postId: number; referencedPath: string }>;
    items: Array<{
      wpAttachmentId: number;
      wpParentPostId: number;
      fileName: string;
      relativePath: string | null;
      mimeType: string;
      originalUrl: string;
      hasAltText: boolean;
      hasCaption: boolean;
      hasDescription: boolean;
      width: number | null;
      height: number | null;
      originalImageFileName?: string | null;
      derivativeKeys: string[];
      derivativeFiles?: string[];
    }>;
  };
  options: {
    siteUrl: string | null;
    homeUrl: string | null;
    blogName: string | null;
    blogDescription: string | null;
    permalinkStructure: string | null;
    postsPerPage: number | null;
    activeTheme: { template: string | null; stylesheet: string | null };
    activePlugins: string[];
    seoOptionsKeysFound: string[];
    safeOptions: Record<string, unknown>;
  };
  schemaCompatibility: {
    compatible: boolean;
    warnings: string[];
    recommendations: string[];
  };
}

/**
 * Detects standard PHP serialize() payloads without deserializing/executing classes.
 */
export function isSerializedPhp(value: string | null | undefined): boolean {
  if (!value || typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed === "N;" || trimmed === "b:0;" || trimmed === "b:1;") return true;
  return /^(?:a:\d+:\{|(?:O|C):\d+:"[^"]+":\d+:\{)|^s:\d+:"[\s\S]*";$|^i:-?\d+;$|^d:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?;$/m.test(
    trimmed
  );
}

/**
 * Minimal, pure, non-executing PHP serialized data reader for safe inventory inspection
 * (e.g., reading `active_plugins` string lists and `_wp_attachment_metadata` dimensions/sizes).
 * Never instantiates classes and enforces strict size/depth bounds.
 */
export function safeParsePhpSerialized(input: string | null | undefined, maxDepth = 6): unknown {
  if (!input || typeof input !== "string") return null;
  const src = input;
  if (src.length > 512 * 1024) return null;
  let offset = 0;

  function readUntil(char: string): string | null {
    const idx = src.indexOf(char, offset);
    if (idx === -1) return null;
    const slice = src.slice(offset, idx);
    offset = idx + 1;
    return slice;
  }

  function parseValue(depth: number): unknown {
    if (depth > maxDepth || offset >= src.length) return undefined;
    const type = src[offset];

    if (type === "N" && src[offset + 1] === ";") {
      offset += 2;
      return null;
    }
    if (type === "b" && src[offset + 1] === ":") {
      offset += 2;
      const val = readUntil(";");
      return val === "1";
    }
    if (type === "i" && src[offset + 1] === ":") {
      offset += 2;
      const val = readUntil(";");
      return val !== null ? Number(val) : undefined;
    }
    if (type === "d" && src[offset + 1] === ":") {
      offset += 2;
      const val = readUntil(";");
      return val !== null ? Number(val) : undefined;
    }
    if (type === "s" && src[offset + 1] === ":") {
      offset += 2;
      const lenStr = readUntil(":");
      const byteLen = lenStr !== null ? Number(lenStr) : NaN;
      if (!Number.isFinite(byteLen) || byteLen < 0 || src[offset] !== '"') return undefined;
      offset += 1;
      // PHP string lengths are UTF-8 byte lengths; slice by byte buffer carefully.
      const remainingBuf = Buffer.from(src.slice(offset), "utf8");
      if (remainingBuf.length < byteLen + 2) return undefined;
      const strVal = remainingBuf.subarray(0, byteLen).toString("utf8");
      const consumedChars = strVal.length;
      if (src.slice(offset + consumedChars, offset + consumedChars + 2) === '";') {
        offset += consumedChars + 2;
        return strVal;
      }
      // Fallback if surrogate pairs/UTF-8 byte length differed slightly
      const closeIdx = src.indexOf('";', offset);
      if (closeIdx === -1) return undefined;
      const fallbackStr = src.slice(offset, closeIdx);
      offset = closeIdx + 2;
      return fallbackStr;
    }
    if (type === "a" && src[offset + 1] === ":") {
      offset += 2;
      const countStr = readUntil(":");
      const count = countStr !== null ? Number(countStr) : NaN;
      if (!Number.isFinite(count) || count < 0 || src[offset] !== "{") return undefined;
      offset += 1;
      const entries: Array<[string | number, unknown]> = [];
      for (let i = 0; i < count; i++) {
        const k = parseValue(depth + 1);
        const v = parseValue(depth + 1);
        if (k === undefined || v === undefined) break;
        entries.push([typeof k === "number" || typeof k === "string" ? k : String(k), v]);
      }
      if (src[offset] === "}") offset += 1;
      const isSequentialArray =
        entries.length > 0 && entries.every(([k], idx) => k === idx);
      if (isSequentialArray) {
        return entries.map(([, v]) => v);
      }
      const obj: Record<string, unknown> = {};
      for (const [k, v] of entries) {
        obj[String(k)] = v;
      }
      return obj;
    }
    return undefined;
  }

  try {
    return parseValue(0);
  } catch {
    return null;
  }
}

function toIsoGmt(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  const str = String(val).trim();
  if (!str || str.startsWith("0000-00-00")) return null;
  const iso = str.includes("T") ? str : str.replace(" ", "T") + (str.endsWith("Z") ? "" : "Z");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function isZeroDate(val: string | Date | null | undefined): boolean {
  if (!val) return false;
  if (val instanceof Date) return Number.isNaN(val.getTime());
  return String(val).trim().startsWith("0000-00-00");
}

export function extractGutenbergBlocks(html: string): string[] {
  const blocks: string[] = [];
  const regex = /<!--\s+wp:([a-z0-9-]+(?:\/[a-z0-9-]+)?)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    if (match[1]) blocks.push(match[1].toLowerCase());
  }
  return blocks;
}

export function extractShortcodes(html: string): string[] {
  const tags: string[] = [];
  const regex = /\[([a-zA-Z][a-zA-Z0-9_-]{1,40})(?:\s+[^\]]*)?\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const tag = match[1];
    if (!tag) continue;
    // Skip common HTML/CSS/markdown false positives like [href] or [type]
    if (/^(?:type|href|src|class|id|style|data-[a-z0-9-]+)$/i.test(tag)) continue;
    tags.push(tag);
  }
  return tags;
}

function extractUploadPathsFromHtml(html: string): string[] {
  const paths: string[] = [];
  const regex = /(?:https?:\/\/[^"'\s)]+)?\/wp-content\/uploads\/([^"'\s<>)]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    if (match[1]) {
      paths.push(decodeSafeUriPath(match[1].split("?")[0].split("#")[0]));
    }
  }
  return paths;
}

function decodeSafeUriPath(p: string): string {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
}

function classifyMetaKey(key: string): PostMetaKeySummary["category"] {
  if (key === "_thumbnail_id") return "featured_image";
  if (key === "_wp_attached_file" || key === "_wp_attachment_metadata" || key === "_wp_attachment_image_alt") {
    return "attachment";
  }
  if (/canonical/i.test(key)) return "canonical";
  if (/robots|noindex|nofollow/i.test(key)) return "robots";
  if (/facebook|opengraph|og_|twitter/i.test(key)) return "open_graph";
  if (/schema|json_ld|faq/i.test(key)) return "structured_data";
  if (/^(?:rank_math_|_yoast_wpseo_|_aioseo_|aioseo_|_seopress_|_genesis_)/i.test(key)) {
    return "seo";
  }
  if (/^(?:_elementor_|_et_pb_|_wpb_|_vc_|_edit_lock|_edit_last|_wp_page_template|_wp_old_slug|_oembed_|_encloseme|_pingme)/i.test(key)) {
    return "builder_or_plugin";
  }
  return "custom_or_unknown";
}

function redactObject(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => redactObject(item));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_PATTERN.test(k) ? "[REDACTED]" : redactObject(v);
    }
    return out;
  }
  return value;
}

export function analyzeWordPressInventory(dataset: WordPressSourceDataset): WordPressSourceInventoryReport {
  const byType: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const byTypeAndStatus: Record<string, Record<string, number>> = {};

  const postIdsSet = new Set<number>(dataset.posts.map((p) => p.ID));
  const attachmentIdMap = new Map<number, WpRawPost>();

  let gutenbergPostsCount = 0;
  const detectedBlocks: Record<string, number> = {};
  let shortcodePostsCount = 0;
  const detectedShortcodes: Record<string, number> = {};

  const scheduledPosts: WordPressSourceInventoryReport["posts"]["scheduledPosts"] = [];
  let privatePostsCount = 0;
  let trashedPostsCount = 0;
  const emptySlugPosts: WordPressSourceInventoryReport["posts"]["emptySlugPosts"] = [];
  let zeroDateAnomaliesCount = 0;
  const orphanedParentReferences: WordPressSourceInventoryReport["posts"]["orphanedParentReferences"] = [];

  const slugByTypeMap = new Map<string, Array<{ wpPostId: number; postStatus: string }>>();
  const slugGlobalMap = new Map<string, Array<{ wpPostId: number; postType: string; postStatus: string }>>();

  let maxTitleLength = 0;
  let maxSlugLength = 0;
  let maxGuidLength = 0;
  let maxContentLength = 0;
  let earliestPublished: string | null = null;
  let latestPublished: string | null = null;

  let revisionsCount = 0;
  let autosavesCount = 0;
  const revisionParentSet = new Set<number>();
  let orphanRevisionsCount = 0;
  let earliestRevision: string | null = null;
  let latestRevision: string | null = null;

  let contentPostsCount = 0;
  let pagesCount = 0;
  let customPostTypesCount = 0;

  for (const post of dataset.posts) {
    byType[post.post_type] = (byType[post.post_type] || 0) + 1;
    byStatus[post.post_status] = (byStatus[post.post_status] || 0) + 1;
    byTypeAndStatus[post.post_type] = byTypeAndStatus[post.post_type] || {};
    byTypeAndStatus[post.post_type][post.post_status] =
      (byTypeAndStatus[post.post_type][post.post_status] || 0) + 1;

    maxTitleLength = Math.max(maxTitleLength, (post.post_title || "").length);
    maxSlugLength = Math.max(maxSlugLength, (post.post_name || "").length);
    maxGuidLength = Math.max(maxGuidLength, (post.guid || "").length);
    maxContentLength = Math.max(maxContentLength, Number(post.content_length || 0));

    if (post.post_type === "attachment") {
      attachmentIdMap.set(post.ID, post);
    } else if (post.post_type === "revision") {
      revisionsCount++;
      if ((post.post_name || "").includes("-autosave")) autosavesCount++;
      if (post.post_parent > 0) {
        revisionParentSet.add(post.post_parent);
        if (!postIdsSet.has(post.post_parent)) orphanRevisionsCount++;
      }
      const revIso = toIsoGmt(post.post_date_gmt) || toIsoGmt(post.post_date);
      if (revIso) {
        if (!earliestRevision || revIso < earliestRevision) earliestRevision = revIso;
        if (!latestRevision || revIso > latestRevision) latestRevision = revIso;
      }
      continue;
    } else if (post.post_type === "post") {
      contentPostsCount++;
    } else if (post.post_type === "page") {
      pagesCount++;
    } else {
      customPostTypesCount++;
    }

    if (post.post_status === "future") {
      scheduledPosts.push({
        wpPostId: post.ID,
        postType: post.post_type,
        slug: post.post_name || "",
        title: post.post_title || "",
        scheduledDateGmt: toIsoGmt(post.post_date_gmt) || toIsoGmt(post.post_date),
      });
    }
    if (post.post_status === "private") privatePostsCount++;
    if (post.post_status === "trash") trashedPostsCount++;

    if (post.post_type !== "attachment" && !post.post_name?.trim() && post.post_status !== "auto-draft") {
      emptySlugPosts.push({
        wpPostId: post.ID,
        postType: post.post_type,
        postStatus: post.post_status,
        title: post.post_title || "",
      });
    }

    if (isZeroDate(post.post_date_gmt) || isZeroDate(post.post_modified_gmt)) {
      zeroDateAnomaliesCount++;
    }

    if (post.post_parent > 0 && !postIdsSet.has(post.post_parent)) {
      orphanedParentReferences.push({
        wpPostId: post.ID,
        postType: post.post_type,
        wpParentId: post.post_parent,
      });
    }

    if (post.post_type !== "attachment" && post.post_name?.trim()) {
      const typeSlugKey = `${post.post_type}::${post.post_name.trim().toLowerCase()}`;
      const list = slugByTypeMap.get(typeSlugKey) || [];
      list.push({ wpPostId: post.ID, postStatus: post.post_status });
      slugByTypeMap.set(typeSlugKey, list);

      const globalList = slugGlobalMap.get(post.post_name.trim().toLowerCase()) || [];
      globalList.push({ wpPostId: post.ID, postType: post.post_type, postStatus: post.post_status });
      slugGlobalMap.set(post.post_name.trim().toLowerCase(), globalList);
    }

    if (post.post_type !== "attachment" && post.post_status === "publish") {
      const pubIso = toIsoGmt(post.post_date_gmt) || toIsoGmt(post.post_date);
      if (pubIso) {
        if (!earliestPublished || pubIso < earliestPublished) earliestPublished = pubIso;
        if (!latestPublished || pubIso > latestPublished) latestPublished = pubIso;
      }
    }

    if (post.post_content) {
      const blocks = extractGutenbergBlocks(post.post_content);
      if (blocks.length > 0) {
        gutenbergPostsCount++;
        for (const b of blocks) {
          detectedBlocks[b] = (detectedBlocks[b] || 0) + 1;
        }
      }
      const shortcodes = extractShortcodes(post.post_content);
      if (shortcodes.length > 0) {
        shortcodePostsCount++;
        for (const sc of shortcodes) {
          detectedShortcodes[sc] = (detectedShortcodes[sc] || 0) + 1;
        }
      }
    }
  }

  const duplicateSlugsWithinType: WordPressSourceInventoryReport["posts"]["duplicateSlugsWithinType"] = [];
  for (const [key, items] of slugByTypeMap.entries()) {
    if (items.length > 1) {
      const [postType, slug] = key.split("::");
      duplicateSlugsWithinType.push({
        postType,
        slug,
        wpPostIds: items.map((i) => i.wpPostId),
        statuses: items.map((i) => i.postStatus),
      });
    }
  }

  const duplicateSlugsAcrossTypes: WordPressSourceInventoryReport["posts"]["duplicateSlugsAcrossTypes"] = [];
  for (const [slug, occurrences] of slugGlobalMap.entries()) {
    const distinctTypes = new Set(occurrences.map((o) => o.postType));
    if (distinctTypes.size > 1) {
      duplicateSlugsAcrossTypes.push({ slug, occurrences });
    }
  }

  // Analyze postmeta
  let serializedPhpRows = 0;
  const metaStats = new Map<
    string,
    {
      rowCount: number;
      posts: Set<number>;
      postCounts: Map<number, number>;
      serializedPhpCount: number;
      maxByteLength: number;
    }
  >();
  const thumbnailRefs: Array<{ postId: number; referencedThumbnailId: string }> = [];
  const attachmentMetaByPostId = new Map<number, Map<string, string>>();

  for (const row of dataset.postmeta) {
    const key = row.meta_key ?? "(null)";
    const val = row.meta_value ?? "";
    const isPhp = isSerializedPhp(val);
    if (isPhp) serializedPhpRows++;

    let stat = metaStats.get(key);
    if (!stat) {
      stat = {
        rowCount: 0,
        posts: new Set<number>(),
        postCounts: new Map<number, number>(),
        serializedPhpCount: 0,
        maxByteLength: 0,
      };
      metaStats.set(key, stat);
    }
    stat.rowCount++;
    stat.posts.add(row.post_id);
    stat.postCounts.set(row.post_id, (stat.postCounts.get(row.post_id) || 0) + 1);
    if (isPhp) stat.serializedPhpCount++;
    stat.maxByteLength = Math.max(stat.maxByteLength, Buffer.byteLength(val, "utf8"));

    if (key === "_thumbnail_id" && val.trim()) {
      thumbnailRefs.push({ postId: row.post_id, referencedThumbnailId: val.trim() });
    }

    if (attachmentIdMap.has(row.post_id)) {
      let m = attachmentMetaByPostId.get(row.post_id);
      if (!m) {
        m = new Map<string, string>();
        attachmentMetaByPostId.set(row.post_id, m);
      }
      if (!m.has(key)) m.set(key, val);
    }
  }

  let duplicatePostMetaPairsCount = 0;
  const keysSummary: PostMetaKeySummary[] = [];
  const unknownMetaKeys: string[] = [];

  for (const [metaKey, stat] of metaStats.entries()) {
    let dupRows = 0;
    for (const c of stat.postCounts.values()) {
      if (c > 1) {
        duplicatePostMetaPairsCount++;
        dupRows += c - 1;
      }
    }
    const category = classifyMetaKey(metaKey);
    if (category === "custom_or_unknown") unknownMetaKeys.push(metaKey);
    keysSummary.push({
      metaKey,
      rowCount: stat.rowCount,
      distinctPostCount: stat.posts.size,
      duplicateRowCount: dupRows,
      serializedPhpCount: stat.serializedPhpCount,
      maxByteLength: stat.maxByteLength,
      category,
    });
  }
  keysSummary.sort((a, b) => b.rowCount - a.rowCount);
  unknownMetaKeys.sort();

  const missingThumbnailTargets = thumbnailRefs.filter((ref) => {
    const idNum = Number(ref.referencedThumbnailId);
    return !Number.isInteger(idNum) || !attachmentIdMap.has(idNum);
  });

  // Analyze Options & SEO Plugins
  const optionsMap = new Map<string, string>();
  for (const opt of dataset.options) {
    optionsMap.set(opt.option_name, opt.option_value ?? "");
  }

  let activePlugins: string[] = [];
  const activePluginsRaw = optionsMap.get("active_plugins");
  if (activePluginsRaw) {
    const parsedPlugins = safeParsePhpSerialized(activePluginsRaw);
    if (Array.isArray(parsedPlugins)) {
      activePlugins = parsedPlugins.filter((p): p is string => typeof p === "string");
    }
  }

  const seoMatchers: Array<{ name: string; pluginPattern: RegExp; metaPrefixes: string[] }> = [
    { name: "Rank Math", pluginPattern: /rank-math/i, metaPrefixes: ["rank_math_"] },
    { name: "Yoast SEO", pluginPattern: /wordpress-seo|yoast/i, metaPrefixes: ["_yoast_wpseo_"] },
    { name: "All in One SEO", pluginPattern: /all-in-one-seo/i, metaPrefixes: ["_aioseo_", "aioseo_"] },
    { name: "SEOPress", pluginPattern: /wp-seopress|seopress/i, metaPrefixes: ["_seopress_"] },
    { name: "The SEO Framework", pluginPattern: /autodescription/i, metaPrefixes: ["_genesis_"] },
  ];

  const seoPluginEvidence: WordPressSourceInventoryReport["metadata"]["seoPluginEvidence"] = {};
  const detectedSeoPlugins: string[] = [];

  for (const matcher of seoMatchers) {
    const activeMatch = activePlugins.some((p) => matcher.pluginPattern.test(p));
    const matchedPrefixes: string[] = [];
    let metaKeyCount = 0;
    for (const ks of keysSummary) {
      if (matcher.metaPrefixes.some((pfx) => ks.metaKey.startsWith(pfx))) {
        metaKeyCount += ks.rowCount;
        matchedPrefixes.push(ks.metaKey);
      }
    }
    seoPluginEvidence[matcher.name] = {
      activePluginMatch: activeMatch,
      metaKeyCount,
      matchedPrefixes: matchedPrefixes.slice(0, 25),
    };
    if (activeMatch || metaKeyCount > 0) {
      detectedSeoPlugins.push(matcher.name);
    }
  }

  // Taxonomies
  const termById = new Map<number, WpRawTerm>(dataset.terms.map((t) => [t.term_id, t]));
  const termTaxonomyById = new Map<number, WpRawTermTaxonomy>(
    dataset.termTaxonomy.map((tt) => [tt.term_taxonomy_id, tt])
  );
  const byTaxonomy: Record<string, number> = {};
  let hierarchicalParentsCount = 0;
  const orphanParentTerms: WordPressSourceInventoryReport["taxonomies"]["orphanParentTerms"] = [];
  const termsPreview: WordPressSourceInventoryReport["taxonomies"]["termsPreview"] = [];

  for (const tt of dataset.termTaxonomy) {
    byTaxonomy[tt.taxonomy] = (byTaxonomy[tt.taxonomy] || 0) + 1;
    if (tt.parent > 0) {
      hierarchicalParentsCount++;
      if (!termById.has(tt.parent)) {
        orphanParentTerms.push({
          termTaxonomyId: tt.term_taxonomy_id,
          taxonomy: tt.taxonomy,
          missingParentTermId: tt.parent,
        });
      }
    }
    const term = termById.get(tt.term_id);
    if (term) {
      termsPreview.push({
        wpTermId: term.term_id,
        wpTermTaxonomyId: tt.term_taxonomy_id,
        taxonomy: tt.taxonomy,
        name: term.name,
        slug: term.slug,
        parentTermId: tt.parent,
        hasDescription: Boolean(tt.description?.trim()),
        count: tt.count,
      });
    }
  }

  const termSlugMap = new Map<string, number[]>();
  for (const t of dataset.terms) {
    const arr = termSlugMap.get(t.slug.toLowerCase()) || [];
    arr.push(t.term_id);
    termSlugMap.set(t.slug.toLowerCase(), arr);
  }
  const duplicateTermSlugs = Array.from(termSlugMap.entries())
    .filter(([, ids]) => ids.length > 1)
    .map(([slug, termIds]) => ({ slug, termIds }));

  let orphanTermRelationshipsCount = 0;
  const orphanTermRelationshipSamples: WordPressSourceInventoryReport["taxonomies"]["orphanTermRelationshipSamples"] =
    [];
  for (const rel of dataset.termRelationships) {
    const hasPost = postIdsSet.has(rel.object_id);
    const hasTt = termTaxonomyById.has(rel.term_taxonomy_id);
    if (!hasPost || !hasTt) {
      orphanTermRelationshipsCount++;
      if (orphanTermRelationshipSamples.length < 25) {
        orphanTermRelationshipSamples.push({
          objectId: rel.object_id,
          termTaxonomyId: rel.term_taxonomy_id,
          reason: !hasPost ? "missing_post" : "missing_term_taxonomy",
        });
      }
    }
  }

  const termMetaStats = new Map<string, { rowCount: number; serializedPhpCount: number }>();
  for (const tm of dataset.termmeta) {
    const key = tm.meta_key ?? "(null)";
    const cur = termMetaStats.get(key) || { rowCount: 0, serializedPhpCount: 0 };
    cur.rowCount++;
    if (isSerializedPhp(tm.meta_value)) cur.serializedPhpCount++;
    termMetaStats.set(key, cur);
  }

  // Authors (strictly excluding emails, passwords, tokens)
  const userIdsSet = new Set<number>(dataset.users.map((u) => u.ID));
  const authoredCounts = new Map<number, number>();
  const missingAuthorReferences: WordPressSourceInventoryReport["authors"]["missingAuthorReferences"] = [];

  for (const post of dataset.posts) {
    if (post.post_type === "revision") continue;
    authoredCounts.set(post.post_author, (authoredCounts.get(post.post_author) || 0) + 1);
    if (post.post_author > 0 && !userIdsSet.has(post.post_author)) {
      missingAuthorReferences.push({
        wpPostId: post.ID,
        postType: post.post_type,
        missingAuthorId: post.post_author,
      });
    }
  }

  const userMetaByUserId = new Map<number, Map<string, string>>();
  for (const um of dataset.usermeta) {
    if (!um.meta_key || SENSITIVE_KEY_PATTERN.test(um.meta_key)) continue;
    let map = userMetaByUserId.get(um.user_id);
    if (!map) {
      map = new Map<string, string>();
      userMetaByUserId.set(um.user_id, map);
    }
    map.set(um.meta_key, um.meta_value ?? "");
  }

  const profiles = dataset.users.map((u) => {
    const um = userMetaByUserId.get(u.ID);
    const bio = um?.get("description") ?? "";
    const capsRaw = um?.get(`${dataset.tablePrefix}capabilities`);
    const parsedCaps = capsRaw ? safeParsePhpSerialized(capsRaw) : null;
    const wpRoles =
      parsedCaps && typeof parsedCaps === "object" && !Array.isArray(parsedCaps)
        ? Object.entries(parsedCaps as Record<string, unknown>)
            .filter(([, enabled]) => Boolean(enabled))
            .map(([role]) => role)
        : [];

    return {
      wpUserId: u.ID,
      userLogin: u.user_login,
      slug: u.user_nicename || u.user_login,
      displayName: u.display_name,
      websiteUrl: u.user_url?.trim() || null,
      hasBio: Boolean(bio.trim()),
      bioLength: bio.trim().length,
      authoredNonRevisionCount: authoredCounts.get(u.ID) || 0,
      wpRoles,
    };
  });

  // Comments (zero PII)
  const commentsByStatus: Record<string, number> = {};
  const commentsByType: Record<string, number> = {};
  const commentIdsSet = new Set<number>(dataset.comments.map((c) => c.comment_ID));
  let threadedRepliesCount = 0;
  let orphanPostReferencesCount = 0;
  let orphanParentCommentsCount = 0;

  for (const c of dataset.comments) {
    const st = c.comment_approved || "(empty)";
    commentsByStatus[st] = (commentsByStatus[st] || 0) + 1;
    const tp = c.comment_type || "comment";
    commentsByType[tp] = (commentsByType[tp] || 0) + 1;
    if (c.comment_parent > 0) {
      threadedRepliesCount++;
      if (!commentIdsSet.has(c.comment_parent)) orphanParentCommentsCount++;
    }
    if (!postIdsSet.has(c.comment_post_ID)) orphanPostReferencesCount++;
  }

  const commentMetaStats = new Map<string, { rowCount: number; serializedPhpCount: number }>();
  for (const cm of dataset.commentmeta) {
    const key = cm.meta_key ?? "(null)";
    const cur = commentMetaStats.get(key) || { rowCount: 0, serializedPhpCount: 0 };
    cur.rowCount++;
    if (isSerializedPhp(cm.meta_value)) cur.serializedPhpCount++;
    commentMetaStats.set(key, cur);
  }

  // Attachments & in-content media references
  const byMimeType: Record<string, number> = {};
  const derivativeSizesFrequency: Record<string, number> = {};
  const knownRelativePaths = new Set<string>();
  let withAttachedFileCount = 0;
  let missingAttachedFileCount = 0;
  let withAttachmentMetaCount = 0;
  let withAltTextCount = 0;
  let withCaptionCount = 0;
  let withDescriptionCount = 0;
  let attachedToParentPostCount = 0;
  const attachmentItems: WordPressSourceInventoryReport["attachments"]["items"] = [];

  for (const att of attachmentIdMap.values()) {
    const mime = att.post_mime_type || "application/octet-stream";
    byMimeType[mime] = (byMimeType[mime] || 0) + 1;
    const meta = attachmentMetaByPostId.get(att.ID);
    const relPath = meta?.get("_wp_attached_file")?.trim() || null;
    if (relPath) {
      withAttachedFileCount++;
      knownRelativePaths.add(relPath.toLowerCase());
    } else {
      missingAttachedFileCount++;
    }

    const alt = meta?.get("_wp_attachment_image_alt")?.trim() || "";
    if (alt) withAltTextCount++;
    if (att.post_excerpt?.trim()) withCaptionCount++;
    if (att.post_content?.trim()) withDescriptionCount++;
    if (att.post_parent > 0) attachedToParentPostCount++;

    let width: number | null = null;
    let height: number | null = null;
    let originalImageFileName: string | null = null;
    const derivativeKeys: string[] = [];
    const derivativeFiles: string[] = [];
    const attMetaRaw = meta?.get("_wp_attachment_metadata");
    if (attMetaRaw) {
      withAttachmentMetaCount++;
      const parsedAtt = safeParsePhpSerialized(attMetaRaw);
      if (parsedAtt && typeof parsedAtt === "object" && !Array.isArray(parsedAtt)) {
        const rec = parsedAtt as Record<string, unknown>;
        if (typeof rec.width === "number") width = rec.width;
        if (typeof rec.height === "number") height = rec.height;
        if (typeof rec.original_image === "string" && rec.original_image.trim()) {
          originalImageFileName = rec.original_image.trim();
          if (relPath) {
            const dir = relPath.includes("/") ? relPath.slice(0, relPath.lastIndexOf("/") + 1) : "";
            knownRelativePaths.add(`${dir}${originalImageFileName}`.toLowerCase());
          }
        }
        if (rec.sizes && typeof rec.sizes === "object" && !Array.isArray(rec.sizes)) {
          for (const [sizeName, sizeInfo] of Object.entries(rec.sizes as Record<string, unknown>)) {
            derivativeKeys.push(sizeName);
            derivativeSizesFrequency[sizeName] = (derivativeSizesFrequency[sizeName] || 0) + 1;
            if (
              relPath &&
              sizeInfo &&
              typeof sizeInfo === "object" &&
              typeof (sizeInfo as Record<string, unknown>).file === "string"
            ) {
              const sizeFile = String((sizeInfo as Record<string, unknown>).file).trim();
              if (sizeFile) {
                derivativeFiles.push(sizeFile);
                const dir = relPath.includes("/") ? relPath.slice(0, relPath.lastIndexOf("/") + 1) : "";
                knownRelativePaths.add(`${dir}${sizeFile}`.toLowerCase());
              }
            }
          }
        }
      }
    }

    const fileName = relPath
      ? relPath.split("/").pop() || `attachment-${att.ID}`
      : att.guid?.split("/").pop() || `attachment-${att.ID}`;

    attachmentItems.push({
      wpAttachmentId: att.ID,
      wpParentPostId: att.post_parent,
      fileName,
      relativePath: relPath,
      mimeType: mime,
      originalUrl: att.guid || "",
      hasAltText: Boolean(alt),
      hasCaption: Boolean(att.post_excerpt?.trim()),
      hasDescription: Boolean(att.post_content?.trim()),
      width,
      height,
      originalImageFileName,
      derivativeKeys,
      derivativeFiles,
    });
  }

  let inContentUploadReferencesCount = 0;
  const missingInContentMediaReferences: Array<{ postId: number; referencedPath: string }> = [];
  for (const post of dataset.posts) {
    if (post.post_type === "revision" || !post.post_content) continue;
    const refs = extractUploadPathsFromHtml(post.post_content);
    for (const refPath of refs) {
      inContentUploadReferencesCount++;
      if (!knownRelativePaths.has(refPath.toLowerCase())) {
        missingInContentMediaReferences.push({ postId: post.ID, referencedPath: refPath });
      }
    }
  }

  // Safe Options
  const safeOptions: Record<string, unknown> = {};
  const seoOptionsKeysFound: string[] = [];
  for (const [optName, optVal] of optionsMap.entries()) {
    if (SENSITIVE_KEY_PATTERN.test(optName)) continue;
    if (/seo|rank-math|wpseo|aioseo|seopress/i.test(optName)) {
      seoOptionsKeysFound.push(optName);
    }
    if (optName === "active_plugins") {
      safeOptions[optName] = activePlugins;
    } else if (isSerializedPhp(optVal)) {
      const parsed = safeParsePhpSerialized(optVal);
      safeOptions[optName] = parsed !== undefined && parsed !== null ? redactObject(parsed) : "[PHP_SERIALIZED]";
    } else {
      try {
        const jsonParsed = JSON.parse(optVal);
        safeOptions[optName] = redactObject(jsonParsed);
      } catch {
        safeOptions[optName] = optVal;
      }
    }
  }

  // Schema Compatibility Checks against prisma/schema.prisma
  const warnings: string[] = [];
  const recommendations: string[] = [];
  if (maxTitleLength > 512) {
    warnings.push(`Max post_title length (${maxTitleLength}) exceeds BlogPost.title VARCHAR(512).`);
    recommendations.push("Widen BlogPost.title to @db.Text before live import.");
  }
  if (maxSlugLength > 255) {
    warnings.push(`Max post_name length (${maxSlugLength}) exceeds BlogPost.slug VARCHAR(255).`);
  }
  if (maxGuidLength > 512) {
    warnings.push(`Max guid length (${maxGuidLength}) exceeds BlogPost.wpGuid VARCHAR(512).`);
  }
  if (duplicateSlugsWithinType.length > 0) {
    warnings.push(
      `Found ${duplicateSlugsWithinType.length} duplicate slug group(s) within the same post_type; importer must disambiguate non-published duplicates while preserving wpOriginalSlug.`
    );
  }
  if (zeroDateAnomaliesCount > 0) {
    warnings.push(
      `Found ${zeroDateAnomaliesCount} post row(s) with WordPress zero-date '0000-00-00 00:00:00'; importer must normalize these to NULL.`
    );
  }
  if (missingThumbnailTargets.length > 0) {
    warnings.push(
      `Found ${missingThumbnailTargets.length} _thumbnail_id reference(s) pointing to missing attachment IDs.`
    );
  }
  if (orphanRevisionsCount > 0) {
    warnings.push(
      `Found ${orphanRevisionsCount} revision(s) whose post_parent does not exist in wp_posts; cannot insert into BlogPostRevision with non-null postId FK unless parent placeholder or quarantine logging is used.`
    );
    recommendations.push("Log orphan revisions in BlogMigrationRun.warnings during import rather than dropping silently.");
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceLabel: dataset.sourceLabel,
    tablePrefix: dataset.tablePrefix,
    detectedTables: dataset.detectedTables,
    summary: {
      totalWpPostsRows: dataset.posts.length,
      contentPostsCount,
      pagesCount,
      customPostTypesCount,
      attachmentsCount: attachmentIdMap.size,
      revisionsCount,
      autosavesCount,
      postMetaRowsCount: dataset.postmeta.length,
      distinctPostMetaKeysCount: keysSummary.length,
      termsCount: dataset.terms.length,
      termTaxonomiesCount: dataset.termTaxonomy.length,
      termRelationshipsCount: dataset.termRelationships.length,
      termMetaRowsCount: dataset.termmeta.length,
      authorsCount: dataset.users.length,
      commentsCount: dataset.comments.length,
      commentMetaRowsCount: dataset.commentmeta.length,
      detectedSeoPlugins,
    },
    posts: {
      byType,
      byStatus,
      byTypeAndStatus,
      gutenbergPostsCount,
      detectedBlocks,
      shortcodePostsCount,
      detectedShortcodes,
      scheduledPosts,
      privatePostsCount,
      trashedPostsCount,
      emptySlugPosts,
      duplicateSlugsWithinType,
      duplicateSlugsAcrossTypes,
      zeroDateAnomaliesCount,
      orphanedParentReferences,
      publishedDateRange: { earliestGmt: earliestPublished, latestGmt: latestPublished },
      contentStats: { maxTitleLength, maxSlugLength, maxGuidLength, maxContentLength },
    },
    metadata: {
      totalRows: dataset.postmeta.length,
      distinctKeys: keysSummary.length,
      serializedPhpRows,
      duplicatePostMetaPairsCount,
      seoPluginEvidence,
      keys: keysSummary,
      unknownMetaKeys,
      featuredImageChecks: {
        thumbnailReferencesCount: thumbnailRefs.length,
        missingThumbnailTargets,
      },
    },
    taxonomies: {
      byTaxonomy,
      hierarchicalParentsCount,
      orphanParentTerms,
      orphanTermRelationshipsCount,
      orphanTermRelationshipSamples,
      duplicateTermSlugs,
      termMetaKeys: Array.from(termMetaStats.entries()).map(([metaKey, s]) => ({ metaKey, ...s })),
      termsPreview,
    },
    authors: {
      totalUsers: dataset.users.length,
      authorsWithContentCount: profiles.filter((p) => p.authoredNonRevisionCount > 0).length,
      missingAuthorReferences,
      profiles,
    },
    comments: {
      totalComments: dataset.comments.length,
      byStatus: commentsByStatus,
      byType: commentsByType,
      threadedRepliesCount,
      orphanPostReferencesCount,
      orphanParentCommentsCount,
      commentMetaRows: dataset.commentmeta.length,
      commentMetaKeys: Array.from(commentMetaStats.entries()).map(([metaKey, s]) => ({ metaKey, ...s })),
    },
    revisions: {
      totalRevisions: revisionsCount,
      autosavesCount,
      distinctParentPostsCount: revisionParentSet.size,
      orphanRevisionsCount,
      earliestGmt: earliestRevision,
      latestGmt: latestRevision,
    },
    attachments: {
      totalAttachments: attachmentIdMap.size,
      byMimeType,
      withAttachedFileCount,
      missingAttachedFileCount,
      withAttachmentMetaCount,
      withAltTextCount,
      withCaptionCount,
      withDescriptionCount,
      attachedToParentPostCount,
      derivativeSizesFrequency,
      inContentUploadReferencesCount,
      missingInContentMediaReferences,
      items: attachmentItems,
    },
    options: {
      siteUrl: optionsMap.get("siteurl") ?? null,
      homeUrl: optionsMap.get("home") ?? null,
      blogName: optionsMap.get("blogname") ?? null,
      blogDescription: optionsMap.get("blogdescription") ?? null,
      permalinkStructure: optionsMap.get("permalink_structure") ?? null,
      postsPerPage: optionsMap.has("posts_per_page") ? Number(optionsMap.get("posts_per_page")) || null : null,
      activeTheme: {
        template: optionsMap.get("template") ?? null,
        stylesheet: optionsMap.get("stylesheet") ?? null,
      },
      activePlugins,
      seoOptionsKeysFound,
      safeOptions,
    },
    schemaCompatibility: {
      compatible: maxTitleLength <= 512 && maxSlugLength <= 255 && maxGuidLength <= 512,
      warnings,
      recommendations,
    },
  };
}

export function renderSourceInventoryMarkdown(report: WordPressSourceInventoryReport): string {
  const lines: string[] = [];
  lines.push(`# WordPress Source Inventory Report`);
  lines.push(``);
  lines.push(`- **Generated At:** ${report.generatedAt}`);
  lines.push(`- **Source Label:** \`${report.sourceLabel}\``);
  lines.push(`- **Detected Table Prefix:** \`${report.tablePrefix}\``);
  lines.push(`- **Detected SEO Plugin(s):** ${report.summary.detectedSeoPlugins.length ? report.summary.detectedSeoPlugins.join(", ") : "None detected"}`);
  lines.push(`- **Site URL / Home URL:** ${report.options.siteUrl ?? "(unset)"} / ${report.options.homeUrl ?? "(unset)"}`);
  lines.push(`- **Permalink Structure:** \`${report.options.permalinkStructure ?? "(unset)"}\``);
  lines.push(`- **Active Theme:** \`${report.options.activeTheme.stylesheet ?? report.options.activeTheme.template ?? "(unset)"}\``);
  lines.push(``);
  lines.push(`## 1. High-Level Counts`);
  lines.push(``);
  lines.push(`| Category | Count |`);
  lines.push(`| :--- | ---: |`);
  lines.push(`| Total \`posts\` rows | ${report.summary.totalWpPostsRows} |`);
  lines.push(`| Blog posts (\`post_type = post\`) | ${report.summary.contentPostsCount} |`);
  lines.push(`| Pages (\`post_type = page\`) | ${report.summary.pagesCount} |`);
  lines.push(`| Custom post types | ${report.summary.customPostTypesCount} |`);
  lines.push(`| Attachments | ${report.summary.attachmentsCount} |`);
  lines.push(`| Revisions (incl. ${report.summary.autosavesCount} autosaves) | ${report.summary.revisionsCount} |`);
  lines.push(`| \`postmeta\` rows (${report.summary.distinctPostMetaKeysCount} distinct keys) | ${report.summary.postMetaRowsCount} |`);
  lines.push(`| Terms / TermTaxonomies / Relationships | ${report.summary.termsCount} / ${report.summary.termTaxonomiesCount} / ${report.summary.termRelationshipsCount} |`);
  lines.push(`| Authors (\`users\`) | ${report.summary.authorsCount} |`);
  lines.push(`| Comments (\`comments\` / \`commentmeta\`) | ${report.summary.commentsCount} / ${report.summary.commentMetaRowsCount} |`);
  lines.push(``);
  lines.push(`## 2. Posts Matrix (\`post_type\` × \`post_status\`)`);
  lines.push(``);
  lines.push(`| Post Type | Status Breakdown |`);
  lines.push(`| :--- | :--- |`);
  for (const [pt, statuses] of Object.entries(report.posts.byTypeAndStatus)) {
    const breakdown = Object.entries(statuses)
      .map(([st, cnt]) => `\`${st}\`: ${cnt}`)
      .join(", ");
    lines.push(`| \`${pt}\` | ${breakdown} |`);
  }
  lines.push(``);
  lines.push(`- **Gutenberg posts:** ${report.posts.gutenbergPostsCount} | **Shortcode posts:** ${report.posts.shortcodePostsCount}`);
  lines.push(`- **Duplicate slugs within same \`post_type\`:** ${report.posts.duplicateSlugsWithinType.length}`);
  lines.push(`- **Duplicate slugs across different \`post_type\`s:** ${report.posts.duplicateSlugsAcrossTypes.length}`);
  lines.push(`- **Empty slugs (non-auto-draft):** ${report.posts.emptySlugPosts.length}`);
  lines.push(`- **Zero-date anomalies (\`0000-00-00\`):** ${report.posts.zeroDateAnomaliesCount}`);
  lines.push(``);
  lines.push(`## 3. Metadata & SEO Plugin Evidence`);
  lines.push(``);
  lines.push(`- **Total \`postmeta\` rows:** ${report.metadata.totalRows} (${report.metadata.serializedPhpRows} PHP-serialized, ${report.metadata.duplicatePostMetaPairsCount} multi-row \`post_id + meta_key\` pairs)`);
  lines.push(`- **Missing \`_thumbnail_id\` targets:** ${report.metadata.featuredImageChecks.missingThumbnailTargets.length}`);
  lines.push(`- **Unknown/custom \`meta_key\` count:** ${report.metadata.unknownMetaKeys.length}`);
  lines.push(``);
  lines.push(`| SEO Plugin | Active in \`active_plugins\` | Matching \`postmeta\` Rows |`);
  lines.push(`| :--- | :---: | ---: |`);
  for (const [name, ev] of Object.entries(report.metadata.seoPluginEvidence)) {
    lines.push(`| ${name} | ${ev.activePluginMatch ? "Yes" : "No"} | ${ev.metaKeyCount} |`);
  }
  lines.push(``);
  lines.push(`## 4. Taxonomies, Authors, Comments & Attachments`);
  lines.push(``);
  lines.push(`- **Taxonomies:** ${Object.entries(report.taxonomies.byTaxonomy).map(([k, v]) => `\`${k}\` (${v})`).join(", ") || "None"}`);
  lines.push(`- **Orphan \`term_relationships\`:** ${report.taxonomies.orphanTermRelationshipsCount}`);
  lines.push(`- **Authors (PII-free):** ${report.authors.totalUsers} total (${report.authors.authorsWithContentCount} with authored content, ${report.authors.missingAuthorReferences.length} missing author refs)`);
  lines.push(`- **Comments (PII-free):** ${Object.entries(report.comments.byStatus).map(([k, v]) => `\`${k}\`: ${v}`).join(", ") || "None"}`);
  lines.push(`- **Attachments:** ${report.attachments.totalAttachments} (${report.attachments.missingAttachedFileCount} missing \`_wp_attached_file\`, ${report.attachments.missingInContentMediaReferences.length} missing in-content upload refs)`);
  lines.push(``);
  lines.push(`## 5. Schema Compatibility & Warnings`);
  lines.push(``);
  if (report.schemaCompatibility.warnings.length === 0) {
    lines.push(`No schema compatibility issues detected.`);
  } else {
    for (const w of report.schemaCompatibility.warnings) {
      lines.push(`- **Warning:** ${w}`);
    }
  }
  for (const r of report.schemaCompatibility.recommendations) {
    lines.push(`- **Recommendation:** ${r}`);
  }
  lines.push(``);
  return lines.join("\n");
}
