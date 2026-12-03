import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ConnectionConfig } from "mariadb";
import {
  assertReadOnlySql,
  loadWordPressDbConfigFromEnv,
  redactSensitiveText,
  validateTablePrefix,
} from "./config";
import {
  analyzeWordPressInventory,
  isSerializedPhp,
  renderSourceInventoryMarkdown,
  safeParsePhpSerialized,
} from "./inventory-core";
import { runWordPressInventory } from "./inventory";
import {
  renderMediaInventoryCsv,
  renderMediaInventoryMarkdown,
  scanWordPressUploadsDirectory,
} from "./media-inventory-core";
import { createSampleWordPressFixture } from "./fixtures/sampleWordPressSource";

async function runTests() {
  console.log("Running WordPress migration Phase 4 offline test suite...");

  // 1. Read-only SQL guard tests
  assert.doesNotThrow(() => assertReadOnlySql("SELECT ID, post_title FROM guwp_posts"));
  assert.doesNotThrow(() => assertReadOnlySql("SHOW TABLES LIKE '%options'"));
  assert.doesNotThrow(() => assertReadOnlySql("SET SESSION TRANSACTION READ ONLY"));
  assert.throws(() => assertReadOnlySql("INSERT INTO guwp_posts VALUES (1)"));
  assert.throws(() => assertReadOnlySql("UPDATE guwp_options SET option_value = 'x'"));
  assert.throws(() => assertReadOnlySql("DELETE FROM guwp_posts"));
  assert.throws(() => assertReadOnlySql("DROP TABLE wp_posts"));
  assert.throws(() => assertReadOnlySql("ALTER TABLE wp_posts ADD COLUMN x INT"));
  assert.throws(() => assertReadOnlySql("TRUNCATE TABLE wp_postmeta"));
  assert.throws(() => assertReadOnlySql("SELECT * FROM wp_posts; DROP TABLE wp_posts"));
  assert.throws(() => assertReadOnlySql("SELECT 1; SELECT 2"));

  // 2. Prefix validation & redaction tests
  assert.equal(validateTablePrefix("guwp_"), "guwp_");
  assert.throws(() => validateTablePrefix("wp_; DROP TABLE users--"));
  assert.throws(() => validateTablePrefix(""));
  assert.equal(
    redactSensitiveText("mysql://wpuser:SuperSecret123@db.host.com:3306/wpdb"),
    "mysql://[REDACTED]@[REDACTED]/wpdb"
  );

  // 2b. Remote Hostinger WP_DATABASE_URL, SSL/TLS, DATABASE_URL isolation, and mocked connection tests
  const prevWpUrl = process.env.WP_DATABASE_URL;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevPrefix = process.env.WP_TABLE_PREFIX;
  try {
    delete process.env.WP_TABLE_PREFIX;
    process.env.DATABASE_URL = "mysql://nextuser:NextSecret@srv1234.hstgr.io:3306/u232028417_next";

    // Remote Hostinger hostname without explicit ssl param -> TLS enabled with strict cert verification
    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:P%40ss%23123@srv1234.hstgr.io:3306/u232028417_wp";
    const remoteDefaultCfg = loadWordPressDbConfigFromEnv();
    assert.equal(remoteDefaultCfg.dbConfig.host, "srv1234.hstgr.io");
    assert.equal(remoteDefaultCfg.dbConfig.port, 3306);
    assert.equal(remoteDefaultCfg.dbConfig.user, "u232028417_wpro");
    assert.equal(remoteDefaultCfg.dbConfig.password, "P@ss#123");
    assert.equal(remoteDefaultCfg.dbConfig.database, "u232028417_wp");
    assert.equal(remoteDefaultCfg.dbConfig.multipleStatements, false);
    assert.equal(remoteDefaultCfg.dbConfig.ssl?.rejectUnauthorized, true);
    assert.equal(remoteDefaultCfg.dbConfig.ssl?.servername, "srv1234.hstgr.io");

    // ?ssl=true and ?ssl-mode=required must NEVER disable certificate validation
    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:Pass123@srv1234.hstgr.io:3306/u232028417_wp?ssl=true";
    assert.equal(loadWordPressDbConfigFromEnv().dbConfig.ssl?.rejectUnauthorized, true);

    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:Pass123@srv1234.hstgr.io:3306/u232028417_wp?ssl-mode=required";
    assert.equal(loadWordPressDbConfigFromEnv().dbConfig.ssl?.rejectUnauthorized, true);

    // ?sslcert=... loads CA file and enforces rejectUnauthorized: true
    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:Pass123@srv1234.hstgr.io:3306/u232028417_wp?sslcert=ca.pem";
    const certCfg = loadWordPressDbConfigFromEnv();
    assert.equal(certCfg.dbConfig.ssl?.rejectUnauthorized, true);
    assert.ok(Buffer.isBuffer(certCfg.dbConfig.ssl?.ca));

    // Reject insecure ssl=false / ssl-mode=disabled
    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:Pass123@srv1234.hstgr.io:3306/u232028417_wp?ssl=false";
    assert.throws(() => loadWordPressDbConfigFromEnv(), /prohibited/i);

    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:Pass123@srv1234.hstgr.io:3306/u232028417_wp?ssl-mode=disabled";
    assert.throws(() => loadWordPressDbConfigFromEnv(), /prohibited/i);

    // Reject confusing WP_DATABASE_URL with Next.js DATABASE_URL (exact or same host+port+db)
    process.env.WP_DATABASE_URL = process.env.DATABASE_URL;
    assert.throws(() => loadWordPressDbConfigFromEnv(), /must remain strictly separate/i);

    process.env.WP_DATABASE_URL =
      "mysql://otheruser:OtherPass@srv1234.hstgr.io:3306/u232028417_next?ssl=true";
    assert.throws(() => loadWordPressDbConfigFromEnv(), /must remain separate/i);

    // Mocked remote MariaDB connection execution test
    const fixtureData = createSampleWordPressFixture();
    process.env.WP_DATABASE_URL =
      "mysql://u232028417_wpro:TopSecretPwd99@srv1234.hstgr.io:3306/u232028417_wp?ssl=true";

    let capturedConnConfig: ConnectionConfig | null = null;
    const executedSql: string[] = [];
    let ended = false;

    const mockedReport = await runWordPressInventory({
      writeFiles: false,
      createConnectionFn: async (cfg) => {
        capturedConnConfig = cfg;
        return {
          async query(sql: string) {
            assertReadOnlySql(sql);
            executedSql.push(sql.trim());
            if (sql.startsWith("SET SESSION TRANSACTION READ ONLY")) return [];
            if (sql.includes("INFORMATION_SCHEMA.TABLES")) {
              return fixtureData.detectedTables.map((TABLE_NAME) => ({ TABLE_NAME }));
            }
            if (sql.includes("FROM `guwp_posts`")) return fixtureData.posts;
            if (sql.includes("FROM `guwp_postmeta`")) return fixtureData.postmeta;
            if (sql.includes("FROM `guwp_terms`")) return fixtureData.terms;
            if (sql.includes("FROM `guwp_term_taxonomy`")) return fixtureData.termTaxonomy;
            if (sql.includes("FROM `guwp_term_relationships`")) return fixtureData.termRelationships;
            if (sql.includes("FROM `guwp_termmeta`")) return fixtureData.termmeta;
            if (sql.includes("FROM `guwp_users`")) return fixtureData.users;
            if (sql.includes("FROM `guwp_usermeta`")) return fixtureData.usermeta;
            if (sql.includes("FROM `guwp_comments`")) return fixtureData.comments;
            if (sql.includes("FROM `guwp_commentmeta`")) return fixtureData.commentmeta;
            if (sql.includes("FROM `guwp_options`")) return fixtureData.options;
            throw new Error(`Unexpected SQL in mock: ${sql}`);
          },
          async end() {
            ended = true;
          },
        };
      },
    });

    assert.ok(capturedConnConfig);
    assert.equal((capturedConnConfig as ConnectionConfig).host, "srv1234.hstgr.io");
    assert.equal((capturedConnConfig as ConnectionConfig).port, 3306);
    assert.equal((capturedConnConfig as ConnectionConfig).multipleStatements, false);
    assert.deepEqual((capturedConnConfig as ConnectionConfig).ssl, {
      servername: "srv1234.hstgr.io",
      rejectUnauthorized: true,
    });
    assert.equal(executedSql[0], "SET SESSION TRANSACTION READ ONLY");
    assert.ok(executedSql.length >= 12);
    assert.equal(ended, true);
    assert.equal(mockedReport.tablePrefix, "guwp_");
    assert.equal(mockedReport.summary.contentPostsCount, 5);

    // Verify error redaction when remote connection fails with password/URL in error message
    await assert.rejects(
      () =>
        runWordPressInventory({
          writeFiles: false,
          createConnectionFn: async () => {
            throw new Error(
              `Connection failed for mysql://u232028417_wpro:TopSecretPwd99@srv1234.hstgr.io:3306/u232028417_wp with TopSecretPwd99`
            );
          },
        }),
      (err: Error) => {
        assert.ok(!err.message.includes("TopSecretPwd99"));
        assert.ok(!err.message.includes("srv1234.hstgr.io"));
        return true;
      }
    );
  } finally {
    if (prevWpUrl === undefined) delete process.env.WP_DATABASE_URL;
    else process.env.WP_DATABASE_URL = prevWpUrl;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevPrefix === undefined) delete process.env.WP_TABLE_PREFIX;
    else process.env.WP_TABLE_PREFIX = prevPrefix;
  }

  // 3. PHP serialization detection & read-only parsing
  assert.equal(isSerializedPhp('a:2:{i:0;s:5:"index";i:1;s:6:"follow";}'), true);
  assert.equal(isSerializedPhp('O:8:"stdClass":1:{s:1:"a";i:1;}'), true);
  assert.equal(isSerializedPhp("plain text value"), false);
  const parsedPlugins = safeParsePhpSerialized(
    'a:2:{i:0;s:31:"seo-by-rank-math/rank-math.php";i:1;s:36:"contact-form-7/wp-contact-form-7.php";}'
  );
  assert.deepEqual(parsedPlugins, [
    "seo-by-rank-math/rank-math.php",
    "contact-form-7/wp-contact-form-7.php",
  ]);

  // 4. Full WordPress source inventory analysis on representative fixture
  const fixture = createSampleWordPressFixture();
  const report = analyzeWordPressInventory(fixture);

  assert.equal(report.tablePrefix, "guwp_");
  assert.equal(report.summary.totalWpPostsRows, 11);
  assert.equal(report.summary.contentPostsCount, 5); // publish, draft, future, private, trash
  assert.equal(report.summary.pagesCount, 1);
  assert.equal(report.summary.customPostTypesCount, 1);
  assert.equal(report.summary.attachmentsCount, 2);
  assert.equal(report.summary.revisionsCount, 2);
  assert.equal(report.summary.autosavesCount, 1);

  // Post types & statuses
  assert.equal(report.posts.byTypeAndStatus["post"]["publish"], 1);
  assert.equal(report.posts.byTypeAndStatus["post"]["draft"], 1);
  assert.equal(report.posts.byTypeAndStatus["post"]["future"], 1);
  assert.equal(report.posts.byTypeAndStatus["post"]["private"], 1);
  assert.equal(report.posts.byTypeAndStatus["post"]["trash"], 1);
  assert.equal(report.posts.scheduledPosts.length, 1);
  assert.equal(report.posts.privatePostsCount, 1);
  assert.equal(report.posts.trashedPostsCount, 1);
  assert.equal(report.posts.zeroDateAnomaliesCount, 1);

  // Gutenberg blocks & shortcodes
  assert.equal(report.posts.gutenbergPostsCount, 1);
  assert.ok(report.posts.detectedBlocks["core/heading"] || report.posts.detectedBlocks["heading"]);
  assert.equal(report.posts.shortcodePostsCount, 1);
  assert.ok(report.posts.detectedShortcodes["contact-form-7"] >= 1);
  assert.ok(report.posts.detectedShortcodes["gu_faq_accordion"] >= 1);

  // Duplicate slugs (within post_type AND across post_types)
  assert.equal(report.posts.duplicateSlugsWithinType.length, 1);
  assert.equal(report.posts.duplicateSlugsWithinType[0].slug, "ai-data-science-careers");
  assert.equal(report.posts.duplicateSlugsAcrossTypes.length, 1);

  // Metadata, duplicate keys, serialized PHP, SEO plugin detection, missing thumbnails
  assert.equal(report.metadata.duplicatePostMetaPairsCount, 1);
  assert.ok(report.metadata.serializedPhpRows >= 3);
  assert.ok(report.summary.detectedSeoPlugins.includes("Rank Math"));
  assert.equal(report.metadata.featuredImageChecks.missingThumbnailTargets.length, 1);
  assert.equal(report.metadata.featuredImageChecks.missingThumbnailTargets[0].referencedThumbnailId, "9999");

  // Taxonomies (categories with parent, tags, custom taxonomies, orphan relationships)
  assert.equal(report.taxonomies.byTaxonomy["category"], 2);
  assert.equal(report.taxonomies.byTaxonomy["post_tag"], 1);
  assert.equal(report.taxonomies.byTaxonomy["gu_topic"], 1);
  assert.equal(report.taxonomies.hierarchicalParentsCount, 1);
  assert.equal(report.taxonomies.orphanTermRelationshipsCount, 1);
  assert.equal(report.taxonomies.termMetaKeys.length, 1);

  // Authors & missing author reference
  assert.equal(report.authors.totalUsers, 2);
  assert.equal(report.authors.missingAuthorReferences.length, 1);
  assert.equal(report.authors.missingAuthorReferences[0].missingAuthorId, 999);

  // Comments
  assert.equal(report.comments.totalComments, 3);
  assert.equal(report.comments.byStatus["1"], 1);
  assert.equal(report.comments.byStatus["0"], 1);
  assert.equal(report.comments.byStatus["spam"], 1);
  assert.equal(report.comments.threadedRepliesCount, 1);
  assert.equal(report.comments.commentMetaRows, 1);

  // Missing in-content media references
  assert.equal(report.attachments.missingInContentMediaReferences.length, 1);
  assert.equal(
    report.attachments.missingInContentMediaReferences[0].referencedPath,
    "2026/09/missing-in-uploads.jpg"
  );

  // Secret redaction inside options
  const rankMathGeneral = report.options.safeOptions["rank-math-options-general"] as Record<string, unknown>;
  assert.equal(rankMathGeneral.api_secret, "[REDACTED]");
  assert.equal(rankMathGeneral.breadcrumbs_on, true);

  // Markdown rendering contains no sensitive tokens
  const md = renderSourceInventoryMarkdown(report);
  assert.ok(md.includes("Rank Math"));
  assert.ok(!md.includes("shouldhide"));

  // 5. Filesystem media inventory tests on temporary directory
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "gu-wp-media-test-"));
  try {
    await fs.mkdir(path.join(tmpRoot, "2026", "08"), { recursive: true });
    await fs.mkdir(path.join(tmpRoot, "2026", "09"), { recursive: true });

    const heroBytes = Buffer.from("RIFF1234WEBP-campus-hero");
    await fs.writeFile(path.join(tmpRoot, "2026", "08", "campus-hero.webp"), heroBytes);
    await fs.writeFile(path.join(tmpRoot, "2026", "08", "campus-hero-300x158.webp"), Buffer.from("thumb"));
    // Duplicate hash in another month folder (orphan on disk)
    await fs.writeFile(path.join(tmpRoot, "2026", "09", "campus-hero-copy.webp"), heroBytes);
    // Suspicious PHP file under uploads (must be flagged, NEVER executed)
    await fs.writeFile(path.join(tmpRoot, "2026", "09", "suspicious.php"), "<?php echo 'never-run';");

    const mediaReport = await scanWordPressUploadsDirectory({
      uploadsDir: tmpRoot,
      dbInventory: report,
    });

    assert.equal(mediaReport.summary.totalDirectories, 3); // 2026, 2026/08, 2026/09
    assert.equal(mediaReport.summary.totalFiles, 4);
    assert.equal(mediaReport.summary.duplicateHashGroupsCount, 1);
    assert.equal(mediaReport.summary.unexpectedFileTypesCount, 1);
    assert.equal(mediaReport.summary.highRiskExtensionFilesCount, 1);
    assert.equal(mediaReport.unexpectedFiles[0].relativePath, "2026/09/suspicious.php");
    assert.equal(mediaReport.summary.matchedDbAttachmentsCount, 1); // campus-hero.webp
    assert.equal(mediaReport.summary.missingDbAttachmentsOnDiskCount, 1); // missing-brochure.pdf
    assert.equal(mediaReport.summary.orphanedFilesCount, 2); // campus-hero-copy.webp + suspicious.php

    const csv = renderMediaInventoryCsv(mediaReport);
    assert.ok(csv.includes("2026/08/campus-hero.webp"));
    assert.ok(csv.includes("matched_derivative"));
    const mediaMd = renderMediaInventoryMarkdown(mediaReport);
    assert.ok(mediaMd.includes("2026/09/suspicious.php"));
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }

  // 6. Regression tests for `-scaled` attachments (65, 710, 2975) & strict anti-false-stem matching
  const scaledTmp = await fs.mkdtemp(path.join(os.tmpdir(), "gu-wp-scaled-test-"));
  try {
    await fs.mkdir(path.join(scaledTmp, "2025", "09"), { recursive: true });
    await fs.mkdir(path.join(scaledTmp, "2026", "01"), { recursive: true });
    await fs.mkdir(path.join(scaledTmp, "2026", "07"), { recursive: true });

    const scaledFixtures = [
      // Attachment #65 files (1 primary + 1 unscaled original + 7 derivatives = 9 files, 8 formerly orphaned)
      "2025/09/photo-1448932223592-d1fc686e76ea-scaled.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-300x200.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-768x513.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-1024x684.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-1536x1026.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-1568x1047.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-2048x1368.jpg",
      "2025/09/photo-1448932223592-d1fc686e76ea-150x150.jpg",
      // Attachment #710 files (1 primary + 1 unscaled original + 7 normal + 3 -scaled-WxH = 12 files, 11 formerly orphaned)
      "2026/01/medium-shot-colleagues-learning-together-scaled.jpg",
      "2026/01/medium-shot-colleagues-learning-together.jpg",
      "2026/01/medium-shot-colleagues-learning-together-300x200.jpg",
      "2026/01/medium-shot-colleagues-learning-together-768x512.jpg",
      "2026/01/medium-shot-colleagues-learning-together-1024x683.jpg",
      "2026/01/medium-shot-colleagues-learning-together-1536x1024.jpg",
      "2026/01/medium-shot-colleagues-learning-together-1568x1045.jpg",
      "2026/01/medium-shot-colleagues-learning-together-2048x1365.jpg",
      "2026/01/medium-shot-colleagues-learning-together-150x150.jpg",
      "2026/01/medium-shot-colleagues-learning-together-scaled-1200x675.jpg",
      "2026/01/medium-shot-colleagues-learning-together-scaled-1200x900.jpg",
      "2026/01/medium-shot-colleagues-learning-together-scaled-1707x1707.jpg",
      // Attachment #2975 files (1 primary + 1 unscaled original + 7 normal + 3 -scaled-WxH = 12 files, 11 formerly orphaned)
      "2026/07/working-hothouse-scaled.jpg",
      "2026/07/working-hothouse.jpg",
      "2026/07/working-hothouse-300x200.jpg",
      "2026/07/working-hothouse-768x512.jpg",
      "2026/07/working-hothouse-1024x683.jpg",
      "2026/07/working-hothouse-1536x1024.jpg",
      "2026/07/working-hothouse-1568x1045.jpg",
      "2026/07/working-hothouse-2048x1365.jpg",
      "2026/07/working-hothouse-150x150.jpg",
      "2026/07/working-hothouse-scaled-1200x675.jpg",
      "2026/07/working-hothouse-scaled-1200x900.jpg",
      "2026/07/working-hothouse-scaled-1707x1707.jpg",
      // Genuine unrelated/orphan control files that MUST NOT false-match similar stems:
      "2026/07/PhD-in-Management-1.webp",
      "2026/07/PhD-in-Management-3-1200x675.webp",
      "2026/07/PhD-in-Management-3-1200x900.webp",
      "2026/07/PhD-in-Management-3-844x844.webp",
      "2026/07/working-hothouse-extra.jpg",
    ];

    for (let i = 0; i < scaledFixtures.length; i++) {
      await fs.writeFile(path.join(scaledTmp, scaledFixtures[i]), `fixture-bytes-${i}`);
    }

    // 6a. Verify with full metadata-backed inventory (originalImageFileName + derivativeFiles populated)
    const dbInventoryWithMeta = structuredClone(report);
    dbInventoryWithMeta.attachments.items = [
      {
        wpAttachmentId: 65,
        wpParentPostId: 0,
        fileName: "photo-1448932223592-d1fc686e76ea-scaled.jpg",
        relativePath: "2025/09/photo-1448932223592-d1fc686e76ea-scaled.jpg",
        mimeType: "image/jpeg",
        originalUrl: "https://geetauniversity.edu.in/blog/wp-content/uploads/2025/09/photo-1448932223592-d1fc686e76ea.jpg",
        hasAltText: false,
        hasCaption: false,
        hasDescription: false,
        width: 2560,
        height: 1710,
        originalImageFileName: "photo-1448932223592-d1fc686e76ea.jpg",
        derivativeKeys: ["medium", "large", "thumbnail", "medium_large", "1536x1536", "2048x2048", "post-thumbnail"],
        derivativeFiles: [
          "photo-1448932223592-d1fc686e76ea-300x200.jpg",
          "photo-1448932223592-d1fc686e76ea-768x513.jpg",
          "photo-1448932223592-d1fc686e76ea-1024x684.jpg",
          "photo-1448932223592-d1fc686e76ea-1536x1026.jpg",
          "photo-1448932223592-d1fc686e76ea-1568x1047.jpg",
          "photo-1448932223592-d1fc686e76ea-2048x1368.jpg",
          "photo-1448932223592-d1fc686e76ea-150x150.jpg",
        ],
      },
      {
        wpAttachmentId: 710,
        wpParentPostId: 709,
        fileName: "medium-shot-colleagues-learning-together-scaled.jpg",
        relativePath: "2026/01/medium-shot-colleagues-learning-together-scaled.jpg",
        mimeType: "image/jpeg",
        originalUrl: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/01/medium-shot-colleagues-learning-together.jpg",
        hasAltText: true,
        hasCaption: false,
        hasDescription: false,
        width: 2560,
        height: 1707,
        originalImageFileName: "medium-shot-colleagues-learning-together.jpg",
        derivativeKeys: ["medium", "large", "thumbnail", "medium_large", "1536x1536", "2048x2048", "post-thumbnail"],
        derivativeFiles: [
          "medium-shot-colleagues-learning-together-300x200.jpg",
          "medium-shot-colleagues-learning-together-768x512.jpg",
          "medium-shot-colleagues-learning-together-1024x683.jpg",
          "medium-shot-colleagues-learning-together-1536x1024.jpg",
          "medium-shot-colleagues-learning-together-1568x1045.jpg",
          "medium-shot-colleagues-learning-together-2048x1365.jpg",
          "medium-shot-colleagues-learning-together-150x150.jpg",
        ],
      },
      {
        wpAttachmentId: 2975,
        wpParentPostId: 2974,
        fileName: "working-hothouse-scaled.jpg",
        relativePath: "2026/07/working-hothouse-scaled.jpg",
        mimeType: "image/jpeg",
        originalUrl: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/07/working-hothouse.jpg",
        hasAltText: false,
        hasCaption: false,
        hasDescription: false,
        width: 2560,
        height: 1707,
        originalImageFileName: "working-hothouse.jpg",
        derivativeKeys: ["medium", "large", "thumbnail", "medium_large", "1536x1536", "2048x2048", "post-thumbnail"],
        derivativeFiles: [
          "working-hothouse-300x200.jpg",
          "working-hothouse-768x512.jpg",
          "working-hothouse-1024x683.jpg",
          "working-hothouse-1536x1024.jpg",
          "working-hothouse-1568x1045.jpg",
          "working-hothouse-2048x1365.jpg",
          "working-hothouse-150x150.jpg",
        ],
      },
      {
        wpAttachmentId: 2770,
        wpParentPostId: 2759,
        fileName: "PhD-in-Management-1.webp",
        relativePath: "2026/07/PhD-in-Management-1.webp",
        mimeType: "image/webp",
        originalUrl: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/07/PhD-in-Management-1.webp",
        hasAltText: true,
        hasCaption: false,
        hasDescription: true,
        width: 1500,
        height: 1000,
        derivativeKeys: ["medium"],
        derivativeFiles: [],
      },
    ];

    const resMeta = await scanWordPressUploadsDirectory({
      uploadsDir: scaledTmp,
      dbInventory: dbInventoryWithMeta,
    });
    assert.equal(resMeta.summary.matchedDbAttachmentsCount, 4);
    assert.equal(resMeta.summary.missingDbAttachmentsOnDiskCount, 0);
    // Only the 4 unrelated/similar-stem orphans remain orphaned!
    assert.deepEqual(resMeta.orphanedFiles, [
      "2026/07/PhD-in-Management-3-1200x675.webp",
      "2026/07/PhD-in-Management-3-1200x900.webp",
      "2026/07/PhD-in-Management-3-844x844.webp",
      "2026/07/working-hothouse-extra.jpg",
    ]);

    const statusByPath = new Map(resMeta.files.map((f) => [f.relativePath, f.dbMatchStatus]));
    assert.equal(statusByPath.get("2025/09/photo-1448932223592-d1fc686e76ea-scaled.jpg"), "matched_primary");
    assert.equal(statusByPath.get("2025/09/photo-1448932223592-d1fc686e76ea.jpg"), "matched_original");
    assert.equal(statusByPath.get("2025/09/photo-1448932223592-d1fc686e76ea-300x200.jpg"), "matched_derivative");
    assert.equal(statusByPath.get("2026/01/medium-shot-colleagues-learning-together-scaled.jpg"), "matched_primary");
    assert.equal(statusByPath.get("2026/01/medium-shot-colleagues-learning-together.jpg"), "matched_original");
    assert.equal(statusByPath.get("2026/01/medium-shot-colleagues-learning-together-scaled-1200x675.jpg"), "matched_derivative");
    assert.equal(statusByPath.get("2026/07/working-hothouse-scaled.jpg"), "matched_primary");
    assert.equal(statusByPath.get("2026/07/working-hothouse.jpg"), "matched_original");
    assert.equal(statusByPath.get("2026/07/working-hothouse-scaled-1707x1707.jpg"), "matched_derivative");
    assert.equal(statusByPath.get("2026/07/PhD-in-Management-3-1200x675.webp"), "unreferenced_orphan");
    assert.equal(statusByPath.get("2026/07/working-hothouse-extra.jpg"), "unreferenced_orphan");

    // 6b. Verify backward compatibility with legacy DB inventory JSON lacking originalImageFileName/derivativeFiles
    const dbInventoryLegacy = structuredClone(dbInventoryWithMeta);
    for (const item of dbInventoryLegacy.attachments.items) {
      delete item.originalImageFileName;
      delete item.derivativeFiles;
    }
    const resLegacy = await scanWordPressUploadsDirectory({
      uploadsDir: scaledTmp,
      dbInventory: dbInventoryLegacy,
    });
    assert.deepEqual(resLegacy.orphanedFiles, resMeta.orphanedFiles);
  } finally {
    await fs.rm(scaledTmp, { recursive: true, force: true });
  }

  console.log("[✓] All Phase 4 WordPress inventory & media scanner offline tests passed.");
}

runTests().catch((err) => {
  console.error("[-] Phase 4 test suite failed:", err);
  process.exit(1);
});
