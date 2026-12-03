import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mariadb, { type Connection as MariadbConnection } from "mariadb";
import { sanitizeStorageKey } from "../../src/server/media/provider";
import { assertReadOnlySql, redactSensitiveText } from "./config";
import { assertSafeMediaRelativePath, FORBIDDEN_MEDIA_BASENAMES } from "./importer-media";
import { HIGH_RISK_SCRIPT_EXTENSIONS } from "./media-inventory-core";

export type BlogMediaCopyStatusValue =
  | "PENDING"
  | "COPIED"
  | "VERIFIED"
  | "MISSING_SOURCE"
  | "FAILED";

export type AuditVerdict = "PASS" | "CONDITIONAL" | "FAIL";

export const DEFAULT_REHEARSAL_MEDIA_ROOT =
  "D:\\Geeta Edu\\staging\\db-rehearsal\\media-storage";
export const DEFAULT_REHEARSAL_DB_HOST_ALLOWLIST = new Set(["127.0.0.1", "localhost", "::1"]);
export const DEFAULT_REHEARSAL_DB_PORT = 3307;
export const DEFAULT_REHEARSAL_DB_NAME = "u232028417_Geeta_Next";
export const DEFAULT_JSON_REPORT_PATH =
  "reports/blog-media-storage-integrity-20261203.json";
export const DEFAULT_MD_REPORT_PATH =
  "docs/blog-media-storage-integrity-20261203.md";
export const DEFAULT_APPLY_REPORT_PATH =
  "reports/blog-import-local-media-copy-20261203.json";

export interface RehearsalDbConnectionConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectTimeout: number;
  queryTimeout: number;
  multipleStatements: false;
  rawSecretToRedact: string;
}

export interface VerifyMediaStorageCliOptions {
  dbUrl?: string;
  mediaRoot: string;
  jsonReportPath: string;
  mdReportPath: string;
  applyReportPath?: string;
}

export interface DbBlogMediaRow {
  id: string;
  wpAttachmentId: number | null;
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
  derivatives: unknown;
  copyStatus: BlogMediaCopyStatusValue;
}

export interface DbBlogMigrationRunRow {
  id: string;
  status: string;
  sourceIdentifier: string;
  recordsExamined: number;
  recordsImported: number;
  recordsUpdated: number;
  recordsSkipped: number;
  recordsFailed: number;
  startedAt: string | Date;
  completedAt: string | Date | null;
}

export interface DbBlogPostMediaRefSummary {
  totalPosts: number;
  postsWithFeaturedMedia: number;
  sampleSharedPosts: Array<{
    wpPostId: number;
    slug: string;
    featuredMediaId: string | null;
    mediaWpAttachmentId: number | null;
    mediaStorageKey: string | null;
  }>;
}

export interface ExpectedVariantRef {
  rowId: string;
  wpAttachmentId: number | null;
  rowCopyStatus: BlogMediaCopyStatusValue;
  kind: "primary" | "original_image" | "derivative";
  sizeKey: string | null;
  storageKey: string;
  expectedSha256: string | null;
  expectedSizeBytes: number | null;
  variantCopyStatus: BlogMediaCopyStatusValue | null;
  sourceDisk: string | null;
  relativePath: string | null;
}

export interface PhysicalStorageFile {
  storageKey: string;
  sizeBytes: number;
  sha256: string;
}

export interface PhysicalStorageScanResult {
  mediaRootResolved: string;
  totalDirectories: number;
  totalFiles: number;
  totalBytes: number;
  symlinksSkipped: string[];
  containmentViolations: string[];
  forbiddenOrScriptFiles: string[];
  zeroByteFiles: string[];
  filesByStorageKey: Map<string, PhysicalStorageFile>;
}

export interface SharedStorageKeyGroupReport {
  storageKey: string;
  attachmentIds: number[];
  kinds: Array<"primary" | "original_image" | "derivative">;
  rowCopyStatuses: BlogMediaCopyStatusValue[];
  variantCopyStatuses: Array<BlogMediaCopyStatusValue | null>;
  expectedSha256: string | null;
  expectedSizeBytes: number | null;
  physicalPresent: boolean;
  physicalSha256: string | null;
  physicalSizeBytes: number | null;
  sha256Matches: boolean;
  sizeMatches: boolean;
  hasConflict: boolean;
  conflictDetails: string[];
}

export interface MissingExpectedVariantDetail {
  wpAttachmentId: number | null;
  rowId: string;
  rowCopyStatus: BlogMediaCopyStatusValue;
  kind: "primary" | "original_image" | "derivative";
  sizeKey: string | null;
  storageKey: string;
  variantCopyStatus: BlogMediaCopyStatusValue | null;
  classification: "expected_missing_attachment" | "stale_replaced_derivative" | "unexpected_missing";
  reason: string;
}

export interface MediaStorageIntegrityReport {
  generatedAt: string;
  verdict: AuditVerdict;
  verdictSummary: string;
  target: {
    databaseHost: string;
    databasePort: number;
    databaseName: string;
    mediaRoot: string;
    readOnlyModeEnforced: true;
  };
  latestMigrationRun: DbBlogMigrationRunRow | null;
  postFeaturedMediaCheck: DbBlogPostMediaRefSummary | null;
  databaseSummary: {
    totalBlogMediaRows: number;
    copyStatusCounts: Record<string, number>;
    nullStorageKeyRows: number;
    nullSha256Rows: number;
    copiedOrVerifiedMissingMetadataCount: number;
    expectedReferenceTotals: {
      totalReferences: number;
      primaryReferences: number;
      originalImageReferences: number;
      derivativeReferences: number;
      uniqueStorageKeysExpected: number;
      uniquePresentExpectedKeys: number;
      uniqueMissingExpectedKeys: number;
    };
  };
  filesystemSummary: {
    totalDirectories: number;
    totalFiles: number;
    totalBytes: number;
    totalMegabytes: number;
    symlinksOrReparsePointsCount: number;
    containmentViolationsCount: number;
    forbiddenOrScriptFilesCount: number;
    zeroByteFilesCount: number;
    unexpectedFilesOnDiskCount: number;
  };
  integrityChecks: {
    pathSafetyViolationsCount: number;
    sha256MismatchesCount: number;
    sizeMismatchesCount: number;
    metadataConflictsCount: number;
    unexpectedMissingFilesCount: number;
    copiedOrVerifiedAttachmentsMissingPrimaryOnDisk: number;
    failedOrPendingVariantsCount: number;
  };
  sharedStorageKeyGroups: {
    totalSharedKeyGroups: number;
    conflictingGroupsCount: number;
    groups: SharedStorageKeyGroupReport[];
  };
  missingSourceBreakdown: {
    totalMissingReferences: number;
    uniqueMissingStorageKeys: number;
    missingAttachmentIds: number[];
    wholeAttachmentMissingFilesCount: number;
    staleReplacedDerivativeFilesCount: number;
    staleAttachments: Array<{
      wpAttachmentId: number;
      rowCopyStatus: BlogMediaCopyStatusValue;
      sharedWithAttachmentId: number | null;
      staleMissingCount: number;
      staleFiles: string[];
    }>;
    items: MissingExpectedVariantDetail[];
  };
  applyReportCrossCheck: {
    applyReportChecked: boolean;
    applyReportPath: string | null;
    applyCopiedPlusVerifiedClaimed: number | null;
    applyMissingSourceClaimed: number | null;
    applyFailedClaimed: number | null;
    matchesPhysicalFileCount: boolean | null;
    matchesMissingCount: boolean | null;
    notes: string[];
  };
  failures: Array<{ code: string; message: string; details?: unknown }>;
  warnings: Array<{ code: string; message: string; details?: unknown }>;
  unexpectedFilesOnDisk: string[];
}

function normalizePosix(input: string): string {
  return input
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/");
}

function normalizeSha256(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(trimmed) ? trimmed : null;
}

function normalizePositiveIntOrZero(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return Math.trunc(value);
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number.parseInt(value.trim(), 10);
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * Parses CLI flags for the standalone rehearsal media storage verifier.
 */
export function parseVerifyMediaStorageArgs(argv: string[]): VerifyMediaStorageCliOptions {
  let dbUrl: string | undefined;
  let mediaRoot = DEFAULT_REHEARSAL_MEDIA_ROOT;
  let jsonReportPath = DEFAULT_JSON_REPORT_PATH;
  let mdReportPath = DEFAULT_MD_REPORT_PATH;
  let applyReportPath: string | undefined = DEFAULT_APPLY_REPORT_PATH;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--db-url") {
      dbUrl = argv[++i];
    } else if (arg.startsWith("--db-url=")) {
      dbUrl = arg.slice("--db-url=".length);
    } else if (arg === "--media-root") {
      mediaRoot = argv[++i] ?? mediaRoot;
    } else if (arg.startsWith("--media-root=")) {
      mediaRoot = arg.slice("--media-root=".length);
    } else if (arg === "--json-report") {
      jsonReportPath = argv[++i] ?? jsonReportPath;
    } else if (arg.startsWith("--json-report=")) {
      jsonReportPath = arg.slice("--json-report=".length);
    } else if (arg === "--md-report") {
      mdReportPath = argv[++i] ?? mdReportPath;
    } else if (arg.startsWith("--md-report=")) {
      mdReportPath = arg.slice("--md-report=".length);
    } else if (arg === "--apply-report") {
      applyReportPath = argv[++i];
    } else if (arg.startsWith("--apply-report=")) {
      applyReportPath = arg.slice("--apply-report=".length);
    } else if (arg === "--no-apply-report") {
      applyReportPath = undefined;
    } else if (arg === "--help" || arg === "-h") {
      continue;
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return {
    dbUrl: dbUrl?.trim() || undefined,
    mediaRoot: path.resolve(mediaRoot),
    jsonReportPath: path.resolve(jsonReportPath),
    mdReportPath: path.resolve(mdReportPath),
    applyReportPath: applyReportPath ? path.resolve(applyReportPath) : undefined,
  };
}

/**
 * Strictly validates that the DB URL points ONLY to the local rehearsal MariaDB
 * instance (127.0.0.1/localhost on port 3307, database u232028417_Geeta_Next).
 * Never falls back to .env DATABASE_URL or WP_DATABASE_URL.
 */
export function parseRehearsalReadOnlyDbConfig(
  explicitOrEnvUrl?: string
): RehearsalDbConnectionConfig {
  const rawUrl = (
    explicitOrEnvUrl ??
    process.env.REHEARSAL_READONLY_DATABASE_URL ??
    process.env.REHEARSAL_DATABASE_URL ??
    process.env.LOCAL_REHEARSAL_DATABASE_URL ??
    ""
  ).trim();

  if (!rawUrl) {
    throw new Error(
      "Missing local rehearsal database URL. Supply --db-url or set REHEARSAL_READONLY_DATABASE_URL pointing exclusively to mysql://...@127.0.0.1:3307/u232028417_Geeta_Next (never .env DATABASE_URL)."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Rehearsal database URL is not a valid MySQL/MariaDB URL.");
  }

  if (parsed.protocol !== "mysql:" && parsed.protocol !== "mariadb:") {
    throw new Error(
      `Unsupported rehearsal DB protocol "${parsed.protocol}". Expected mysql:// or mariadb://.`
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const port = parsed.port ? Number(parsed.port) : 3306;
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+|\/+$/g, ""));

  if (!DEFAULT_REHEARSAL_DB_HOST_ALLOWLIST.has(host)) {
    throw new Error(
      `Safety block: refusing connection to non-local host "${host}". Only localhost / 127.0.0.1 / ::1 is permitted.`
    );
  }

  if (port !== DEFAULT_REHEARSAL_DB_PORT) {
    throw new Error(
      `Safety block: refusing connection to port ${port}. Only local rehearsal port ${DEFAULT_REHEARSAL_DB_PORT} is permitted.`
    );
  }

  if (database !== DEFAULT_REHEARSAL_DB_NAME) {
    throw new Error(
      `Safety block: refusing database "${database}". Expected "${DEFAULT_REHEARSAL_DB_NAME}".`
    );
  }

  const user = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);
  if (!user) {
    throw new Error("Rehearsal database URL must specify a non-empty username.");
  }

  return {
    host,
    port,
    user,
    password,
    database,
    connectTimeout: 10000,
    queryTimeout: 30000,
    multipleStatements: false,
    rawSecretToRedact: rawUrl,
  };
}

/**
 * Validates that a DB storageKey is strictly safe under `blog-uploads/` and free of traversal or dangerous extensions.
 */
export function validateSafeStoredKey(storageKey: string): string {
  const normalized = normalizePosix(storageKey);
  if (!normalized.startsWith("blog-uploads/")) {
    throw new Error(`Storage key outside "blog-uploads/" namespace: "${storageKey}"`);
  }
  const sanitized = sanitizeStorageKey(normalized);
  if (sanitized !== normalized) {
    throw new Error(`Storage key did not pass sanitizeStorageKey identically: "${storageKey}"`);
  }
  const relUnderUploads = normalized.slice("blog-uploads/".length);
  assertSafeMediaRelativePath(relUnderUploads);
  return normalized;
}

/**
 * Extracts primary, originalImage, and derivative size expectations from all BlogMedia rows.
 */
export function extractExpectedMediaRefs(rows: DbBlogMediaRow[]): {
  refs: ExpectedVariantRef[];
  pathSafetyViolations: Array<{ rowId: string; wpAttachmentId: number | null; storageKey: string; error: string }>;
  nullStorageKeyRows: string[];
  nullSha256Rows: string[];
  copiedOrVerifiedMissingMetadataRows: Array<{ rowId: string; wpAttachmentId: number | null; reason: string }>;
} {
  const refs: ExpectedVariantRef[] = [];
  const pathSafetyViolations: Array<{
    rowId: string;
    wpAttachmentId: number | null;
    storageKey: string;
    error: string;
  }> = [];
  const nullStorageKeyRows: string[] = [];
  const nullSha256Rows: string[] = [];
  const copiedOrVerifiedMissingMetadataRows: Array<{
    rowId: string;
    wpAttachmentId: number | null;
    reason: string;
  }> = [];

  for (const row of rows) {
    const isClaimedPresent = row.copyStatus === "COPIED" || row.copyStatus === "VERIFIED";

    if (!row.storageKey || !row.storageKey.trim()) {
      nullStorageKeyRows.push(row.id);
      if (isClaimedPresent) {
        copiedOrVerifiedMissingMetadataRows.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          reason: `Row has copyStatus=${row.copyStatus} but null/empty storageKey`,
        });
      }
    } else {
      try {
        const safeKey = validateSafeStoredKey(row.storageKey);
        const normSha = normalizeSha256(row.sha256);
        const normSize = normalizePositiveIntOrZero(row.sizeBytes);
        if (!normSha) {
          nullSha256Rows.push(row.id);
          if (isClaimedPresent) {
            copiedOrVerifiedMissingMetadataRows.push({
              rowId: row.id,
              wpAttachmentId: row.wpAttachmentId,
              reason: `Row has copyStatus=${row.copyStatus} but missing/invalid primary sha256`,
            });
          }
        }
        if (isClaimedPresent && (normSize === null || normSize <= 0)) {
          copiedOrVerifiedMissingMetadataRows.push({
            rowId: row.id,
            wpAttachmentId: row.wpAttachmentId,
            reason: `Row has copyStatus=${row.copyStatus} but missing/non-positive primary sizeBytes`,
          });
        }
        refs.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          rowCopyStatus: row.copyStatus,
          kind: "primary",
          sizeKey: null,
          storageKey: safeKey,
          expectedSha256: normSha,
          expectedSizeBytes: normSize,
          variantCopyStatus: row.copyStatus,
          sourceDisk: null,
          relativePath: row.originalRelativePath,
        });
      } catch (err) {
        pathSafetyViolations.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          storageKey: row.storageKey,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    let parsedDerivatives: Record<string, unknown> | null = null;
    if (typeof row.derivatives === "string" && row.derivatives.trim()) {
      try {
        parsedDerivatives = asRecord(JSON.parse(row.derivatives));
      } catch {
        parsedDerivatives = null;
      }
    } else {
      parsedDerivatives = asRecord(row.derivatives);
    }

    if (!parsedDerivatives) continue;

    const orig = asRecord(parsedDerivatives.originalImage);
    if (orig && typeof orig.storageKey === "string" && orig.storageKey.trim()) {
      try {
        const safeKey = validateSafeStoredKey(orig.storageKey);
        const vStatus =
          typeof orig.copyStatus === "string" ? (orig.copyStatus as BlogMediaCopyStatusValue) : null;
        refs.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          rowCopyStatus: row.copyStatus,
          kind: "original_image",
          sizeKey: "original_image",
          storageKey: safeKey,
          expectedSha256: normalizeSha256(orig.sha256),
          expectedSizeBytes: normalizePositiveIntOrZero(orig.sizeBytes),
          variantCopyStatus: vStatus,
          sourceDisk: typeof orig.sourceDisk === "string" ? orig.sourceDisk : null,
          relativePath: typeof orig.relativePath === "string" ? orig.relativePath : null,
        });
      } catch (err) {
        pathSafetyViolations.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          storageKey: String(orig.storageKey),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const sizes = Array.isArray(parsedDerivatives.sizes) ? parsedDerivatives.sizes : [];
    for (const item of sizes) {
      const sizeObj = asRecord(item);
      if (!sizeObj || typeof sizeObj.storageKey !== "string" || !sizeObj.storageKey.trim()) {
        continue;
      }
      try {
        const safeKey = validateSafeStoredKey(sizeObj.storageKey);
        const vStatus =
          typeof sizeObj.copyStatus === "string"
            ? (sizeObj.copyStatus as BlogMediaCopyStatusValue)
            : null;
        refs.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          rowCopyStatus: row.copyStatus,
          kind: "derivative",
          sizeKey: typeof sizeObj.sizeKey === "string" ? sizeObj.sizeKey : null,
          storageKey: safeKey,
          expectedSha256: normalizeSha256(sizeObj.sha256),
          expectedSizeBytes: normalizePositiveIntOrZero(sizeObj.sizeBytes),
          variantCopyStatus: vStatus,
          sourceDisk: typeof sizeObj.sourceDisk === "string" ? sizeObj.sourceDisk : null,
          relativePath: typeof sizeObj.relativePath === "string" ? sizeObj.relativePath : null,
        });
      } catch (err) {
        pathSafetyViolations.push({
          rowId: row.id,
          wpAttachmentId: row.wpAttachmentId,
          storageKey: String(sizeObj.storageKey),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return {
    refs,
    pathSafetyViolations,
    nullStorageKeyRows,
    nullSha256Rows,
    copiedOrVerifiedMissingMetadataRows,
  };
}

/**
 * Recursively scans the physical media storage root using read-only fs/lstat/realpath calls.
 * Rejects symlinks, reparse points, containment escapes, and dangerous extensions.
 */
export function scanMediaStorageRoot(mediaRoot: string): PhysicalStorageScanResult {
  if (!fs.existsSync(mediaRoot)) {
    throw new Error(`Rehearsal media root does not exist: ${mediaRoot}`);
  }
  const rootLstat = fs.lstatSync(mediaRoot);
  if (rootLstat.isSymbolicLink() || !rootLstat.isDirectory()) {
    throw new Error(`Rehearsal media root must be a real directory (not a symlink): ${mediaRoot}`);
  }
  const mediaRootReal = fs.realpathSync(mediaRoot);

  let totalDirectories = 0;
  let totalFiles = 0;
  let totalBytes = 0;
  const symlinksSkipped: string[] = [];
  const containmentViolations: string[] = [];
  const forbiddenOrScriptFiles: string[] = [];
  const zeroByteFiles: string[] = [];
  const filesByStorageKey = new Map<string, PhysicalStorageFile>();

  function isContainedInsideRoot(candidatePath: string): boolean {
    const resolvedReal = fs.realpathSync(candidatePath);
    const rel = path.relative(mediaRootReal, resolvedReal);
    if (!rel) return true;
    return !rel.startsWith("..") && !path.isAbsolute(rel);
  }

  function walk(dirPath: string): void {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      const relKey = normalizePosix(path.relative(mediaRoot, fullPath));
      const stat = fs.lstatSync(fullPath);

      if (stat.isSymbolicLink()) {
        symlinksSkipped.push(relKey);
        continue;
      }

      if (!isContainedInsideRoot(fullPath)) {
        containmentViolations.push(relKey);
        continue;
      }

      if (stat.isDirectory()) {
        totalDirectories += 1;
        walk(fullPath);
        continue;
      }

      if (!stat.isFile()) {
        symlinksSkipped.push(relKey);
        continue;
      }

      const lowerBase = entry.name.toLowerCase();
      const dotIdx = lowerBase.lastIndexOf(".");
      const ext = dotIdx > 0 && dotIdx < lowerBase.length - 1 ? lowerBase.slice(dotIdx + 1) : "";
      if (FORBIDDEN_MEDIA_BASENAMES.has(lowerBase) || (ext && HIGH_RISK_SCRIPT_EXTENSIONS.has(ext))) {
        forbiddenOrScriptFiles.push(relKey);
      }

      const buf = fs.readFileSync(fullPath);
      const sha256 = createHash("sha256").update(buf).digest("hex");
      const sizeBytes = buf.byteLength;

      totalFiles += 1;
      totalBytes += sizeBytes;
      if (sizeBytes === 0) {
        zeroByteFiles.push(relKey);
      }

      filesByStorageKey.set(relKey, {
        storageKey: relKey,
        sizeBytes,
        sha256,
      });
    }
  }

  walk(mediaRootReal);

  return {
    mediaRootResolved: mediaRootReal,
    totalDirectories,
    totalFiles,
    totalBytes,
    symlinksSkipped,
    containmentViolations,
    forbiddenOrScriptFiles,
    zeroByteFiles,
    filesByStorageKey,
  };
}

/**
 * Compares extracted DB expectations against the read-only filesystem scan.
 * Pure verification core usable both live and from unit tests.
 */
export function evaluateMediaStorageIntegrity(params: {
  rows: DbBlogMediaRow[];
  scan: PhysicalStorageScanResult;
  databaseHost: string;
  databasePort: number;
  databaseName: string;
  latestMigrationRun?: DbBlogMigrationRunRow | null;
  postFeaturedMediaCheck?: DbBlogPostMediaRefSummary | null;
  applyReportCrossCheck?: MediaStorageIntegrityReport["applyReportCrossCheck"];
}): MediaStorageIntegrityReport {
  const { rows, scan } = params;
  const {
    refs,
    pathSafetyViolations,
    nullStorageKeyRows,
    nullSha256Rows,
    copiedOrVerifiedMissingMetadataRows,
  } = extractExpectedMediaRefs(rows);

  const copyStatusCounts: Record<string, number> = {};
  for (const row of rows) {
    copyStatusCounts[row.copyStatus] = (copyStatusCounts[row.copyStatus] ?? 0) + 1;
  }

  // Group all DB variant references by unique physical storageKey
  const refsByKey = new Map<string, ExpectedVariantRef[]>();
  for (const ref of refs) {
    const list = refsByKey.get(ref.storageKey) ?? [];
    list.push(ref);
    refsByKey.set(ref.storageKey, list);
  }

  // Track primary storageKeys mapped to COPIED/VERIFIED rows so stale derivatives on replaced keys can be explained
  const primaryOwnersByKey = new Map<string, number[]>();
  for (const row of rows) {
    if (
      row.storageKey &&
      row.wpAttachmentId !== null &&
      (row.copyStatus === "COPIED" || row.copyStatus === "VERIFIED")
    ) {
      const safeKey = normalizePosix(row.storageKey);
      const owners = primaryOwnersByKey.get(safeKey) ?? [];
      owners.push(row.wpAttachmentId);
      primaryOwnersByKey.set(safeKey, owners);
    }
  }

  const rowPrimaryStorageKeyByRowId = new Map<string, string>();
  for (const row of rows) {
    if (row.storageKey) {
      rowPrimaryStorageKeyByRowId.set(row.id, normalizePosix(row.storageKey));
    }
  }

  const failures: MediaStorageIntegrityReport["failures"] = [];
  const warnings: MediaStorageIntegrityReport["warnings"] = [];

  if (rows.length === 0) {
    failures.push({
      code: "EMPTY_BLOG_MEDIA_TABLE",
      message: "BlogMedia table returned 0 rows.",
    });
  }

  for (const v of pathSafetyViolations) {
    failures.push({
      code: "DB_PATH_SAFETY_VIOLATION",
      message: `Unsafe storageKey in BlogMedia row ${v.rowId} (wp #${v.wpAttachmentId ?? "?"}): ${v.error}`,
      details: v,
    });
  }

  for (const m of copiedOrVerifiedMissingMetadataRows) {
    failures.push({
      code: "COPIED_ROW_MISSING_HASH_OR_KEY",
      message: `BlogMedia row ${m.rowId} (wp #${m.wpAttachmentId ?? "?"}): ${m.reason}`,
      details: m,
    });
  }

  for (const sym of scan.symlinksSkipped) {
    failures.push({
      code: "SYMLINK_OR_REPARSE_DETECTED",
      message: `Symlink/reparse point or non-regular entry found inside storage root: ${sym}`,
    });
  }

  for (const esc of scan.containmentViolations) {
    failures.push({
      code: "REALPATH_CONTAINMENT_VIOLATION",
      message: `Physical entry escaped media root containment: ${esc}`,
    });
  }

  for (const sec of scan.forbiddenOrScriptFiles) {
    failures.push({
      code: "FORBIDDEN_OR_SCRIPT_FILE_ON_DISK",
      message: `High-risk script or forbidden filename found in media storage: ${sec}`,
    });
  }

  for (const zb of scan.zeroByteFiles) {
    failures.push({
      code: "ZERO_BYTE_FILE_ON_DISK",
      message: `Zero-byte file found in media storage: ${zb}`,
    });
  }

  let sha256MismatchesCount = 0;
  let sizeMismatchesCount = 0;
  let metadataConflictsCount = 0;
  let unexpectedMissingFilesCount = 0;
  let copiedOrVerifiedAttachmentsMissingPrimaryOnDisk = 0;
  let failedOrPendingVariantsCount = 0;
  let uniquePresentExpectedKeys = 0;
  let uniqueMissingExpectedKeys = 0;

  const sharedGroups: SharedStorageKeyGroupReport[] = [];
  const missingDetails: MissingExpectedVariantDetail[] = [];

  const sortedKeys = [...refsByKey.keys()].sort();
  for (const storageKey of sortedKeys) {
    const keyRefs = refsByKey.get(storageKey)!;
    const physical = scan.filesByStorageKey.get(storageKey) ?? null;

    const distinctExpectedShas = [...new Set(keyRefs.map((r) => r.expectedSha256).filter(Boolean))] as string[];
    const distinctExpectedSizes = [
      ...new Set(keyRefs.map((r) => r.expectedSizeBytes).filter((v): v is number => v !== null)),
    ];

    const conflicts: string[] = [];
    if (distinctExpectedShas.length > 1) {
      conflicts.push(`Conflicting expected sha256 values across references: ${distinctExpectedShas.join(", ")}`);
    }
    if (distinctExpectedSizes.length > 1) {
      conflicts.push(`Conflicting expected sizeBytes values across references: ${distinctExpectedSizes.join(", ")}`);
    }

    if (conflicts.length > 0) {
      metadataConflictsCount += 1;
      failures.push({
        code: "SHARED_STORAGE_KEY_METADATA_CONFLICT",
        message: `Metadata conflict for shared storageKey "${storageKey}": ${conflicts.join("; ")}`,
        details: { storageKey, conflicts },
      });
    }

    const expectedSha = distinctExpectedShas.length === 1 ? distinctExpectedShas[0] : null;
    const expectedSize = distinctExpectedSizes.length === 1 ? distinctExpectedSizes[0] : null;

    const hasCopiedOrVerifiedClaim = keyRefs.some(
      (r) => r.variantCopyStatus === "COPIED" || r.variantCopyStatus === "VERIFIED"
    );

    const hasFailedOrPendingClaim = keyRefs.some(
      (r) => r.variantCopyStatus === "FAILED" || r.variantCopyStatus === "PENDING"
    );
    if (hasFailedOrPendingClaim) {
      failedOrPendingVariantsCount += 1;
      failures.push({
        code: "FAILED_OR_PENDING_VARIANT",
        message: `Variant(s) at "${storageKey}" remain in FAILED or PENDING status.`,
        details: keyRefs,
      });
    }

    const shaMatches = Boolean(physical && expectedSha && physical.sha256 === expectedSha);
    const sizeMatches = Boolean(
      physical && expectedSize !== null && physical.sizeBytes === expectedSize
    );

    if (hasCopiedOrVerifiedClaim) {
      uniquePresentExpectedKeys += 1;
      if (!physical) {
        unexpectedMissingFilesCount += 1;
        const missingPrimary = keyRefs.some((r) => r.kind === "primary");
        if (missingPrimary) copiedOrVerifiedAttachmentsMissingPrimaryOnDisk += 1;
        failures.push({
          code: "CLAIMED_FILE_MISSING_ON_DISK",
          message: `Database claims COPIED/VERIFIED for "${storageKey}" but physical file does not exist on disk.`,
          details: { storageKey, refs: keyRefs },
        });
      } else {
        if (expectedSha && physical.sha256 !== expectedSha) {
          sha256MismatchesCount += 1;
          failures.push({
            code: "SHA256_MISMATCH",
            message: `SHA-256 mismatch at "${storageKey}": expected ${expectedSha}, got ${physical.sha256}.`,
          });
        }
        if (expectedSize !== null && physical.sizeBytes !== expectedSize) {
          sizeMismatchesCount += 1;
          failures.push({
            code: "SIZE_MISMATCH",
            message: `Size mismatch at "${storageKey}": expected ${expectedSize} bytes, got ${physical.sizeBytes} bytes.`,
          });
        }
      }
    } else {
      // Every ref for this storageKey has copyStatus MISSING_SOURCE (or missing variant copyStatus)
      uniqueMissingExpectedKeys += 1;
      if (physical) {
        warnings.push({
          code: "MISSING_SOURCE_FILE_ACTUALLY_PRESENT",
          message: `Storage key "${storageKey}" was marked MISSING_SOURCE in metadata, but exists physically on disk (${physical.sizeBytes} bytes).`,
        });
      } else {
        for (const ref of keyRefs) {
          const isWholeAttachmentMissing = ref.rowCopyStatus === "MISSING_SOURCE";
          const rowPrimaryKey = rowPrimaryStorageKeyByRowId.get(ref.rowId);
          const sharedOwners = rowPrimaryKey ? primaryOwnersByKey.get(rowPrimaryKey) ?? [] : [];
          const otherSharedOwner =
            ref.wpAttachmentId !== null
              ? sharedOwners.find((id) => id !== ref.wpAttachmentId) ?? null
              : null;

          const classification: MissingExpectedVariantDetail["classification"] = isWholeAttachmentMissing
            ? "expected_missing_attachment"
            : otherSharedOwner !== null && ref.kind === "derivative"
              ? "stale_replaced_derivative"
              : "unexpected_missing";

          const reason =
            classification === "expected_missing_attachment"
              ? `Whole WP attachment #${ref.wpAttachmentId ?? "?"} has copyStatus=MISSING_SOURCE on source disks A & B.`
              : classification === "stale_replaced_derivative"
                ? `Attachment #${ref.wpAttachmentId ?? "?"} shares primary key "${rowPrimaryKey}" with later WP attachment #${otherSharedOwner}, which replaced the image dimensions and left this historical derivative absent on source disk.`
                : `Variant marked ${ref.variantCopyStatus ?? "null"} on attachment #${ref.wpAttachmentId ?? "?"} (row status ${ref.rowCopyStatus}) is missing on disk.`;

          if (classification === "unexpected_missing") {
            unexpectedMissingFilesCount += 1;
            failures.push({
              code: "UNEXPECTED_MISSING_VARIANT",
              message: reason,
              details: ref,
            });
          }

          missingDetails.push({
            wpAttachmentId: ref.wpAttachmentId,
            rowId: ref.rowId,
            rowCopyStatus: ref.rowCopyStatus,
            kind: ref.kind,
            sizeKey: ref.sizeKey,
            storageKey: ref.storageKey,
            variantCopyStatus: ref.variantCopyStatus,
            classification,
            reason,
          });
        }
      }
    }

    const attachmentIds = [
      ...new Set(keyRefs.map((r) => r.wpAttachmentId).filter((v): v is number => v !== null)),
    ].sort((a, b) => a - b);

    if (attachmentIds.length > 1 || conflicts.length > 0) {
      sharedGroups.push({
        storageKey,
        attachmentIds,
        kinds: [...new Set(keyRefs.map((r) => r.kind))],
        rowCopyStatuses: [...new Set(keyRefs.map((r) => r.rowCopyStatus))],
        variantCopyStatuses: [...new Set(keyRefs.map((r) => r.variantCopyStatus))],
        expectedSha256: expectedSha,
        expectedSizeBytes: expectedSize,
        physicalPresent: Boolean(physical),
        physicalSha256: physical?.sha256 ?? null,
        physicalSizeBytes: physical?.sizeBytes ?? null,
        sha256Matches: hasCopiedOrVerifiedClaim ? shaMatches : true,
        sizeMatches: hasCopiedOrVerifiedClaim ? sizeMatches : true,
        hasConflict: conflicts.length > 0,
        conflictDetails: conflicts,
      });
    }
  }

  // Detect any physical files on disk not referenced by any BlogMedia row
  const unexpectedFilesOnDisk = [...scan.filesByStorageKey.keys()]
    .filter((key) => !refsByKey.has(key))
    .sort();

  if (unexpectedFilesOnDisk.length > 0) {
    warnings.push({
      code: "UNREFERENCED_PHYSICAL_FILES_ON_DISK",
      message: `${unexpectedFilesOnDisk.length} physical file(s) exist in media storage without any BlogMedia reference.`,
      details: unexpectedFilesOnDisk.slice(0, 25),
    });
  }

  const wholeAttachmentMissingItems = missingDetails.filter(
    (m) => m.classification === "expected_missing_attachment"
  );
  const staleDerivativeItems = missingDetails.filter(
    (m) => m.classification === "stale_replaced_derivative"
  );

  if (wholeAttachmentMissingItems.length > 0) {
    const missingIds = [
      ...new Set(
        wholeAttachmentMissingItems
          .map((m) => m.wpAttachmentId)
          .filter((v): v is number => v !== null)
      ),
    ].sort((a, b) => a - b);
    warnings.push({
      code: "EXPECTED_MISSING_SOURCE_ATTACHMENTS",
      message: `${missingIds.length} attachment(s) (${missingIds.map((id) => `#${id}`).join(", ")}) accounting for ${wholeAttachmentMissingItems.length} files remain MISSING_SOURCE from WordPress source disks.`,
    });
  }

  if (staleDerivativeItems.length > 0) {
    const staleIds = [
      ...new Set(
        staleDerivativeItems.map((m) => m.wpAttachmentId).filter((v): v is number => v !== null)
      ),
    ].sort((a, b) => a - b);
    warnings.push({
      code: "STALE_REPLACED_ATTACHMENT_DERIVATIVES",
      message: `${staleDerivativeItems.length} historical derivative file(s) on attachment(s) ${staleIds.map((id) => `#${id}`).join(", ")} are absent on disk because a later shared-path attachment replaced the underlying file dimensions.`,
    });
  }

  // Build grouped stale-attachment summary
  const staleByAtt = new Map<number, string[]>();
  for (const item of staleDerivativeItems) {
    if (item.wpAttachmentId === null) continue;
    const arr = staleByAtt.get(item.wpAttachmentId) ?? [];
    arr.push(item.storageKey);
    staleByAtt.set(item.wpAttachmentId, arr);
  }
  const staleAttachments = [...staleByAtt.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wpAttachmentId, staleFiles]) => {
      const row = rows.find((r) => r.wpAttachmentId === wpAttachmentId);
      const primaryKey = row?.storageKey ? normalizePosix(row.storageKey) : null;
      const sharedOwners = primaryKey ? primaryOwnersByKey.get(primaryKey) ?? [] : [];
      const sharedWith = sharedOwners.find((id) => id !== wpAttachmentId) ?? null;
      return {
        wpAttachmentId,
        rowCopyStatus: row?.copyStatus ?? ("MISSING_SOURCE" as BlogMediaCopyStatusValue),
        sharedWithAttachmentId: sharedWith,
        staleMissingCount: staleFiles.length,
        staleFiles: [...staleFiles].sort(),
      };
    });

  const missingAttachmentIds = rows
    .filter((r) => r.copyStatus === "MISSING_SOURCE" && r.wpAttachmentId !== null)
    .map((r) => r.wpAttachmentId as number)
    .sort((a, b) => a - b);

  // Cross-check counts against apply report if provided
  const applyReportCrossCheck: MediaStorageIntegrityReport["applyReportCrossCheck"] = params.applyReportCrossCheck ?? {
    applyReportChecked: false,
    applyReportPath: null,
    applyCopiedPlusVerifiedClaimed: null,
    applyMissingSourceClaimed: null,
    applyFailedClaimed: null,
    matchesPhysicalFileCount: null,
    matchesMissingCount: null,
    notes: [],
  };

  if (
    applyReportCrossCheck.applyReportChecked &&
    applyReportCrossCheck.applyCopiedPlusVerifiedClaimed !== null &&
    applyReportCrossCheck.matchesPhysicalFileCount === false
  ) {
    failures.push({
      code: "APPLY_REPORT_FILE_COUNT_DRIFT",
      message: `Apply report claimed ${applyReportCrossCheck.applyCopiedPlusVerifiedClaimed} copied+verified file operations, which does not reconcile with ${scan.totalFiles} physical files on disk.`,
    });
  }

  let verdict: AuditVerdict;
  let verdictSummary: string;
  if (failures.length > 0) {
    verdict = "FAIL";
    verdictSummary = `FAIL: Detected ${failures.length} critical media storage integrity failure(s).`;
  } else if (warnings.length > 0) {
    verdict = "CONDITIONAL";
    verdictSummary = `CONDITIONAL: All ${scan.totalFiles} physical files across ${uniquePresentExpectedKeys} unique COPIED/VERIFIED storage keys verified cleanly with 0 SHA-256/size/path/security failures; ${missingAttachmentIds.length} unreferenced source attachment(s) (${wholeAttachmentMissingItems.length} files) and ${staleDerivativeItems.length} stale replaced derivative(s) account for all ${missingDetails.length} source absences.`;
  } else {
    verdict = "PASS";
    verdictSummary = `PASS: All ${rows.length} BlogMedia rows and all ${scan.totalFiles} physical files match 100% with zero missing files or warnings.`;
  }

  return {
    generatedAt: new Date().toISOString(),
    verdict,
    verdictSummary,
    target: {
      databaseHost: params.databaseHost,
      databasePort: params.databasePort,
      databaseName: params.databaseName,
      mediaRoot: scan.mediaRootResolved,
      readOnlyModeEnforced: true,
    },
    latestMigrationRun: params.latestMigrationRun ?? null,
    postFeaturedMediaCheck: params.postFeaturedMediaCheck ?? null,
    databaseSummary: {
      totalBlogMediaRows: rows.length,
      copyStatusCounts,
      nullStorageKeyRows: nullStorageKeyRows.length,
      nullSha256Rows: nullSha256Rows.length,
      copiedOrVerifiedMissingMetadataCount: copiedOrVerifiedMissingMetadataRows.length,
      expectedReferenceTotals: {
        totalReferences: refs.length,
        primaryReferences: refs.filter((r) => r.kind === "primary").length,
        originalImageReferences: refs.filter((r) => r.kind === "original_image").length,
        derivativeReferences: refs.filter((r) => r.kind === "derivative").length,
        uniqueStorageKeysExpected: refsByKey.size,
        uniquePresentExpectedKeys,
        uniqueMissingExpectedKeys,
      },
    },
    filesystemSummary: {
      totalDirectories: scan.totalDirectories,
      totalFiles: scan.totalFiles,
      totalBytes: scan.totalBytes,
      totalMegabytes: Number((scan.totalBytes / (1024 * 1024)).toFixed(2)),
      symlinksOrReparsePointsCount: scan.symlinksSkipped.length,
      containmentViolationsCount: scan.containmentViolations.length,
      forbiddenOrScriptFilesCount: scan.forbiddenOrScriptFiles.length,
      zeroByteFilesCount: scan.zeroByteFiles.length,
      unexpectedFilesOnDiskCount: unexpectedFilesOnDisk.length,
    },
    integrityChecks: {
      pathSafetyViolationsCount: pathSafetyViolations.length,
      sha256MismatchesCount,
      sizeMismatchesCount,
      metadataConflictsCount,
      unexpectedMissingFilesCount,
      copiedOrVerifiedAttachmentsMissingPrimaryOnDisk,
      failedOrPendingVariantsCount,
    },
    sharedStorageKeyGroups: {
      totalSharedKeyGroups: sharedGroups.length,
      conflictingGroupsCount: sharedGroups.filter((g) => g.hasConflict).length,
      groups: sharedGroups,
    },
    missingSourceBreakdown: {
      totalMissingReferences: missingDetails.length,
      uniqueMissingStorageKeys: uniqueMissingExpectedKeys,
      missingAttachmentIds,
      wholeAttachmentMissingFilesCount: wholeAttachmentMissingItems.length,
      staleReplacedDerivativeFilesCount: staleDerivativeItems.length,
      staleAttachments,
      items: missingDetails,
    },
    applyReportCrossCheck,
    failures,
    warnings,
    unexpectedFilesOnDisk,
  };
}

function formatBool(ok: boolean): string {
  return ok ? "PASS" : "FAIL";
}

/**
 * Renders the human-readable Phase 6E.1 Markdown integrity report from the structured JSON report.
 */
export function renderIntegrityMarkdownReport(report: MediaStorageIntegrityReport): string {
  const lines: string[] = [];
  lines.push("# Phase 6E.1 — Blog Media Storage Integrity Audit Report");
  lines.push("");
  lines.push(`- **Generated:** \`${report.generatedAt}\``);
  lines.push(`- **Verdict:** **${report.verdict}**`);
  lines.push(`- **Summary:** ${report.verdictSummary}`);
  lines.push(`- **Database Target (Read-Only):** \`${report.target.databaseHost}:${report.target.databasePort}/${report.target.databaseName}\``);
  lines.push(`- **Media Storage Root:** \`${report.target.mediaRoot}\``);
  lines.push("");

  if (report.latestMigrationRun) {
    const r = report.latestMigrationRun;
    lines.push("## 1. Latest Local Migration Run");
    lines.push("");
    lines.push(`- Run ID: \`${r.id}\``);
    lines.push(`- Status: \`${r.status}\``);
    lines.push(`- Records Examined: \`${r.recordsExamined}\` | Imported: \`${r.recordsImported}\` | Updated: \`${r.recordsUpdated}\` | Skipped: \`${r.recordsSkipped}\` | Failed: \`${r.recordsFailed}\``);
    lines.push("");
  }

  lines.push("## 2. Database `BlogMedia` vs Physical Storage Summary");
  lines.push("");
  lines.push("| Metric | Observed Value | Status |");
  lines.push("| --- | --- | --- |");
  lines.push(`| Total \`BlogMedia\` rows | ${report.databaseSummary.totalBlogMediaRows} | ${formatBool(report.databaseSummary.totalBlogMediaRows > 0)} |`);
  for (const [status, count] of Object.entries(report.databaseSummary.copyStatusCounts).sort()) {
    lines.push(`| \`BlogMedia.copyStatus = ${status}\` | ${count} | — |`);
  }
  lines.push(`| Total variant refs in DB (primary + originalImage + sizes) | ${report.databaseSummary.expectedReferenceTotals.totalReferences} (${report.databaseSummary.expectedReferenceTotals.uniqueStorageKeysExpected} unique keys) | — |`);
  lines.push(`| Unique present keys expected on disk | ${report.databaseSummary.expectedReferenceTotals.uniquePresentExpectedKeys} | — |`);
  lines.push(`| Physical files on disk | ${report.filesystemSummary.totalFiles} across ${report.filesystemSummary.totalDirectories} dirs (${report.filesystemSummary.totalMegabytes} MB / ${report.filesystemSummary.totalBytes} bytes) | ${formatBool(report.filesystemSummary.totalFiles === report.databaseSummary.expectedReferenceTotals.uniquePresentExpectedKeys)} |`);
  lines.push(`| Unexpected unreferenced files on disk | ${report.filesystemSummary.unexpectedFilesOnDiskCount} | ${formatBool(report.filesystemSummary.unexpectedFilesOnDiskCount === 0)} |`);
  lines.push(`| Missing \`COPIED\`/\`VERIFIED\` files on disk | ${report.integrityChecks.unexpectedMissingFilesCount} | ${formatBool(report.integrityChecks.unexpectedMissingFilesCount === 0)} |`);
  lines.push(`| SHA-256 mismatches | ${report.integrityChecks.sha256MismatchesCount} | ${formatBool(report.integrityChecks.sha256MismatchesCount === 0)} |`);
  lines.push(`| File size mismatches | ${report.integrityChecks.sizeMismatchesCount} | ${formatBool(report.integrityChecks.sizeMismatchesCount === 0)} |`);
  lines.push(`| Zero-byte physical files | ${report.filesystemSummary.zeroByteFilesCount} | ${formatBool(report.filesystemSummary.zeroByteFilesCount === 0)} |`);
  lines.push(`| Metadata conflicts across shared keys | ${report.integrityChecks.metadataConflictsCount} | ${formatBool(report.integrityChecks.metadataConflictsCount === 0)} |`);
  lines.push(`| Path safety violations | ${report.integrityChecks.pathSafetyViolationsCount} | ${formatBool(report.integrityChecks.pathSafetyViolationsCount === 0)} |`);
  lines.push(`| Symlinks / reparse points | ${report.filesystemSummary.symlinksOrReparsePointsCount} | ${formatBool(report.filesystemSummary.symlinksOrReparsePointsCount === 0)} |`);
  lines.push(`| Containment escapes | ${report.filesystemSummary.containmentViolationsCount} | ${formatBool(report.filesystemSummary.containmentViolationsCount === 0)} |`);
  lines.push(`| High-risk script / forbidden files | ${report.filesystemSummary.forbiddenOrScriptFilesCount} | ${formatBool(report.filesystemSummary.forbiddenOrScriptFilesCount === 0)} |`);
  lines.push("");

  lines.push("## 3. Shared `storageKey` Collision Groups");
  lines.push("");
  lines.push(`- Shared keys verified: **${report.sharedStorageKeyGroups.totalSharedKeyGroups}** (${report.sharedStorageKeyGroups.conflictingGroupsCount} conflicts)`);
  lines.push("");
  if (report.sharedStorageKeyGroups.groups.length > 0) {
    lines.push("| Storage Key | Attachments | Row Statuses | Physical Present | SHA-256 & Size Match | Conflict |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const g of report.sharedStorageKeyGroups.groups) {
      lines.push(
        `| \`${g.storageKey}\` | ${g.attachmentIds.map((id) => `#${id}`).join(", ")} | ${g.rowCopyStatuses.join(", ")} | ${g.physicalPresent ? "Yes" : "No"} | ${g.sha256Matches && g.sizeMatches ? "Yes" : "NO"} | ${g.hasConflict ? "YES" : "None"} |`
      );
    }
    lines.push("");
  }

  if (report.postFeaturedMediaCheck) {
    lines.push("## 4. Post Featured Media Reference Spot Check");
    lines.push("");
    lines.push(`- Posts in \`BlogPost\`: ${report.postFeaturedMediaCheck.totalPosts} (${report.postFeaturedMediaCheck.postsWithFeaturedMedia} with \`featuredMediaId\`)`);
    if (report.postFeaturedMediaCheck.sampleSharedPosts.length > 0) {
      for (const s of report.postFeaturedMediaCheck.sampleSharedPosts) {
        lines.push(
          `- WP Post #${s.wpPostId} (\`${s.slug}\`): \`featuredMediaId=${s.featuredMediaId ?? "NULL"}\` -> WP Attachment #${s.mediaWpAttachmentId ?? "NULL"} (\`${s.mediaStorageKey ?? "NULL"}\`)`
        );
      }
    }
    lines.push("");
  }

  lines.push("## 5. Reconciliation of Missing Source Files");
  lines.push("");
  lines.push(`- Total missing DB file references: **${report.missingSourceBreakdown.totalMissingReferences}** across **${report.missingSourceBreakdown.uniqueMissingStorageKeys}** unique storage keys`);
  lines.push(`  1. **Whole-attachment missing sources (` + "`MISSING_SOURCE`" + `):** ${report.missingSourceBreakdown.wholeAttachmentMissingFilesCount} files across attachments ${report.missingSourceBreakdown.missingAttachmentIds.map((id) => `#${id}`).join(", ") || "none"}.`);
  lines.push(`  2. **Stale pre-replacement derivative metadata:** ${report.missingSourceBreakdown.staleReplacedDerivativeFilesCount} files.`);
  lines.push("");
  if (report.missingSourceBreakdown.staleAttachments.length > 0) {
    for (const sa of report.missingSourceBreakdown.staleAttachments) {
      lines.push(
        `- Attachment **#${sa.wpAttachmentId}** (\`copyStatus=${sa.rowCopyStatus}\`, shares primary \`storageKey\` with **#${sa.sharedWithAttachmentId ?? "?"}**): ${sa.staleMissingCount} pre-replacement dimension file(s) absent on source disk (${sa.staleFiles.map((f) => `\`${f}\``).join(", ")}).`
      );
    }
    lines.push("");
  }

  if (report.applyReportCrossCheck.applyReportChecked) {
    lines.push("## 6. Cross-Check Against Local Media Apply Report");
    lines.push("");
    lines.push(`- Apply report: \`${report.applyReportCrossCheck.applyReportPath}\``);
    lines.push(`- Apply copied + verified claimed: \`${report.applyReportCrossCheck.applyCopiedPlusVerifiedClaimed}\` (Matches physical files: **${report.applyReportCrossCheck.matchesPhysicalFileCount}**)`);
    lines.push(`- Apply missing source claimed: \`${report.applyReportCrossCheck.applyMissingSourceClaimed}\` (Matches DB missing refs: **${report.applyReportCrossCheck.matchesMissingCount}**)`);
    lines.push(`- Apply failed claimed: \`${report.applyReportCrossCheck.applyFailedClaimed}\``);
    for (const note of report.applyReportCrossCheck.notes) {
      lines.push(`- Note: ${note}`);
    }
    lines.push("");
  }

  if (report.failures.length > 0) {
    lines.push("## 7. Failures");
    lines.push("");
    for (const f of report.failures) {
      lines.push(`- **[${f.code}]** ${f.message}`);
    }
    lines.push("");
  }

  if (report.warnings.length > 0) {
    lines.push(`## ${report.failures.length > 0 ? "8" : "7"}. Warnings & Expected Source Gaps`);
    lines.push("");
    for (const w of report.warnings) {
      lines.push(`- **[${w.code}]** ${w.message}`);
    }
    lines.push("");
  }

  lines.push(`## Final Assessment: **${report.verdict}**`);
  lines.push("");
  lines.push(report.verdictSummary);
  lines.push("");
  return lines.join("\n");
}

function readApplyReportCrossCheck(
  applyReportPath: string | undefined,
  totalPhysicalFiles: number,
  totalMissingRefs: number,
  expectedPresentRefs: number = totalPhysicalFiles,
  uniquePresentExpectedKeys: number = totalPhysicalFiles
): MediaStorageIntegrityReport["applyReportCrossCheck"] {
  if (!applyReportPath || !fs.existsSync(applyReportPath)) {
    return {
      applyReportChecked: false,
      applyReportPath: applyReportPath ?? null,
      applyCopiedPlusVerifiedClaimed: null,
      applyMissingSourceClaimed: null,
      applyFailedClaimed: null,
      matchesPhysicalFileCount: null,
      matchesMissingCount: null,
      notes: applyReportPath ? [`Apply report not found at ${applyReportPath}`] : [],
    };
  }

  const raw = JSON.parse(fs.readFileSync(applyReportPath, "utf8")) as {
    applyResult?: {
      mediaCopy?: {
        copiedFiles?: number;
        verifiedExistingFiles?: number;
        missingSourceFiles?: number;
        failedFiles?: number;
      };
    };
  };

  const mc = raw.applyResult?.mediaCopy;
  if (!mc) {
    return {
      applyReportChecked: false,
      applyReportPath,
      applyCopiedPlusVerifiedClaimed: null,
      applyMissingSourceClaimed: null,
      applyFailedClaimed: null,
      matchesPhysicalFileCount: null,
      matchesMissingCount: null,
      notes: ["applyResult.mediaCopy missing from JSON report."],
    };
  }

  const copiedPlusVerified = (mc.copiedFiles ?? 0) + (mc.verifiedExistingFiles ?? 0);
  const missingClaimed = mc.missingSourceFiles ?? 0;
  const failedClaimed = mc.failedFiles ?? 0;

  const matchesReconciledCount =
    copiedPlusVerified === expectedPresentRefs &&
    totalPhysicalFiles === uniquePresentExpectedKeys;

  const notes: string[] = [];
  if (matchesReconciledCount && copiedPlusVerified !== totalPhysicalFiles) {
    const sharedOverlap = copiedPlusVerified - totalPhysicalFiles;
    notes.push(
      `Reconciled ${copiedPlusVerified} per-reference apply operations against ${totalPhysicalFiles} unique physical files (${sharedOverlap} shared-key deduplicated references).`
    );
  }

  return {
    applyReportChecked: true,
    applyReportPath,
    applyCopiedPlusVerifiedClaimed: copiedPlusVerified,
    applyMissingSourceClaimed: missingClaimed,
    applyFailedClaimed: failedClaimed,
    matchesPhysicalFileCount: matchesReconciledCount,
    matchesMissingCount: missingClaimed === totalMissingRefs,
    notes,
  };
}

async function runReadOnlyQuery<T>(conn: MariadbConnection, sql: string): Promise<T[]> {
  assertReadOnlySql(sql);
  const rows = await conn.query(sql);
  return Array.isArray(rows) ? (rows as T[]) : [];
}

/**
 * Executes the complete read-only media storage verification against local rehearsal MariaDB (3307)
 * and physical media root, and writes the JSON + Markdown deliverables.
 */
export async function runVerifyMediaStorage(
  options: VerifyMediaStorageCliOptions
): Promise<MediaStorageIntegrityReport> {
  const dbConfig = parseRehearsalReadOnlyDbConfig(options.dbUrl);
  let conn: MariadbConnection | null = null;

  try {
    conn = await mariadb.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      connectTimeout: dbConfig.connectTimeout,
      multipleStatements: false,
    });

    await runReadOnlyQuery(conn, "SET SESSION TRANSACTION READ ONLY");

    const mediaRows = await runReadOnlyQuery<DbBlogMediaRow>(
      conn,
      `SELECT id, wpAttachmentId, wpParentPostId, wpGuid, fileName, originalRelativePath, originalUrl, storageKey, publicPath, mimeType, sizeBytes, width, height, sha256, derivatives, copyStatus FROM BlogMedia ORDER BY wpAttachmentId ASC, id ASC`
    );

    const runRows = await runReadOnlyQuery<DbBlogMigrationRunRow>(
      conn,
      `SELECT id, status, sourceIdentifier, recordsExamined, recordsImported, recordsUpdated, recordsSkipped, recordsFailed, startedAt, completedAt FROM BlogMigrationRun ORDER BY startedAt DESC LIMIT 1`
    );

    const postCountRows = await runReadOnlyQuery<{
      totalPosts: number | bigint;
      postsWithFeaturedMedia: number | bigint | null;
    }>(
      conn,
      `SELECT COUNT(*) AS totalPosts, SUM(CASE WHEN featuredMediaId IS NOT NULL THEN 1 ELSE 0 END) AS postsWithFeaturedMedia FROM BlogPost`
    );

    const samplePostRows = await runReadOnlyQuery<{
      wpPostId: number;
      slug: string;
      featuredMediaId: string | null;
      mediaWpAttachmentId: number | null;
      mediaStorageKey: string | null;
    }>(
      conn,
      `SELECT p.wpPostId, p.slug, p.featuredMediaId, m.wpAttachmentId AS mediaWpAttachmentId, m.storageKey AS mediaStorageKey FROM BlogPost p LEFT JOIN BlogMedia m ON m.id = p.featuredMediaId WHERE p.wpPostId IN (2375, 3101) ORDER BY p.wpPostId ASC`
    );

    const scan = scanMediaStorageRoot(options.mediaRoot);
    const applyPeek = readApplyReportCrossCheck(
      options.applyReportPath,
      scan.totalFiles,
      0
    );

    const postCountRow = postCountRows[0];
    const postFeaturedMediaCheck: DbBlogPostMediaRefSummary | null = postCountRow
      ? {
          totalPosts: Number(postCountRow.totalPosts ?? 0),
          postsWithFeaturedMedia: Number(postCountRow.postsWithFeaturedMedia ?? 0),
          sampleSharedPosts: samplePostRows,
        }
      : null;

    const prelimReport = evaluateMediaStorageIntegrity({
      rows: mediaRows,
      scan,
      databaseHost: dbConfig.host,
      databasePort: dbConfig.port,
      databaseName: dbConfig.database,
      latestMigrationRun: runRows[0] ?? null,
      postFeaturedMediaCheck,
      applyReportCrossCheck: applyPeek,
    });

    const expectedPresentRefs =
      prelimReport.databaseSummary.expectedReferenceTotals.totalReferences -
      prelimReport.missingSourceBreakdown.totalMissingReferences;

    const finalApplyCrossCheck = readApplyReportCrossCheck(
      options.applyReportPath,
      scan.totalFiles,
      prelimReport.missingSourceBreakdown.totalMissingReferences,
      expectedPresentRefs,
      prelimReport.databaseSummary.expectedReferenceTotals.uniquePresentExpectedKeys
    );

    const report = evaluateMediaStorageIntegrity({
      rows: mediaRows,
      scan,
      databaseHost: dbConfig.host,
      databasePort: dbConfig.port,
      databaseName: dbConfig.database,
      latestMigrationRun: runRows[0] ?? null,
      postFeaturedMediaCheck,
      applyReportCrossCheck: finalApplyCrossCheck,
    });

    fs.mkdirSync(path.dirname(options.jsonReportPath), { recursive: true });
    fs.writeFileSync(options.jsonReportPath, JSON.stringify(report, null, 2) + "\n", "utf8");

    fs.mkdirSync(path.dirname(options.mdReportPath), { recursive: true });
    fs.writeFileSync(options.mdReportPath, renderIntegrityMarkdownReport(report), "utf8");

    return report;
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    throw new Error(redactSensitiveText(raw, [dbConfig.password, dbConfig.rawSecretToRedact]));
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(`Phase 6E.1 — Independent Blog Media Storage Integrity Audit (Read-Only)

Usage:
  npx tsx scripts/wordpress-migration/verify-media-storage.ts [options]

Options:
  --db-url <url>         Local rehearsal MariaDB URL (or set REHEARSAL_READONLY_DATABASE_URL)
                         Must point strictly to 127.0.0.1/localhost:3307/u232028417_Geeta_Next
  --media-root <dir>     Rehearsal physical media root (default: ${DEFAULT_REHEARSAL_MEDIA_ROOT})
  --json-report <path>   Output JSON path (default: ${DEFAULT_JSON_REPORT_PATH})
  --md-report <path>     Output Markdown path (default: ${DEFAULT_MD_REPORT_PATH})
  --apply-report <path>  Optional apply JSON report to cross-check (default: ${DEFAULT_APPLY_REPORT_PATH})
  --no-apply-report      Skip cross-checking apply report
  -h, --help             Show this help message
`);
    return;
  }

  try {
    const cli = parseVerifyMediaStorageArgs(argv);
    const report = await runVerifyMediaStorage(cli);
    console.log(`[+] Media storage integrity audit complete: ${report.verdict}`);
    console.log(`    ${report.verdictSummary}`);
    console.log(`    JSON report: ${cli.jsonReportPath}`);
    console.log(`    Markdown report: ${cli.mdReportPath}`);
    if (report.verdict === "FAIL") {
      process.exitCode = 1;
    }
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    console.error(`[-] Media storage integrity audit aborted: ${redactSensitiveText(raw)}`);
    process.exitCode = 1;
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main();
}