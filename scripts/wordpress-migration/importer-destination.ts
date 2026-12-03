import type { BlogMigrationStatus, Prisma, PrismaClient } from "@prisma/client";
import mariadb, { type Connection as MariadbConnection } from "mariadb";
import { assertReadOnlySql, redactSensitiveText } from "./config";
import {
  loadNextJsDbConnectionConfig,
  REQUIRED_BLOG_TABLES,
  validateApplyAuthorization,
  type ImporterCliOptions,
} from "./importer-config";
import type {
  TransformAuthorRecord,
  TransformCommentMetaRecord,
  TransformCommentRecord,
  TransformMediaRecord,
  TransformPostMetaRecord,
  TransformPostRecord,
  TransformPostRevisionRecord,
  TransformPostTaxonomyRecord,
  TransformSettingsRecord,
  TransformTaxonomyRecord,
  TransformTermMetaRecord,
  TransformTermRecord,
  TransformTermTaxonomyRecord,
  TransformedBlogDataset,
} from "./importer-transform";

export interface DestinationPreflightResult {
  checkedSuccessfully: boolean;
  databaseConfigured: boolean;
  databaseName: string | null;
  destinationBlogTablesDeployed: boolean;
  requiredBlogTableCount: number;
  existingBlogTables: string[];
  missingBlogTables: string[];
  nonBlogTableCount: number;
  unrelatedDriftNotes: string[];
  uniqueConstraintsVerified: boolean;
  missingUniqueConstraints: string[];
  checkError?: string;
}

export interface MigrationRunCheckpoint {
  completedPhases: string[];
  phaseCursors: Record<string, number>;
}

export interface MigrationWriteCounts {
  recordsExamined: number;
  recordsImported: number;
  recordsUpdated: number;
  recordsSkipped: number;
  recordsFailed: number;
}

export interface MigrationRecordError {
  phase: string;
  wpId: number | string;
  message: string;
}

export interface ApplyPreconditionResult {
  allowed: boolean;
  reasons: string[];
}

export const IMPORT_TRANSACTION_OPTIONS = {
  timeout: 30000,
  maxWait: 10000,
} as const;

export interface StartRunResult {
  runId: string;
  checkpoint: MigrationRunCheckpoint;
  counts: MigrationWriteCounts;
  errors: MigrationRecordError[];
  isResume: boolean;
}

export interface BlogImportDestination {
  readonly kind: string;
  startRun(params: {
    resumeRunId?: string;
    mode: string;
    sourceIdentifier: string;
    wpTablePrefix: string;
    recordsExamined: number;
    summary: Record<string, unknown>;
  }): Promise<StartRunResult>;
  saveCheckpoint(
    runId: string,
    checkpoint: MigrationRunCheckpoint,
    counts: MigrationWriteCounts,
    errors: MigrationRecordError[]
  ): Promise<void>;
  finalizeRun(params: {
    runId: string;
    status: BlogMigrationStatus;
    counts: MigrationWriteCounts;
    checkpoint: MigrationRunCheckpoint;
    summary: Record<string, unknown>;
    warnings: unknown[];
    errors: MigrationRecordError[];
  }): Promise<void>;
  upsertAuthorsBatch(rows: TransformAuthorRecord[]): Promise<{ created: number; updated: number; idMap: Map<number, string> }>;
  upsertMediaBatch(rows: TransformMediaRecord[]): Promise<{ created: number; updated: number; idMap: Map<number, string> }>;
  upsertTaxonomiesBatch(rows: TransformTaxonomyRecord[]): Promise<{ created: number; updated: number; idMap: Map<string, string> }>;
  upsertTermsBatch(rows: TransformTermRecord[]): Promise<{ created: number; updated: number; idMap: Map<number, string> }>;
  upsertTermMetaBatch(rows: TransformTermMetaRecord[], termIdMap: Map<number, string>): Promise<{ created: number; updated: number; skipped: number }>;
  upsertTermTaxonomiesBatch(
    rows: TransformTermTaxonomyRecord[],
    taxonomyIdMap: Map<string, string>,
    termIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number; idMap: Map<number, string>; idByTypeAndTerm: Map<string, string> }>;
  linkTermTaxonomyParents(
    rows: TransformTermTaxonomyRecord[],
    idMap: Map<number, string>,
    idByTypeAndTerm: Map<string, string>
  ): Promise<{ created: number; updated: number; skipped: number }>;
  upsertPostsBatch(
    rows: TransformPostRecord[],
    authorIdMap: Map<number, string>,
    mediaIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; idMap: Map<number, string> }>;
  upsertPostTaxonomiesBatch(
    rows: TransformPostTaxonomyRecord[],
    postIdMap: Map<number, string>,
    termTaxonomyIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number }>;
  upsertPostMetaBatch(
    rows: TransformPostMetaRecord[],
    postIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number }>;
  upsertRevisionsBatch(
    rows: TransformPostRevisionRecord[],
    postIdMap: Map<number, string>,
    authorIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number }>;
  upsertCommentsBatch(
    rows: TransformCommentRecord[],
    postIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number; idMap: Map<number, string> }>;
  linkCommentParents(
    rows: TransformCommentRecord[],
    commentIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number }>;
  upsertCommentMetaBatch(
    rows: TransformCommentMetaRecord[],
    commentIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number }>;
  upsertSettings(settings: TransformSettingsRecord): Promise<{ created: number; updated: number }>;
  loadExistingIdMaps(): Promise<{
    authorIdMap: Map<number, string>;
    mediaIdMap: Map<number, string>;
    taxonomyIdMap: Map<string, string>;
    termIdMap: Map<number, string>;
    termTaxonomyIdMap: Map<number, string>;
    termTaxonomyByTypeAndTerm: Map<string, string>;
    postIdMap: Map<number, string>;
    commentIdMap: Map<number, string>;
  }>;
  close(): Promise<void>;
}

const EXPECTED_UNIQUE_COLUMNS: Array<{ table: string; column: string }> = [
  { table: "BlogAuthor", column: "wpUserId" },
  { table: "BlogMedia", column: "wpAttachmentId" },
  { table: "BlogTaxonomy", column: "key" },
  { table: "BlogTerm", column: "wpTermId" },
  { table: "BlogTermMeta", column: "wpMetaId" },
  { table: "BlogTermTaxonomy", column: "wpTermTaxonomyId" },
  { table: "BlogPost", column: "wpPostId" },
  { table: "BlogPostMeta", column: "wpMetaId" },
  { table: "BlogPostRevision", column: "wpRevisionId" },
  { table: "BlogComment", column: "wpCommentId" },
  { table: "BlogCommentMeta", column: "wpMetaId" },
];

export async function inspectDestinationSchemaReadOnly(options: {
  createConnection?: typeof mariadb.createConnection;
} = {}): Promise<DestinationPreflightResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return {
      checkedSuccessfully: false,
      databaseConfigured: false,
      databaseName: null,
      destinationBlogTablesDeployed: false,
      requiredBlogTableCount: REQUIRED_BLOG_TABLES.length,
      existingBlogTables: [],
      missingBlogTables: [...REQUIRED_BLOG_TABLES],
      nonBlogTableCount: 0,
      unrelatedDriftNotes: ["DATABASE_URL is not configured; skipped live destination preflight."],
      uniqueConstraintsVerified: false,
      missingUniqueConstraints: [],
      checkError: "DATABASE_URL is not configured.",
    };
  }

  let connConfig;
  try {
    connConfig = loadNextJsDbConnectionConfig();
  } catch (err) {
    return {
      checkedSuccessfully: false,
      databaseConfigured: true,
      databaseName: null,
      destinationBlogTablesDeployed: false,
      requiredBlogTableCount: REQUIRED_BLOG_TABLES.length,
      existingBlogTables: [],
      missingBlogTables: [...REQUIRED_BLOG_TABLES],
      nonBlogTableCount: 0,
      unrelatedDriftNotes: [],
      uniqueConstraintsVerified: false,
      missingUniqueConstraints: [],
      checkError: redactSensitiveText(err instanceof Error ? err.message : String(err)),
    };
  }

  const createConn = options.createConnection ?? mariadb.createConnection;
  let conn: MariadbConnection | null = null;

  try {
    conn = await createConn({
      host: connConfig.host,
      port: connConfig.port,
      user: connConfig.user,
      password: connConfig.password,
      database: connConfig.database,
      ssl: connConfig.ssl,
      multipleStatements: false,
      connectTimeout: connConfig.connectTimeout,
      queryTimeout: connConfig.queryTimeout,
    });

    await conn.query("SET SESSION TRANSACTION READ ONLY");

    const tableSql = `SELECT TABLE_NAME AS tableName FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME ASC`;
    assertReadOnlySql(tableSql);
    const tableRows = (await conn.query(tableSql)) as Array<{ tableName: string }>;

    const tableNamesSet = new Set<string>(tableRows.map((r) => r.tableName));
    const tableNamesLowerMap = new Map<string, string>();
    for (const name of tableNamesSet) {
      tableNamesLowerMap.set(name.toLowerCase(), name);
    }

    const existingBlogTables: string[] = [];
    const missingBlogTables: string[] = [];
    for (const reqTable of REQUIRED_BLOG_TABLES) {
      if (tableNamesSet.has(reqTable)) {
        existingBlogTables.push(reqTable);
      } else {
        missingBlogTables.push(reqTable);
      }
    }

    const requiredLowerSet = new Set(REQUIRED_BLOG_TABLES.map((t) => t.toLowerCase()));
    let nonBlogTableCount = 0;
    for (const name of tableNamesSet) {
      if (!requiredLowerSet.has(name.toLowerCase())) {
        nonBlogTableCount++;
      }
    }

    const unrelatedDriftNotes: string[] = [];
    if (!tableNamesSet.has("CmsSectionVisibility") && !tableNamesLowerMap.has("cmssectionvisibility")) {
      unrelatedDriftNotes.push(
        "Notice: CmsSectionVisibility (unrelated migration 20261101) is absent; Blog importer will not run prisma migrate deploy."
      );
    }

    let uniqueConstraintsVerified = false;
    const missingUniqueConstraints: string[] = [];
    if (missingBlogTables.length === 0) {
      const idxSql = `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0`;
      assertReadOnlySql(idxSql);
      const idxRows = (await conn.query(idxSql)) as Array<{
        tableName: string;
        columnName: string;
        nonUnique: number;
      }>;
      const uniquePairSet = new Set(idxRows.map((r) => `${r.tableName}::${r.columnName}`));
      for (const exp of EXPECTED_UNIQUE_COLUMNS) {
        if (!uniquePairSet.has(`${exp.table}::${exp.column}`)) {
          missingUniqueConstraints.push(`${exp.table}.${exp.column}`);
        }
      }
      uniqueConstraintsVerified = missingUniqueConstraints.length === 0;
    }

    return {
      checkedSuccessfully: true,
      databaseConfigured: true,
      databaseName: connConfig.database,
      destinationBlogTablesDeployed: missingBlogTables.length === 0,
      requiredBlogTableCount: REQUIRED_BLOG_TABLES.length,
      existingBlogTables,
      missingBlogTables,
      nonBlogTableCount,
      unrelatedDriftNotes,
      uniqueConstraintsVerified,
      missingUniqueConstraints,
    };
  } catch (err) {
    return {
      checkedSuccessfully: false,
      databaseConfigured: true,
      databaseName: connConfig.database,
      destinationBlogTablesDeployed: false,
      requiredBlogTableCount: REQUIRED_BLOG_TABLES.length,
      existingBlogTables: [],
      missingBlogTables: [...REQUIRED_BLOG_TABLES],
      nonBlogTableCount: 0,
      unrelatedDriftNotes: [],
      uniqueConstraintsVerified: false,
      missingUniqueConstraints: [],
      checkError: redactSensitiveText(err instanceof Error ? err.message : String(err)),
    };
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}

export function assertApplyPreconditions(params: {
  cliOptions: ImporterCliOptions;
  preflight: DestinationPreflightResult;
  mediaSecurityBlockedCount: number;
  transformed: TransformedBlogDataset;
}): ApplyPreconditionResult {
  const reasons: string[] = [];
  const auth = validateApplyAuthorization(params.cliOptions);
  if (!auth.authorized) {
    reasons.push(...auth.reasons);
  }

  if (!params.preflight.checkedSuccessfully) {
    reasons.push(
      `Destination preflight check failed: ${params.preflight.checkError ?? "unknown error"}.`
    );
  } else if (!params.preflight.destinationBlogTablesDeployed) {
    reasons.push(
      `Destination DB is missing ${params.preflight.missingBlogTables.length}/${params.preflight.requiredBlogTableCount} Blog tables (${params.preflight.missingBlogTables.join(", ")}). Deploy the additive Blog SQL migration first before running --apply.`
    );
  } else if (!params.preflight.uniqueConstraintsVerified) {
    reasons.push(
      `Destination Blog tables are missing expected unique constraints: ${params.preflight.missingUniqueConstraints.join(", ")}.`
    );
  }

  if (params.mediaSecurityBlockedCount > 0) {
    reasons.push(
      `Refusing apply because ${params.mediaSecurityBlockedCount} media attachment(s) triggered high-risk script/path security blocks.`
    );
  }

  return {
    allowed: reasons.length === 0,
    reasons,
  };
}

function parseStoredCheckpoint(raw: unknown): MigrationRunCheckpoint {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { completedPhases: [], phaseCursors: {} };
  }
  const obj = raw as Record<string, unknown>;
  const completedPhases = Array.isArray(obj.completedPhases)
    ? obj.completedPhases.filter((p): p is string => typeof p === "string" && p.length > 0)
    : [];
  const phaseCursors: Record<string, number> = {};
  if (obj.phaseCursors && typeof obj.phaseCursors === "object" && !Array.isArray(obj.phaseCursors)) {
    for (const [k, v] of Object.entries(obj.phaseCursors as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) {
        phaseCursors[k] = v;
      }
    }
  }
  return { completedPhases, phaseCursors };
}

function parseStoredErrors(raw: unknown): MigrationRecordError[] {
  if (!Array.isArray(raw)) return [];
  const valid: MigrationRecordError[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.phase === "string" &&
      (typeof obj.wpId === "number" || typeof obj.wpId === "string") &&
      typeof obj.message === "string"
    ) {
      valid.push({ phase: obj.phase, wpId: obj.wpId, message: obj.message });
    }
  }
  return valid;
}

function nonNegativeIntOrZero(n: unknown): number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

export class PrismaBlogImportDestination implements BlogImportDestination {
  readonly kind = "prisma-mysql";
  private client: PrismaClient | null = null;
  private ownsClient = false;

  constructor(existingClient?: PrismaClient) {
    if (existingClient) {
      this.client = existingClient;
    }
  }

  private async getClient(): Promise<PrismaClient> {
    if (this.client) return this.client;
    const mod = await import("../../src/server/db/client");
    this.client = mod.prisma;
    this.ownsClient = false;
    return this.client;
  }

  async startRun(params: {
    resumeRunId?: string;
    mode: string;
    sourceIdentifier: string;
    wpTablePrefix: string;
    recordsExamined: number;
    summary: Record<string, unknown>;
  }): Promise<StartRunResult> {
    const db = await this.getClient();
    if (params.resumeRunId) {
      const existing = await db.blogMigrationRun.findUnique({
        where: { id: params.resumeRunId },
      });
      if (!existing) {
        throw new Error(`Cannot resume: BlogMigrationRun "${params.resumeRunId}" was not found.`);
      }
      if (existing.sourceIdentifier !== params.sourceIdentifier) {
        throw new Error(
          `Cannot resume run "${params.resumeRunId}": source mismatch (${existing.sourceIdentifier} != ${params.sourceIdentifier}).`
        );
      }
      const checkpoint = parseStoredCheckpoint(existing.checkpoint);
      const counts: MigrationWriteCounts = {
        recordsExamined: params.recordsExamined,
        recordsImported: nonNegativeIntOrZero(existing.recordsImported),
        recordsUpdated: nonNegativeIntOrZero(existing.recordsUpdated),
        recordsSkipped: nonNegativeIntOrZero(existing.recordsSkipped),
        recordsFailed: nonNegativeIntOrZero(existing.recordsFailed),
      };
      const errors = parseStoredErrors(existing.errors);
      await db.blogMigrationRun.update({
        where: { id: existing.id },
        data: { status: "RUNNING" },
      });
      return { runId: existing.id, checkpoint, counts, errors, isResume: true };
    }

    const emptyCounts: MigrationWriteCounts = {
      recordsExamined: params.recordsExamined,
      recordsImported: 0,
      recordsUpdated: 0,
      recordsSkipped: 0,
      recordsFailed: 0,
    };
    const created = await db.blogMigrationRun.create({
      data: {
        mode: params.mode,
        status: "RUNNING",
        sourceIdentifier: params.sourceIdentifier,
        wpTablePrefix: params.wpTablePrefix,
        recordsExamined: params.recordsExamined,
        summary: params.summary as Prisma.InputJsonValue,
        checkpoint: { completedPhases: [], phaseCursors: {} } as Prisma.InputJsonValue,
      },
    });
    return {
      runId: created.id,
      checkpoint: { completedPhases: [], phaseCursors: {} },
      counts: emptyCounts,
      errors: [],
      isResume: false,
    };
  }

  async saveCheckpoint(
    runId: string,
    checkpoint: MigrationRunCheckpoint,
    counts: MigrationWriteCounts,
    errors: MigrationRecordError[]
  ): Promise<void> {
    const db = await this.getClient();
    await db.blogMigrationRun.update({
      where: { id: runId },
      data: {
        recordsExamined: counts.recordsExamined,
        recordsImported: counts.recordsImported,
        recordsUpdated: counts.recordsUpdated,
        recordsSkipped: counts.recordsSkipped,
        recordsFailed: counts.recordsFailed,
        checkpoint: checkpoint as unknown as Prisma.InputJsonValue,
        errors: errors.slice(0, 500) as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async finalizeRun(params: {
    runId: string;
    status: BlogMigrationStatus;
    counts: MigrationWriteCounts;
    checkpoint: MigrationRunCheckpoint;
    summary: Record<string, unknown>;
    warnings: unknown[];
    errors: MigrationRecordError[];
  }): Promise<void> {
    const db = await this.getClient();
    await db.blogMigrationRun.update({
      where: { id: params.runId },
      data: {
        status: params.status,
        recordsExamined: params.counts.recordsExamined,
        recordsImported: params.counts.recordsImported,
        recordsUpdated: params.counts.recordsUpdated,
        recordsSkipped: params.counts.recordsSkipped,
        recordsFailed: params.counts.recordsFailed,
        checkpoint: params.checkpoint as unknown as Prisma.InputJsonValue,
        summary: params.summary as Prisma.InputJsonValue,
        warnings: params.warnings.slice(0, 500) as unknown as Prisma.InputJsonValue,
        errors: params.errors.slice(0, 500) as unknown as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });
  }

  async upsertAuthorsBatch(rows: TransformAuthorRecord[]) {
    const db = await this.getClient();
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const existing = await tx.blogAuthor.findUnique({
          where: { wpUserId: r.wpUserId },
          select: { id: true },
        });
        const saved = await tx.blogAuthor.upsert({
          where: { wpUserId: r.wpUserId },
          create: {
            wpUserId: r.wpUserId,
            wpUserLogin: r.wpUserLogin,
            wpUserNicename: r.wpUserNicename,
            slug: r.slug,
            displayName: r.displayName,
            firstName: r.firstName,
            lastName: r.lastName,
            email: null,
            bio: r.bio,
            avatarUrl: null,
            websiteUrl: r.websiteUrl,
            socialLinks: (r.socialLinks ?? undefined) as Prisma.InputJsonValue | undefined,
            wpRoleRaw: r.wpRoleRaw,
            isLegacyOnly: r.isLegacyOnly,
          },
          update: {
            wpUserLogin: r.wpUserLogin,
            wpUserNicename: r.wpUserNicename,
            displayName: r.displayName,
            firstName: r.firstName,
            lastName: r.lastName,
            email: null,
            bio: r.bio,
            websiteUrl: r.websiteUrl,
            wpRoleRaw: r.wpRoleRaw,
          },
          select: { id: true },
        });
        idMap.set(r.wpUserId, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, idMap };
  }

  async upsertMediaBatch(rows: TransformMediaRecord[]) {
    const db = await this.getClient();
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const existing = await tx.blogMedia.findUnique({
          where: { wpAttachmentId: r.wpAttachmentId },
          select: { id: true },
        });
        const saved = await tx.blogMedia.upsert({
          where: { wpAttachmentId: r.wpAttachmentId },
          create: {
            wpAttachmentId: r.wpAttachmentId,
            wpParentPostId: r.wpParentPostId,
            wpGuid: r.wpGuid,
            fileName: r.fileName,
            originalRelativePath: r.originalRelativePath,
            originalUrl: r.originalUrl,
            storageKey: r.storageKey,
            publicPath: r.publicPath,
            mimeType: r.mimeType,
            sizeBytes: r.sizeBytes,
            width: r.width,
            height: r.height,
            sha256: r.sha256,
            altText: r.altText,
            caption: r.caption,
            description: r.description,
            wpAttachmentMetaRaw: r.wpAttachmentMetaRaw,
            derivatives: (r.derivatives ?? undefined) as Prisma.InputJsonValue | undefined,
            copyStatus: r.copyStatus,
            uploadedAt: r.uploadedAt,
          },
          update: {
            wpParentPostId: r.wpParentPostId,
            wpGuid: r.wpGuid,
            fileName: r.fileName,
            originalRelativePath: r.originalRelativePath,
            originalUrl: r.originalUrl,
            storageKey: r.storageKey,
            publicPath: r.publicPath,
            mimeType: r.mimeType,
            sizeBytes: r.sizeBytes,
            width: r.width,
            height: r.height,
            sha256: r.sha256,
            altText: r.altText,
            caption: r.caption,
            description: r.description,
            wpAttachmentMetaRaw: r.wpAttachmentMetaRaw,
            derivatives: (r.derivatives ?? undefined) as Prisma.InputJsonValue | undefined,
            copyStatus: r.copyStatus,
            uploadedAt: r.uploadedAt,
          },
          select: { id: true },
        });
        idMap.set(r.wpAttachmentId, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, idMap };
  }

  async upsertTaxonomiesBatch(rows: TransformTaxonomyRecord[]) {
    const db = await this.getClient();
    const idMap = new Map<string, string>();
    let created = 0;
    let updated = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const existing = await tx.blogTaxonomy.findUnique({
          where: { key: r.key },
          select: { id: true },
        });
        const saved = await tx.blogTaxonomy.upsert({
          where: { key: r.key },
          create: r,
          update: {
            label: r.label,
            description: r.description,
            hierarchical: r.hierarchical,
            isPublic: r.isPublic,
          },
          select: { id: true },
        });
        idMap.set(r.key, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, idMap };
  }

  async upsertTermsBatch(rows: TransformTermRecord[]) {
    const db = await this.getClient();
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const existing = await tx.blogTerm.findUnique({
          where: { wpTermId: r.wpTermId },
          select: { id: true },
        });
        const saved = await tx.blogTerm.upsert({
          where: { wpTermId: r.wpTermId },
          create: r,
          update: { name: r.name, slug: r.slug, termGroup: r.termGroup },
          select: { id: true },
        });
        idMap.set(r.wpTermId, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, idMap };
  }

  async upsertTermMetaBatch(rows: TransformTermMetaRecord[], termIdMap: Map<number, string>) {
    const db = await this.getClient();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const termId = termIdMap.get(r.wpTermId);
        if (!termId) {
          skipped++;
          continue;
        }
        const existing = await tx.blogTermMeta.findUnique({
          where: { wpMetaId: r.wpMetaId },
          select: { id: true },
        });
        await tx.blogTermMeta.upsert({
          where: { wpMetaId: r.wpMetaId },
          create: {
            termId,
            wpMetaId: r.wpMetaId,
            metaKey: r.metaKey,
            metaValue: r.metaValue,
            isSerializedPhp: r.isSerializedPhp,
          },
          update: {
            termId,
            metaKey: r.metaKey,
            metaValue: r.metaValue,
            isSerializedPhp: r.isSerializedPhp,
          },
        });
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped };
  }

  async upsertTermTaxonomiesBatch(
    rows: TransformTermTaxonomyRecord[],
    taxonomyIdMap: Map<string, string>,
    termIdMap: Map<number, string>
  ) {
    const db = await this.getClient();
    const idMap = new Map<number, string>();
    const idByTypeAndTerm = new Map<string, string>();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const taxonomyId = taxonomyIdMap.get(r.taxonomyType);
        const termId = termIdMap.get(r.wpTermId);
        if (!taxonomyId || !termId) {
          skipped++;
          continue;
        }
        const existing = await tx.blogTermTaxonomy.findUnique({
          where: { wpTermTaxonomyId: r.wpTermTaxonomyId },
          select: { id: true },
        });
        const saved = await tx.blogTermTaxonomy.upsert({
          where: { wpTermTaxonomyId: r.wpTermTaxonomyId },
          create: {
            wpTermTaxonomyId: r.wpTermTaxonomyId,
            taxonomyId,
            termId,
            taxonomyType: r.taxonomyType,
            description: r.description,
            parentId: null,
            wpParentTermId: r.wpParentTermId,
            count: r.count,
            seoTitle: r.seoTitle,
            seoDescription: r.seoDescription,
          },
          update: {
            taxonomyId,
            termId,
            taxonomyType: r.taxonomyType,
            description: r.description,
            wpParentTermId: r.wpParentTermId,
            count: r.count,
            seoTitle: r.seoTitle,
            seoDescription: r.seoDescription,
          },
          select: { id: true },
        });
        idMap.set(r.wpTermTaxonomyId, saved.id);
        idByTypeAndTerm.set(`${r.taxonomyType}::${r.wpTermId}`, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped, idMap, idByTypeAndTerm };
  }

  async linkTermTaxonomyParents(
    rows: TransformTermTaxonomyRecord[],
    idMap: Map<number, string>,
    idByTypeAndTerm: Map<string, string>
  ): Promise<{ created: number; updated: number; skipped: number }> {
    const db = await this.getClient();
    const toLink = rows.filter((r) => r.wpParentTermId !== null);
    if (toLink.length === 0) return { created: 0, updated: 0, skipped: 0 };
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of toLink) {
        const id = idMap.get(r.wpTermTaxonomyId);
        if (!id) {
          skipped++;
          continue;
        }
        const parentId =
          r.wpParentTermId !== null
            ? idByTypeAndTerm.get(`${r.taxonomyType}::${r.wpParentTermId}`) ?? null
            : null;
        if (!parentId || id === parentId) continue;
        await tx.blogTermTaxonomy.update({
          where: { id },
          data: { parentId },
        });
        updated++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created: 0, updated, skipped };
  }

  async upsertPostsBatch(
    rows: TransformPostRecord[],
    authorIdMap: Map<number, string>,
    mediaIdMap: Map<number, string>
  ) {
    const db = await this.getClient();
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const existing = await tx.blogPost.findUnique({
          where: { wpPostId: r.wpPostId },
          select: { id: true },
        });
        const authorId = r.wpAuthorId !== null ? authorIdMap.get(r.wpAuthorId) ?? null : null;
        const featuredMediaId =
          r.featuredWpAttachmentId !== null ? mediaIdMap.get(r.featuredWpAttachmentId) ?? null : null;

        const saved = await tx.blogPost.upsert({
          where: { wpPostId: r.wpPostId },
          create: {
            wpPostId: r.wpPostId,
            wpParentId: r.wpParentId,
            wpGuid: r.wpGuid,
            wpOriginalSlug: r.wpOriginalSlug,
            slug: r.slug,
            postType: r.postType,
            title: r.title,
            excerpt: r.excerpt,
            contentHtml: r.contentHtml,
            contentFormat: r.contentFormat,
            hasShortcodes: r.hasShortcodes,
            detectedShortcodes: (r.detectedShortcodes ?? undefined) as Prisma.InputJsonValue | undefined,
            detectedBlocks: (r.detectedBlocks ?? undefined) as Prisma.InputJsonValue | undefined,
            wpStatusRaw: r.wpStatusRaw,
            status: r.status,
            authorId,
            featuredMediaId,
            publishedAt: r.publishedAt,
            wpModifiedAt: r.wpModifiedAt,
            scheduledFor: r.scheduledFor,
            commentStatus: r.commentStatus,
            pingStatus: r.pingStatus,
            menuOrder: r.menuOrder,
            seoTitle: r.seoTitle,
            seoDescription: r.seoDescription,
            canonicalUrl: r.canonicalUrl,
            noIndex: r.noIndex,
            noFollow: r.noFollow,
            ogTitle: r.ogTitle,
            ogDescription: r.ogDescription,
            ogImageUrl: r.ogImageUrl,
            ogType: r.ogType,
            twitterTitle: r.twitterTitle,
            twitterDescription: r.twitterDescription,
            twitterImageUrl: r.twitterImageUrl,
            twitterCard: r.twitterCard,
            structuredData: (r.structuredData ?? undefined) as Prisma.InputJsonValue | undefined,
            seoPluginSource: r.seoPluginSource,
            legacySource: r.legacySource,
          },
          update: {
            wpParentId: r.wpParentId,
            wpGuid: r.wpGuid,
            wpOriginalSlug: r.wpOriginalSlug,
            slug: r.slug,
            title: r.title,
            excerpt: r.excerpt,
            contentHtml: r.contentHtml,
            hasShortcodes: r.hasShortcodes,
            detectedShortcodes: (r.detectedShortcodes ?? undefined) as Prisma.InputJsonValue | undefined,
            detectedBlocks: (r.detectedBlocks ?? undefined) as Prisma.InputJsonValue | undefined,
            wpStatusRaw: r.wpStatusRaw,
            status: r.status,
            authorId,
            featuredMediaId,
            publishedAt: r.publishedAt,
            wpModifiedAt: r.wpModifiedAt,
            commentStatus: r.commentStatus,
            pingStatus: r.pingStatus,
            menuOrder: r.menuOrder,
            seoTitle: r.seoTitle,
            seoDescription: r.seoDescription,
            canonicalUrl: r.canonicalUrl,
            noIndex: r.noIndex,
            noFollow: r.noFollow,
            ogTitle: r.ogTitle,
            ogDescription: r.ogDescription,
            ogImageUrl: r.ogImageUrl,
            ogType: r.ogType,
            twitterTitle: r.twitterTitle,
            twitterDescription: r.twitterDescription,
            twitterImageUrl: r.twitterImageUrl,
            twitterCard: r.twitterCard,
            structuredData: (r.structuredData ?? undefined) as Prisma.InputJsonValue | undefined,
            seoPluginSource: r.seoPluginSource,
          },
          select: { id: true },
        });
        idMap.set(r.wpPostId, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, idMap };
  }

  async upsertPostTaxonomiesBatch(
    rows: TransformPostTaxonomyRecord[],
    postIdMap: Map<number, string>,
    termTaxonomyIdMap: Map<number, string>
  ) {
    const db = await this.getClient();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const postId = postIdMap.get(r.wpPostId);
        const termTaxonomyId = termTaxonomyIdMap.get(r.wpTermTaxonomyId);
        if (!postId || !termTaxonomyId) {
          skipped++;
          continue;
        }
        const existing = await tx.blogPostTaxonomy.findUnique({
          where: { postId_termTaxonomyId: { postId, termTaxonomyId } },
          select: { postId: true },
        });
        await tx.blogPostTaxonomy.upsert({
          where: { postId_termTaxonomyId: { postId, termTaxonomyId } },
          create: { postId, termTaxonomyId, termOrder: r.termOrder, isPrimary: r.isPrimary },
          update: { termOrder: r.termOrder, isPrimary: r.isPrimary },
        });
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped };
  }

  async upsertPostMetaBatch(rows: TransformPostMetaRecord[], postIdMap: Map<number, string>) {
    const db = await this.getClient();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const postId = postIdMap.get(r.wpPostId);
        if (!postId) {
          skipped++;
          continue;
        }
        const existing = await tx.blogPostMeta.findUnique({
          where: { wpMetaId: r.wpMetaId },
          select: { id: true },
        });
        await tx.blogPostMeta.upsert({
          where: { wpMetaId: r.wpMetaId },
          create: {
            postId,
            wpMetaId: r.wpMetaId,
            wpPostId: r.wpPostId,
            metaKey: r.metaKey,
            metaValue: r.metaValue,
            isSerializedPhp: r.isSerializedPhp,
            isMapped: r.isMapped,
          },
          update: {
            postId,
            metaKey: r.metaKey,
            metaValue: r.metaValue,
            isSerializedPhp: r.isSerializedPhp,
            isMapped: r.isMapped,
          },
        });
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped };
  }

  async upsertRevisionsBatch(
    rows: TransformPostRevisionRecord[],
    postIdMap: Map<number, string>,
    authorIdMap: Map<number, string>
  ) {
    const db = await this.getClient();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const postId = postIdMap.get(r.wpParentPostId);
        if (!postId) {
          skipped++;
          continue;
        }
        const authorId = r.wpAuthorId !== null ? authorIdMap.get(r.wpAuthorId) ?? null : null;
        const existing = await tx.blogPostRevision.findUnique({
          where: { wpRevisionId: r.wpRevisionId },
          select: { id: true },
        });
        await tx.blogPostRevision.upsert({
          where: { wpRevisionId: r.wpRevisionId },
          create: {
            postId,
            wpRevisionId: r.wpRevisionId,
            wpParentPostId: r.wpParentPostId,
            wpPostType: r.wpPostType,
            wpStatusRaw: r.wpStatusRaw,
            revisionNumber: r.revisionNumber,
            isAutosave: r.isAutosave,
            title: r.title,
            slug: r.slug,
            excerpt: r.excerpt,
            contentHtml: r.contentHtml,
            snapshot: r.snapshot as Prisma.InputJsonValue,
            note: r.note,
            authorId,
            wpCreatedAt: r.wpCreatedAt,
            wpModifiedAt: r.wpModifiedAt,
          },
          update: {
            postId,
            revisionNumber: r.revisionNumber,
            isAutosave: r.isAutosave,
            title: r.title,
            slug: r.slug,
            excerpt: r.excerpt,
            contentHtml: r.contentHtml,
            snapshot: r.snapshot as Prisma.InputJsonValue,
            authorId,
            wpCreatedAt: r.wpCreatedAt,
            wpModifiedAt: r.wpModifiedAt,
          },
        });
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped };
  }

  async upsertCommentsBatch(rows: TransformCommentRecord[], postIdMap: Map<number, string>) {
    const db = await this.getClient();
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const postId = postIdMap.get(r.wpPostId);
        if (!postId) {
          skipped++;
          continue;
        }
        const existing = await tx.blogComment.findUnique({
          where: { wpCommentId: r.wpCommentId },
          select: { id: true },
        });
        const saved = await tx.blogComment.upsert({
          where: { wpCommentId: r.wpCommentId },
          create: {
            postId,
            wpCommentId: r.wpCommentId,
            wpPostId: r.wpPostId,
            parentId: null,
            wpParentId: r.wpParentCommentId,
            authorName: r.authorName,
            authorEmail: null,
            authorUrl: r.authorUrl,
            authorIp: null,
            userAgent: null,
            wpUserId: r.wpUserId,
            content: r.content,
            status: r.status,
            wpApprovedRaw: r.wpApprovedRaw,
            commentType: r.commentType,
            commentedAt: r.commentedAt,
          },
          update: {
            postId,
            wpParentId: r.wpParentCommentId,
            authorName: r.authorName,
            authorEmail: null,
            authorUrl: r.authorUrl,
            authorIp: null,
            userAgent: null,
            content: r.content,
            status: r.status,
            wpApprovedRaw: r.wpApprovedRaw,
            commentType: r.commentType,
            commentedAt: r.commentedAt,
          },
          select: { id: true },
        });
        idMap.set(r.wpCommentId, saved.id);
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped, idMap };
  }

  async linkCommentParents(
    rows: TransformCommentRecord[],
    commentIdMap: Map<number, string>
  ): Promise<{ created: number; updated: number; skipped: number }> {
    const db = await this.getClient();
    const toLink = rows.filter((r) => r.wpParentCommentId !== null);
    if (toLink.length === 0) return { created: 0, updated: 0, skipped: 0 };
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of toLink) {
        const id = commentIdMap.get(r.wpCommentId);
        if (!id) {
          skipped++;
          continue;
        }
        const parentId =
          r.wpParentCommentId !== null ? commentIdMap.get(r.wpParentCommentId) ?? null : null;
        if (!parentId || id === parentId) continue;
        await tx.blogComment.update({
          where: { id },
          data: { parentId },
        });
        updated++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created: 0, updated, skipped };
  }

  async upsertCommentMetaBatch(
    rows: TransformCommentMetaRecord[],
    commentIdMap: Map<number, string>
  ) {
    const db = await this.getClient();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    await db.$transaction(async (tx) => {
      for (const r of rows) {
        const commentId = commentIdMap.get(r.wpCommentId);
        if (!commentId) {
          skipped++;
          continue;
        }
        const existing = await tx.blogCommentMeta.findUnique({
          where: { wpMetaId: r.wpMetaId },
          select: { id: true },
        });
        await tx.blogCommentMeta.upsert({
          where: { wpMetaId: r.wpMetaId },
          create: {
            commentId,
            wpMetaId: r.wpMetaId,
            wpCommentId: r.wpCommentId,
            metaKey: r.metaKey,
            metaValue: r.metaValue,
            isSerializedPhp: r.isSerializedPhp,
          },
          update: {
            commentId,
            metaKey: r.metaKey,
            metaValue: r.metaValue,
            isSerializedPhp: r.isSerializedPhp,
          },
        });
        if (existing) updated++;
        else created++;
      }
    }, IMPORT_TRANSACTION_OPTIONS);
    return { created, updated, skipped };
  }

  async upsertSettings(settings: TransformSettingsRecord) {
    const db = await this.getClient();
    const existing = await db.blogSettings.findUnique({
      where: { id: settings.id },
      select: { id: true },
    });
    await db.blogSettings.upsert({
      where: { id: settings.id },
      create: {
        id: settings.id,
        blogTitle: settings.blogTitle,
        blogDescription: settings.blogDescription,
        postsPerPage: settings.postsPerPage,
        legacySiteUrl: settings.legacySiteUrl,
      },
      update: {
        blogTitle: settings.blogTitle,
        blogDescription: settings.blogDescription,
        postsPerPage: settings.postsPerPage,
        legacySiteUrl: settings.legacySiteUrl,
      },
    });
    return existing ? { created: 0, updated: 1 } : { created: 1, updated: 0 };
  }

  async loadExistingIdMaps() {
    const db = await this.getClient();
    const [authors, media, taxonomies, terms, termTaxonomies, posts, comments] =
      await Promise.all([
        db.blogAuthor.findMany({ where: { wpUserId: { not: null } }, select: { id: true, wpUserId: true } }),
        db.blogMedia.findMany({ where: { wpAttachmentId: { not: null } }, select: { id: true, wpAttachmentId: true } }),
        db.blogTaxonomy.findMany({ select: { id: true, key: true } }),
        db.blogTerm.findMany({ where: { wpTermId: { not: null } }, select: { id: true, wpTermId: true } }),
        db.blogTermTaxonomy.findMany({
          where: { wpTermTaxonomyId: { not: null } },
          select: { id: true, wpTermTaxonomyId: true, taxonomyType: true, term: { select: { wpTermId: true } } },
        }),
        db.blogPost.findMany({ where: { wpPostId: { not: null } }, select: { id: true, wpPostId: true } }),
        db.blogComment.findMany({ where: { wpCommentId: { not: null } }, select: { id: true, wpCommentId: true } }),
      ]);

    const authorIdMap = new Map<number, string>();
    for (const a of authors) if (a.wpUserId !== null) authorIdMap.set(a.wpUserId, a.id);

    const mediaIdMap = new Map<number, string>();
    for (const m of media) if (m.wpAttachmentId !== null) mediaIdMap.set(m.wpAttachmentId, m.id);

    const taxonomyIdMap = new Map<string, string>();
    for (const t of taxonomies) taxonomyIdMap.set(t.key, t.id);

    const termIdMap = new Map<number, string>();
    for (const t of terms) if (t.wpTermId !== null) termIdMap.set(t.wpTermId, t.id);

    const termTaxonomyIdMap = new Map<number, string>();
    const termTaxonomyByTypeAndTerm = new Map<string, string>();
    for (const tt of termTaxonomies) {
      if (tt.wpTermTaxonomyId !== null) termTaxonomyIdMap.set(tt.wpTermTaxonomyId, tt.id);
      if (tt.term?.wpTermId !== null && tt.term?.wpTermId !== undefined) {
        termTaxonomyByTypeAndTerm.set(`${tt.taxonomyType}::${tt.term.wpTermId}`, tt.id);
      }
    }

    const postIdMap = new Map<number, string>();
    for (const p of posts) if (p.wpPostId !== null) postIdMap.set(p.wpPostId, p.id);

    const commentIdMap = new Map<number, string>();
    for (const c of comments) if (c.wpCommentId !== null) commentIdMap.set(c.wpCommentId, c.id);

    return {
      authorIdMap,
      mediaIdMap,
      taxonomyIdMap,
      termIdMap,
      termTaxonomyIdMap,
      termTaxonomyByTypeAndTerm,
      postIdMap,
      commentIdMap,
    };
  }

  async close(): Promise<void> {
    if (this.client && this.ownsClient) {
      await this.client.$disconnect();
    }
  }
}
