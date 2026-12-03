import fs from "node:fs/promises";
import path from "node:path";
import { redactSensitiveText, resolveWordPressUploadsDir } from "./config";
import type { WordPressSourceInventoryReport } from "./inventory-core";
import {
  renderMediaInventoryCsv,
  renderMediaInventoryMarkdown,
  scanWordPressUploadsDirectory,
} from "./media-inventory-core";

function parseCliArgs(argv: string[]) {
  let uploadsDirArg: string | undefined;
  let dbInventoryPath: string | undefined;
  let jsonOut = path.resolve(process.cwd(), "reports", "wordpress-media-inventory.json");
  let csvOut = path.resolve(process.cwd(), "reports", "wordpress-media-inventory.csv");
  let mdOut = path.resolve(process.cwd(), "docs", "wordpress-media-inventory.md");

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--uploads-dir" && argv[i + 1]) {
      uploadsDirArg = argv[++i];
    } else if (argv[i] === "--db-inventory" && argv[i + 1]) {
      dbInventoryPath = path.resolve(argv[++i]);
    } else if (argv[i] === "--json-out" && argv[i + 1]) {
      jsonOut = path.resolve(argv[++i]);
    } else if (argv[i] === "--csv-out" && argv[i + 1]) {
      csvOut = path.resolve(argv[++i]);
    } else if (argv[i] === "--md-out" && argv[i + 1]) {
      mdOut = path.resolve(argv[++i]);
    }
  }

  return { uploadsDirArg, dbInventoryPath, jsonOut, csvOut, mdOut };
}

async function main() {
  const { uploadsDirArg, dbInventoryPath, jsonOut, csvOut, mdOut } = parseCliArgs(
    process.argv.slice(2)
  );

  try {
    const uploadsDir = resolveWordPressUploadsDir(uploadsDirArg);
    let dbInventory: WordPressSourceInventoryReport | null = null;

    if (dbInventoryPath) {
      const rawDbJson = await fs.readFile(dbInventoryPath, "utf8");
      dbInventory = JSON.parse(rawDbJson) as WordPressSourceInventoryReport;
    } else {
      const defaultDbInventory = path.resolve(process.cwd(), "reports", "wordpress-source-inventory.json");
      try {
        const rawDbJson = await fs.readFile(defaultDbInventory, "utf8");
        dbInventory = JSON.parse(rawDbJson) as WordPressSourceInventoryReport;
      } catch {
        // Optional cross-reference if DB inventory has not been generated yet
      }
    }

    const report = await scanWordPressUploadsDirectory({ uploadsDir, dbInventory });
    const csv = renderMediaInventoryCsv(report);
    const md = renderMediaInventoryMarkdown(report);

    await fs.mkdir(path.dirname(jsonOut), { recursive: true });
    await fs.mkdir(path.dirname(csvOut), { recursive: true });
    await fs.mkdir(path.dirname(mdOut), { recursive: true });

    await fs.writeFile(jsonOut, JSON.stringify(report, null, 2) + "\n", "utf8");
    await fs.writeFile(csvOut, csv, "utf8");
    await fs.writeFile(mdOut, md, "utf8");

    console.log(`[+] WordPress read-only media inventory completed successfully.`);
    console.log(`    Uploads root: ${report.uploadsRoot}`);
    console.log(`    Directories: ${report.summary.totalDirectories}, Files: ${report.summary.totalFiles}`);
    console.log(`    Total bytes: ${report.summary.totalBytes}`);
    console.log(`    Duplicate hash groups: ${report.summary.duplicateHashGroupsCount}`);
    console.log(`    Unexpected file types: ${report.summary.unexpectedFileTypesCount} (high-risk: ${report.summary.highRiskExtensionFilesCount})`);
    console.log(`    JSON manifest: ${jsonOut}`);
    console.log(`    CSV manifest: ${csvOut}`);
    console.log(`    Markdown summary: ${mdOut}`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[-] WordPress media inventory failed: ${redactSensitiveText(msg)}`);
    process.exitCode = 1;
  }
}

main();
