import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { redactSensitiveText } from "./config";
import { parseImporterCliArgs } from "./importer-config";
import { runBlogImport } from "./importer-core";

function printHelp(): void {
  console.log(`WordPress-to-Next.js Blog Importer (Phase 5B)

Usage:
  npx tsx scripts/wordpress-migration/importer.ts [options]

Default mode is read-only --dry-run.

Options:
  --dry-run                     Run in read-only mode and generate JSON dry-run report (default)
  --apply                       Execute database import (requires double gate + deployed Blog tables)
  --source <label>              Expected WordPress source label (default: wordpress-blog-a)
  --confirm-source <label>      Explicit source confirmation required for --apply (must match --source)
  --confirm-target <h:p/db>     Explicit <host>:<port>/<database> confirmation required for non-loopback --apply
  --uploads-a <dir>             Installation A uploads directory (default: D:\\Geeta Edu\\staging\\wp-a-uploads\\uploads)
  --uploads-b <dir>             Installation B uploads directory for 8 allowlisted files only
  --report <path>               Output JSON report path (default: reports/blog-import-dry-run.json)
  --posts-per-page <n>          Next.js BlogSettings.postsPerPage override (default: 12)
  --batch-size <n>              Transaction batch size for --apply (default: 20; remote max: 20, recommended: 15)
  --copy-media                  Copy resolved media into active StorageProvider during --apply
  --resume-run <runId>          Resume an interrupted BlogMigrationRun by ID during --apply
  -h, --help                  Show this help message
`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    return;
  }

  try {
    const cliOptions = parseImporterCliArgs(argv);
    const result = await runBlogImport(cliOptions);
    const { report, reportFilePath } = result;

    console.log(`[+] WordPress-to-Next.js blog importer (${report.mode}) finished.`);
    console.log(
      `    Source: ${report.source.label} (prefix: ${report.source.tablePrefix}, tables: ${report.source.detectedTablesCount})`
    );
    console.log(
      `    Destination Blog tables deployed: ${report.destinationSchema.destinationBlogTablesDeployed} (${report.destinationSchema.existingBlogTables.length}/${report.destinationSchema.requiredBlogTableCount} present)`
    );
    if (!report.destinationSchema.destinationBlogTablesDeployed) {
      console.log(
        `    Missing Blog tables: ${report.destinationSchema.missingBlogTables.join(", ")}`
      );
    }
    console.log(
      `    Planned records -> Posts: ${report.expectedCounts.blogPosts} (${report.expectedCounts.blogPostsPublished} published, ${report.expectedCounts.blogPostsDraft} draft), Media: ${report.expectedCounts.blogMedia}, Revisions: ${report.expectedCounts.blogPostRevisions}, Comments: ${report.expectedCounts.blogComments} (${report.expectedCounts.blogCommentsApproved} approved, ${report.expectedCounts.blogCommentsPending} pending)`
    );
    console.log(
      `    Media resolution -> Disk A: ${report.mediaResolution.resolvedInstallationA}, Allowlisted Disk B: ${report.mediaResolution.recoveredInstallationB}, Missing: ${report.mediaResolution.missingAttachments}, Security blocked: ${report.mediaResolution.securityBlocked}`
    );
    console.log(
      `    FAQs decoded: ${report.dataQualityAndFallbacks.faqPostsCount} posts / ${report.dataQualityAndFallbacks.faqItemsCount} items (rejected PHP objects: ${report.dataQualityAndFallbacks.rejectedPhpObjectCount})`
    );
    console.log(`    Warnings: ${report.warnings.length}`);
    if (reportFilePath) {
      console.log(`    Report JSON: ${reportFilePath}`);
    }
    if (report.applyResult) {
      console.log(
        `    Apply status: ${report.applyResult.status} (runId: ${report.applyResult.runId}, imported: ${report.applyResult.counts.recordsImported}, updated: ${report.applyResult.counts.recordsUpdated}, skipped: ${report.applyResult.counts.recordsSkipped}, failed: ${report.applyResult.counts.recordsFailed})`
      );
    }
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    console.error(`[-] Blog importer failed: ${redactSensitiveText(raw)}`);
    process.exitCode = 1;
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main();
}
