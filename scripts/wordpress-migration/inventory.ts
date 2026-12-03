import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mariadb, { type ConnectionConfig } from "mariadb";
import {
  assertReadOnlySql,
  loadWordPressDbConfigFromEnv,
  OPTIONAL_WP_TABLES,
  redactSensitiveText,
  REQUIRED_WP_CORE_TABLES,
  SAFE_WP_OPTION_ALLOWLIST,
  SENSITIVE_KEY_PATTERN,
  validateTablePrefix,
} from "./config";
import {
  analyzeWordPressInventory,
  renderSourceInventoryMarkdown,
  type WordPressSourceDataset,
  type WordPressSourceInventoryReport,
  type WpRawComment,
  type WpRawCommentMeta,
  type WpRawOption,
  type WpRawPost,
  type WpRawPostMeta,
  type WpRawTerm,
  type WpRawTermMeta,
  type WpRawTermRelationship,
  type WpRawTermTaxonomy,
  type WpRawUser,
  type WpRawUserMeta,
} from "./inventory-core";

export interface ReadOnlySqlConnection {
  query(sql: string, values?: unknown[]): Promise<unknown>;
  end(): Promise<void>;
}

export type CreateConnectionFn = (config: ConnectionConfig) => Promise<ReadOnlySqlConnection>;

async function readOnlyQuery<T = Record<string, unknown>>(
  conn: ReadOnlySqlConnection,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  assertReadOnlySql(sql);
  const rows = await conn.query(sql, params);
  return Array.isArray(rows) ? (rows as T[]) : [];
}

async function detectWordPressTablePrefix(
  conn: ReadOnlySqlConnection,
  databaseName: string,
  explicitPrefix?: string
): Promise<{ prefix: string; detectedTables: string[]; hasTermMeta: boolean }> {
  const tableRows = await readOnlyQuery<{ TABLE_NAME: string }>(
    conn,
    `SELECT TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ?
       AND TABLE_TYPE = 'BASE TABLE'
     ORDER BY TABLE_NAME ASC`,
    [databaseName]
  );

  const allTables = tableRows.map((r) => String(r.TABLE_NAME));
  const tableSet = new Set(allTables);

  let resolvedPrefix = explicitPrefix;

  if (!resolvedPrefix) {
    const candidates = allTables
      .filter((name) => name.endsWith("options"))
      .map((name) => name.slice(0, -"options".length))
      .filter((prefix) => prefix.length > 0 && REQUIRED_WP_CORE_TABLES.every((t) => tableSet.has(`${prefix}${t}`)));

    if (candidates.length === 0) {
      throw new Error(
        "Could not auto-detect a complete set of WordPress core tables in the source schema. Set WP_TABLE_PREFIX explicitly if using a non-standard prefix."
      );
    }
    if (candidates.length > 1) {
      throw new Error(
        `Multiple WordPress table prefixes detected (${candidates.join(", ")}). Set WP_TABLE_PREFIX explicitly to select the target installation.`
      );
    }
    resolvedPrefix = validateTablePrefix(candidates[0]);
  } else {
    resolvedPrefix = validateTablePrefix(resolvedPrefix);
    const missing = REQUIRED_WP_CORE_TABLES.filter((t) => !tableSet.has(`${resolvedPrefix}${t}`));
    if (missing.length > 0) {
      throw new Error(
        `Missing required WordPress tables for prefix "${resolvedPrefix}": ${missing.map((m) => `${resolvedPrefix}${m}`).join(", ")}`
      );
    }
  }

  const detectedTables = [
    ...REQUIRED_WP_CORE_TABLES.map((t) => `${resolvedPrefix}${t}`),
    ...OPTIONAL_WP_TABLES.filter((t) => tableSet.has(`${resolvedPrefix}${t}`)).map((t) => `${resolvedPrefix}${t}`),
  ];

  return {
    prefix: resolvedPrefix,
    detectedTables,
    hasTermMeta: tableSet.has(`${resolvedPrefix}termmeta`),
  };
}

function parseCliArgs(argv: string[]) {
  let jsonOut = path.resolve(process.cwd(), "reports", "wordpress-source-inventory.json");
  let mdOut = path.resolve(process.cwd(), "docs", "wordpress-source-inventory.md");

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json-out" && argv[i + 1]) {
      jsonOut = path.resolve(argv[++i]);
    } else if (argv[i] === "--md-out" && argv[i + 1]) {
      mdOut = path.resolve(argv[++i]);
    }
  }
  return { jsonOut, mdOut };
}

export async function runWordPressInventory(options?: {
  createConnectionFn?: CreateConnectionFn;
  jsonOut?: string;
  mdOut?: string;
  writeFiles?: boolean;
}): Promise<WordPressSourceInventoryReport> {
  const createConnectionFn: CreateConnectionFn =
    options?.createConnectionFn ?? ((cfg) => mariadb.createConnection(cfg));
  const writeFiles = options?.writeFiles ?? true;
  const jsonOut = options?.jsonOut ?? path.resolve(process.cwd(), "reports", "wordpress-source-inventory.json");
  const mdOut = options?.mdOut ?? path.resolve(process.cwd(), "docs", "wordpress-source-inventory.md");

  let conn: ReadOnlySqlConnection | null = null;
  let loadedPassword: string | undefined;

  try {
    const { dbConfig, explicitTablePrefix, sourceLabel } = loadWordPressDbConfigFromEnv();
    loadedPassword = dbConfig.password;

    conn = await createConnectionFn({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      ssl: dbConfig.ssl,
      connectTimeout: dbConfig.connectTimeout,
      queryTimeout: dbConfig.queryTimeout,
      multipleStatements: false,
      bigIntAsNumber: true,
      dateStrings: true,
    });

    // Enforce read-only session at database protocol level via guarded query path
    await readOnlyQuery(conn, "SET SESSION TRANSACTION READ ONLY");

    const { prefix, detectedTables, hasTermMeta } = await detectWordPressTablePrefix(
      conn,
      dbConfig.database,
      explicitTablePrefix
    );

    const tbl = (suffix: string) => `\`${prefix}${suffix}\``;

    // Fetch posts (post_content loaded only for non-revisions to analyze blocks/shortcodes/media refs in memory)
    const rawPosts = await readOnlyQuery<WpRawPost>(
      conn,
      `SELECT
        ID,
        post_author,
        post_date,
        post_date_gmt,
        post_modified,
        post_modified_gmt,
        post_title,
        post_status,
        post_type,
        post_name,
        post_parent,
        guid,
        menu_order,
        comment_status,
        ping_status,
        post_mime_type,
        CHAR_LENGTH(post_content) AS content_length,
        CHAR_LENGTH(post_excerpt) AS excerpt_length,
        CASE WHEN post_type = 'revision' THEN NULL ELSE post_content END AS post_content
      FROM ${tbl("posts")}
      ORDER BY ID ASC`
    );

    const rawPostMeta = await readOnlyQuery<WpRawPostMeta>(
      conn,
      `SELECT meta_id, post_id, meta_key, meta_value
       FROM ${tbl("postmeta")}
       ORDER BY meta_id ASC`
    );

    const rawTerms = await readOnlyQuery<WpRawTerm>(
      conn,
      `SELECT term_id, name, slug, term_group
       FROM ${tbl("terms")}
       ORDER BY term_id ASC`
    );

    const rawTermTaxonomy = await readOnlyQuery<WpRawTermTaxonomy>(
      conn,
      `SELECT term_taxonomy_id, term_id, taxonomy, description, parent, count
       FROM ${tbl("term_taxonomy")}
       ORDER BY term_taxonomy_id ASC`
    );

    const rawTermRelationships = await readOnlyQuery<WpRawTermRelationship>(
      conn,
      `SELECT object_id, term_taxonomy_id, term_order
       FROM ${tbl("term_relationships")}
       ORDER BY object_id ASC, term_taxonomy_id ASC`
    );

    const rawTermMeta = hasTermMeta
      ? await readOnlyQuery<WpRawTermMeta>(
          conn,
          `SELECT meta_id, term_id, meta_key, meta_value
           FROM ${tbl("termmeta")}
           ORDER BY meta_id ASC`
        )
      : [];

    // Safe user projection: NEVER select user_pass, user_activation_key, or user_email
    const rawUsers = await readOnlyQuery<WpRawUser>(
      conn,
      `SELECT ID, user_login, user_nicename, display_name, user_url, user_registered
       FROM ${tbl("users")}
       ORDER BY ID ASC`
    );

    // Safe usermeta allowlist: NEVER select session_tokens or auth keys
    const rawUserMeta = await readOnlyQuery<WpRawUserMeta>(
      conn,
      `SELECT user_id, meta_key, meta_value
       FROM ${tbl("usermeta")}
       WHERE meta_key IN ('description', 'first_name', 'last_name', 'nickname', ?)
       ORDER BY umeta_id ASC`,
      [`${prefix}capabilities`]
    );

    // Safe comments projection: NEVER select author IP, email, URL, user_agent, or personal content
    const rawComments = await readOnlyQuery<WpRawComment>(
      conn,
      `SELECT comment_ID, comment_post_ID, comment_date_gmt, comment_approved, comment_type, comment_parent, user_id
       FROM ${tbl("comments")}
       ORDER BY comment_ID ASC`
    );

    const rawCommentMeta = await readOnlyQuery<WpRawCommentMeta>(
      conn,
      `SELECT meta_id, comment_id, meta_key, meta_value
       FROM ${tbl("commentmeta")}
       ORDER BY meta_id ASC`
    );

    // Explicit non-sensitive options allowlist + filter
    const placeholders = SAFE_WP_OPTION_ALLOWLIST.map(() => "?").join(", ");
    const rawOptionsAll = await readOnlyQuery<WpRawOption>(
      conn,
      `SELECT option_name, option_value
       FROM ${tbl("options")}
       WHERE option_name IN (${placeholders})
       ORDER BY option_name ASC`,
      [...SAFE_WP_OPTION_ALLOWLIST]
    );

    const safeOptions = rawOptionsAll.filter((opt) => !SENSITIVE_KEY_PATTERN.test(opt.option_name));

    const dataset: WordPressSourceDataset = {
      sourceLabel,
      tablePrefix: prefix,
      detectedTables,
      posts: rawPosts,
      postmeta: rawPostMeta,
      terms: rawTerms,
      termTaxonomy: rawTermTaxonomy,
      termRelationships: rawTermRelationships,
      termmeta: rawTermMeta,
      users: rawUsers,
      usermeta: rawUserMeta,
      comments: rawComments,
      commentmeta: rawCommentMeta,
      options: safeOptions,
    };

    const report = analyzeWordPressInventory(dataset);
    const markdown = renderSourceInventoryMarkdown(report);

    if (writeFiles) {
      await fs.mkdir(path.dirname(jsonOut), { recursive: true });
      await fs.mkdir(path.dirname(mdOut), { recursive: true });
      await fs.writeFile(jsonOut, JSON.stringify(report, null, 2) + "\n", "utf8");
      await fs.writeFile(mdOut, markdown, "utf8");
    }

    return report;
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const sanitizedMsg = redactSensitiveText(rawMsg, loadedPassword ? [loadedPassword] : []);
    throw new Error(sanitizedMsg);
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}

async function main() {
  const { jsonOut, mdOut } = parseCliArgs(process.argv.slice(2));
  try {
    const report = await runWordPressInventory({ jsonOut, mdOut, writeFiles: true });
    console.log(`[+] WordPress read-only inventory completed successfully.`);
    console.log(`    Prefix: ${report.tablePrefix}`);
    console.log(
      `    Posts rows: ${report.summary.totalWpPostsRows} (posts: ${report.summary.contentPostsCount}, pages: ${report.summary.pagesCount}, CPTs: ${report.summary.customPostTypesCount}, attachments: ${report.summary.attachmentsCount}, revisions: ${report.summary.revisionsCount})`
    );
    console.log(`    SEO plugins detected: ${report.summary.detectedSeoPlugins.join(", ") || "None"}`);
    console.log(`    JSON report: ${jsonOut}`);
    console.log(`    Markdown summary: ${mdOut}`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[-] WordPress inventory failed: ${redactSensitiveText(msg)}`);
    process.exitCode = 1;
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main();
}
