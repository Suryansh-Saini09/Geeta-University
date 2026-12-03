import fs from "node:fs";
import path from "node:path";
import { redactSensitiveText } from "./config";
import type { ImporterCliOptions } from "./importer-config";
import type {
  DestinationPreflightResult,
  MigrationRecordError,
  MigrationWriteCounts,
} from "./importer-destination";
import type { MediaCopyBatchResult, MediaResolutionSummary } from "./importer-media";
import type { TransformedBlogDataset } from "./importer-transform";

export interface BlogImportReport {
  generatedAt: string;
  mode: "dry-run" | "apply";
  source: {
    label: string;
    tablePrefix: string;
    detectedTablesCount: number;
  };
  destinationSchema: DestinationPreflightResult;
  expectedCounts: {
    blogAuthors: number;
    blogMedia: number;
    blogPosts: number;
    blogPostsPublished: number;
    blogPostsDraft: number;
    blogTaxonomies: number;
    blogTerms: number;
    blogTermMeta: number;
    blogTermTaxonomies: number;
    blogPostTaxonomies: number;
    blogPostTaxonomiesPrimary: number;
    blogPostMeta: number;
    blogPostRevisions: number;
    blogComments: number;
    blogCommentsApproved: number;
    blogCommentsPending: number;
    blogCommentMeta: number;
    blogSettings: number;
    blogMigrationRun: number;
  };
  exclusions: TransformedBlogDataset["exclusions"];
  mediaResolution: Omit<MediaResolutionSummary, "plans">;
  dataQualityAndFallbacks: {
    fallbackPostsGenerated: TransformedBlogDataset["diagnostics"]["fallbackPostsGenerated"];
    zeroDatePostIds: number[];
    stalePrimaryCategoryWarningsCount: number;
    stalePrimaryCategoryWarnings: TransformedBlogDataset["diagnostics"]["stalePrimaryCategoryWarnings"];
    missingThumbnailTargets: TransformedBlogDataset["diagnostics"]["missingThumbnailTargets"];
    faqPostsCount: number;
    faqItemsCount: number;
    rejectedPhpObjectCount: number;
    htmlSecurityFindingsCount: number;
    htmlSecurityFindings: TransformedBlogDataset["diagnostics"]["htmlSecurityFindings"];
    postsPerPageSetting: number;
    wpPostsPerPage: number | null;
  };
  applyResult?: {
    runId: string;
    status: string;
    counts: MigrationWriteCounts;
    mediaCopy?: Omit<MediaCopyBatchResult, "items"> & { failedOrMissingItems: MediaCopyBatchResult["items"] };
    errors: MigrationRecordError[];
  };
  warnings: Array<{ code: string; wpId?: number; message: string }>;
}

export function buildBlogImportReport(params: {
  cliOptions: ImporterCliOptions;
  sourceTablePrefix: string;
  detectedTablesCount: number;
  preflight: DestinationPreflightResult;
  mediaSummary: MediaResolutionSummary;
  transformed: TransformedBlogDataset;
  applyResult?: {
    runId: string;
    status: string;
    counts: MigrationWriteCounts;
    mediaCopy?: MediaCopyBatchResult;
    errors: MigrationRecordError[];
  };
}): BlogImportReport {
  const { mediaSummary, transformed, preflight } = params;
  const approvedCount = transformed.comments.filter((c) => c.status === "APPROVED").length;
  const pendingCount = transformed.comments.filter((c) => c.status === "PENDING").length;

  const { plans: _plans, ...mediaWithoutPlans } = mediaSummary;

  const report: BlogImportReport = {
    generatedAt: new Date().toISOString(),
    mode: params.cliOptions.mode,
    source: {
      label: params.cliOptions.source,
      tablePrefix: params.sourceTablePrefix,
      detectedTablesCount: params.detectedTablesCount,
    },
    destinationSchema: {
      ...preflight,
      checkError: preflight.checkError ? redactSensitiveText(preflight.checkError) : undefined,
    },
    expectedCounts: {
      blogAuthors: transformed.authors.length,
      blogMedia: transformed.media.length,
      blogPosts: transformed.posts.length,
      blogPostsPublished: transformed.diagnostics.publishedCount,
      blogPostsDraft: transformed.diagnostics.draftCount,
      blogTaxonomies: transformed.taxonomies.length,
      blogTerms: transformed.terms.length,
      blogTermMeta: transformed.termMeta.length,
      blogTermTaxonomies: transformed.termTaxonomies.length,
      blogPostTaxonomies: transformed.postTaxonomies.length,
      blogPostTaxonomiesPrimary: transformed.diagnostics.primaryCategoryAssignedCount,
      blogPostMeta: transformed.postMeta.length,
      blogPostRevisions: transformed.revisions.length,
      blogComments: transformed.comments.length,
      blogCommentsApproved: approvedCount,
      blogCommentsPending: pendingCount,
      blogCommentMeta: transformed.commentMeta.length,
      blogSettings: 1,
      blogMigrationRun: params.cliOptions.mode === "apply" ? 1 : 0,
    },
    exclusions: transformed.exclusions,
    mediaResolution: mediaWithoutPlans,
    dataQualityAndFallbacks: {
      fallbackPostsGenerated: transformed.diagnostics.fallbackPostsGenerated,
      zeroDatePostIds: transformed.diagnostics.zeroDatePostIds,
      stalePrimaryCategoryWarningsCount: transformed.diagnostics.stalePrimaryCategoryWarnings.length,
      stalePrimaryCategoryWarnings: transformed.diagnostics.stalePrimaryCategoryWarnings,
      missingThumbnailTargets: transformed.diagnostics.missingThumbnailTargets,
      faqPostsCount: transformed.diagnostics.faqPostsCount,
      faqItemsCount: transformed.diagnostics.faqItemsCount,
      rejectedPhpObjectCount: transformed.diagnostics.rejectedPhpObjectCount,
      htmlSecurityFindingsCount: transformed.diagnostics.htmlSecurityFindings.length,
      htmlSecurityFindings: transformed.diagnostics.htmlSecurityFindings,
      postsPerPageSetting: transformed.settings.postsPerPage,
      wpPostsPerPage: transformed.settings.wpPostsPerPage,
    },
    warnings: transformed.diagnostics.warnings.map((w) => ({
      code: w.code,
      ...(w.wpId !== undefined ? { wpId: w.wpId } : {}),
      message: redactSensitiveText(w.message),
    })),
  };

  if (params.applyResult) {
    report.applyResult = {
      runId: params.applyResult.runId,
      status: params.applyResult.status,
      counts: params.applyResult.counts,
      errors: params.applyResult.errors.map((e) => ({
        ...e,
        message: redactSensitiveText(e.message),
      })),
      ...(params.applyResult.mediaCopy
        ? {
            mediaCopy: {
              attemptedFiles: params.applyResult.mediaCopy.attemptedFiles,
              copiedFiles: params.applyResult.mediaCopy.copiedFiles,
              verifiedExistingFiles: params.applyResult.mediaCopy.verifiedExistingFiles,
              missingSourceFiles: params.applyResult.mediaCopy.missingSourceFiles,
              failedFiles: params.applyResult.mediaCopy.failedFiles,
              failedOrMissingItems: params.applyResult.mediaCopy.items.filter(
                (i) => i.status === "FAILED" || i.status === "MISSING_SOURCE"
              ),
            },
          }
        : {}),
    };
  }

  return report;
}

export function writeBlogImportReport(reportPath: string, report: BlogImportReport): string {
  const abs = path.resolve(process.cwd(), reportPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(report, null, 2) + "\n", "utf8");
  return abs;
}
