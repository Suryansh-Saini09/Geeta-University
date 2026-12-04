import type { BlogMigrationStatus } from "@prisma/client";
import { redactSensitiveText } from "./config";
import {
  DEFAULT_EXPECTED_TABLE_PREFIX,
  validateApplyAuthorization,
  type ImporterCliOptions,
} from "./importer-config";
import {
  assertApplyPreconditions,
  inspectDestinationSchemaReadOnly,
  PrismaBlogImportDestination,
  type BlogImportDestination,
  type DestinationPreflightResult,
  type MigrationRecordError,
  type MigrationRunCheckpoint,
  type MigrationWriteCounts,
} from "./importer-destination";
import {
  BlogMediaCopier,
  resolveBlogMediaPlans,
  type MediaCopyBatchResult,
  type MediaResolutionSummary,
} from "./importer-media";
import {
  buildBlogImportReport,
  writeBlogImportReport,
  type BlogImportReport,
} from "./importer-report";
import {
  fetchWordPressSourceDataset,
  type WordPressImporterDataset,
} from "./importer-source";
import {
  transformWordPressDataset,
  type TransformedBlogDataset,
} from "./importer-transform";

export interface RunBlogImportDeps {
  fetchDataset?: (sourceLabel: string) => Promise<WordPressImporterDataset>;
  preflightDestination?: () => Promise<DestinationPreflightResult>;
  createDestination?: () => BlogImportDestination;
  createMediaCopier?: () => BlogMediaCopier;
  writeReportFile?: boolean;
}

export interface RunBlogImportResult {
  report: BlogImportReport;
  reportFilePath: string | null;
  transformed: TransformedBlogDataset;
  mediaSummary: MediaResolutionSummary;
}

function mergeIntoMap<K, V>(target: Map<K, V>, incoming: Map<K, V>): void {
  for (const [k, v] of incoming.entries()) {
    target.set(k, v);
  }
}

async function runBatchedPhase<T>(params: {
  phase: string;
  items: T[];
  batchSize: number;
  checkpoint: MigrationRunCheckpoint;
  counts: MigrationWriteCounts;
  errors: MigrationRecordError[];
  destination: BlogImportDestination;
  runId: string;
  getWpId: (item: T, index: number) => number | string;
  executeBatch: (batch: T[]) => Promise<{ created: number; updated: number; skipped?: number }>;
}): Promise<{ incomplete: boolean; sessionErrors: number }> {
  if (params.checkpoint.completedPhases.includes(params.phase)) {
    return { incomplete: false, sessionErrors: 0 };
  }

  const startOffset = params.checkpoint.phaseCursors[params.phase] ?? 0;
  let phaseIncomplete = false;
  let firstIncompleteOffset: number | null = null;
  let sessionErrors = 0;

  for (let i = startOffset; i < params.items.length; i += params.batchSize) {
    const batch = params.items.slice(i, i + params.batchSize);
    try {
      const res = await params.executeBatch(batch);
      params.counts.recordsImported += res.created;
      params.counts.recordsUpdated += res.updated;
      const skipped = res.skipped ?? 0;
      params.counts.recordsSkipped += skipped;
      if (skipped > 0) {
        phaseIncomplete = true;
        if (firstIncompleteOffset === null) firstIncompleteOffset = i;
      }
      if (!phaseIncomplete) {
        params.checkpoint.phaseCursors[params.phase] = i + batch.length;
      }
      await params.destination.saveCheckpoint(
        params.runId,
        params.checkpoint,
        params.counts,
        params.errors
      );
    } catch (batchErr) {
      // Fall back to single-record execution inside failed batch so 1 bad row does not drop good rows
      for (let j = 0; j < batch.length; j++) {
        const single = batch[j];
        try {
          const singleRes = await params.executeBatch([single]);
          params.counts.recordsImported += singleRes.created;
          params.counts.recordsUpdated += singleRes.updated;
          const skipped = singleRes.skipped ?? 0;
          params.counts.recordsSkipped += skipped;
          if (skipped > 0) {
            phaseIncomplete = true;
            if (firstIncompleteOffset === null) firstIncompleteOffset = i + j;
          }
        } catch (singleErr) {
          params.counts.recordsFailed += 1;
          sessionErrors += 1;
          phaseIncomplete = true;
          if (firstIncompleteOffset === null) firstIncompleteOffset = i + j;
          params.errors.push({
            phase: params.phase,
            wpId: params.getWpId(single, i + j),
            message: redactSensitiveText(
              singleErr instanceof Error ? singleErr.message : String(singleErr ?? batchErr)
            ),
          });
        }
        if (!phaseIncomplete) {
          params.checkpoint.phaseCursors[params.phase] = i + j + 1;
        }
        await params.destination.saveCheckpoint(
          params.runId,
          params.checkpoint,
          params.counts,
          params.errors
        );
      }
    }
  }

  if (!phaseIncomplete) {
    params.checkpoint.completedPhases.push(params.phase);
  } else if (firstIncompleteOffset !== null) {
    params.checkpoint.phaseCursors[params.phase] = firstIncompleteOffset;
  }
  await params.destination.saveCheckpoint(
    params.runId,
    params.checkpoint,
    params.counts,
    params.errors
  );

  return { incomplete: phaseIncomplete, sessionErrors };
}

export async function runBlogImport(
  cliOptions: ImporterCliOptions,
  deps: RunBlogImportDeps = {}
): Promise<RunBlogImportResult> {
  // Fail fast in apply mode BEFORE querying anything if required confirmation/env gates are absent
  if (cliOptions.mode === "apply") {
    const earlyAuth = validateApplyAuthorization(cliOptions);
    if (!earlyAuth.authorized) {
      throw new Error(`Apply mode blocked:\n- ${earlyAuth.reasons.join("\n- ")}`);
    }
  }

  const dataset = deps.fetchDataset
    ? await deps.fetchDataset(cliOptions.source)
    : await fetchWordPressSourceDataset({
        sourceLabel: cliOptions.source,
        expectedPrefix: DEFAULT_EXPECTED_TABLE_PREFIX,
      });

  const mediaSummary = resolveBlogMediaPlans({
    attachments: dataset.attachments,
    postmeta: dataset.postmeta,
    uploadsADir: cliOptions.uploadsADir,
    uploadsBDir: cliOptions.uploadsBDir,
  });

  const transformed = transformWordPressDataset({
    dataset,
    mediaSummary,
    cliOptions,
  });

  const preflightFn = deps.preflightDestination ?? (() => inspectDestinationSchemaReadOnly());
  const preflight = await preflightFn();

  if (cliOptions.mode === "dry-run") {
    const report = buildBlogImportReport({
      cliOptions,
      sourceTablePrefix: dataset.tablePrefix,
      detectedTablesCount: dataset.detectedTables.length,
      preflight,
      mediaSummary,
      transformed,
    });
    const reportFilePath =
      deps.writeReportFile === false
        ? null
        : writeBlogImportReport(cliOptions.reportPath, report);

    return {
      report,
      reportFilePath,
      transformed,
      mediaSummary,
    };
  }

  // Apply mode — full fail-closed preconditions
  const applyCheck = assertApplyPreconditions({
    cliOptions,
    preflight,
    mediaSecurityBlockedCount: mediaSummary.securityBlocked,
    transformed,
  });
  if (!applyCheck.allowed) {
    throw new Error(`Apply preconditions failed:\n- ${applyCheck.reasons.join("\n- ")}`);
  }

  const destination = deps.createDestination
    ? deps.createDestination()
    : new PrismaBlogImportDestination();

  const recordsExamined =
    transformed.authors.length +
    transformed.media.length +
    transformed.taxonomies.length +
    transformed.terms.length +
    transformed.termMeta.length +
    transformed.termTaxonomies.length +
    transformed.posts.length +
    transformed.postTaxonomies.length +
    transformed.postMeta.length +
    transformed.revisions.length +
    transformed.comments.length +
    transformed.commentMeta.length +
    1;

  const preReport = buildBlogImportReport({
    cliOptions,
    sourceTablePrefix: dataset.tablePrefix,
    detectedTablesCount: dataset.detectedTables.length,
    preflight,
    mediaSummary,
    transformed,
  });

  // Create or resume BlogMigrationRun BEFORE copying physical media so any copy failures are tracked cleanly
  const startedRun = await destination.startRun({
    resumeRunId: cliOptions.resumeRunId,
    mode: cliOptions.mode,
    sourceIdentifier: cliOptions.source,
    wpTablePrefix: dataset.tablePrefix,
    recordsExamined,
    summary: preReport.expectedCounts as unknown as Record<string, unknown>,
  });

  const { runId, checkpoint } = startedRun;
  const counts: MigrationWriteCounts = {
    ...startedRun.counts,
    recordsExamined,
  };
  const errors: MigrationRecordError[] = [...startedRun.errors];

  let mediaCopy: MediaCopyBatchResult | undefined;
  let finalStatus: BlogMigrationStatus = "COMPLETED";
  let sessionErrorsCount = 0;
  let anyPhaseIncomplete = false;

  try {
    if (cliOptions.copyMedia) {
      const copier = deps.createMediaCopier ? deps.createMediaCopier() : new BlogMediaCopier();
      mediaCopy = await copier.copyPlans(mediaSummary.plans, { copyVariants: true });

      const planByWpId = new Map(mediaSummary.plans.map((p) => [p.wpAttachmentId, p]));
      for (const m of transformed.media) {
        const updatedPlan = planByWpId.get(m.wpAttachmentId);
        if (!updatedPlan) continue;
        m.copyStatus = updatedPlan.copyStatus;
        if (m.derivatives) {
          if (m.derivatives.originalImage && updatedPlan.originalImageVariant) {
            m.derivatives.originalImage.copyStatus = updatedPlan.originalImageVariant.copyStatus;
          }
          const derivByKey = new Map(
            updatedPlan.derivativeVariants.map((d) => [d.storageKey, d.copyStatus])
          );
          for (const sz of m.derivatives.sizes) {
            const st = derivByKey.get(sz.storageKey);
            if (st) sz.copyStatus = st;
          }
        }
      }

      if (mediaCopy.failedFiles > 0) {
        for (const item of mediaCopy.items) {
          if (item.status === "FAILED") {
            counts.recordsFailed += 1;
            sessionErrorsCount += 1;
            errors.push({
              phase: "mediaCopy",
              wpId: item.wpAttachmentId,
              message: redactSensitiveText(
                item.reason ?? `Media copy failed for "${item.relativePath}".`
              ),
            });
          }
        }
      }

      if (
        mediaCopy.copiedFiles > 0 ||
        mediaCopy.verifiedExistingFiles > 0 ||
        mediaCopy.failedFiles > 0
      ) {
        checkpoint.completedPhases = checkpoint.completedPhases.filter((p) => p !== "media");
        delete checkpoint.phaseCursors["media"];
      }

      await destination.saveCheckpoint(runId, checkpoint, counts, errors);
    }

    const existingMaps = await destination.loadExistingIdMaps();
    const authorIdMap = existingMaps.authorIdMap;
    const mediaIdMap = existingMaps.mediaIdMap;
    const taxonomyIdMap = existingMaps.taxonomyIdMap;
    const termIdMap = existingMaps.termIdMap;
    const termTaxonomyIdMap = existingMaps.termTaxonomyIdMap;
    const termTaxonomyByTypeAndTerm = existingMaps.termTaxonomyByTypeAndTerm;
    const postIdMap = existingMaps.postIdMap;
    const commentIdMap = existingMaps.commentIdMap;

    const trackPhase = (res: { incomplete: boolean; sessionErrors: number }) => {
      if (res.incomplete) anyPhaseIncomplete = true;
      sessionErrorsCount += res.sessionErrors;
    };

    trackPhase(
      await runBatchedPhase({
        phase: "authors",
        items: transformed.authors,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpUserId,
        executeBatch: async (batch) => {
          const res = await destination.upsertAuthorsBatch(batch);
          mergeIntoMap(authorIdMap, res.idMap);
          return res;
        },
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "media",
        items: transformed.media,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpAttachmentId,
        executeBatch: async (batch) => {
          const res = await destination.upsertMediaBatch(batch);
          mergeIntoMap(mediaIdMap, res.idMap);
          return res;
        },
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "taxonomies",
        items: transformed.taxonomies,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.key,
        executeBatch: async (batch) => {
          const res = await destination.upsertTaxonomiesBatch(batch);
          mergeIntoMap(taxonomyIdMap, res.idMap);
          return res;
        },
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "terms",
        items: transformed.terms,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpTermId,
        executeBatch: async (batch) => {
          const res = await destination.upsertTermsBatch(batch);
          mergeIntoMap(termIdMap, res.idMap);
          return res;
        },
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "termMeta",
        items: transformed.termMeta,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpMetaId,
        executeBatch: (batch) => destination.upsertTermMetaBatch(batch, termIdMap),
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "termTaxonomies",
        items: transformed.termTaxonomies,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpTermTaxonomyId,
        executeBatch: async (batch) => {
          const res = await destination.upsertTermTaxonomiesBatch(batch, taxonomyIdMap, termIdMap);
          mergeIntoMap(termTaxonomyIdMap, res.idMap);
          mergeIntoMap(termTaxonomyByTypeAndTerm, res.idByTypeAndTerm);
          return res;
        },
      })
    );

    const parentTermsToLink = transformed.termTaxonomies
      .filter((r) => r.wpParentTermId !== null)
      .sort((a, b) => a.wpTermTaxonomyId - b.wpTermTaxonomyId);

    trackPhase(
      await runBatchedPhase({
        phase: "termTaxonomyParents",
        items: parentTermsToLink,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpTermTaxonomyId,
        executeBatch: (batch) =>
          destination.linkTermTaxonomyParents(batch, termTaxonomyIdMap, termTaxonomyByTypeAndTerm),
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "posts",
        items: transformed.posts,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpPostId,
        executeBatch: async (batch) => {
          const res = await destination.upsertPostsBatch(batch, authorIdMap, mediaIdMap);
          mergeIntoMap(postIdMap, res.idMap);
          return res;
        },
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "postTaxonomies",
        items: transformed.postTaxonomies,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => `${r.wpPostId}:${r.wpTermTaxonomyId}`,
        executeBatch: (batch) =>
          destination.upsertPostTaxonomiesBatch(batch, postIdMap, termTaxonomyIdMap),
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "postMeta",
        items: transformed.postMeta,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpMetaId,
        executeBatch: (batch) => destination.upsertPostMetaBatch(batch, postIdMap),
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "revisions",
        items: transformed.revisions,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpRevisionId,
        executeBatch: (batch) =>
          destination.upsertRevisionsBatch(batch, postIdMap, authorIdMap),
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "comments",
        items: transformed.comments,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpCommentId,
        executeBatch: async (batch) => {
          const res = await destination.upsertCommentsBatch(batch, postIdMap);
          mergeIntoMap(commentIdMap, res.idMap);
          return res;
        },
      })
    );

    const parentCommentsToLink = transformed.comments
      .filter((r) => r.wpParentCommentId !== null)
      .sort((a, b) => a.wpCommentId - b.wpCommentId);

    trackPhase(
      await runBatchedPhase({
        phase: "commentParents",
        items: parentCommentsToLink,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpCommentId,
        executeBatch: (batch) => destination.linkCommentParents(batch, commentIdMap),
      })
    );

    trackPhase(
      await runBatchedPhase({
        phase: "commentMeta",
        items: transformed.commentMeta,
        batchSize: cliOptions.batchSize,
        checkpoint,
        counts,
        errors,
        destination,
        runId,
        getWpId: (r) => r.wpMetaId,
        executeBatch: (batch) => destination.upsertCommentMetaBatch(batch, commentIdMap),
      })
    );

    if (!checkpoint.completedPhases.includes("settings")) {
      const sRes = await destination.upsertSettings(transformed.settings);
      counts.recordsImported += sRes.created;
      counts.recordsUpdated += sRes.updated;
      checkpoint.completedPhases.push("settings");
    }

    if (
      sessionErrorsCount > 0 ||
      anyPhaseIncomplete ||
      (mediaCopy && mediaCopy.failedFiles > 0)
    ) {
      finalStatus = "PARTIAL";
    }
  } catch (err) {
    finalStatus = "FAILED";
    errors.push({
      phase: "orchestrator",
      wpId: "run",
      message: redactSensitiveText(err instanceof Error ? err.message : String(err)),
    });
    counts.recordsFailed += 1;
  } finally {
    const finalReport = buildBlogImportReport({
      cliOptions,
      sourceTablePrefix: dataset.tablePrefix,
      detectedTablesCount: dataset.detectedTables.length,
      preflight,
      mediaSummary,
      transformed,
      applyResult: {
        runId,
        status: finalStatus,
        counts,
        mediaCopy,
        errors,
      },
    });

    await destination.finalizeRun({
      runId,
      status: finalStatus,
      counts,
      checkpoint,
      summary: finalReport.expectedCounts as unknown as Record<string, unknown>,
      warnings: finalReport.warnings,
      errors,
    });
    await destination.close();
  }

  const finalReport = buildBlogImportReport({
    cliOptions,
    sourceTablePrefix: dataset.tablePrefix,
    detectedTablesCount: dataset.detectedTables.length,
    preflight,
    mediaSummary,
    transformed,
    applyResult: {
      runId,
      status: finalStatus,
      counts,
      mediaCopy,
      errors,
    },
  });

  const reportFilePath =
    deps.writeReportFile === false
      ? null
      : writeBlogImportReport(cliOptions.reportPath, finalReport);

  return {
    report: finalReport,
    reportFilePath,
    transformed,
    mediaSummary,
  };
}
