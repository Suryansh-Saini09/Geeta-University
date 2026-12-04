import type {
  BlogCommentStatus,
  BlogMediaCopyStatus,
  BlogPostStatus,
} from "@prisma/client";
import type { ImporterCliOptions } from "./importer-config";
import type {
  MediaResolutionSummary,
  ResolvedBlogMediaPlan,
} from "./importer-media";
import type {
  ImporterWpRawPost,
  WordPressImporterDataset,
} from "./importer-source";
import {
  extractGutenbergBlocks,
  extractShortcodes,
  isSerializedPhp,
  isZeroDate,
  safeParsePhpSerialized,
  type WpRawPostMeta,
} from "./inventory-core";

export interface TransformAuthorRecord {
  wpUserId: number;
  wpUserLogin: string | null;
  wpUserNicename: string | null;
  slug: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: null;
  bio: string | null;
  avatarUrl: null;
  websiteUrl: string | null;
  socialLinks: Record<string, string> | null;
  wpRoleRaw: string | null;
  isLegacyOnly: boolean;
}

export interface TransformMediaRecord {
  wpAttachmentId: number;
  wpParentPostId: number | null;
  wpGuid: string | null;
  fileName: string;
  originalRelativePath: string | null;
  originalUrl: string | null;
  storageKey: string | null;
  publicPath: string | null;
  mimeType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  sha256: string | null;
  altText: string | null;
  caption: string | null;
  description: string | null;
  wpAttachmentMetaRaw: string | null;
  derivatives: {
    isScaledPrimary: boolean;
    sourceDisk: string;
    originalImage: {
      relativePath: string;
      storageKey: string;
      publicPath: string;
      sizeBytes: number | null;
      sha256: string | null;
      sourceDisk: string;
      copyStatus: BlogMediaCopyStatus;
    } | null;
    sizes: Array<{
      sizeKey: string;
      fileName: string;
      relativePath: string;
      storageKey: string;
      publicPath: string;
      mimeType: string;
      width: number | null;
      height: number | null;
      sizeBytes: number | null;
      sha256: string | null;
      sourceDisk: string;
      copyStatus: BlogMediaCopyStatus;
    }>;
  } | null;
  copyStatus: BlogMediaCopyStatus;
  uploadedAt: Date | null;
}

export interface TransformTaxonomyRecord {
  key: "category" | "post_tag";
  label: string;
  description: string | null;
  hierarchical: boolean;
  isPublic: boolean;
}

export interface TransformTermRecord {
  wpTermId: number;
  name: string;
  slug: string;
  termGroup: number;
}

export interface TransformTermMetaRecord {
  wpMetaId: number;
  wpTermId: number;
  metaKey: string;
  metaValue: string | null;
  isSerializedPhp: boolean;
}

export interface TransformTermTaxonomyRecord {
  wpTermTaxonomyId: number;
  taxonomyType: "category" | "post_tag";
  wpTermId: number;
  description: string | null;
  wpParentTermId: number | null;
  count: number;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface TransformPostRecord {
  wpPostId: number;
  wpParentId: number | null;
  wpGuid: string | null;
  wpOriginalSlug: string;
  slug: string;
  postType: "post";
  title: string;
  excerpt: string | null;
  contentHtml: string;
  contentFormat: string;
  hasShortcodes: boolean;
  detectedShortcodes: string[] | null;
  detectedBlocks: string[] | null;
  wpStatusRaw: string;
  status: BlogPostStatus;
  wpAuthorId: number | null;
  featuredWpAttachmentId: number | null;
  publishedAt: Date | null;
  wpModifiedAt: Date | null;
  scheduledFor: Date | null;
  commentStatus: string | null;
  pingStatus: string | null;
  menuOrder: number;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalUrl: string | null;
  noIndex: boolean;
  noFollow: boolean;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  ogType: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImageUrl: string | null;
  twitterCard: string | null;
  structuredData: Record<string, unknown> | null;
  seoPluginSource: string | null;
  legacySource: string;
}

export interface TransformPostTaxonomyRecord {
  wpPostId: number;
  wpTermTaxonomyId: number;
  termOrder: number;
  isPrimary: boolean;
}

export interface TransformPostMetaRecord {
  wpMetaId: number;
  wpPostId: number;
  metaKey: string;
  metaValue: string | null;
  isSerializedPhp: boolean;
  isMapped: boolean;
}

export interface TransformPostRevisionRecord {
  wpRevisionId: number;
  wpParentPostId: number;
  wpPostType: string;
  wpStatusRaw: string;
  revisionNumber: number;
  isAutosave: boolean;
  title: string;
  slug: string | null;
  excerpt: string | null;
  contentHtml: string;
  snapshot: Record<string, unknown>;
  note: string | null;
  wpAuthorId: number | null;
  wpCreatedAt: Date | null;
  wpModifiedAt: Date | null;
}

export interface TransformCommentRecord {
  wpCommentId: number;
  wpPostId: number;
  wpParentCommentId: number | null;
  authorName: string;
  authorEmail: null;
  authorUrl: string | null;
  authorIp: null;
  userAgent: null;
  wpUserId: number | null;
  content: string;
  status: BlogCommentStatus;
  wpApprovedRaw: string;
  commentType: string;
  commentedAt: Date;
}

export interface TransformCommentMetaRecord {
  wpMetaId: number;
  wpCommentId: number;
  metaKey: string;
  metaValue: string | null;
  isSerializedPhp: boolean;
}

export interface TransformSettingsRecord {
  id: "default";
  blogTitle: string;
  blogDescription: string | null;
  postsPerPage: number;
  wpPostsPerPage: number | null;
  legacySiteUrl: string | null;
}

export interface HtmlSecurityFinding {
  wpPostId: number;
  slug: string;
  flags: string[];
  matchesCount: number;
}

export interface TransformWarningItem {
  code: string;
  message: string;
  wpId?: number;
}

export interface TransformedBlogDataset {
  authors: TransformAuthorRecord[];
  media: TransformMediaRecord[];
  taxonomies: TransformTaxonomyRecord[];
  terms: TransformTermRecord[];
  termMeta: TransformTermMetaRecord[];
  termTaxonomies: TransformTermTaxonomyRecord[];
  posts: TransformPostRecord[];
  postTaxonomies: TransformPostTaxonomyRecord[];
  postMeta: TransformPostMetaRecord[];
  revisions: TransformPostRevisionRecord[];
  comments: TransformCommentRecord[];
  commentMeta: TransformCommentMetaRecord[];
  settings: TransformSettingsRecord;
  exclusions: {
    autoDraftsExcluded: number;
    autoDraftIds: number[];
    pagesExcluded: number;
    customPostTypesExcluded: number;
    customPostTypeCounts: Record<string, number>;
    nonEditorialPostStatusesExcluded: Record<string, number>;
    nonPublicTaxonomiesExcluded: Record<string, number>;
    commentsExcluded: {
      totalExcluded: number;
      byReason: Record<string, number>;
    };
  };
  diagnostics: {
    fallbackPostsGenerated: Array<{
      wpPostId: number;
      wpOriginalSlug: string;
      resolvedSlug: string;
      resolvedTitle: string;
      reason: string;
    }>;
    zeroDatePostIds: number[];
    publishedCount: number;
    draftCount: number;
    primaryCategoryAssignedCount: number;
    stalePrimaryCategoryWarnings: Array<{
      wpPostId: number;
      referencedWpTermId: number;
      assignedCategoryTermIds: number[];
    }>;
    missingThumbnailTargets: Array<{
      wpPostId: number;
      referencedAttachmentId: number;
    }>;
    faqPostsCount: number;
    faqItemsCount: number;
    rejectedPhpObjectCount: number;
    htmlSecurityFindings: HtmlSecurityFinding[];
    warnings: TransformWarningItem[];
  };
}

const MAPPED_POST_META_KEYS = new Set<string>([
  "_thumbnail_id",
  "_post_faqs",
  "rank_math_title",
  "rank_math_description",
  "rank_math_canonical_url",
  "rank_math_robots",
  "rank_math_primary_category",
  "rank_math_facebook_title",
  "rank_math_facebook_description",
  "rank_math_twitter_title",
  "rank_math_twitter_description",
  "rank_math_twitter_card_type",
]);

function parseWpUtcDate(raw: string | Date | null | undefined): Date | null {
  if (!raw || isZeroDate(raw)) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const trimmed = String(raw).trim();
  const iso = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T") + (trimmed.endsWith("Z") ? "" : "Z");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function containsSerializedPhpObject(input: string): boolean {
  return /(?:^|[{;])(?:O|C):\d+:"[^"]+":\d+:\{/.test(input);
}

function slugifyAscii(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

function truncate(str: string, maxLen: number): string {
  return str.length <= maxLen ? str : str.slice(0, maxLen);
}

function sanitizeOptionalPublicUrl(raw: string | null | undefined, maxLen = 512): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      return null;
    }
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local")
    ) {
      return null;
    }
    return truncate(u.toString(), maxLen);
  } catch {
    return null;
  }
}

function detectHtmlSecurityHazards(wpPostId: number, slug: string, html: string): HtmlSecurityFinding | null {
  if (!html) return null;
  const flags: string[] = [];
  let matchesCount = 0;

  const checks: Array<{ label: string; regex: RegExp }> = [
    { label: "script_tag", regex: /<script\b/gi },
    { label: "inline_event_handler", regex: /\son[a-z]{2,24}\s*=/gi },
    { label: "javascript_uri", regex: /\bjavascript\s*:/gi },
    { label: "object_embed_applet_tag", regex: /<(?:object|embed|applet)\b/gi },
    { label: "iframe_tag", regex: /<iframe\b/gi },
  ];

  for (const check of checks) {
    const m = html.match(check.regex);
    if (m && m.length > 0) {
      flags.push(check.label);
      matchesCount += m.length;
    }
  }

  return flags.length > 0 ? { wpPostId, slug, flags, matchesCount } : null;
}

function decodePostFaqs(
  wpPostId: number,
  rawMetaValue: string | undefined,
  warnings: TransformWarningItem[]
): {
  structuredData: Record<string, unknown> | null;
  faqCount: number;
  rejectedPhpObject: boolean;
} {
  if (!rawMetaValue || !rawMetaValue.trim()) {
    return { structuredData: null, faqCount: 0, rejectedPhpObject: false };
  }

  if (!isSerializedPhp(rawMetaValue)) {
    warnings.push({
      code: "POST_FAQS_NOT_SERIALIZED_PHP",
      wpId: wpPostId,
      message: `_post_faqs on post #${wpPostId} is not serialized PHP; skipping structuredData FAQ generation.`,
    });
    return { structuredData: null, faqCount: 0, rejectedPhpObject: false };
  }

  if (containsSerializedPhpObject(rawMetaValue)) {
    warnings.push({
      code: "REJECTED_PHP_OBJECT_IN_FAQS",
      wpId: wpPostId,
      message: `_post_faqs on post #${wpPostId} contained unsafe serialized PHP object token (O:/C:) and was rejected.`,
    });
    return { structuredData: null, faqCount: 0, rejectedPhpObject: true };
  }

  const parsed = safeParsePhpSerialized(rawMetaValue);
  if (!parsed || typeof parsed !== "object") {
    warnings.push({
      code: "POST_FAQS_PARSE_ERROR",
      wpId: wpPostId,
      message: `_post_faqs on post #${wpPostId} failed safe PHP decode or returned unexpected type.`,
    });
    return { structuredData: null, faqCount: 0, rejectedPhpObject: false };
  }

  const entries = Array.isArray(parsed)
    ? parsed
    : Object.values(parsed as Record<string, unknown>);

  const mainEntity: Array<{
    "@type": "Question";
    name: string;
    acceptedAnswer: {
      "@type": "Answer";
      text: string;
    };
  }> = [];

  for (const item of entries) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const qRaw = typeof obj.question === "string" ? obj.question.trim() : "";
    const aRaw = typeof obj.answer === "string" ? obj.answer.trim() : "";
    if (!qRaw || !aRaw) continue;
    mainEntity.push({
      "@type": "Question",
      name: qRaw,
      acceptedAnswer: {
        "@type": "Answer",
        text: aRaw,
      },
    });
  }

  if (mainEntity.length === 0) {
    return { structuredData: null, faqCount: 0, rejectedPhpObject: false };
  }

  return {
    structuredData: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity,
    },
    faqCount: mainEntity.length,
    rejectedPhpObject: false,
  };
}

function parseRankMathRobots(raw: string | undefined): { noIndex: boolean; noFollow: boolean } {
  if (!raw || !raw.trim()) return { noIndex: false, noFollow: false };
  let tokens: string[] = [];

  if (isSerializedPhp(raw)) {
    if (!containsSerializedPhpObject(raw)) {
      const parsed = safeParsePhpSerialized(raw);
      if (Array.isArray(parsed)) {
        tokens = parsed.map((v) => String(v).toLowerCase());
      } else if (parsed && typeof parsed === "object") {
        tokens = Object.values(parsed as Record<string, unknown>).map((v) =>
          String(v).toLowerCase()
        );
      }
    }
  } else {
    tokens = raw
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }

  return {
    noIndex: tokens.includes("noindex"),
    noFollow: tokens.includes("nofollow"),
  };
}

function extractWpRoles(capabilitiesRaw: string | undefined): string | null {
  if (!capabilitiesRaw || !isSerializedPhp(capabilitiesRaw) || containsSerializedPhpObject(capabilitiesRaw)) {
    return null;
  }
  const parsed = safeParsePhpSerialized(capabilitiesRaw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const activeRoles = Object.entries(parsed as Record<string, unknown>)
    .filter(([, enabled]) => Boolean(enabled))
    .map(([role]) => role);
  return activeRoles.length > 0 ? truncate(activeRoles.join(","), 128) : null;
}

function buildMetaLookupByObjectId(
  rows: Array<{ post_id: number; meta_key: string | null; meta_value: string | null }>
): Map<number, Map<string, string>> {
  const out = new Map<number, Map<string, string>>();
  for (const r of rows) {
    if (!r.meta_key) continue;
    let m = out.get(r.post_id);
    if (!m) {
      m = new Map<string, string>();
      out.set(r.post_id, m);
    }
    if (!m.has(r.meta_key)) {
      m.set(r.meta_key, r.meta_value ?? "");
    }
  }
  return out;
}

function buildTermMetaLookup(
  rows: WordPressImporterDataset["termmeta"]
): Map<number, Map<string, string>> {
  const out = new Map<number, Map<string, string>>();
  for (const r of rows) {
    if (!r.meta_key) continue;
    let m = out.get(r.term_id);
    if (!m) {
      m = new Map<string, string>();
      out.set(r.term_id, m);
    }
    if (!m.has(r.meta_key)) {
      m.set(r.meta_key, r.meta_value ?? "");
    }
  }
  return out;
}

function toTransformMediaRecord(plan: ResolvedBlogMediaPlan): TransformMediaRecord {
  const hasDerivatives =
    plan.isScaledPrimary ||
    plan.originalImageVariant !== null ||
    plan.derivativeVariants.length > 0;

  return {
    wpAttachmentId: plan.wpAttachmentId,
    wpParentPostId: plan.wpParentPostId,
    wpGuid: plan.wpGuid ? truncate(plan.wpGuid, 512) : null,
    fileName: truncate(plan.fileName, 255),
    originalRelativePath: plan.originalRelativePath ? truncate(plan.originalRelativePath, 512) : null,
    originalUrl: plan.originalUrl ? truncate(plan.originalUrl, 512) : null,
    storageKey: plan.storageKey ? truncate(plan.storageKey, 512) : null,
    publicPath: plan.publicPath ? truncate(plan.publicPath, 512) : null,
    mimeType: truncate(plan.mimeType, 128),
    sizeBytes: plan.sizeBytes,
    width: plan.width,
    height: plan.height,
    sha256: plan.sha256,
    altText: plan.altText,
    caption: plan.caption,
    description: plan.description,
    wpAttachmentMetaRaw: plan.wpAttachmentMetaRaw,
    derivatives: hasDerivatives
      ? {
          isScaledPrimary: plan.isScaledPrimary,
          sourceDisk: plan.sourceDisk,
          originalImage: plan.originalImageVariant
            ? {
                relativePath: plan.originalImageVariant.relativePath,
                storageKey: plan.originalImageVariant.storageKey,
                publicPath: plan.originalImageVariant.publicPath,
                sizeBytes: plan.originalImageVariant.actualSizeBytes,
                sha256: plan.originalImageVariant.sha256,
                sourceDisk: plan.originalImageVariant.sourceDisk,
                copyStatus: plan.originalImageVariant.copyStatus,
              }
            : null,
          sizes: plan.derivativeVariants.map((d) => ({
            sizeKey: d.sizeKey ?? "unknown",
            fileName: d.fileName,
            relativePath: d.relativePath,
            storageKey: d.storageKey,
            publicPath: d.publicPath,
            mimeType: d.mimeType,
            width: d.width,
            height: d.height,
            sizeBytes: d.actualSizeBytes,
            sha256: d.sha256,
            sourceDisk: d.sourceDisk,
            copyStatus: d.copyStatus,
          })),
        }
      : null,
    copyStatus: plan.copyStatus,
    uploadedAt: plan.uploadedAt,
  };
}

export function transformWordPressDataset(params: {
  dataset: WordPressImporterDataset;
  mediaSummary: MediaResolutionSummary;
  cliOptions: ImporterCliOptions;
}): TransformedBlogDataset {
  const { dataset, mediaSummary, cliOptions } = params;
  const warnings: TransformWarningItem[] = [];

  for (const plan of mediaSummary.plans) {
    for (const w of plan.warnings) {
      warnings.push({ code: "MEDIA_WARNING", wpId: plan.wpAttachmentId, message: w });
    }
    for (const sec of plan.securityErrors) {
      warnings.push({ code: "MEDIA_SECURITY_BLOCKED", wpId: plan.wpAttachmentId, message: sec });
    }
  }

  // 1. Source exclusion reconciliation
  const autoDraftIds: number[] = [];
  let pagesExcluded = 0;
  const customPostTypeCounts: Record<string, number> = {};
  const nonEditorialPostStatusesExcluded: Record<string, number> = {};

  for (const row of dataset.allPostsSummary) {
    if (row.post_type === "attachment" || row.post_type === "revision") continue;
    if (row.post_type === "page") {
      pagesExcluded++;
      continue;
    }
    if (row.post_type === "post") {
      if (row.post_status === "auto-draft") {
        autoDraftIds.push(row.ID);
      } else if (row.post_status !== "publish" && row.post_status !== "draft") {
        nonEditorialPostStatusesExcluded[row.post_status] =
          (nonEditorialPostStatusesExcluded[row.post_status] || 0) + 1;
      }
      continue;
    }
    customPostTypeCounts[row.post_type] = (customPostTypeCounts[row.post_type] || 0) + 1;
  }

  const customPostTypesExcluded = Object.values(customPostTypeCounts).reduce((a, b) => a + b, 0);

  // 2. Authors (PII-free)
  const userMetaByUser = new Map<number, Map<string, string>>();
  for (const um of dataset.usermeta) {
    if (!um.meta_key) continue;
    let m = userMetaByUser.get(um.user_id);
    if (!m) {
      m = new Map<string, string>();
      userMetaByUser.set(um.user_id, m);
    }
    if (!m.has(um.meta_key)) {
      m.set(um.meta_key, um.meta_value ?? "");
    }
  }

  const usedAuthorSlugs = new Set<string>();
  const validWpUserIds = new Set<number>();
  const authors: TransformAuthorRecord[] = [];
  for (const u of dataset.users) {
    const um = userMetaByUser.get(u.ID) ?? new Map<string, string>();
    let baseSlug = slugifyAscii(u.user_nicename || u.user_login || `wp-user-${u.ID}`) || `wp-user-${u.ID}`;
    if (usedAuthorSlugs.has(baseSlug)) {
      baseSlug = `${baseSlug}-wp-${u.ID}`;
    }
    usedAuthorSlugs.add(baseSlug);
    validWpUserIds.add(u.ID);

    authors.push({
      wpUserId: u.ID,
      wpUserLogin: u.user_login ? truncate(u.user_login, 191) : null,
      wpUserNicename: u.user_nicename ? truncate(u.user_nicename, 191) : null,
      slug: truncate(baseSlug, 191),
      displayName: truncate(u.display_name?.trim() || u.user_nicename || u.user_login || `User #${u.ID}`, 255),
      firstName: um.get("first_name")?.trim() ? truncate(um.get("first_name")!.trim(), 191) : null,
      lastName: um.get("last_name")?.trim() ? truncate(um.get("last_name")!.trim(), 191) : null,
      email: null, // Explicitly stripped per privacy boundary
      bio: um.get("description")?.trim() || null,
      avatarUrl: null,
      websiteUrl: sanitizeOptionalPublicUrl(u.user_url, 512),
      socialLinks: null,
      wpRoleRaw: extractWpRoles(um.get(`${dataset.tablePrefix}capabilities`)),
      isLegacyOnly: true,
    });
  }

  // 3. Media
  const media: TransformMediaRecord[] = mediaSummary.plans.map(toTransformMediaRecord);
  const validWpAttachmentIds = new Set<number>(media.map((m) => m.wpAttachmentId));

  // 4. Taxonomies, Terms, TermMeta, TermTaxonomy
  const nonPublicTaxonomiesExcluded: Record<string, number> = {};
  const includedTermTaxonomiesRaw = dataset.termTaxonomy.filter((tt) => {
    if (tt.taxonomy === "category" || tt.taxonomy === "post_tag") {
      return true;
    }
    nonPublicTaxonomiesExcluded[tt.taxonomy] = (nonPublicTaxonomiesExcluded[tt.taxonomy] || 0) + 1;
    return false;
  });

  const taxonomies: TransformTaxonomyRecord[] = [];
  const presentTaxonomyKeys = new Set(includedTermTaxonomiesRaw.map((t) => t.taxonomy));
  if (presentTaxonomyKeys.has("category") || includedTermTaxonomiesRaw.length === 0) {
    taxonomies.push({
      key: "category",
      label: "Categories",
      description: "WordPress blog categories",
      hierarchical: true,
      isPublic: true,
    });
  }
  if (presentTaxonomyKeys.has("post_tag")) {
    taxonomies.push({
      key: "post_tag",
      label: "Tags",
      description: "WordPress blog tags",
      hierarchical: false,
      isPublic: true,
    });
  }

  const includedTermIds = new Set<number>(includedTermTaxonomiesRaw.map((tt) => tt.term_id));
  const terms: TransformTermRecord[] = dataset.terms
    .filter((t) => includedTermIds.has(t.term_id))
    .map((t) => ({
      wpTermId: t.term_id,
      name: truncate(t.name, 255),
      slug: truncate(t.slug, 255),
      termGroup: t.term_group ?? 0,
    }));

  const termMeta: TransformTermMetaRecord[] = dataset.termmeta
    .filter((tm) => includedTermIds.has(tm.term_id) && Boolean(tm.meta_key))
    .map((tm) => ({
      wpMetaId: tm.meta_id,
      wpTermId: tm.term_id,
      metaKey: truncate(tm.meta_key ?? "", 255),
      metaValue: tm.meta_value,
      isSerializedPhp: isSerializedPhp(tm.meta_value),
    }));

  const termMetaByTermId = buildTermMetaLookup(termMeta.map((tm) => ({
    meta_id: tm.wpMetaId,
    term_id: tm.wpTermId,
    meta_key: tm.metaKey,
    meta_value: tm.metaValue,
  })));

  const termTaxonomyById = new Map<number, TransformTermTaxonomyRecord>();
  const termTaxonomies: TransformTermTaxonomyRecord[] = includedTermTaxonomiesRaw.map((tt) => {
    const tm = termMetaByTermId.get(tt.term_id);
    const taxType = tt.taxonomy as "category" | "post_tag";
    const record: TransformTermTaxonomyRecord = {
      wpTermTaxonomyId: tt.term_taxonomy_id,
      taxonomyType: taxType,
      wpTermId: tt.term_id,
      description: tt.description?.trim() ? tt.description : null,
      wpParentTermId: tt.parent > 0 ? tt.parent : null,
      count: tt.count ?? 0,
      seoTitle: tm?.get("rank_math_title")?.trim() ? truncate(tm.get("rank_math_title")!.trim(), 512) : null,
      seoDescription: tm?.get("rank_math_description")?.trim() || null,
    };
    termTaxonomyById.set(record.wpTermTaxonomyId, record);
    return record;
  });

  // 5. Posts (only post_type='post' AND status IN ('publish', 'draft'))
  const editorialPosts = dataset.editorialPosts
    .filter((p) => p.post_type === "post" && (p.post_status === "publish" || p.post_status === "draft"))
    .slice()
    .sort((a, b) => a.ID - b.ID);

  const includedPostIds = new Set<number>(editorialPosts.map((p) => p.ID));
  const editorialPostMetaRaw: WpRawPostMeta[] = dataset.postmeta.filter((m) =>
    includedPostIds.has(m.post_id)
  );
  const postMetaLookup = buildMetaLookupByObjectId(editorialPostMetaRaw);

  const usedPostSlugs = new Set<string>();
  const fallbackPostsGenerated: TransformedBlogDataset["diagnostics"]["fallbackPostsGenerated"] = [];
  const zeroDatePostIds: number[] = [];
  const missingThumbnailTargets: TransformedBlogDataset["diagnostics"]["missingThumbnailTargets"] = [];
  const htmlSecurityFindings: HtmlSecurityFinding[] = [];
  let publishedCount = 0;
  let draftCount = 0;
  let faqPostsCount = 0;
  let faqItemsCount = 0;
  let rejectedPhpObjectCount = 0;

  const resolvePostSlugAndTitle = (post: ImporterWpRawPost) => {
    const rawSlug = (post.post_name ?? "").trim();
    const rawTitle = (post.post_title ?? "").trim();
    const isDraft = post.post_status === "draft";

    let title = rawTitle;
    let slug = rawSlug;
    let fallbackReason: string | null = null;

    if (!title) {
      title = isDraft ? `Untitled Draft (WP #${post.ID})` : `Untitled Post (WP #${post.ID})`;
      fallbackReason = "empty_title";
    }

    if (!slug) {
      const slugFromTitle = slugifyAscii(rawTitle);
      if (slugFromTitle) {
        slug = `${slugFromTitle}-wp-${post.ID}`;
      } else {
        slug = `${isDraft ? "draft" : "post"}-wp-${post.ID}`;
      }
      fallbackReason = fallbackReason ? "empty_title_and_slug" : "empty_slug";
    }

    slug = truncate(slug, 255);
    if (usedPostSlugs.has(slug)) {
      const disambiguated = truncate(`${slug}-wp-${post.ID}`, 255);
      warnings.push({
        code: "DUPLICATE_POST_SLUG_DISAMBIGUATED",
        wpId: post.ID,
        message: `Post #${post.ID} slug "${slug}" collided; disambiguated to "${disambiguated}".`,
      });
      slug = disambiguated;
    }
    usedPostSlugs.add(slug);

    if (fallbackReason) {
      fallbackPostsGenerated.push({
        wpPostId: post.ID,
        wpOriginalSlug: post.post_name ?? "",
        resolvedSlug: slug,
        resolvedTitle: title,
        reason: fallbackReason,
      });
    }

    return { title: truncate(title, 512), slug };
  };

  const posts: TransformPostRecord[] = [];
  for (const p of editorialPosts) {
    const { title, slug } = resolvePostSlugAndTitle(p);
    const meta = postMetaLookup.get(p.ID) ?? new Map<string, string>();
    const isZero = isZeroDate(p.post_date_gmt) || isZeroDate(p.post_date);
    if (isZero) {
      zeroDatePostIds.push(p.ID);
    }

    const status: BlogPostStatus = p.post_status === "publish" ? "PUBLISHED" : "DRAFT";
    if (status === "PUBLISHED") publishedCount++;
    else draftCount++;

    const publishedAt = isZero
      ? null
      : parseWpUtcDate(p.post_date_gmt) ?? parseWpUtcDate(p.post_date);
    const wpModifiedAt =
      isZeroDate(p.post_modified_gmt) && isZeroDate(p.post_modified)
        ? null
        : parseWpUtcDate(p.post_modified_gmt) ?? parseWpUtcDate(p.post_modified);

    let featuredWpAttachmentId: number | null = null;
    const rawThumb = meta.get("_thumbnail_id")?.trim();
    if (rawThumb && /^\d+$/.test(rawThumb)) {
      const thumbId = Number.parseInt(rawThumb, 10);
      if (validWpAttachmentIds.has(thumbId)) {
        featuredWpAttachmentId = thumbId;
      } else {
        missingThumbnailTargets.push({ wpPostId: p.ID, referencedAttachmentId: thumbId });
        warnings.push({
          code: "MISSING_THUMBNAIL_ATTACHMENT",
          wpId: p.ID,
          message: `Post #${p.ID} references _thumbnail_id=${thumbId}, which is not in attachments.`,
        });
      }
    }

    const contentHtml = p.post_content ?? "";
    const blocks = extractGutenbergBlocks(contentHtml);
    const shortcodes = extractShortcodes(contentHtml);
    const secFinding = detectHtmlSecurityHazards(p.ID, slug, contentHtml);
    if (secFinding) {
      htmlSecurityFindings.push(secFinding);
      warnings.push({
        code: "HTML_SECURITY_HAZARD_DETECTED",
        wpId: p.ID,
        message: `Post #${p.ID} (${slug}) contains potentially unsafe HTML patterns (${secFinding.flags.join(", ")}); preserved raw HTML for explicit render-time sanitization.`,
      });
    }

    const faqDecoded = decodePostFaqs(p.ID, meta.get("_post_faqs"), warnings);
    if (faqDecoded.rejectedPhpObject) rejectedPhpObjectCount++;
    if (faqDecoded.faqCount > 0) {
      faqPostsCount++;
      faqItemsCount += faqDecoded.faqCount;
    }

    const robots = parseRankMathRobots(meta.get("rank_math_robots"));
    const hasRankMathKeys = Array.from(meta.keys()).some((k) => k.startsWith("rank_math_"));

    const seoTitle = meta.get("rank_math_title")?.trim()
      ? truncate(meta.get("rank_math_title")!.trim(), 512)
      : null;
    const seoDescription = meta.get("rank_math_description")?.trim() || null;
    const canonicalUrl = sanitizeOptionalPublicUrl(meta.get("rank_math_canonical_url"), 512);
    const ogTitle = meta.get("rank_math_facebook_title")?.trim()
      ? truncate(meta.get("rank_math_facebook_title")!.trim(), 512)
      : null;
    const ogDescription = meta.get("rank_math_facebook_description")?.trim() || null;
    // Per schema audit: ignore rank_math_og_content_image; keep ogImageUrl null unless explicit URL
    const ogImageUrl = sanitizeOptionalPublicUrl(meta.get("rank_math_facebook_image"), 512);
    const twitterTitle = meta.get("rank_math_twitter_title")?.trim()
      ? truncate(meta.get("rank_math_twitter_title")!.trim(), 512)
      : null;
    const twitterDescription = meta.get("rank_math_twitter_description")?.trim() || null;
    const twitterImageUrl = sanitizeOptionalPublicUrl(meta.get("rank_math_twitter_image"), 512);
    const twitterCard = meta.get("rank_math_twitter_card_type")?.trim()
      ? truncate(meta.get("rank_math_twitter_card_type")!.trim(), 64)
      : null;

    posts.push({
      wpPostId: p.ID,
      wpParentId: p.post_parent > 0 ? p.post_parent : null,
      wpGuid: p.guid ? truncate(p.guid, 512) : null,
      wpOriginalSlug: truncate(p.post_name ?? "", 255),
      slug,
      postType: "post",
      title,
      excerpt: p.post_excerpt?.trim() ? p.post_excerpt.trim() : null,
      contentHtml,
      contentFormat: "wordpress-html",
      hasShortcodes: shortcodes.length > 0,
      detectedShortcodes: shortcodes.length > 0 ? Array.from(new Set(shortcodes)) : null,
      detectedBlocks: blocks.length > 0 ? Array.from(new Set(blocks)) : null,
      wpStatusRaw: p.post_status,
      status,
      wpAuthorId: validWpUserIds.has(p.post_author) ? p.post_author : null,
      featuredWpAttachmentId,
      publishedAt,
      wpModifiedAt,
      scheduledFor: null,
      commentStatus: p.comment_status ? truncate(p.comment_status, 32) : null,
      pingStatus: p.ping_status ? truncate(p.ping_status, 32) : null,
      menuOrder: p.menu_order ?? 0,
      seoTitle,
      seoDescription,
      canonicalUrl,
      noIndex: robots.noIndex,
      noFollow: robots.noFollow,
      ogTitle,
      ogDescription,
      ogImageUrl,
      ogType: ogTitle || ogDescription ? "article" : null,
      twitterTitle,
      twitterDescription,
      twitterImageUrl,
      twitterCard,
      structuredData: faqDecoded.structuredData,
      seoPluginSource: hasRankMathKeys ? "rank-math" : null,
      legacySource: cliOptions.source,
    });
  }

  // 6. PostTaxonomies (only included posts + included public term_taxonomies + validated primary category)
  const postRelDedupe = new Set<string>();
  const postTaxonomies: TransformPostTaxonomyRecord[] = [];
  const assignedCategoryTermsByPost = new Map<number, number[]>();

  for (const rel of dataset.termRelationships) {
    if (!includedPostIds.has(rel.object_id)) continue;
    const tt = termTaxonomyById.get(rel.term_taxonomy_id);
    if (!tt) continue;

    const dedupeKey = `${rel.object_id}::${rel.term_taxonomy_id}`;
    if (postRelDedupe.has(dedupeKey)) continue;
    postRelDedupe.add(dedupeKey);

    if (tt.taxonomyType === "category") {
      const list = assignedCategoryTermsByPost.get(rel.object_id) ?? [];
      list.push(tt.wpTermId);
      assignedCategoryTermsByPost.set(rel.object_id, list);
    }

    postTaxonomies.push({
      wpPostId: rel.object_id,
      wpTermTaxonomyId: rel.term_taxonomy_id,
      termOrder: rel.term_order ?? 0,
      isPrimary: false,
    });
  }

  let primaryCategoryAssignedCount = 0;
  const stalePrimaryCategoryWarnings: TransformedBlogDataset["diagnostics"]["stalePrimaryCategoryWarnings"] = [];
  for (const postId of includedPostIds) {
    const meta = postMetaLookup.get(postId);
    const primaryRaw = meta?.get("rank_math_primary_category")?.trim();
    if (!primaryRaw || !/^\d+$/.test(primaryRaw)) continue;
    const primaryTermId = Number.parseInt(primaryRaw, 10);
    if (primaryTermId <= 0) continue;

    const matchingLink = postTaxonomies.find((pt) => {
      if (pt.wpPostId !== postId) return false;
      const tt = termTaxonomyById.get(pt.wpTermTaxonomyId);
      return tt?.taxonomyType === "category" && tt.wpTermId === primaryTermId;
    });

    if (matchingLink) {
      matchingLink.isPrimary = true;
      primaryCategoryAssignedCount++;
    } else {
      const assigned = assignedCategoryTermsByPost.get(postId) ?? [];
      stalePrimaryCategoryWarnings.push({
        wpPostId: postId,
        referencedWpTermId: primaryTermId,
        assignedCategoryTermIds: assigned,
      });
      warnings.push({
        code: "STALE_RANK_MATH_PRIMARY_CATEGORY",
        wpId: postId,
        message: `Post #${postId} rank_math_primary_category=${primaryTermId} is not among assigned categories [${assigned.join(", ")}]; leaving isPrimary=false.`,
      });
    }
  }

  // 7. PostMeta (strictly for included BlogPosts)
  const postMeta: TransformPostMetaRecord[] = editorialPostMetaRaw
    .filter((m) => Boolean(m.meta_key))
    .map((m) => {
      const key = m.meta_key ?? "";
      return {
        wpMetaId: m.meta_id,
        wpPostId: m.post_id,
        metaKey: truncate(key, 255),
        metaValue: m.meta_value,
        isSerializedPhp: isSerializedPhp(m.meta_value),
        isMapped: MAPPED_POST_META_KEYS.has(key),
      };
    });

  // 8. Revisions (strictly parented to included BlogPosts, ordered chronologically per post)
  const revisionsByParent = new Map<number, typeof dataset.revisions>();
  for (const rev of dataset.revisions) {
    if (!includedPostIds.has(rev.post_parent)) continue;
    const list = revisionsByParent.get(rev.post_parent) ?? [];
    list.push(rev);
    revisionsByParent.set(rev.post_parent, list);
  }

  const revisions: TransformPostRevisionRecord[] = [];
  for (const [parentId, list] of revisionsByParent.entries()) {
    list.sort((a, b) => a.ID - b.ID);
    list.forEach((rev, index) => {
      revisions.push({
        wpRevisionId: rev.ID,
        wpParentPostId: parentId,
        wpPostType: truncate(rev.post_type, 64),
        wpStatusRaw: truncate(rev.post_status, 64),
        revisionNumber: index + 1,
        isAutosave: /autosave/i.test(rev.post_name),
        title: truncate(rev.post_title || `(Revision #${rev.ID})`, 512),
        slug: rev.post_name ? truncate(rev.post_name, 255) : null,
        excerpt: rev.post_excerpt?.trim() ? rev.post_excerpt.trim() : null,
        contentHtml: rev.post_content ?? "",
        snapshot: {
          wpRevisionId: rev.ID,
          wpParentPostId: parentId,
          wpPostName: rev.post_name,
        },
        note: null,
        wpAuthorId: validWpUserIds.has(rev.post_author) ? rev.post_author : null,
        wpCreatedAt: parseWpUtcDate(rev.post_date_gmt) ?? parseWpUtcDate(rev.post_date),
        wpModifiedAt: parseWpUtcDate(rev.post_modified_gmt) ?? parseWpUtcDate(rev.post_modified),
      });
    });
  }

  // 9. Comments (active/pending ordinary comments only; PII stripped)
  const excludedCommentReasons: Record<string, number> = {};
  for (const cs of dataset.allCommentsSummary) {
    const approved = cs.comment_approved;
    const cType = cs.comment_type || "comment";
    const isOrdinaryType = cType === "" || cType === "comment";
    const isIncludedStatus = approved === "1" || approved === "0";
    if (!isOrdinaryType) {
      excludedCommentReasons[`type:${cType}`] = (excludedCommentReasons[`type:${cType}`] || 0) + 1;
    } else if (!isIncludedStatus) {
      excludedCommentReasons[`status:${approved}`] = (excludedCommentReasons[`status:${approved}`] || 0) + 1;
    }
  }

  const includedCommentsRaw = dataset.comments.filter((c) => {
    const cType = c.comment_type || "comment";
    const isOrdinaryType = cType === "" || cType === "comment";
    const isIncludedStatus = c.comment_approved === "1" || c.comment_approved === "0";
    if (!isOrdinaryType || !isIncludedStatus) return false;
    if (!includedPostIds.has(c.comment_post_ID)) {
      excludedCommentReasons["non_editorial_post_parent"] =
        (excludedCommentReasons["non_editorial_post_parent"] || 0) + 1;
      return false;
    }
    return true;
  });

  const includedCommentIds = new Set<number>(includedCommentsRaw.map((c) => c.comment_ID));
  const comments: TransformCommentRecord[] = includedCommentsRaw.map((c) => {
    const status: BlogCommentStatus = c.comment_approved === "1" ? "APPROVED" : "PENDING";
    const rawParent = c.comment_parent > 0 ? c.comment_parent : null;
    const wpParentCommentId = rawParent && includedCommentIds.has(rawParent) ? rawParent : null;
    if (rawParent && !wpParentCommentId) {
      warnings.push({
        code: "ORPHANED_COMMENT_PARENT_CLEARED",
        wpId: c.comment_ID,
        message: `Comment #${c.comment_ID} referenced excluded/missing parent comment #${rawParent}; cleared parent link.`,
      });
    }

    const commentedAt = parseWpUtcDate(c.comment_date_gmt) ?? new Date(0);

    return {
      wpCommentId: c.comment_ID,
      wpPostId: c.comment_post_ID,
      wpParentCommentId,
      authorName: truncate(c.comment_author?.trim() || "Anonymous", 255),
      authorEmail: null, // PII stripped
      authorUrl: sanitizeOptionalPublicUrl(c.comment_author_url, 512),
      authorIp: null, // PII stripped
      userAgent: null, // PII stripped
      wpUserId: c.user_id > 0 ? c.user_id : null,
      content: c.comment_content ?? "",
      status,
      wpApprovedRaw: truncate(c.comment_approved, 32),
      commentType: truncate(c.comment_type || "comment", 32),
      commentedAt,
    };
  });

  const commentMeta: TransformCommentMetaRecord[] = dataset.commentmeta
    .filter((cm) => includedCommentIds.has(cm.comment_id) && Boolean(cm.meta_key))
    .map((cm) => ({
      wpMetaId: cm.meta_id,
      wpCommentId: cm.comment_id,
      metaKey: truncate(cm.meta_key ?? "", 255),
      metaValue: cm.meta_value,
      isSerializedPhp: isSerializedPhp(cm.meta_value),
    }));

  // 10. Settings
  const optionMap = new Map<string, string>();
  for (const opt of dataset.options) {
    optionMap.set(opt.option_name, opt.option_value ?? "");
  }
  const wpPostsPerPageRaw = optionMap.get("posts_per_page");
  const wpPostsPerPage =
    wpPostsPerPageRaw && /^\d+$/.test(wpPostsPerPageRaw.trim())
      ? Number.parseInt(wpPostsPerPageRaw.trim(), 10)
      : null;
  if (wpPostsPerPage !== null && wpPostsPerPage !== cliOptions.postsPerPage) {
    warnings.push({
      code: "POSTS_PER_PAGE_OVERRIDDEN",
      message: `WordPress posts_per_page=${wpPostsPerPage}; using safe Next.js pagination default postsPerPage=${cliOptions.postsPerPage}.`,
    });
  }

  const settings: TransformSettingsRecord = {
    id: "default",
    blogTitle: truncate(optionMap.get("blogname")?.trim() || "Geeta University Blog", 255),
    blogDescription: optionMap.get("blogdescription")?.trim() || null,
    postsPerPage: cliOptions.postsPerPage,
    wpPostsPerPage,
    legacySiteUrl: sanitizeOptionalPublicUrl(optionMap.get("home") || optionMap.get("siteurl"), 512),
  };

  return {
    authors,
    media,
    taxonomies,
    terms,
    termMeta,
    termTaxonomies,
    posts,
    postTaxonomies,
    postMeta,
    revisions,
    comments,
    commentMeta,
    settings,
    exclusions: {
      autoDraftsExcluded: autoDraftIds.length,
      autoDraftIds,
      pagesExcluded,
      customPostTypesExcluded,
      customPostTypeCounts,
      nonEditorialPostStatusesExcluded,
      nonPublicTaxonomiesExcluded,
      commentsExcluded: {
        totalExcluded: Object.values(excludedCommentReasons).reduce((a, b) => a + b, 0),
        byReason: excludedCommentReasons,
      },
    },
    diagnostics: {
      fallbackPostsGenerated,
      zeroDatePostIds,
      publishedCount,
      draftCount,
      primaryCategoryAssignedCount,
      stalePrimaryCategoryWarnings,
      missingThumbnailTargets,
      faqPostsCount,
      faqItemsCount,
      rejectedPhpObjectCount,
      htmlSecurityFindings,
      warnings,
    },
  };
}
