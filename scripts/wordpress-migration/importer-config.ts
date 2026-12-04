import fs from "node:fs";
import path from "node:path";
import {
  loadWordPressDbConfigFromEnv,
  redactSensitiveText,
  validateTablePrefix,
  type WordPressDbConfig,
} from "./config";

export const DEFAULT_EXPECTED_SOURCE_LABEL = "wordpress-blog-a";
export const DEFAULT_EXPECTED_TABLE_PREFIX = "jnub_";
export const DEFAULT_EXPECTED_SOURCE_URL = "https://geetauniversity.edu.in/blog/";
export const DEFAULT_UPLOADS_A_DIR = "D:\\Geeta Edu\\staging\\wp-a-uploads\\uploads";
export const DEFAULT_UPLOADS_B_DIR = "D:\\Geeta Edu\\staging\\wp-b-uploads\\uploads";
export const DEFAULT_DRY_RUN_REPORT_PATH = path.join("reports", "blog-import-dry-run.json");
export const DEFAULT_POSTS_PER_PAGE = 12;
export const DEFAULT_BATCH_SIZE = 20;
export const MAX_REMOTE_BATCH_SIZE = 20;
export const RECOMMENDED_REMOTE_BATCH_SIZE = 15;
export const EXPECTED_REHEARSAL_DB_NAME = "u232028417_Geeta_Next";

export const ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS = [
  "2026/01/MBA.webp.webp",
  "2026/01/WhatsApp-Image-2026-01-09-at-12.53.52-PM.jpeg",
  "2026/01/WhatsApp-Image-2026-01-10-at-12.36.21-PM.jpeg",
  "2026/01/WhatsApp-Image-2026-01-10-at-2.38.13-PM.jpeg",
  "2026/01/indian-graduate-graduation-robe-with-diploma-university-campus-copy-space-1.jpg",
  "2026/01/businesswomen-with-laptop-outdoor-cafe-1.jpg",
  "2026/01/WhatsApp-Image-2026-01-12-at-4.08.54-PM.jpeg",
  "2026/01/WhatsApp-Image-2026-01-12-at-4.18.05-PM.jpeg",
] as const;

export const REQUIRED_BLOG_TABLES = [
  "BlogAuthor",
  "BlogMedia",
  "BlogPost",
  "BlogTaxonomy",
  "BlogTerm",
  "BlogTermMeta",
  "BlogTermTaxonomy",
  "BlogPostTaxonomy",
  "BlogPostMeta",
  "BlogPostRevision",
  "BlogComment",
  "BlogCommentMeta",
  "BlogSettings",
  "BlogMigrationRun",
] as const;

export type ImporterMode = "dry-run" | "apply";

export interface ImporterCliOptions {
  mode: ImporterMode;
  explicitDryRunFlag: boolean;
  explicitApplyFlag: boolean;
  source: string;
  confirmSource?: string;
  confirmTarget?: string;
  uploadsADir: string;
  uploadsBDir: string;
  reportPath: string;
  postsPerPage: number;
  batchSize: number;
  copyMedia: boolean;
  resumeRunId?: string;
}

export interface ParsedDatabaseEndpoint {
  host: string;
  normalizedHost: string;
  port: number;
  database: string;
  normalizedTarget: string;
  isLoopback: boolean;
}

export interface ValidatedApplyAuthorization {
  authorized: boolean;
  reasons: string[];
  destinationEndpoint?: ParsedDatabaseEndpoint;
}

export function isLoopbackHostname(hostname: string): boolean {
  const norm = hostname.trim().replace(/^\[|\]$/g, "").toLowerCase();
  return (
    norm === "localhost" ||
    norm === "127.0.0.1" ||
    norm === "::1" ||
    norm === "::ffff:127.0.0.1"
  );
}

export function normalizeTargetHost(hostname: string): string {
  const unwrapped = hostname.trim().replace(/^\[|\]$/g, "").toLowerCase();
  if (unwrapped === "::ffff:127.0.0.1") return "127.0.0.1";
  return unwrapped;
}

export function parseTargetConfirmationString(rawTarget: string): {
  normalizedHost: string;
  port: number;
  database: string;
  normalizedTarget: string;
} | null {
  const trimmed = rawTarget.trim();
  const m = /^(\[[^\]]+\]|[^:\/\s]+):(\d{1,5})\/([^\/\s?#]+)$/.exec(trimmed);
  if (!m) return null;
  const normalizedHost = normalizeTargetHost(m[1]);
  const port = Number(m[2]);
  const database = m[3];
  if (!normalizedHost || !Number.isInteger(port) || port < 1 || port > 65535 || !database) {
    return null;
  }
  const formattedHost = normalizedHost.includes(":") ? `[${normalizedHost}]` : normalizedHost;
  return {
    normalizedHost,
    port,
    database,
    normalizedTarget: `${formattedHost}:${port}/${database}`,
  };
}

export function parseMysqlEndpointFromUrl(rawUrl: string): ParsedDatabaseEndpoint {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "mysql:" && parsed.protocol !== "mariadb:") {
    throw new Error(`Unsupported protocol "${parsed.protocol}". Expected mysql://.`);
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const normalizedHost = normalizeTargetHost(host);
  const port = Number(parsed.port || 3306);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+|\/+$/g, ""));
  if (!normalizedHost || !Number.isInteger(port) || port < 1 || port > 65535 || !database) {
    throw new Error("Connection URL must specify a valid host, port, and database name.");
  }
  const formattedHost = normalizedHost.includes(":") ? `[${normalizedHost}]` : normalizedHost;
  return {
    host,
    normalizedHost,
    port,
    database,
    normalizedTarget: `${formattedHost}:${port}/${database}`,
    isLoopback: isLoopbackHostname(normalizedHost),
  };
}

export function normalizeWordPressUrlUserInfoInMemory(): void {
  const raw = process.env.WP_DATABASE_URL?.trim();
  if (!raw) return;
  const match = /^(mysql|mariadb):\/\/(.+)$/i.exec(raw);
  if (!match) return;

  const scheme = match[1].toLowerCase();
  const rest = match[2];
  const qIdx = rest.indexOf("?");
  const authorityAndPath = qIdx >= 0 ? rest.slice(0, qIdx) : rest;
  const queryPart = qIdx >= 0 ? rest.slice(qIdx) : "";

  const firstSlash = authorityAndPath.indexOf("/");
  const atMatches = [...authorityAndPath.matchAll(/@/g)];
  // Only re-encode if password likely contained unencoded '@' or '/' before the final '@host/db'
  if (atMatches.length <= 1 && (firstSlash === -1 || atMatches.length === 0 || firstSlash > atMatches[0].index)) {
    return;
  }

  const lastAt = authorityAndPath.lastIndexOf("@");
  if (lastAt === -1) return;
  const userInfo = authorityAndPath.slice(0, lastAt);
  const hostAndPath = authorityAndPath.slice(lastAt + 1);
  const colonIdx = userInfo.indexOf(":");
  if (colonIdx === -1) return;

  const decodeSafe = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  const encUser = encodeURIComponent(decodeSafe(userInfo.slice(0, colonIdx)));
  const encPass = encodeURIComponent(decodeSafe(userInfo.slice(colonIdx + 1)));
  process.env.WP_DATABASE_URL = `${scheme}://${encUser}:${encPass}@${hostAndPath}${queryPart}`;
}

export function parseImporterCliArgs(argv: string[]): ImporterCliOptions {
  let explicitDryRunFlag = false;
  let explicitApplyFlag = false;
  let source = DEFAULT_EXPECTED_SOURCE_LABEL;
  let confirmSource: string | undefined;
  let confirmTarget: string | undefined;
  let uploadsADir = process.env.WP_UPLOADS_A_DIR?.trim() || DEFAULT_UPLOADS_A_DIR;
  let uploadsBDir = process.env.WP_UPLOADS_B_DIR?.trim() || DEFAULT_UPLOADS_B_DIR;
  let reportPath = path.resolve(process.cwd(), DEFAULT_DRY_RUN_REPORT_PATH);
  let postsPerPage = DEFAULT_POSTS_PER_PAGE;
  let batchSize = DEFAULT_BATCH_SIZE;
  let copyMedia = false;
  let resumeRunId: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      explicitDryRunFlag = true;
    } else if (arg === "--apply") {
      explicitApplyFlag = true;
    } else if (arg === "--copy-media") {
      copyMedia = true;
    } else if (arg === "--source" && argv[i + 1]) {
      source = argv[++i].trim();
    } else if (arg === "--confirm-source" && argv[i + 1]) {
      confirmSource = argv[++i].trim();
    } else if (arg === "--confirm-target" && argv[i + 1]) {
      confirmTarget = argv[++i].trim();
    } else if (arg === "--uploads-a" && argv[i + 1]) {
      uploadsADir = argv[++i].trim();
    } else if (arg === "--uploads-b" && argv[i + 1]) {
      uploadsBDir = argv[++i].trim();
    } else if (arg === "--report" && argv[i + 1]) {
      reportPath = path.resolve(argv[++i]);
    } else if (arg === "--posts-per-page" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1 || n > 500) {
        throw new Error(`Invalid --posts-per-page value "${argv[i]}". Must be an integer between 1 and 500.`);
      }
      postsPerPage = n;
    } else if (arg === "--batch-size" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1 || n > 500) {
        throw new Error(`Invalid --batch-size value "${argv[i]}". Must be an integer between 1 and 500.`);
      }
      batchSize = n;
    } else if (arg === "--resume-run" && argv[i + 1]) {
      resumeRunId = argv[++i].trim();
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown CLI flag: ${arg}`);
    }
  }

  if (explicitDryRunFlag && explicitApplyFlag) {
    throw new Error("Conflicting CLI modes: --dry-run and --apply cannot be passed together.");
  }

  const mode: ImporterMode = explicitApplyFlag ? "apply" : "dry-run";
  return {
    mode,
    explicitDryRunFlag,
    explicitApplyFlag,
    source,
    confirmSource,
    confirmTarget,
    uploadsADir: path.resolve(uploadsADir),
    uploadsBDir: path.resolve(uploadsBDir),
    reportPath,
    postsPerPage,
    batchSize,
    copyMedia: mode === "apply" ? copyMedia : false,
    resumeRunId,
  };
}

export function validateApplyAuthorization(options: ImporterCliOptions): ValidatedApplyAuthorization {
  const reasons: string[] = [];

  if (options.mode !== "apply" || !options.explicitApplyFlag) {
    reasons.push("Explicit --apply CLI flag is required for write mode.");
  }
  if (process.env.BLOG_IMPORT_ALLOW_WRITE !== "YES") {
    reasons.push("Environment variable BLOG_IMPORT_ALLOW_WRITE must be set to exactly 'YES'.");
  }
  if (!options.confirmSource || options.confirmSource !== options.source) {
    reasons.push(
      `Explicit --confirm-source matching --source ('${options.source}') is required before apply mode can proceed.`
    );
  }

  const rawDestUrl = process.env.DATABASE_URL?.trim();
  let destinationEndpoint: ParsedDatabaseEndpoint | undefined;
  if (!rawDestUrl) {
    reasons.push("Destination DATABASE_URL is not configured.");
  } else {
    try {
      destinationEndpoint = parseMysqlEndpointFromUrl(rawDestUrl);
    } catch {
      reasons.push("Destination DATABASE_URL is malformed or missing host/port/database.");
    }
  }

  normalizeWordPressUrlUserInfoInMemory();
  const rawWpUrl = process.env.WP_DATABASE_URL?.trim();
  let sourceEndpoint: ParsedDatabaseEndpoint | undefined;
  if (!rawWpUrl) {
    reasons.push("Source WP_DATABASE_URL is not configured.");
  } else {
    try {
      sourceEndpoint = parseMysqlEndpointFromUrl(rawWpUrl);
    } catch {
      reasons.push("Source WP_DATABASE_URL is malformed or missing host/port/database.");
    }
  }

  if (
    (rawWpUrl && rawDestUrl && rawWpUrl === rawDestUrl) ||
    (sourceEndpoint &&
      destinationEndpoint &&
      sourceEndpoint.normalizedHost === destinationEndpoint.normalizedHost &&
      sourceEndpoint.port === destinationEndpoint.port &&
      sourceEndpoint.database === destinationEndpoint.database)
  ) {
    reasons.push(
      "WP_DATABASE_URL and DATABASE_URL must never point to the same database endpoint (host, port, database)."
    );
  }

  if (destinationEndpoint) {
    if (!destinationEndpoint.isLoopback) {
      if (!options.confirmTarget?.trim()) {
        reasons.push(
          "Non-loopback --apply requires explicit --confirm-target <host>:<port>/<database> matching DATABASE_URL."
        );
      } else {
        const parsedConfirm = parseTargetConfirmationString(options.confirmTarget);
        if (!parsedConfirm) {
          reasons.push(
            "Malformed --confirm-target argument. Expected format: <host>:<port>/<database>."
          );
        } else if (parsedConfirm.normalizedTarget !== destinationEndpoint.normalizedTarget) {
          reasons.push(
            `--confirm-target (${parsedConfirm.normalizedTarget}) does not match configured destination endpoint.`
          );
        }
      }

      if (options.batchSize < 1 || options.batchSize > MAX_REMOTE_BATCH_SIZE) {
        reasons.push(
          `Batch size ${options.batchSize} is outside the permitted remote range (1..${MAX_REMOTE_BATCH_SIZE}; recommended ${RECOMMENDED_REMOTE_BATCH_SIZE}).`
        );
      }
    } else {
      if (destinationEndpoint.database !== EXPECTED_REHEARSAL_DB_NAME) {
        reasons.push(
          `Loopback rehearsal target database must be "${EXPECTED_REHEARSAL_DB_NAME}", received "${destinationEndpoint.database}".`
        );
      }
      if (options.confirmTarget?.trim()) {
        const parsedConfirm = parseTargetConfirmationString(options.confirmTarget);
        if (!parsedConfirm || parsedConfirm.normalizedTarget !== destinationEndpoint.normalizedTarget) {
          reasons.push("Provided --confirm-target does not match loopback destination endpoint.");
        }
      }
    }
  }

  return {
    authorized: reasons.length === 0,
    reasons,
    destinationEndpoint,
  };
}

export function loadValidatedWordPressSourceConfig(expectedSource: string): {
  dbConfig: WordPressDbConfig;
  expectedTablePrefix: string;
  sourceLabel: string;
} {
  if (expectedSource !== DEFAULT_EXPECTED_SOURCE_LABEL) {
    throw new Error(
      `Unexpected --source "${expectedSource}". Canonical source must be "${DEFAULT_EXPECTED_SOURCE_LABEL}".`
    );
  }

  normalizeWordPressUrlUserInfoInMemory();
  const loaded = loadWordPressDbConfigFromEnv();
  const explicitPrefix = loaded.explicitTablePrefix
    ? validateTablePrefix(loaded.explicitTablePrefix)
    : DEFAULT_EXPECTED_TABLE_PREFIX;

  if (explicitPrefix !== DEFAULT_EXPECTED_TABLE_PREFIX) {
    throw new Error(
      `Unexpected WP_TABLE_PREFIX "${explicitPrefix}". Canonical blog source requires "${DEFAULT_EXPECTED_TABLE_PREFIX}".`
    );
  }

  return {
    dbConfig: loaded.dbConfig,
    expectedTablePrefix: explicitPrefix,
    sourceLabel: loaded.sourceLabel || DEFAULT_EXPECTED_SOURCE_LABEL,
  };
}

export function loadNextJsDbConnectionConfig(): {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: { ca?: Buffer; rejectUnauthorized: true; servername?: string };
  multipleStatements: false;
  connectTimeout: number;
  queryTimeout: number;
} {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) {
    throw new Error("DATABASE_URL is not configured for destination preflight.");
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("DATABASE_URL is not a valid MySQL connection URL.");
  }

  if (parsed.protocol !== "mysql:" && parsed.protocol !== "mariadb:") {
    throw new Error(`Unsupported DATABASE_URL protocol "${parsed.protocol}". Expected mysql://.`);
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const port = Number(parsed.port || 3306);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+|\/+$/g, ""));

  const sslCert =
    parsed.searchParams.get("sslcert")?.trim() ||
    parsed.searchParams.get("sslca")?.trim() ||
    parsed.searchParams.get("ssl-ca")?.trim();
  const sslMode = parsed.searchParams.get("ssl-mode")?.toLowerCase();
  const sslParam = parsed.searchParams.get("ssl")?.toLowerCase();
  const sniServername = host && !/^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : undefined;

  let ssl: { ca?: Buffer; rejectUnauthorized: true; servername?: string } | undefined;
  if (sslCert) {
    const p1 = path.resolve(process.cwd(), "prisma", sslCert);
    const p2 = path.resolve(process.cwd(), sslCert);
    const active = fs.existsSync(p1) ? p1 : fs.existsSync(p2) ? p2 : null;
    if (!active) {
      throw new Error(`Destination DATABASE_URL SSL CA file was not found: ${redactSensitiveText(sslCert)}`);
    }
    ssl = {
      ca: fs.readFileSync(active),
      rejectUnauthorized: true,
      ...(sniServername ? { servername: sniServername } : {}),
    };
  } else if (
    sslParam === "true" ||
    sslParam === "1" ||
    sslMode === "required" ||
    (host !== "localhost" && host !== "127.0.0.1")
  ) {
    ssl = {
      rejectUnauthorized: true,
      ...(sniServername ? { servername: sniServername } : {}),
    };
  }

  return {
    host,
    port,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    ssl,
    multipleStatements: false,
    connectTimeout: 15000,
    queryTimeout: 60000,
  };
}
