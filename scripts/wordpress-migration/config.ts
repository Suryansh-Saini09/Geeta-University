import "dotenv/config";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

export const DEFAULT_WP_SOURCE_LABEL = "wordpress-blog-a";
export const DEFAULT_HOSTINGER_UPLOADS_DIR =
  "/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-content/uploads";

export const WP_TABLE_PREFIX_REGEX = /^[A-Za-z0-9_]{1,32}$/;

export const REQUIRED_WP_CORE_TABLES = [
  "posts",
  "postmeta",
  "terms",
  "term_taxonomy",
  "term_relationships",
  "users",
  "usermeta",
  "comments",
  "commentmeta",
  "options",
] as const;

export const OPTIONAL_WP_TABLES = ["termmeta"] as const;

export const SAFE_WP_OPTION_ALLOWLIST = [
  "siteurl",
  "home",
  "blogname",
  "blogdescription",
  "permalink_structure",
  "posts_per_page",
  "default_category",
  "timezone_string",
  "gmt_offset",
  "date_format",
  "time_format",
  "active_plugins",
  "template",
  "stylesheet",
  "show_on_front",
  "page_on_front",
  "page_for_posts",
  "wpseo",
  "wpseo_titles",
  "wpseo_social",
  "rank-math-options-general",
  "rank-math-options-titles",
  "rank-math-options-sitemap",
  "aioseo_options",
  "seopress_titles_option_name",
  "seopress_social_option_name",
] as const;

export const SENSITIVE_KEY_PATTERN =
  /salt|secret|password|passwd|pwd|token|auth_key|logged_in_key|nonce_key|api_key|apikey|private_key|license|smtp|oauth|cookie|session_tokens|user_pass|user_activation_key/i;

export interface WordPressSslConfig {
  ca?: string | Buffer;
  servername?: string;
  rejectUnauthorized: true;
}

export interface WordPressDbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: WordPressSslConfig;
  connectTimeout: number;
  queryTimeout: number;
  connectionLimit: number;
  multipleStatements: false;
}

function isLoopbackHost(hostname: string): boolean {
  const norm = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return norm === "localhost" || norm === "127.0.0.1" || norm === "::1";
}

/**
 * Validates a WordPress table prefix to prevent SQL identifier injection.
 */
export function validateTablePrefix(prefix: string): string {
  const trimmed = (prefix || "").trim();
  if (!WP_TABLE_PREFIX_REGEX.test(trimmed)) {
    throw new Error(
      `Invalid WP_TABLE_PREFIX "${trimmed}". Only ASCII letters, digits, and underscores (1-32 chars) are allowed.`
    );
  }
  return trimmed;
}

/**
 * Redacts credentials and host details from connection strings or error messages.
 */
export function redactSensitiveText(input: string, extraSecrets: string[] = []): string {
  if (!input) return input;
  let redacted = input;

  for (const envUrl of [process.env.WP_DATABASE_URL, process.env.DATABASE_URL, ...extraSecrets]) {
    const val = envUrl?.trim();
    if (val && val.length >= 4) {
      redacted = redacted.split(val).join("[REDACTED_SECRET]");
      try {
        const parsed = new URL(val);
        if (parsed.password) {
          const decodedPass = decodeURIComponent(parsed.password);
          if (decodedPass.length >= 3) {
            redacted = redacted.split(decodedPass).join("[REDACTED]");
          }
          if (parsed.password.length >= 3) {
            redacted = redacted.split(parsed.password).join("[REDACTED]");
          }
        }
      } catch {
        // Ignore unparseable env value during redaction
      }
    }
  }

  return redacted
    .replace(/(?:mysql|mariadb):\/\/[^@\s]+@[^\s/]+/gi, "mysql://[REDACTED]@[REDACTED]")
    .replace(/([a-zA-Z0-9_]*password[a-zA-Z0-9_]*\s*=\s*)[^\s;]+/gi, "$1[REDACTED]")
    .replace(/([^:/\s]+):[^:@/\s]+@/g, "$1:[REDACTED]@");
}

/**
 * Defensive SQL guard verifying that only single-statement read-only operations
 * can be issued to the WordPress source database.
 */
export function assertReadOnlySql(sql: string): void {
  const stripped = sql
    .trim()
    .replace(/^\/\*[\s\S]*?\*\/\s*/g, "")
    .replace(/;\s*$/, "");

  if (!stripped || stripped.includes(";")) {
    throw new Error("Blocked multi-statement or empty SQL statement against WordPress source.");
  }

  const normalized = stripped.replace(/\s+/g, " ").toUpperCase();
  const allowedStarts = [
    "SELECT ",
    "SHOW ",
    "SET SESSION TRANSACTION READ ONLY",
    "START TRANSACTION READ ONLY",
  ];
  const forbiddenKeywords =
    /\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|TRUNCATE|CREATE|GRANT|REVOKE|RENAME|LOAD\s+DATA|INTO\s+OUTFILE|INTO\s+DUMPFILE)\b/;

  if (!allowedStarts.some((prefix) => normalized.startsWith(prefix))) {
    throw new Error("Blocked non-read-only SQL statement against WordPress source.");
  }
  if (forbiddenKeywords.test(normalized)) {
    throw new Error("Blocked potentially mutating SQL keyword against WordPress source.");
  }
}

/**
 * Parses WP_DATABASE_URL without logging or returning raw credential strings in diagnostics.
 * Enforces strict TLS certificate validation whenever SSL is used and never forces insecure connections.
 */
export function loadWordPressDbConfigFromEnv(): {
  dbConfig: WordPressDbConfig;
  explicitTablePrefix?: string;
  sourceLabel: string;
} {
  const rawUrl = process.env.WP_DATABASE_URL?.trim();
  if (!rawUrl) {
    throw new Error(
      "WP_DATABASE_URL is not set. Provide a read-only MySQL connection string in WP_DATABASE_URL (never reuse DATABASE_URL)."
    );
  }

  const nextDbRaw = process.env.DATABASE_URL?.trim();
  if (nextDbRaw && rawUrl === nextDbRaw) {
    throw new Error(
      "WP_DATABASE_URL matches DATABASE_URL. Source WordPress and target Next.js connections must remain strictly separate."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("WP_DATABASE_URL is not a valid MySQL URL.");
  }

  if (parsed.protocol !== "mysql:" && parsed.protocol !== "mariadb:") {
    throw new Error(`Unsupported WP_DATABASE_URL protocol "${parsed.protocol}". Expected mysql://.`);
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const port = Number(parsed.port || 3306);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+|\/+$/g, ""));

  if (!host || !parsed.username || !database) {
    throw new Error("WP_DATABASE_URL must include host, username, and database name.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("WP_DATABASE_URL contains an invalid port number.");
  }

  if (nextDbRaw) {
    try {
      const nextParsed = new URL(nextDbRaw);
      const nextHost = nextParsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
      const nextPort = Number(nextParsed.port || 3306);
      const nextDatabase = decodeURIComponent(nextParsed.pathname.replace(/^\/+|\/+$/g, ""));
      if (host.toLowerCase() === nextHost && port === nextPort && database === nextDatabase) {
        throw new Error(
          "WP_DATABASE_URL targets the exact same host, port, and database as Next.js DATABASE_URL. Source WordPress and target Next.js databases must remain separate."
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("WP_DATABASE_URL targets")) {
        throw err;
      }
    }
  }

  const sslParam = parsed.searchParams.get("ssl")?.toLowerCase();
  const sslMode = parsed.searchParams.get("ssl-mode")?.toLowerCase();
  const sslCert =
    parsed.searchParams.get("sslcert")?.trim() ||
    parsed.searchParams.get("sslca")?.trim() ||
    parsed.searchParams.get("ssl-ca")?.trim() ||
    process.env.WP_SSL_CA?.trim();

  if (
    sslParam === "false" ||
    sslParam === "0" ||
    sslMode === "disabled" ||
    sslMode === "none"
  ) {
    throw new Error(
      "Insecure SSL/TLS disablement (ssl=false / ssl-mode=disabled) is prohibited for WP_DATABASE_URL."
    );
  }

  const sniServername = net.isIP(host) === 0 ? host : undefined;
  let ssl: WordPressSslConfig | undefined;

  if (sslCert) {
    const resolvedCa = path.isAbsolute(sslCert)
      ? sslCert
      : fs.existsSync(path.resolve(process.cwd(), "prisma", sslCert))
        ? path.resolve(process.cwd(), "prisma", sslCert)
        : path.resolve(process.cwd(), sslCert);
    if (!fs.existsSync(resolvedCa)) {
      throw new Error("SSL CA file specified for WP_DATABASE_URL was not found.");
    }
    ssl = {
      ca: fs.readFileSync(resolvedCa),
      ...(sniServername ? { servername: sniServername } : {}),
      rejectUnauthorized: true,
    };
  } else if (
    sslParam === "true" ||
    sslParam === "1" ||
    sslMode === "required" ||
    sslMode === "verify_ca" ||
    sslMode === "verify_identity" ||
    !isLoopbackHost(host)
  ) {
    ssl = {
      ...(sniServername ? { servername: sniServername } : {}),
      rejectUnauthorized: true,
    };
  }

  const explicitPrefixRaw = process.env.WP_TABLE_PREFIX?.trim();
  const explicitTablePrefix = explicitPrefixRaw ? validateTablePrefix(explicitPrefixRaw) : undefined;

  return {
    dbConfig: {
      host,
      port,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database,
      ssl,
      connectTimeout: 15000,
      queryTimeout: 60000,
      connectionLimit: 2,
      multipleStatements: false,
    },
    explicitTablePrefix,
    sourceLabel: process.env.WP_SOURCE_LABEL?.trim() || DEFAULT_WP_SOURCE_LABEL,
  };
}

/**
 * Resolves uploads directory path for read-only media filesystem inventory.
 */
export function resolveWordPressUploadsDir(cliDir?: string): string {
  const candidate = (cliDir || process.env.WP_UPLOADS_DIR || DEFAULT_HOSTINGER_UPLOADS_DIR).trim();
  return path.resolve(candidate);
}
