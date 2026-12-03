import mariadb, { type ConnectionConfig } from "mariadb";
import {
  assertReadOnlySql,
  OPTIONAL_WP_TABLES,
  redactSensitiveText,
  REQUIRED_WP_CORE_TABLES,
  SAFE_WP_OPTION_ALLOWLIST,
  SENSITIVE_KEY_PATTERN,
  validateTablePrefix,
} from "./config";
import type {
  WpRawComment,
  WpRawCommentMeta,
  WpRawOption,
  WpRawPost,
  WpRawPostMeta,
  WpRawTerm,
  WpRawTermMeta,
  WpRawTermRelationship,
  WpRawTermTaxonomy,
  WpRawUser,
  WpRawUserMeta,
} from "./inventory-core";
import { loadValidatedWordPressSourceConfig } from "./importer-config";

export interface ImporterWpRawPost extends WpRawPost {
  post_excerpt: string | null;
}

export interface ImporterWpRawRevision {
  ID: number;
  post_author: number;
  post_date: string | null;
  post_date_gmt: string | null;
  post_modified: string | null;
  post_modified_gmt: string | null;
  post_title: string;
  post_name: string;
  post_excerpt: string | null;
  post_content: string | null;
  post_status: string;
  post_type: string;
  post_parent: number;
}

export interface ImporterWpRawComment extends WpRawComment {
  comment_author: string;
  comment_author_url: string | null;
  comment_content: string;
}

export interface WordPressImporterDataset {
  sourceLabel: string;
  tablePrefix: string;
  detectedTables: string[];
  allPostsSummary: Array<{
    ID: number;
    post_type: string;
    post_status: string;
    post_parent: number;
    post_title: string;
    post_name: string;
  }>;
  editorialPosts: ImporterWpRawPost[];
  attachments: ImporterWpRawPost[];
  revisions: ImporterWpRawRevision[];
  postmeta: WpRawPostMeta[];
  terms: WpRawTerm[];
  termTaxonomy: WpRawTermTaxonomy[];
  termRelationships: WpRawTermRelationship[];
  termmeta: WpRawTermMeta[];
  users: WpRawUser[];
  usermeta: WpRawUserMeta[];
  comments: ImporterWpRawComment[];
  allCommentsSummary: Array<{
    comment_ID: number;
    comment_approved: string;
    comment_type: string;
  }>;
  commentmeta: WpRawCommentMeta[];
  options: WpRawOption[];
}

export interface ReadOnlySqlConnection {
  query(sql: string, values?: unknown[]): Promise<unknown>;
  end(): Promise<void>;
}

export type CreateWpConnectionFn = (config: ConnectionConfig) => Promise<ReadOnlySqlConnection>;

async function readOnlyQuery<T = Record<string, unknown>>(
  conn: ReadOnlySqlConnection,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  assertReadOnlySql(sql);
  const rows = await conn.query(sql, params);
  return Array.isArray(rows) ? (rows as T[]) : [];
}

/**
 * Loads the complete read-only WordPress dataset required for planning/importing the blog,
 * enforcing SET SESSION TRANSACTION READ ONLY, multipleStatements: false, and SELECT-only SQL guards.
 * Never selects user passwords, emails, activation keys, session tokens, comment IPs/emails/user-agents,
 * or sensitive wp_options rows.
 */
export async function fetchWordPressSourceDataset(options: {
  sourceLabel: string;
  expectedPrefix: string;
  createConnectionFn?: CreateWpConnectionFn;
}): Promise<WordPressImporterDataset> {
  const createConnectionFn: CreateWpConnectionFn =
    options.createConnectionFn ?? ((cfg) => mariadb.createConnection(cfg));

  const { dbConfig, expectedTablePrefix, sourceLabel } = loadValidatedWordPressSourceConfig(
    options.sourceLabel
  );
  const resolvedPrefix = validateTablePrefix(expectedTablePrefix);
  if (resolvedPrefix !== options.expectedPrefix) {
    throw new Error(`Prefix mismatch: expected "${options.expectedPrefix}", got "${resolvedPrefix}".`);
  }

  let conn: ReadOnlySqlConnection | null = null;

  try {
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

    await readOnlyQuery(conn, "SET SESSION TRANSACTION READ ONLY");

    const tableRows = await readOnlyQuery<{ TABLE_NAME: string }>(
      conn,
      `SELECT TABLE_NAME
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = ?
         AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME ASC`,
      [dbConfig.database]
    );

    const allTables = new Set(tableRows.map((r) => String(r.TABLE_NAME)));
    const missingTables = REQUIRED_WP_CORE_TABLES.filter((t) => !allTables.has(`${resolvedPrefix}${t}`));
    if (missingTables.length > 0) {
      throw new Error(
        `Required WordPress tables missing for prefix "${resolvedPrefix}": ${missingTables.map((m) => `${resolvedPrefix}${m}`).join(", ")}`
      );
    }

    const detectedTables = [
      ...REQUIRED_WP_CORE_TABLES.map((t) => `${resolvedPrefix}${t}`),
      ...OPTIONAL_WP_TABLES.filter((t) => allTables.has(`${resolvedPrefix}${t}`)).map((t) => `${resolvedPrefix}${t}`),
    ];

    const tbl = (suffix: string) => `\`${resolvedPrefix}${suffix}\``;

    // 1. Lightweight overview of all wp_posts for source reconciliation & exclusion reporting
    const allPostsSummary = await readOnlyQuery<{
      ID: number;
      post_type: string;
      post_status: string;
      post_parent: number;
      post_title: string;
      post_name: string;
    }>(
      conn,
      `SELECT ID, post_type, post_status, post_parent, post_title, post_name
       FROM ${tbl("posts")}
       ORDER BY ID ASC`
    );

    // 2. Editorial blog posts (`post_type = 'post'` and `post_status IN ('publish', 'draft')`)
    const editorialPosts = await readOnlyQuery<ImporterWpRawPost>(
      conn,
      `SELECT
         ID, post_author, post_date, post_date_gmt, post_modified, post_modified_gmt,
         post_title, post_excerpt, post_status, post_type, post_name, post_parent,
         guid, menu_order, comment_status, ping_status, post_mime_type,
         CHAR_LENGTH(post_content) AS content_length,
         CHAR_LENGTH(post_excerpt) AS excerpt_length,
         post_content
       FROM ${tbl("posts")}
       WHERE post_type = 'post'
         AND post_status IN ('publish', 'draft')
       ORDER BY ID ASC`
    );

    // 3. Attachments (`post_type = 'attachment'`)
    const attachments = await readOnlyQuery<ImporterWpRawPost>(
      conn,
      `SELECT
         ID, post_author, post_date, post_date_gmt, post_modified, post_modified_gmt,
         post_title, post_excerpt, post_status, post_type, post_name, post_parent,
         guid, menu_order, comment_status, ping_status, post_mime_type,
         CHAR_LENGTH(post_content) AS content_length,
         CHAR_LENGTH(post_excerpt) AS excerpt_length,
         post_content
       FROM ${tbl("posts")}
       WHERE post_type = 'attachment'
       ORDER BY ID ASC`
    );

    // 4. Revisions (`post_type = 'revision'` whose parent is an imported blog post)
    const revisions = await readOnlyQuery<ImporterWpRawRevision>(
      conn,
      `SELECT
         r.ID, r.post_author, r.post_date, r.post_date_gmt, r.post_modified, r.post_modified_gmt,
         r.post_title, r.post_name, r.post_excerpt, r.post_content, r.post_status, r.post_type, r.post_parent
       FROM ${tbl("posts")} r
       INNER JOIN ${tbl("posts")} p ON p.ID = r.post_parent
       WHERE r.post_type = 'revision'
         AND p.post_type = 'post'
         AND p.post_status IN ('publish', 'draft')
       ORDER BY r.post_parent ASC, r.ID ASC`
    );

    // 5. Postmeta for imported posts + attachments only
    const postmeta = await readOnlyQuery<WpRawPostMeta>(
      conn,
      `SELECT pm.meta_id, pm.post_id, pm.meta_key, pm.meta_value
       FROM ${tbl("postmeta")} pm
       INNER JOIN ${tbl("posts")} p ON p.ID = pm.post_id
       WHERE (p.post_type = 'post' AND p.post_status IN ('publish', 'draft'))
          OR p.post_type = 'attachment'
       ORDER BY pm.meta_id ASC`
    );

    // 6. Taxonomies (`category` and `post_tag` only for import, plus counts)
    const terms = await readOnlyQuery<WpRawTerm>(
      conn,
      `SELECT DISTINCT t.term_id, t.name, t.slug, t.term_group
       FROM ${tbl("terms")} t
       INNER JOIN ${tbl("term_taxonomy")} tt ON tt.term_id = t.term_id
       WHERE tt.taxonomy IN ('category', 'post_tag')
       ORDER BY t.term_id ASC`
    );

    const termTaxonomy = await readOnlyQuery<WpRawTermTaxonomy>(
      conn,
      `SELECT term_taxonomy_id, term_id, taxonomy, description, parent, count
       FROM ${tbl("term_taxonomy")}
       WHERE taxonomy IN ('category', 'post_tag')
       ORDER BY term_taxonomy_id ASC`
    );

    const termRelationships = await readOnlyQuery<WpRawTermRelationship>(
      conn,
      `SELECT tr.object_id, tr.term_taxonomy_id, tr.term_order
       FROM ${tbl("term_relationships")} tr
       INNER JOIN ${tbl("term_taxonomy")} tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
       INNER JOIN ${tbl("posts")} p ON p.ID = tr.object_id
       WHERE tt.taxonomy IN ('category', 'post_tag')
         AND p.post_type = 'post'
         AND p.post_status IN ('publish', 'draft')
       ORDER BY tr.object_id ASC, tr.term_taxonomy_id ASC`
    );

    const termmeta = allTables.has(`${resolvedPrefix}termmeta`)
      ? await readOnlyQuery<WpRawTermMeta>(
          conn,
          `SELECT DISTINCT tm.meta_id, tm.term_id, tm.meta_key, tm.meta_value
           FROM ${tbl("termmeta")} tm
           INNER JOIN ${tbl("term_taxonomy")} tt ON tt.term_id = tm.term_id
           WHERE tt.taxonomy IN ('category', 'post_tag')
           ORDER BY tm.meta_id ASC`
        )
      : [];

    // 7. Users & non-sensitive usermeta (NEVER select user_pass, user_activation_key, user_email, session_tokens)
    const users = await readOnlyQuery<WpRawUser>(
      conn,
      `SELECT ID, user_login, user_nicename, display_name, user_url, user_registered
       FROM ${tbl("users")}
       ORDER BY ID ASC`
    );

    const usermeta = await readOnlyQuery<WpRawUserMeta>(
      conn,
      `SELECT user_id, meta_key, meta_value
       FROM ${tbl("usermeta")}
       WHERE meta_key IN ('description', 'first_name', 'last_name', 'nickname', ?)
       ORDER BY umeta_id ASC`,
      [`${resolvedPrefix}capabilities`]
    );

    // 8. Comments summary + active/pending ordinary comments ONLY (NEVER select email, IP, or user_agent)
    const allCommentsSummary = await readOnlyQuery<{
      comment_ID: number;
      comment_approved: string;
      comment_type: string;
    }>(
      conn,
      `SELECT comment_ID, comment_approved, comment_type
       FROM ${tbl("comments")}
       ORDER BY comment_ID ASC`
    );

    const comments = await readOnlyQuery<ImporterWpRawComment>(
      conn,
      `SELECT c.comment_ID, c.comment_post_ID, c.comment_author, c.comment_author_url,
              c.comment_content, c.comment_date_gmt, c.comment_approved, c.comment_type,
              c.comment_parent, c.user_id
       FROM ${tbl("comments")} c
       INNER JOIN ${tbl("posts")} p ON p.ID = c.comment_post_ID
       WHERE c.comment_type = 'comment'
         AND c.comment_approved IN ('1', '0')
         AND p.post_type = 'post'
         AND p.post_status IN ('publish', 'draft')
       ORDER BY c.comment_ID ASC`
    );

    const commentmeta = await readOnlyQuery<WpRawCommentMeta>(
      conn,
      `SELECT cm.meta_id, cm.comment_id, cm.meta_key, cm.meta_value
       FROM ${tbl("commentmeta")} cm
       INNER JOIN ${tbl("comments")} c ON c.comment_ID = cm.comment_id
       WHERE c.comment_type = 'comment'
         AND c.comment_approved IN ('1', '0')
       ORDER BY cm.meta_id ASC`
    );

    // 9. Safe allowlisted wp_options
    const optionPlaceholders = SAFE_WP_OPTION_ALLOWLIST.map(() => "?").join(", ");
    const rawOptionsAll = await readOnlyQuery<WpRawOption>(
      conn,
      `SELECT option_name, option_value
       FROM ${tbl("options")}
       WHERE option_name IN (${optionPlaceholders})
       ORDER BY option_name ASC`,
      [...SAFE_WP_OPTION_ALLOWLIST]
    );
    const safeOptions = rawOptionsAll.filter((opt) => !SENSITIVE_KEY_PATTERN.test(opt.option_name));

    return {
      sourceLabel,
      tablePrefix: resolvedPrefix,
      detectedTables,
      allPostsSummary,
      editorialPosts,
      attachments,
      revisions,
      postmeta,
      terms,
      termTaxonomy,
      termRelationships,
      termmeta,
      users,
      usermeta,
      comments,
      allCommentsSummary,
      commentmeta,
      options: safeOptions,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(redactSensitiveText(rawMsg, [dbConfig.password]));
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}
