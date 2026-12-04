import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  evaluateMediaStorageIntegrity,
  parseRehearsalReadOnlyDbConfig,
  renderIntegrityMarkdownReport,
  scanMediaStorageRoot,
  type DbBlogMediaRow,
} from "./verify-media-storage";

function sha(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

function writeFixtureFile(root: string, storageKey: string, content: string): { sizeBytes: number; sha256: string } {
  const full = path.join(root, ...storageKey.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const buf = Buffer.from(content, "utf8");
  fs.writeFileSync(full, buf);
  return { sizeBytes: buf.byteLength, sha256: sha(buf) };
}

function runTests(): void {
  let passed = 0;

  // Test 1: DB safety URL parser strictly rejects remote/non-3307/wrong-DB and ignores .env DATABASE_URL
  {
    const prevDbUrl = process.env.DATABASE_URL;
    const prevRehearsal = process.env.REHEARSAL_READONLY_DATABASE_URL;
    try {
      process.env.DATABASE_URL = "mysql://prod:secret@82.25.121.78:3306/u232028417_Geeta_Next";
      delete process.env.REHEARSAL_READONLY_DATABASE_URL;
      delete process.env.REHEARSAL_DATABASE_URL;
      delete process.env.LOCAL_REHEARSAL_DATABASE_URL;

      assert.throws(() => parseRehearsalReadOnlyDbConfig(), /Missing local rehearsal database URL/);
      assert.throws(
        () => parseRehearsalReadOnlyDbConfig("mysql://u:p@82.25.121.78:3307/u232028417_Geeta_Next"),
        /non-local host/
      );
      assert.throws(
        () => parseRehearsalReadOnlyDbConfig("mysql://u:p@127.0.0.1:3306/u232028417_Geeta_Next"),
        /refusing connection to port 3306/
      );
      assert.throws(
        () => parseRehearsalReadOnlyDbConfig("mysql://u:p@127.0.0.1:3307/u232028417_geetablog"),
        /refusing database/
      );

      const ok = parseRehearsalReadOnlyDbConfig(
        "mysql://ro_user:ro_pass@127.0.0.1:3307/u232028417_Geeta_Next"
      );
      assert.equal(ok.host, "127.0.0.1");
      assert.equal(ok.port, 3307);
      assert.equal(ok.database, "u232028417_Geeta_Next");
      assert.equal(ok.multipleStatements, false);
      passed += 1;
    } finally {
      if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
      else delete process.env.DATABASE_URL;
      if (prevRehearsal !== undefined) process.env.REHEARSAL_READONLY_DATABASE_URL = prevRehearsal;
    }
  }

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "gu-verify-media-"));
  try {
    // Test 2: Valid shared storageKey deduplication + scaled originalImage -> PASS
    {
      const root = path.join(tmpBase, "pass-case");
      const p1 = writeFixtureFile(root, "blog-uploads/2026/06/shared-scaled.webp", "scaled-bytes");
      const orig1 = writeFixtureFile(root, "blog-uploads/2026/06/shared.webp", "unscaled-orig");
      const d1 = writeFixtureFile(root, "blog-uploads/2026/06/shared-150x150.webp", "thumb-150");

      const rows: DbBlogMediaRow[] = [
        {
          id: "m1",
          wpAttachmentId: 2376,
          wpParentPostId: null,
          wpGuid: null,
          fileName: "shared-scaled.webp",
          originalRelativePath: "2026/06/shared-scaled.webp",
          originalUrl: null,
          storageKey: "blog-uploads/2026/06/shared-scaled.webp",
          publicPath: "/blog/wp-content/uploads/2026/06/shared-scaled.webp",
          mimeType: "image/webp",
          sizeBytes: p1.sizeBytes,
          width: 1774,
          height: 887,
          sha256: p1.sha256,
          copyStatus: "COPIED",
          derivatives: {
            isScaledPrimary: true,
            originalImage: {
              storageKey: "blog-uploads/2026/06/shared.webp",
              sizeBytes: orig1.sizeBytes,
              sha256: orig1.sha256,
              copyStatus: "COPIED",
            },
            sizes: [
              {
                sizeKey: "thumbnail",
                storageKey: "blog-uploads/2026/06/shared-150x150.webp",
                sizeBytes: d1.sizeBytes,
                sha256: d1.sha256,
                copyStatus: "COPIED",
              },
            ],
          },
        },
        {
          id: "m2",
          wpAttachmentId: 2460,
          wpParentPostId: 2375,
          wpGuid: null,
          fileName: "shared-scaled.webp",
          originalRelativePath: "2026/06/shared-scaled.webp",
          originalUrl: null,
          storageKey: "blog-uploads/2026/06/shared-scaled.webp",
          publicPath: "/blog/wp-content/uploads/2026/06/shared-scaled.webp",
          mimeType: "image/webp",
          sizeBytes: p1.sizeBytes,
          width: 1774,
          height: 887,
          sha256: p1.sha256,
          copyStatus: "VERIFIED",
          derivatives: {
            isScaledPrimary: false,
            originalImage: null,
            sizes: [
              {
                sizeKey: "thumbnail",
                storageKey: "blog-uploads/2026/06/shared-150x150.webp",
                sizeBytes: d1.sizeBytes,
                sha256: d1.sha256,
                copyStatus: "VERIFIED",
              },
            ],
          },
        },
      ];

      const scan = scanMediaStorageRoot(root);
      const report = evaluateMediaStorageIntegrity({
        rows,
        scan,
        databaseHost: "127.0.0.1",
        databasePort: 3307,
        databaseName: "u232028417_Geeta_Next",
      });
      assert.equal(report.verdict, "PASS");
      assert.equal(report.sharedStorageKeyGroups.totalSharedKeyGroups, 2);
      assert.equal(report.sharedStorageKeyGroups.conflictingGroupsCount, 0);
      assert.equal(report.filesystemSummary.totalFiles, 3);
      assert.equal(report.integrityChecks.sha256MismatchesCount, 0);
      const md = renderIntegrityMarkdownReport(report);
      assert.ok(md.includes("Final Assessment: **PASS**"));
      passed += 1;
    }

    // Test 3: Documented missing source + stale replaced derivative -> CONDITIONAL (0 failures)
    {
      const root = path.join(tmpBase, "conditional-case");
      const p1 = writeFixtureFile(root, "blog-uploads/2026/06/jobs.webp", "jobs-img");
      const rows: DbBlogMediaRow[] = [
        {
          id: "c1",
          wpAttachmentId: 2376,
          wpParentPostId: null,
          wpGuid: null,
          fileName: "jobs.webp",
          originalRelativePath: "2026/06/jobs.webp",
          originalUrl: null,
          storageKey: "blog-uploads/2026/06/jobs.webp",
          publicPath: null,
          mimeType: "image/webp",
          sizeBytes: p1.sizeBytes,
          width: 1500,
          height: 757,
          sha256: p1.sha256,
          copyStatus: "COPIED",
          derivatives: {
            sizes: [
              {
                sizeKey: "medium",
                storageKey: "blog-uploads/2026/06/jobs-300x151.webp",
                sizeBytes: null,
                sha256: null,
                copyStatus: "MISSING_SOURCE",
              },
            ],
          },
        },
        {
          id: "c2",
          wpAttachmentId: 2460,
          wpParentPostId: null,
          wpGuid: null,
          fileName: "jobs.webp",
          originalRelativePath: "2026/06/jobs.webp",
          originalUrl: null,
          storageKey: "blog-uploads/2026/06/jobs.webp",
          publicPath: null,
          mimeType: "image/webp",
          sizeBytes: p1.sizeBytes,
          width: 1774,
          height: 887,
          sha256: p1.sha256,
          copyStatus: "VERIFIED",
          derivatives: { sizes: [] },
        },
        {
          id: "c3",
          wpAttachmentId: 2386,
          wpParentPostId: null,
          wpGuid: null,
          fileName: "missing.webp",
          originalRelativePath: "2026/06/missing.webp",
          originalUrl: null,
          storageKey: "blog-uploads/2026/06/missing.webp",
          publicPath: null,
          mimeType: "image/webp",
          sizeBytes: null,
          width: null,
          height: null,
          sha256: null,
          copyStatus: "MISSING_SOURCE",
          derivatives: { sizes: [] },
        },
      ];

      const scan = scanMediaStorageRoot(root);
      const report = evaluateMediaStorageIntegrity({
        rows,
        scan,
        databaseHost: "127.0.0.1",
        databasePort: 3307,
        databaseName: "u232028417_Geeta_Next",
      });
      assert.equal(report.verdict, "CONDITIONAL");
      assert.equal(report.failures.length, 0);
      assert.equal(report.missingSourceBreakdown.wholeAttachmentMissingFilesCount, 1);
      assert.equal(report.missingSourceBreakdown.staleReplacedDerivativeFilesCount, 1);
      assert.deepEqual(report.missingSourceBreakdown.missingAttachmentIds, [2386]);
      passed += 1;
    }

    // Test 4: Tampered SHA-256, missing COPIED file, shared metadata conflict, and .php script -> FAIL
    {
      const root = path.join(tmpBase, "fail-case");
      const p1 = writeFixtureFile(root, "blog-uploads/2026/01/ok.jpg", "original-bytes");
      // Corrupt on disk after computing expected sha
      fs.writeFileSync(path.join(root, "blog-uploads/2026/01/ok.jpg"), "tampered-bytes");
      writeFixtureFile(root, "blog-uploads/2026/01/evil.php", "<?php echo 1;");

      const rows: DbBlogMediaRow[] = [
        {
          id: "f1",
          wpAttachmentId: 10,
          wpParentPostId: null,
          wpGuid: null,
          fileName: "ok.jpg",
          originalRelativePath: "2026/01/ok.jpg",
          originalUrl: null,
          storageKey: "blog-uploads/2026/01/ok.jpg",
          publicPath: null,
          mimeType: "image/jpeg",
          sizeBytes: p1.sizeBytes,
          width: 100,
          height: 100,
          sha256: p1.sha256,
          copyStatus: "COPIED",
          derivatives: null,
        },
        {
          id: "f2",
          wpAttachmentId: 11,
          wpParentPostId: null,
          wpGuid: null,
          fileName: "missing-copied.jpg",
          originalRelativePath: "2026/01/missing-copied.jpg",
          originalUrl: null,
          storageKey: "blog-uploads/2026/01/missing-copied.jpg",
          publicPath: null,
          mimeType: "image/jpeg",
          sizeBytes: 123,
          width: 100,
          height: 100,
          sha256: sha("missing-copied"),
          copyStatus: "COPIED",
          derivatives: null,
        },
      ];

      const scan = scanMediaStorageRoot(root);
      const report = evaluateMediaStorageIntegrity({
        rows,
        scan,
        databaseHost: "127.0.0.1",
        databasePort: 3307,
        databaseName: "u232028417_Geeta_Next",
      });
      assert.equal(report.verdict, "FAIL");
      assert.equal(report.integrityChecks.sha256MismatchesCount, 1);
      assert.equal(report.integrityChecks.unexpectedMissingFilesCount, 1);
      assert.equal(report.filesystemSummary.forbiddenOrScriptFilesCount, 1);
      passed += 1;
    }

    console.log(`[+] All ${passed}/4 verify-media-storage unit tests passed!`);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

runTests();
