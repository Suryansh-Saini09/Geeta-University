import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { ConnectionConfig } from "mariadb";
import { redactSensitiveText } from "./config";
import {
  ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS,
  DEFAULT_EXPECTED_SOURCE_LABEL,
  MAX_REMOTE_BATCH_SIZE,
  normalizeWordPressUrlUserInfoInMemory,
  parseImporterCliArgs,
  REQUIRED_BLOG_TABLES,
  validateApplyAuthorization,
} from "./importer-config";
import { runBlogImport } from "./importer-core";
import {
  assertApplyPreconditions,
  IMPORT_TRANSACTION_OPTIONS,
  inspectDestinationSchemaReadOnly,
  type DestinationPreflightResult,
} from "./importer-destination";
import {
  assertSafeMediaRelativePath,
  BlogMediaCopier,
  buildSafeBlogStorageKey,
  resolveBlogMediaPlans,
  resolveContainedSourceFile,
} from "./importer-media";
import {
  fetchWordPressSourceDataset,
  type ReadOnlySqlConnection,
} from "./importer-source";
import { transformWordPressDataset } from "./importer-transform";
import {
  createMockImporterDataset,
  createTempMediaStagingFixture,
  MockBlogImportDestination,
  MockStorageProvider,
} from "./fixtures/importerFixtures";

function deployedPreflightMock(): DestinationPreflightResult {
  return {
    checkedSuccessfully: true,
    databaseConfigured: true,
    databaseName: "u232028417_Geeta_Next",
    destinationBlogTablesDeployed: true,
    requiredBlogTableCount: 14,
    existingBlogTables: [...REQUIRED_BLOG_TABLES],
    missingBlogTables: [],
    nonBlogTableCount: 44,
    unrelatedDriftNotes: ["Notice: CmsSectionVisibility absent; ignored."],
    uniqueConstraintsVerified: true,
    missingUniqueConstraints: [],
  };
}

function undeployedPreflightMock(): DestinationPreflightResult {
  return {
    checkedSuccessfully: true,
    databaseConfigured: true,
    databaseName: "u232028417_Geeta_Next",
    destinationBlogTablesDeployed: false,
    requiredBlogTableCount: 14,
    existingBlogTables: [],
    missingBlogTables: [...REQUIRED_BLOG_TABLES],
    nonBlogTableCount: 44,
    unrelatedDriftNotes: ["Notice: CmsSectionVisibility absent; ignored."],
    uniqueConstraintsVerified: false,
    missingUniqueConstraints: [],
  };
}

async function runImporterTests(): Promise<void> {
  const results: Array<{ index: number; name: string }> = [];
  const skippedChecks: Array<{ name: string; reason: string }> = [];
  const testCase = async (index: number, name: string, fn: () => void | Promise<void>) => {
    await fn();
    results.push({ index, name });
    console.log(`  [PASS] #${String(index).padStart(2, "0")} ${name}`);
  };
  const recordSkip = (name: string, reason: string) => {
    skippedChecks.push({ name, reason });
    console.log(`  [SKIP] ${name} (${reason})`);
  };

  console.log("Running WordPress-to-Next.js Blog Importer Phase 5B offline test suite...");

  const origEnv = { ...process.env };
  const restoreEnv = () => {
    for (const k of Object.keys(process.env)) {
      if (!(k in origEnv)) delete process.env[k];
    }
    Object.assign(process.env, origEnv);
  };

  try {
    // 1. CLI defaults to dry-run & rejects conflicting flags
    await testCase(1, "CLI defaults to dry-run mode and rejects conflicting --dry-run + --apply", () => {
      const def = parseImporterCliArgs([]);
      assert.equal(def.mode, "dry-run");
      assert.equal(def.source, DEFAULT_EXPECTED_SOURCE_LABEL);
      assert.equal(def.postsPerPage, 12);
      assert.equal(def.batchSize, 20);
      assert.throws(() => parseImporterCliArgs(["--dry-run", "--apply"]), /Conflicting CLI modes: --dry-run and --apply/i);
    });

    // 2. Password normalization for unencoded '@' in WP_DATABASE_URL
    await testCase(2, "Source URL in-memory normalization encodes raw '@' in password", () => {
      process.env.WP_DATABASE_URL = "mysql://u_user:Pa@ss#123@srv1996.hstgr.io:3306/wp_db";
      normalizeWordPressUrlUserInfoInMemory();
      const u = new URL(process.env.WP_DATABASE_URL);
      assert.equal(u.username, "u_user");
      assert.equal(decodeURIComponent(u.password), "Pa@ss#123");
      assert.equal(u.hostname, "srv1996.hstgr.io");
      restoreEnv();
    });

    // 3. Apply authorization gates
    await testCase(3, "Apply authorization enforces allow-write, confirm-source, and DB isolation", () => {
      process.env.WP_DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
      process.env.DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
      delete process.env.BLOG_IMPORT_ALLOW_WRITE;

      const cliMissingConfirm = parseImporterCliArgs(["--apply"]);
      const r1 = validateApplyAuthorization(cliMissingConfirm);
      assert.equal(r1.authorized, false);
      assert.ok(r1.reasons.some((x) => x.includes("BLOG_IMPORT_ALLOW_WRITE")));
      assert.ok(r1.reasons.some((x) => x.includes("--confirm-source")));
      assert.ok(r1.reasons.some((x) => x.includes("must never point to the same database")));

      process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";
      process.env.DATABASE_URL = "mysql://u2:p2@host2:3306/next_db";
      const cliOk = parseImporterCliArgs([
        "--apply",
        "--confirm-source", "wordpress-blog-a",
        "--confirm-target", "host2:3306/next_db",
      ]);
      const r2 = validateApplyAuthorization(cliOk);
      assert.equal(r2.authorized, true);
      restoreEnv();
    });

    // 4. Destination schema preflight read-only check
    await testCase(4, "Destination preflight detects missing Blog tables read-only without blocking on unrelated drift", async () => {
      process.env.DATABASE_URL = "mysql://u2:p2@127.0.0.1:3306/u232028417_Geeta_Next";
      const queriesSeen: string[] = [];
      const mockCreateConn = (async (_cfg: ConnectionConfig) => ({
        query: async (sql: string) => {
          queriesSeen.push(sql);
          if (sql.includes("information_schema.TABLES")) {
            return [{ tableName: "AdminUser" }, { tableName: "_prisma_migrations" }];
          }
          return [];
        },
        end: async () => {},
      })) as unknown as typeof import("mariadb").createConnection;

      const preflight = await inspectDestinationSchemaReadOnly({ createConnection: mockCreateConn });
      assert.equal(preflight.checkedSuccessfully, true);
      assert.equal(preflight.destinationBlogTablesDeployed, false);
      assert.equal(preflight.missingBlogTables.length, 14);
      assert.equal(preflight.nonBlogTableCount, 2);
      assert.ok(queriesSeen.includes("SET SESSION TRANSACTION READ ONLY"));
      restoreEnv();
    });

    // 5. Apply preconditions fail-closed
    await testCase(5, "Apply preconditions block undeployed Blog tables, missing unique keys, or security-blocked media", () => {
      process.env.WP_DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
      process.env.DATABASE_URL = "mysql://u2:p2@host2:3306/next_db";
      process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";
      const cli = parseImporterCliArgs([
        "--apply",
        "--confirm-source", "wordpress-blog-a",
        "--confirm-target", "host2:3306/next_db",
      ]);
      const staging = createTempMediaStagingFixture();
      try {
        const dataset = createMockImporterDataset();
        const mediaSummary = resolveBlogMediaPlans({
          attachments: dataset.attachments,
          postmeta: dataset.postmeta,
          uploadsADir: staging.uploadsADir,
          uploadsBDir: staging.uploadsBDir,
        });
        const transformed = transformWordPressDataset({ dataset, mediaSummary, cliOptions: cli });

        const blockedUndeployed = assertApplyPreconditions({
          cliOptions: cli,
          preflight: undeployedPreflightMock(),
          mediaSecurityBlockedCount: 0,
          transformed,
        });
        assert.equal(blockedUndeployed.allowed, false);

        const blockedMedia = assertApplyPreconditions({
          cliOptions: cli,
          preflight: deployedPreflightMock(),
          mediaSecurityBlockedCount: 1,
          transformed,
        });
        assert.equal(blockedMedia.allowed, false);
      } finally {
        staging.cleanup();
        restoreEnv();
      }
    });

    // 6. Importer source read-only SQL enforcement & secret redaction
    await testCase(6, "Source fetcher enforces SET SESSION TRANSACTION READ ONLY, SELECT-only queries, and option allowlist", async () => {
      process.env.WP_DATABASE_URL = "mysql://wp_user:SuperSecret!9@localhost:3306/wp_blog";
      process.env.WP_TABLE_PREFIX = "jnub_";
      const executedSql: string[] = [];
      const mockConnFactory = async (): Promise<ReadOnlySqlConnection> => ({
        query: async (sql: string) => {
          executedSql.push(sql);
          if (sql.includes("INFORMATION_SCHEMA.TABLES")) {
            return [
              { TABLE_NAME: "jnub_posts" },
              { TABLE_NAME: "jnub_postmeta" },
              { TABLE_NAME: "jnub_terms" },
              { TABLE_NAME: "jnub_term_taxonomy" },
              { TABLE_NAME: "jnub_term_relationships" },
              { TABLE_NAME: "jnub_termmeta" },
              { TABLE_NAME: "jnub_users" },
              { TABLE_NAME: "jnub_usermeta" },
              { TABLE_NAME: "jnub_comments" },
              { TABLE_NAME: "jnub_commentmeta" },
              { TABLE_NAME: "jnub_options" },
            ];
          }
          return [];
        },
        end: async () => {},
      });

      const ds = await fetchWordPressSourceDataset({
        sourceLabel: "wordpress-blog-a",
        expectedPrefix: "jnub_",
        createConnectionFn: mockConnFactory,
      });
      assert.equal(ds.tablePrefix, "jnub_");
      assert.ok(executedSql.includes("SET SESSION TRANSACTION READ ONLY"));
      const postQuery = executedSql.find((s) => s.includes("FROM `jnub_posts`") && s.includes("post_type = 'post'"));
      assert.ok(postQuery?.includes("post_status IN ('publish', 'draft')"));
      const userQuery = executedSql.find((s) => s.includes("FROM `jnub_users`"));
      assert.ok(userQuery && !userQuery.includes("user_pass") && !userQuery.includes("user_email"));
      const commentQuery = executedSql.find((s) => s.includes("FROM `jnub_comments`"));
      assert.ok(commentQuery && !commentQuery.includes("comment_author_email") && !commentQuery.includes("comment_author_IP"));
      assert.equal(redactSensitiveText("Error connecting with SuperSecret!9", ["SuperSecret!9"]), "Error connecting with [REDACTED]");
      restoreEnv();
    });

    // Shared transformed mock dataset for transform assertions (#7 - #20)
    const staging = createTempMediaStagingFixture();
    try {
      const cli = parseImporterCliArgs(["--uploads-a", staging.uploadsADir, "--uploads-b", staging.uploadsBDir]);
      const dataset = createMockImporterDataset();
      const mediaSummary = resolveBlogMediaPlans({
        attachments: dataset.attachments,
        postmeta: dataset.postmeta,
        uploadsADir: staging.uploadsADir,
        uploadsBDir: staging.uploadsBDir,
      });
      const transformed = transformWordPressDataset({ dataset, mediaSummary, cliOptions: cli });

      // 7. Editorial post filtering & exclusion accounting
      await testCase(7, "Post filtering includes only post (publish/draft) and reconciles auto-draft, pages, and CPT exclusions", () => {
        assert.equal(transformed.posts.length, 4);
        assert.equal(transformed.diagnostics.publishedCount, 1);
        assert.equal(transformed.diagnostics.draftCount, 3);
        assert.equal(transformed.exclusions.autoDraftsExcluded, 1);
        assert.deepEqual(transformed.exclusions.autoDraftIds, [3225]);
        assert.equal(transformed.exclusions.pagesExcluded, 1);
        assert.equal(transformed.exclusions.customPostTypesExcluded, 1);
        assert.equal(transformed.exclusions.customPostTypeCounts["acf-field-group"], 1);
      });

      // 8. Empty slug & empty title deterministic fallback
      await testCase(8, "Empty-slug and empty-title drafts get deterministic fallback slugs and titles", () => {
        const post2062 = transformed.posts.find((p) => p.wpPostId === 2062)!;
        assert.equal(post2062.slug, "draft-wp-2062");
        assert.equal(post2062.title, "Untitled Draft (WP #2062)");
        assert.equal(post2062.wpOriginalSlug, "");

        const post2661 = transformed.posts.find((p) => p.wpPostId === 2661)!;
        assert.equal(post2661.slug, "ai-careers-admissions-wp-2661");
        assert.equal(post2661.title, "AI Careers & Admissions!");
        assert.equal(transformed.diagnostics.fallbackPostsGenerated.length, 2);
      });

      // 9. Zero-date normalization
      await testCase(9, "Zero-date timestamps (0000-00-00 00:00:00) normalize to publishedAt = null", () => {
        for (const id of [2062, 2611, 2661]) {
          const post = transformed.posts.find((p) => p.wpPostId === id)!;
          assert.equal(post.publishedAt, null);
        }
        const post101 = transformed.posts.find((p) => p.wpPostId === 101)!;
        assert.ok(post101.publishedAt instanceof Date);
        assert.deepEqual(transformed.diagnostics.zeroDatePostIds.sort(), [2062, 2611, 2661].sort());
      });

      // 10. Author PII & localhost placeholder URL stripping
      await testCase(10, "Author PII email is null and localhost websiteUrl is cleared to null", () => {
        assert.equal(transformed.authors.length, 1);
        const a = transformed.authors[0];
        assert.equal(a.wpUserId, 1);
        assert.equal(a.email, null);
        assert.equal(a.websiteUrl, null);
        assert.equal(a.wpRoleRaw, "administrator");
        assert.equal(a.isLegacyOnly, true);
      });

      // 11. Public taxonomies & termmeta filtering
      await testCase(11, "Public category/post_tag taxonomies preserved with parent term links while non-public schemas excluded", () => {
        assert.equal(transformed.taxonomies.length, 2);
        assert.equal(transformed.terms.length, 3);
        assert.equal(transformed.termMeta.length, 1);
        assert.equal(transformed.termTaxonomies.length, 3);
        assert.equal(transformed.exclusions.nonPublicTaxonomiesExcluded["rank_math_schema_template"], 1);
        const childCat = transformed.termTaxonomies.find((tt) => tt.wpTermTaxonomyId === 101)!;
        assert.equal(childCat.wpParentTermId, 10);
      });

      // 12. Rank Math SEO mapping & rank_math_og_content_image exclusion
      await testCase(12, "Rank Math SEO fields map accurately and ignore rank_math_og_content_image", () => {
        const post101 = transformed.posts.find((p) => p.wpPostId === 101)!;
        assert.equal(post101.seoTitle, "B.Tech Guide 2026 | Geeta University");
        assert.equal(post101.seoDescription, "Comprehensive B.Tech admissions guide.");
        assert.equal(post101.noIndex, true);
        assert.equal(post101.noFollow, false);
        assert.equal(post101.ogImageUrl, null);
        assert.equal(post101.seoPluginSource, "rank-math");
      });

      // 13. Primary category validation vs stale primary category warnings
      await testCase(13, "Primary category marks assigned terms isPrimary=true and flags stale rank_math_primary_category", () => {
        const link101Cat = transformed.postTaxonomies.find(
          (pt) => pt.wpPostId === 101 && pt.wpTermTaxonomyId === 100
        )!;
        assert.equal(link101Cat.isPrimary, true);
        const link2661Cat = transformed.postTaxonomies.find(
          (pt) => pt.wpPostId === 2661 && pt.wpTermTaxonomyId === 101
        )!;
        assert.equal(link2661Cat.isPrimary, false);
        assert.equal(transformed.diagnostics.stalePrimaryCategoryWarnings.length, 1);
        assert.equal(transformed.diagnostics.stalePrimaryCategoryWarnings[0].wpPostId, 2661);
      });

      // 14. Safe _post_faqs decoding into FAQPage JSON-LD
      await testCase(14, "Safe _post_faqs deserialization generates W3C FAQPage JSON-LD structuredData", () => {
        const post101 = transformed.posts.find((p) => p.wpPostId === 101)!;
        assert.ok(post101.structuredData);
        assert.equal(post101.structuredData["@type"], "FAQPage");
        const entities = post101.structuredData.mainEntity as Array<{ name: string }>;
        assert.equal(entities.length, 2);
        assert.equal(transformed.diagnostics.faqPostsCount, 1);
        assert.equal(transformed.diagnostics.faqItemsCount, 2);
      });

      // 15. PHP serialized object rejection (O:/C:)
      await testCase(15, "Serialized PHP object injection (O:/C:) inside _post_faqs is rejected fail-closed", () => {
        const poisoned = createMockImporterDataset();
        const faqMeta = poisoned.postmeta.find((m) => m.meta_id === 2)!;
        faqMeta.meta_value = 'O:11:"EvilGadget":1:{s:3:"cmd";s:2:"id";}';
        const poisonedTransform = transformWordPressDataset({
          dataset: poisoned,
          mediaSummary,
          cliOptions: cli,
        });
        const post101 = poisonedTransform.posts.find((p) => p.wpPostId === 101)!;
        assert.equal(post101.structuredData, null);
        assert.equal(poisonedTransform.diagnostics.rejectedPhpObjectCount, 1);
      });

      // 16. Non-destructive HTML hazard detector
      await testCase(16, "HTML security scanner detects <script> and inline handlers non-destructively", () => {
        const post101 = transformed.posts.find((p) => p.wpPostId === 101)!;
        assert.ok(post101.contentHtml.includes("<script>alert(1)</script>"));
        assert.equal(post101.hasShortcodes, true);
        assert.deepEqual(post101.detectedBlocks, ["paragraph"]);
        assert.equal(transformed.diagnostics.htmlSecurityFindings.length, 1);
        assert.ok(transformed.diagnostics.htmlSecurityFindings[0].flags.includes("script_tag"));
        assert.ok(transformed.diagnostics.htmlSecurityFindings[0].flags.includes("inline_event_handler"));
      });

      // 17. PostMeta preservation & isMapped classification
      await testCase(17, "BlogPostMeta keeps all post meta rows for included posts with isMapped & isSerializedPhp flags", () => {
        assert.equal(transformed.postMeta.some((pm) => pm.wpPostId === 500), false); // Page meta excluded
        const ogMeta = transformed.postMeta.find((pm) => pm.metaKey === "rank_math_og_content_image")!;
        assert.equal(ogMeta.isMapped, false);
        assert.equal(ogMeta.isSerializedPhp, true);
        const titleMeta = transformed.postMeta.find((pm) => pm.metaKey === "rank_math_title")!;
        assert.equal(titleMeta.isMapped, true);
      });

      // 18. Revision filtering & numbering
      await testCase(18, "Revisions filter to included post parents only, number sequentially, and detect autosaves", () => {
        assert.equal(transformed.revisions.length, 2);
        assert.equal(transformed.revisions[0].revisionNumber, 1);
        assert.equal(transformed.revisions[0].isAutosave, false);
        assert.equal(transformed.revisions[1].revisionNumber, 2);
        assert.equal(transformed.revisions[1].isAutosave, true);
      });

      // 19. Comment filtering & PII omission
      await testCase(19, "Comments keep only approved/pending ordinary comments, exclude trash/spam/pingback/trackback, and strip PII", () => {
        assert.equal(transformed.comments.length, 2);
        assert.equal(transformed.comments[0].status, "APPROVED");
        assert.equal(transformed.comments[0].authorEmail, null);
        assert.equal(transformed.comments[0].authorIp, null);
        assert.equal(transformed.comments[0].userAgent, null);
        assert.equal(transformed.comments[1].status, "PENDING");
        assert.equal(transformed.comments[1].wpParentCommentId, 401);
        assert.equal(transformed.exclusions.commentsExcluded.totalExcluded, 4);
        assert.equal(transformed.commentMeta.length, 1);
      });

      // 20. Settings pagination override
      await testCase(20, "BlogSettings preserves WP metadata while overriding excessive WP posts_per_page (120) to 12", () => {
        assert.equal(transformed.settings.postsPerPage, 12);
        assert.equal(transformed.settings.wpPostsPerPage, 120);
        assert.equal(transformed.settings.blogTitle, "Geeta University Blog");
      });

      // 21. -scaled media resolution with original_image and derivatives
      await testCase(21, "-scaled attachment resolves primary, unscaled original_image, and derivatives with SHA-256", () => {
        const plan65 = mediaSummary.plans.find((p) => p.wpAttachmentId === 65)!;
        assert.equal(plan65.sourceDisk, "installation_a");
        assert.equal(plan65.isScaledPrimary, true);
        assert.ok(plan65.sha256 && plan65.sha256.length === 64);
        assert.equal(plan65.originalImageVariant?.relativePath, "2024/03/photo-1448932223592-d1fc686e76ea.jpg");
        assert.equal(plan65.originalImageVariant?.sourceDisk, "installation_a");
        assert.equal(plan65.derivativeVariants.length, 2);
        assert.equal(mediaSummary.derivativeResolvedCount >= 2, true);
      });

      // 22. Allowlisted Installation B recovery vs non-allowlisted exclusion
      await testCase(22, "Installation B recovers only exact allowlisted relative paths & refuses non-allowlisted B files", () => {
        const plan901 = mediaSummary.plans.find((p) => p.wpAttachmentId === 901)!;
        assert.equal(plan901.sourceDisk, "installation_b_allowlisted");
        assert.equal(plan901.copyStatus, "PENDING");
        assert.equal(plan901.derivativeVariants.length, 1);
        assert.equal(plan901.derivativeVariants[0].sourceDisk, "installation_b_allowlisted");

        // Non-allowlisted path sitting on Disk B MUST NOT be recovered!
        const nonAllowlistedSummary = resolveBlogMediaPlans({
          attachments: [
            {
              ID: 9902,
              post_author: 1,
              post_date: "2026-01-15 10:00:00",
              post_date_gmt: "2026-01-15 04:30:00",
              post_modified: "2026-01-15 10:00:00",
              post_modified_gmt: "2026-01-15 04:30:00",
              post_title: "Unapproved B",
              post_name: "unapproved-b",
              post_excerpt: null,
              post_status: "inherit",
              post_type: "attachment",
              post_parent: 0,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/01/unapproved-secret.jpg",
              post_mime_type: "image/jpeg",
              post_content: null,
              content_length: 0,
              excerpt_length: 0,
            },
          ],
          postmeta: [
            { meta_id: 999, post_id: 9902, meta_key: "_wp_attached_file", meta_value: "2026/01/unapproved-secret.jpg" },
          ],
          uploadsADir: staging.uploadsADir,
          uploadsBDir: staging.uploadsBDir,
        });
        assert.equal(nonAllowlistedSummary.plans[0].copyStatus, "MISSING_SOURCE");
        assert.equal(nonAllowlistedSummary.recoveredInstallationB, 0);
      });

      // 23. Missing attachment handling (#2386 style)
      await testCase(23, "Missing attachments record MISSING_SOURCE, sha256=null, and non-fatal warning", () => {
        const plan2386 = mediaSummary.plans.find((p) => p.wpAttachmentId === 2386)!;
        assert.equal(plan2386.copyStatus, "MISSING_SOURCE");
        assert.equal(plan2386.sha256, null);
        assert.ok(mediaSummary.missingAttachmentIds.includes(2386));
      });

      // 24. Security guard blocking terbyf3s2dvl.php and path traversal
      await testCase(24, "Security guards refuse terbyf3s2dvl.php, .htaccess, and path traversal in media resolver & copier", () => {
        assert.throws(() => assertSafeMediaRelativePath("terbyf3s2dvl.php"), /Forbidden high-risk/);
        assert.throws(() => assertSafeMediaRelativePath("2026/01/.htaccess"), /Forbidden high-risk/);
        assert.throws(() => buildSafeBlogStorageKey("../wp-config.php"), /Unsafe media path rejected/);

        const phpSummary = resolveBlogMediaPlans({
          attachments: [
            {
              ID: 9999,
              post_author: 1,
              post_date: "2026-01-15 10:00:00",
              post_date_gmt: "2026-01-15 04:30:00",
              post_modified: "2026-01-15 10:00:00",
              post_modified_gmt: "2026-01-15 04:30:00",
              post_title: "Evil Script",
              post_name: "evil-script",
              post_excerpt: null,
              post_status: "inherit",
              post_type: "attachment",
              post_parent: 0,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: "https://geetauniversity.edu.in/blog/wp-content/uploads/terbyf3s2dvl.php",
              post_mime_type: "application/x-httpd-php",
              post_content: null,
              content_length: 0,
              excerpt_length: 0,
            },
          ],
          postmeta: [
            { meta_id: 1001, post_id: 9999, meta_key: "_wp_attached_file", meta_value: "terbyf3s2dvl.php" },
          ],
          uploadsADir: staging.uploadsADir,
          uploadsBDir: staging.uploadsBDir,
        });
        assert.equal(phpSummary.securityBlocked, 1);
        assert.equal(phpSummary.plans[0].copyStatus, "FAILED");
      });

      // 25. End-to-end resumable batched apply, idempotency & BlogMediaCopier collision guard
      await testCase(25, "End-to-end batched resume, idempotent re-run, and BlogMediaCopier SHA-256 verification/collision guard succeed offline", async () => {
        process.env.WP_DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
        process.env.DATABASE_URL = "mysql://u2:p2@host2:3306/next_db";
        process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";

        const dest = new MockBlogImportDestination();
        dest.failPostId = 2661; // Simulate failure on post #2661 during batch run #1

        const mockProvider = new MockStorageProvider();
        const reportOut = path.join(staging.rootDir, "dry-run-test.json");

        // Dry-run does not touch destination or storage
        const dryRes = await runBlogImport(
          parseImporterCliArgs([
            "--uploads-a", staging.uploadsADir,
            "--uploads-b", staging.uploadsBDir,
            "--report", reportOut,
          ]),
          {
            fetchDataset: async () => createMockImporterDataset(),
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => dest,
          }
        );
        assert.equal(dryRes.report.mode, "dry-run");
        assert.equal(dest.posts.size, 0);
        assert.equal(mockProvider.files.size, 0);
        assert.ok(fs.existsSync(reportOut));

        // Apply run 1 (batch-size 2, simulates transient error on #2661 while completing others)
        const applyCli1 = parseImporterCliArgs([
          "--apply",
          "--confirm-source", "wordpress-blog-a",
          "--confirm-target", "host2:3306/next_db",
          "--batch-size", "2",
          "--copy-media",
          "--uploads-a", staging.uploadsADir,
          "--uploads-b", staging.uploadsBDir,
          "--report", path.join(staging.rootDir, "apply-1.json"),
        ]);

        const applyRes1 = await runBlogImport(applyCli1, {
          fetchDataset: async () => createMockImporterDataset(),
          preflightDestination: async () => deployedPreflightMock(),
          createDestination: () => dest,
          createMediaCopier: () => new BlogMediaCopier(mockProvider),
        });
        assert.equal(applyRes1.report.applyResult?.status, "PARTIAL");
        assert.equal(applyRes1.report.applyResult?.counts.recordsFailed, 1);
        assert.ok(dest.media.get(65)?.copyStatus === "COPIED");
        assert.ok(dest.media.get(2386)?.copyStatus === "MISSING_SOURCE");
        assert.equal(dest.posts.has(2661), false);

        // Pre-verify SHA collision refusal: mutate one copied file in MockStorageProvider then verify copier refuses overwrite
        const sampleKey = dest.media.get(901)!.storageKey!;
        await mockProvider.save(sampleKey, Buffer.from("tampered-bytes"), "image/webp");
        const copier2 = new BlogMediaCopier(mockProvider);
        const mediaResCheck = resolveBlogMediaPlans({
          attachments: dataset.attachments,
          postmeta: dataset.postmeta,
          uploadsADir: staging.uploadsADir,
          uploadsBDir: staging.uploadsBDir,
        });
        const plan901Only = [mediaResCheck.plans.find((p) => p.wpAttachmentId === 901)!];
        const collisionBatch = await copier2.copyPlans(plan901Only, { copyVariants: false });
        assert.equal(collisionBatch.failedFiles, 1);
        assert.ok(collisionBatch.items[0].reason?.includes("refusing silent overwrite"));

        // Restore valid MBA.webp.webp and clear simulated failure so resume-run repairs #2661 & verifies existing files
        await mockProvider.delete(sampleKey);
        dest.failPostId = undefined;

        const resumeRunId = applyRes1.report.applyResult!.runId;
        const applyCliResume = parseImporterCliArgs([
          "--apply",
          "--confirm-source", "wordpress-blog-a",
          "--confirm-target", "host2:3306/next_db",
          "--batch-size", "2",
          "--copy-media",
          "--resume-run", resumeRunId,
          "--uploads-a", staging.uploadsADir,
          "--uploads-b", staging.uploadsBDir,
          "--report", path.join(staging.rootDir, "apply-resume.json"),
        ]);
        const applyResResume = await runBlogImport(applyCliResume, {
          fetchDataset: async () => createMockImporterDataset(),
          preflightDestination: async () => deployedPreflightMock(),
          createDestination: () => dest,
          createMediaCopier: () => new BlogMediaCopier(mockProvider),
        });
        assert.equal(applyResResume.report.applyResult?.runId, resumeRunId);
        assert.equal(applyResResume.report.applyResult?.status, "COMPLETED");
        assert.equal(dest.posts.size, 4);
        assert.equal(dest.posts.get(2661)?.slug, "ai-careers-admissions-wp-2661");
        assert.ok(dest.postTaxonomies.has("2661::101"));
        assert.equal(dest.comments.get(402)?.parentId, "comment-401");
        assert.equal(dest.media.get(65)?.copyStatus, "VERIFIED");
        assert.equal(dest.media.get(901)?.copyStatus, "COPIED");

        // Idempotent full re-run does not create duplicate rows
        const applyCli2 = parseImporterCliArgs([
          "--apply",
          "--confirm-source", "wordpress-blog-a",
          "--confirm-target", "host2:3306/next_db",
          "--batch-size", "2",
          "--copy-media",
          "--uploads-a", staging.uploadsADir,
          "--uploads-b", staging.uploadsBDir,
          "--report", path.join(staging.rootDir, "apply-2.json"),
        ]);
        const applyRes2 = await runBlogImport(applyCli2, {
          fetchDataset: async () => createMockImporterDataset(),
          preflightDestination: async () => deployedPreflightMock(),
          createDestination: () => dest,
          createMediaCopier: () => new BlogMediaCopier(mockProvider),
        });
        assert.equal(applyRes2.report.applyResult?.status, "COMPLETED");
        assert.equal(applyRes2.report.applyResult?.counts.recordsImported, 0);
        assert.equal(dest.posts.size, 4);
        assert.equal(dest.media.get(901)?.copyStatus, "VERIFIED");
      });

      // 26. Shared storageKey pairs (2376/2460 & 3107/3125) keep separate BlogMedia rows, dedupe storage copy, and link featuredMediaId
      await testCase(26, "Shared storageKey pairs (2376/2460 & 3107/3125) create distinct BlogMedia rows, deduplicate storage files, and resolve featuredMediaId", async () => {
        process.env.WP_DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
        process.env.DATABASE_URL = "mysql://u2:p2@host2:3306/next_db";
        process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";

        const sharedStaging = createTempMediaStagingFixture();
        try {
          const writeRel = (rel: string, buf: Buffer) => {
            const p = path.join(sharedStaging.uploadsADir, ...rel.split("/"));
            fs.mkdirSync(path.dirname(p), { recursive: true });
            fs.writeFileSync(p, buf);
          };

          writeRel("2026/06/jobs-for-journalism-and-mass-communication.webp", Buffer.from("shared-jobs-primary-bytes"));
          writeRel("2026/06/jobs-for-journalism-and-mass-communication-150x150.webp", Buffer.from("shared-jobs-150x150-bytes"));
          writeRel("2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp", Buffer.from("shared-hm-primary-bytes"));
          writeRel("2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana-150x150.webp", Buffer.from("shared-hm-150x150-bytes"));

          const sharedDataset = createMockImporterDataset();
          const jobsRel = "2026/06/jobs-for-journalism-and-mass-communication.webp";
          const hmRel = "2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp";
          const jobsMeta = 'a:5:{s:5:"width";i:1774;s:6:"height";i:887;s:4:"file";s:56:"2026/06/jobs-for-journalism-and-mass-communication.webp";s:8:"filesize";i:25;s:5:"sizes";a:1:{s:9:"thumbnail";a:4:{s:4:"file";s:52:"jobs-for-journalism-and-mass-communication-150x150.webp";s:5:"width";i:150;s:6:"height";i:150;s:9:"mime-type";s:10:"image/webp";}}}';
          const hmMeta = 'a:5:{s:5:"width";i:1200;s:6:"height";i:628;s:4:"file";s:62:"2026/09/Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana.webp";s:8:"filesize";i:23;s:5:"sizes";a:1:{s:9:"thumbnail";a:4:{s:4:"file";s:58:"Top-Hotel-Management-Colleges-in-Delhi-NCR-Haryana-150x150.webp";s:5:"width";i:150;s:6:"height";i:150;s:9:"mime-type";s:10:"image/webp";}}}';

          sharedDataset.editorialPosts = [
            {
              ID: 2375,
              post_author: 1,
              post_date: "2026-06-12 09:30:00",
              post_date_gmt: "2026-06-12 09:30:00",
              post_modified: "2026-06-22 10:35:00",
              post_modified_gmt: "2026-06-22 10:35:00",
              post_title: "Jobs for Journalism",
              post_name: "jobs-for-journalism-and-mass-communication",
              post_excerpt: null,
              post_status: "publish",
              post_type: "post",
              post_parent: 0,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: `https://geetauniversity.edu.in/blog/?p=2375`,
              post_mime_type: "",
              post_content: "<p>Jobs</p>",
              content_length: 11,
              excerpt_length: 0,
            },
            {
              ID: 3101,
              post_author: 1,
              post_date: "2026-09-11 06:00:00",
              post_date_gmt: "2026-09-11 06:00:00",
              post_modified: "2026-09-29 11:15:00",
              post_modified_gmt: "2026-09-29 11:15:00",
              post_title: "Top Hotel Management",
              post_name: "top-hotel-management-colleges-in-delhi-haryana",
              post_excerpt: null,
              post_status: "publish",
              post_type: "post",
              post_parent: 0,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: `https://geetauniversity.edu.in/blog/?p=3101`,
              post_mime_type: "",
              post_content: "<p>HM</p>",
              content_length: 9,
              excerpt_length: 0,
            },
          ];

          sharedDataset.attachments = [
            {
              ID: 2376,
              post_author: 1,
              post_date: "2026-06-12 09:19:43",
              post_date_gmt: "2026-06-12 09:19:43",
              post_modified: "2026-06-12 09:19:43",
              post_modified_gmt: "2026-06-12 09:19:43",
              post_title: "Jobs Image 1",
              post_name: "jobs-img-1",
              post_excerpt: null,
              post_status: "inherit",
              post_type: "attachment",
              post_parent: 2375,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: `https://geetauniversity.edu.in/blog/wp-content/uploads/${jobsRel}`,
              post_mime_type: "image/webp",
              post_content: null,
              content_length: 0,
              excerpt_length: 0,
            },
            {
              ID: 2460,
              post_author: 1,
              post_date: "2026-06-22 10:34:55",
              post_date_gmt: "2026-06-22 10:34:55",
              post_modified: "2026-06-22 10:34:55",
              post_modified_gmt: "2026-06-22 10:34:55",
              post_title: "Jobs Image 2",
              post_name: "jobs-img-2",
              post_excerpt: null,
              post_status: "inherit",
              post_type: "attachment",
              post_parent: 2375,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: `https://geetauniversity.edu.in/blog/wp-content/uploads/${jobsRel}`,
              post_mime_type: "image/webp",
              post_content: null,
              content_length: 0,
              excerpt_length: 0,
            },
            {
              ID: 3107,
              post_author: 1,
              post_date: "2026-09-11 05:50:25",
              post_date_gmt: "2026-09-11 05:50:25",
              post_modified: "2026-09-11 05:50:25",
              post_modified_gmt: "2026-09-11 05:50:25",
              post_title: "HM Image 1",
              post_name: "hm-img-1",
              post_excerpt: null,
              post_status: "inherit",
              post_type: "attachment",
              post_parent: 3101,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: `https://geetauniversity.edu.in/blog/wp-content/uploads/${hmRel}`,
              post_mime_type: "image/webp",
              post_content: null,
              content_length: 0,
              excerpt_length: 0,
            },
            {
              ID: 3125,
              post_author: 1,
              post_date: "2026-09-29 11:12:27",
              post_date_gmt: "2026-09-29 11:12:27",
              post_modified: "2026-09-29 11:12:27",
              post_modified_gmt: "2026-09-29 11:12:27",
              post_title: "HM Image 2",
              post_name: "hm-img-2",
              post_excerpt: null,
              post_status: "inherit",
              post_type: "attachment",
              post_parent: 3101,
              menu_order: 0,
              comment_status: "open",
              ping_status: "closed",
              guid: `https://geetauniversity.edu.in/blog/wp-content/uploads/${hmRel}`,
              post_mime_type: "image/webp",
              post_content: null,
              content_length: 0,
              excerpt_length: 0,
            },
          ];

          sharedDataset.postmeta = [
            { meta_id: 201, post_id: 2375, meta_key: "_thumbnail_id", meta_value: "2460" },
            { meta_id: 202, post_id: 3101, meta_key: "_thumbnail_id", meta_value: "3125" },
            { meta_id: 203, post_id: 2376, meta_key: "_wp_attached_file", meta_value: jobsRel },
            { meta_id: 204, post_id: 2376, meta_key: "_wp_attachment_metadata", meta_value: jobsMeta },
            { meta_id: 205, post_id: 2460, meta_key: "_wp_attached_file", meta_value: jobsRel },
            { meta_id: 206, post_id: 2460, meta_key: "_wp_attachment_metadata", meta_value: jobsMeta },
            { meta_id: 207, post_id: 3107, meta_key: "_wp_attached_file", meta_value: hmRel },
            { meta_id: 208, post_id: 3107, meta_key: "_wp_attachment_metadata", meta_value: hmMeta },
            { meta_id: 209, post_id: 3125, meta_key: "_wp_attached_file", meta_value: hmRel },
            { meta_id: 210, post_id: 3125, meta_key: "_wp_attachment_metadata", meta_value: hmMeta },
          ];
          sharedDataset.revisions = [];
          sharedDataset.comments = [];
          sharedDataset.commentmeta = [];
          sharedDataset.termRelationships = [];

          const sharedDest = new MockBlogImportDestination();
          const sharedProvider = new MockStorageProvider();
          const cliShared = parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--confirm-target", "host2:3306/next_db",
            "--copy-media",
            "--uploads-a", sharedStaging.uploadsADir,
            "--uploads-b", sharedStaging.uploadsBDir,
            "--report", path.join(sharedStaging.rootDir, "shared-apply.json"),
          ]);

          const res1 = await runBlogImport(cliShared, {
            fetchDataset: async () => sharedDataset,
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => sharedDest,
            createMediaCopier: () => new BlogMediaCopier(sharedProvider),
          });

          assert.equal(res1.report.applyResult?.status, "COMPLETED");
          assert.equal(res1.report.applyResult?.counts.recordsFailed, 0);
          assert.equal(sharedDest.media.size, 4);
          assert.equal(sharedDest.media.get(2376)?.storageKey, sharedDest.media.get(2460)?.storageKey);
          assert.equal(sharedDest.media.get(3107)?.storageKey, sharedDest.media.get(3125)?.storageKey);
          assert.equal(sharedDest.media.get(2376)?.copyStatus, "COPIED");
          assert.equal(sharedDest.media.get(2460)?.copyStatus, "VERIFIED");
          assert.equal(sharedDest.media.get(3107)?.copyStatus, "COPIED");
          assert.equal(sharedDest.media.get(3125)?.copyStatus, "VERIFIED");
          // Single physical stored object per shared key (2 primaries + 2 thumbnails = 4 total objects, NOT 8)
          assert.equal(sharedProvider.files.size, 4);
          assert.equal(res1.report.applyResult?.mediaCopy?.copiedFiles, 4);
          assert.equal(res1.report.applyResult?.mediaCopy?.verifiedExistingFiles, 4);
          assert.equal(sharedDest.posts.get(2375)?.featuredWpAttachmentId, 2460);
          assert.equal(sharedDest.posts.get(3101)?.featuredWpAttachmentId, 3125);

          // Re-running enforces wpAttachmentId uniqueness without duplicating BlogMedia rows or re-saving files
          const res2 = await runBlogImport(cliShared, {
            fetchDataset: async () => sharedDataset,
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => sharedDest,
            createMediaCopier: () => new BlogMediaCopier(sharedProvider),
          });
          assert.equal(res2.report.applyResult?.status, "COMPLETED");
          assert.equal(res2.report.applyResult?.counts.recordsImported, 0);
          assert.equal(sharedDest.media.size, 4);
          assert.equal(sharedProvider.files.size, 4);
        } finally {
          sharedStaging.cleanup();
        }
      });

      // 27. Intra-batch conflicting SHA-256 on same primary or derivative storageKey refuses silent overwrite
      await testCase(27, "Conflicting content sharing the same primary or derivative storageKey fails closed inside copyPlans", async () => {
        const conflictStaging = createTempMediaStagingFixture();
        try {
          const p1File = path.join(conflictStaging.rootDir, "p1.webp");
          const p2File = path.join(conflictStaging.rootDir, "p2.webp");
          const d1File = path.join(conflictStaging.rootDir, "d1.webp");
          const d2File = path.join(conflictStaging.rootDir, "d2.webp");
          fs.writeFileSync(p1File, Buffer.from("canonical-primary-content"));
          fs.writeFileSync(p2File, Buffer.from("conflicting-primary-content-different"));
          fs.writeFileSync(d1File, Buffer.from("canonical-deriv-content"));
          fs.writeFileSync(d2File, Buffer.from("conflicting-deriv-content-different"));

          const sharedKey = "blog-uploads/2026/06/conflict.webp";
          const sharedDerivKey = "blog-uploads/2026/06/conflict-150x150.webp";
          const makePlan = (wpAttachmentId: number, pPath: string, dPath: string) => ({
            wpAttachmentId,
            wpParentPostId: null,
            wpGuid: null,
            fileName: "conflict.webp",
            originalRelativePath: "2026/06/conflict.webp",
            originalUrl: null,
            storageKey: sharedKey,
            publicPath: "/blog/wp-content/uploads/2026/06/conflict.webp",
            mimeType: "image/webp",
            sizeBytes: fs.statSync(pPath).size,
            width: 100,
            height: 100,
            sha256: null,
            altText: null,
            caption: null,
            description: null,
            wpAttachmentMetaRaw: null,
            uploadedAt: null,
            copyStatus: "PENDING" as const,
            sourceDisk: "installation_a" as const,
            primaryDiskPath: pPath,
            isScaledPrimary: false,
            originalImageVariant: null,
            derivativeVariants: [
              {
                kind: "derivative" as const,
                sizeKey: "thumbnail",
                fileName: "conflict-150x150.webp",
                relativePath: "2026/06/conflict-150x150.webp",
                storageKey: sharedDerivKey,
                publicPath: "/blog/wp-content/uploads/2026/06/conflict-150x150.webp",
                mimeType: "image/webp",
                width: 150,
                height: 150,
                expectedSizeBytes: fs.statSync(dPath).size,
                actualSizeBytes: fs.statSync(dPath).size,
                sha256: null,
                sourceDisk: "installation_a" as const,
                resolvedDiskPath: dPath,
                copyStatus: "PENDING" as const,
              },
            ],
            warnings: [],
            securityErrors: [],
          });

          const planA = makePlan(7001, p1File, d1File);
          const planB = makePlan(7002, p2File, d2File);
          const provider = new MockStorageProvider();
          const copier = new BlogMediaCopier(provider);

          const batchResult = await copier.copyPlans([planA, planB], { copyVariants: true });
          assert.equal(planA.copyStatus, "COPIED");
          assert.equal(planB.copyStatus, "FAILED");
          assert.equal(planB.derivativeVariants[0].copyStatus, "FAILED");
          assert.equal(batchResult.copiedFiles, 2);
          assert.equal(batchResult.failedFiles, 2);
          assert.equal((await provider.read(sharedKey)).toString(), "canonical-primary-content");
          assert.equal((await provider.read(sharedDerivKey)).toString(), "canonical-deriv-content");
        } finally {
          conflictStaging.cleanup();
        }
      });

      // 28. Prisma schema & additive index-swap migration structure check
      await testCase(28, "Schema and migration SQL replace BlogMedia_storageKey_key with non-unique BlogMedia_storageKey_idx without altering 20261202103000", () => {
        const schemaText = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
        const blogMediaBlock = schemaText.slice(
          schemaText.indexOf("model BlogMedia {"),
          schemaText.indexOf("model BlogPost {")
        );
        assert.ok(blogMediaBlock.includes("wpAttachmentId       Int?                @unique"));
        assert.equal(/storageKey\s+String\?\s+@unique/.test(blogMediaBlock), false);
        assert.ok(blogMediaBlock.includes('@@index([storageKey], map: "BlogMedia_storageKey_idx")'));

        const migSql = fs.readFileSync(
          path.resolve(process.cwd(), "prisma/migrations/20261203120000_blog_media_shared_storage_key/migration.sql"),
          "utf8"
        );
        assert.ok(migSql.includes("DROP INDEX `BlogMedia_storageKey_key` ON `BlogMedia`;"));
        assert.ok(migSql.includes("CREATE INDEX `BlogMedia_storageKey_idx` ON `BlogMedia`(`storageKey`);"));
      });

      // 29. BLK-01: Source-media containment, symlink/junction rejection & validated file descriptor reads
      await testCase(29, "Source-media containment rejects symlinks/junctions/traversal/non-regular files and source tampering while accepting regular/allowlisted B files", async () => {
        const secStaging = createTempMediaStagingFixture();
        const outsideDir = fs.mkdtempSync(path.join(path.dirname(secStaging.rootDir), "gu-outside-"));
        try {
          const outsideSecret = path.join(outsideDir, "secret.txt");
          fs.writeFileSync(outsideSecret, "TOP_SECRET_DATA");

          const regRoot = path.join(secStaging.uploadsADir, "root-img.webp");
          const regNested = path.join(secStaging.uploadsADir, "2026", "06", "nested.webp");
          fs.mkdirSync(path.dirname(regNested), { recursive: true });
          fs.writeFileSync(regRoot, Buffer.from("root-regular-bytes"));
          fs.writeFileSync(regNested, Buffer.from("nested-regular-bytes"));

          // (1) & (2) Regular root & nested source files accepted
          const rRoot = resolveContainedSourceFile(secStaging.uploadsADir, "root-img.webp");
          assert.equal(rRoot.status, "ok");
          const rNested = resolveContainedSourceFile(secStaging.uploadsADir, "2026/06/nested.webp");
          assert.equal(rNested.status, "ok");

          // (7), (8), (9) Lexical traversal, absolute, drive-letter, backslash & null-byte rejected before FS access
          for (const badPath of [
            "../outside.webp",
            "2026/../../outside.webp",
            "/etc/passwd",
            "C:/Windows/win.ini",
            "C:relative.webp",
            "2026\\06\\nested.webp",
            "2026/06/nested.webp\0.jpg",
            "2026/./06/nested.webp",
            "",
          ]) {
            assert.throws(() => resolveContainedSourceFile(secStaging.uploadsADir, badPath));
          }

          // (10) Non-regular leaf file (directory at file path) rejected
          const dirAsFileRel = "2026/06/subdir.webp";
          fs.mkdirSync(path.join(secStaging.uploadsADir, "2026", "06", "subdir.webp"), { recursive: true });
          assert.throws(() => resolveContainedSourceFile(secStaging.uploadsADir, dirAsFileRel), /not a regular file/i);

          // (3) Source root symlink rejection
          const symRoot = path.join(secStaging.rootDir, "symlink-uploads-root");
          let createdRootSym = false;
          try {
            fs.symlinkSync(secStaging.uploadsADir, symRoot, "junction");
            createdRootSym = true;
          } catch (err: any) {
            if (err?.code === "EPERM" || err?.code === "EACCES") {
              recordSkip("29.3 Source root symlink/junction rejection", `OS denied symlink/junction (${err.code})`);
            } else {
              throw err;
            }
          }
          if (createdRootSym) {
            assert.throws(
              () => resolveContainedSourceFile(symRoot, "root-img.webp"),
              /symbolic link|reparse/i
            );
          }

          // (4) Intermediate directory symlink / (6) Windows junction escaping root rejected
          const juncDir = path.join(secStaging.uploadsADir, "2026", "junc-escape");
          let createdJunc = false;
          try {
            fs.symlinkSync(outsideDir, juncDir, "junction");
            createdJunc = true;
          } catch (err: any) {
            if (err?.code === "EPERM" || err?.code === "EACCES") {
              recordSkip("29.4/29.6 Intermediate directory junction rejection", `OS denied junction (${err.code})`);
            } else {
              throw err;
            }
          }
          if (createdJunc) {
            assert.throws(
              () => resolveContainedSourceFile(secStaging.uploadsADir, "2026/junc-escape/secret.txt"),
              /symbolic link|reparse/i
            );
          }

          // (5) Leaf-file symlink pointing outside root rejected
          const leafSymPath = path.join(secStaging.uploadsADir, "2026", "06", "leaf-escape.webp");
          let createdLeafSym = false;
          try {
            fs.symlinkSync(outsideSecret, leafSymPath, "file");
            createdLeafSym = true;
          } catch (err: any) {
            if (err?.code === "EPERM" || err?.code === "EACCES") {
              recordSkip("29.5 Leaf-file symlink rejection", `OS denied file symlink (${err.code})`);
            } else {
              throw err;
            }
          }
          if (createdLeafSym) {
            assert.throws(
              () => resolveContainedSourceFile(secStaging.uploadsADir, "2026/06/leaf-escape.webp"),
              /symbolic link|reparse/i
            );
          }

          // (11) & (12) Source mutation between resolution & copy (and hash mismatch) fails closed
          const mutProvider = new MockStorageProvider();
          const mutCopier = new BlogMediaCopier(mutProvider);
          const mutPlanRes = resolveBlogMediaPlans({
            attachments: [
              {
                ID: 9901,
                post_author: 1,
                post_date: "2026-06-12 00:00:00",
                post_date_gmt: "2026-06-12 00:00:00",
                post_modified: "2026-06-12 00:00:00",
                post_modified_gmt: "2026-06-12 00:00:00",
                post_title: "Mutate Check",
                post_name: "mutate-check",
                post_excerpt: null,
                post_status: "inherit",
                post_type: "attachment",
                post_parent: 0,
                menu_order: 0,
                comment_status: "open",
                ping_status: "closed",
                guid: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/06/nested.webp",
                post_mime_type: "image/webp",
                post_content: null,
                content_length: 0,
                excerpt_length: 0,
              },
            ],
            postmeta: [
              { meta_id: 990101, post_id: 9901, meta_key: "_wp_attached_file", meta_value: "2026/06/nested.webp" },
            ],
            uploadsADir: secStaging.uploadsADir,
            uploadsBDir: secStaging.uploadsBDir,
          });
          // Tamper file content keeping or changing size after planning -> copyPlans must fail closed
          fs.writeFileSync(regNested, Buffer.from("tampered-same-length!!"));
          const mutCopyRes = await mutCopier.copyPlans(mutPlanRes.plans, { copyVariants: false });
          assert.equal(mutCopyRes.failedFiles, 1);
          assert.equal(mutPlanRes.plans[0].copyStatus, "FAILED");
          assert.equal(mutProvider.files.size, 0);

          // (14) Valid Installation B allowlisted file still accepted cleanly
          const bPlan = resolveBlogMediaPlans({
            attachments: [dataset.attachments.find((a) => a.ID === 901)!],
            postmeta: dataset.postmeta.filter((m) => m.post_id === 901),
            uploadsADir: secStaging.uploadsADir,
            uploadsBDir: secStaging.uploadsBDir,
          });
          assert.equal(bPlan.recoveredInstallationB, 1);
          assert.equal(bPlan.plans[0].sourceDisk, "installation_b_allowlisted");
        } finally {
          secStaging.cleanup();
          fs.rmSync(outsideDir, { recursive: true, force: true });
        }
      });

      // 30. BLK-04: All 14 interactive transactions in importer-destination use IMPORT_TRANSACTION_OPTIONS
      await testCase(30, "All 14 interactive Prisma transactions pass explicit IMPORT_TRANSACTION_OPTIONS (30s timeout, 10s maxWait)", () => {
        assert.equal(IMPORT_TRANSACTION_OPTIONS.timeout, 30000);
        assert.equal(IMPORT_TRANSACTION_OPTIONS.maxWait, 10000);
        const destSource = fs.readFileSync(
          path.resolve(process.cwd(), "scripts/wordpress-migration/importer-destination.ts"),
          "utf8"
        );
        const txCalls = destSource.match(/\$transaction\s*\(/g) ?? [];
        const txWithOpts = destSource.match(/IMPORT_TRANSACTION_OPTIONS\s*\)/g) ?? [];
        assert.equal(txCalls.length, 14, `Expected 14 $transaction calls, found ${txCalls.length}`);
        assert.equal(txWithOpts.length, 14, `Expected 14 transactions using IMPORT_TRANSACTION_OPTIONS, found ${txWithOpts.length}`);
      });

      // 31. HIGH-02 & BLK-04: Explicit target confirmation, batch-size cap, loopback rehearsal & secret non-leakage
      await testCase(31, "Remote apply requires exact --confirm-target & batchSize <= 20; parsed endpoint collision & loopback rules fail closed", () => {
        process.env.WP_DATABASE_URL = "mysql://wp_user:TopSecretPass!@srv1996.hstgr.io:3306/u232028417_geetablog";
        process.env.DATABASE_URL = "mysql://next_user:NextSecretPass!@82.25.121.78:3306/u232028417_Geeta_Next";
        process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";

        // Missing --confirm-target rejects remote apply without leaking password/URL
        const noTarget = validateApplyAuthorization(
          parseImporterCliArgs(["--apply", "--confirm-source", "wordpress-blog-a"])
        );
        assert.equal(noTarget.authorized, false);
        assert.ok(noTarget.reasons.some((r) => r.includes("--confirm-target")));
        assert.equal(noTarget.reasons.join(" ").includes("NextSecretPass!"), false);

        // Wrong host, wrong port, wrong database reject
        for (const badTarget of [
          "99.99.99.99:3306/u232028417_Geeta_Next",
          "82.25.121.78:3307/u232028417_Geeta_Next",
          "82.25.121.78:3306/wrong_db",
          "malformed-target",
        ]) {
          const resBad = validateApplyAuthorization(
            parseImporterCliArgs([
              "--apply",
              "--confirm-source", "wordpress-blog-a",
              "--confirm-target", badTarget,
            ])
          );
          assert.equal(resBad.authorized, false, `Expected rejection for bad target ${badTarget}`);
        }

        // Batch size > 20 rejects for remote target; batch size 15 + exact confirm-target passes
        const tooBigBatch = validateApplyAuthorization(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--confirm-target", "82.25.121.78:3306/u232028417_Geeta_Next",
            "--batch-size", "25",
          ])
        );
        assert.equal(tooBigBatch.authorized, false);
        assert.ok(tooBigBatch.reasons.some((r) => r.includes(`1..${MAX_REMOTE_BATCH_SIZE}`)));

        const validRemote = validateApplyAuthorization(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--confirm-target", "82.25.121.78:3306/u232028417_Geeta_Next",
            "--batch-size", "15",
          ])
        );
        assert.equal(validRemote.authorized, true);

        // Host case normalization matches cleanly
        process.env.DATABASE_URL = "mysql://next_user:NextSecretPass!@DB-Host.Example.com:3306/u232028417_Geeta_Next";
        const validCaseNorm = validateApplyAuthorization(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--confirm-target", "db-host.example.com:3306/u232028417_Geeta_Next",
          ])
        );
        assert.equal(validCaseNorm.authorized, true);

        // Same host/port/db with different credentials/query params rejects BEFORE destination connection
        process.env.WP_DATABASE_URL = "mysql://wp_ro:Pass1@shared.host:3306/same_db?ssl=true";
        process.env.DATABASE_URL = "mysql://next_rw:Pass2@SHARED.HOST:3306/same_db?connection_limit=5";
        const sameEndpoint = validateApplyAuthorization(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--confirm-target", "shared.host:3306/same_db",
          ])
        );
        assert.equal(sameEndpoint.authorized, false);
        assert.ok(sameEndpoint.reasons.some((r) => r.includes("never point to the same database endpoint")));

        // Loopback rehearsal allowed for expected DB; rejected for arbitrary local DB
        process.env.WP_DATABASE_URL = "mysql://wp_ro:Pass1@srv1996.hstgr.io:3306/u232028417_geetablog";
        process.env.DATABASE_URL = "mysql://local_u:LocalP@127.0.0.1:3307/u232028417_Geeta_Next";
        const validLoopback = validateApplyAuthorization(
          parseImporterCliArgs(["--apply", "--confirm-source", "wordpress-blog-a"])
        );
        assert.equal(validLoopback.authorized, true);

        process.env.DATABASE_URL = "mysql://local_u:LocalP@127.0.0.1:3307/unexpected_other_db";
        const badLoopbackDb = validateApplyAuthorization(
          parseImporterCliArgs(["--apply", "--confirm-source", "wordpress-blog-a"])
        );
        assert.equal(badLoopbackDb.authorized, false);
        restoreEnv();
      });

      // 32. BLK-04: Bounded, checkpointed batched parent linking (termTaxonomyParents & commentParents)
      await testCase(32, "Parent linking executes in bounded, deterministic, checkpointed batches cleanly", async () => {
        process.env.WP_DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
        process.env.DATABASE_URL = "mysql://local:p@127.0.0.1:3307/u232028417_Geeta_Next";
        process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";

        const multiDataset = createMockImporterDataset();
        // Add 2 more parent-linked categories & 2 more reply comments so parent linking spans >1 batch with batchSize=2
        multiDataset.terms.push(
          { term_id: 211, name: "Sub1", slug: "sub1", term_group: 0 },
          { term_id: 212, name: "Sub2", slug: "sub2", term_group: 0 },
          { term_id: 213, name: "Sub3", slug: "sub3", term_group: 0 }
        );
        multiDataset.termTaxonomy.push(
          { term_taxonomy_id: 111, term_id: 211, taxonomy: "category", description: "", parent: 10, count: 0 },
          { term_taxonomy_id: 112, term_id: 212, taxonomy: "category", description: "", parent: 10, count: 0 },
          { term_taxonomy_id: 113, term_id: 213, taxonomy: "category", description: "", parent: 999999, count: 0 } // absent parent safely handled
        );
        multiDataset.comments.push(
          {
            comment_ID: 411,
            comment_post_ID: 101,
            comment_author: "Reply 2",
            comment_author_url: "",
            comment_date_gmt: "2026-06-15 12:00:00",
            comment_content: "Reply 2",
            comment_approved: "1",
            comment_parent: 401,
            comment_type: "comment",
            user_id: 0,
          },
          {
            comment_ID: 412,
            comment_post_ID: 101,
            comment_author: "Reply 3",
            comment_author_url: "",
            comment_date_gmt: "2026-06-15 13:00:00",
            comment_content: "Reply 3",
            comment_approved: "1",
            comment_parent: 401,
            comment_type: "comment",
            user_id: 0,
          }
        );

        const dest = new MockBlogImportDestination();
        const taxParentBatchSizes: number[] = [];
        const commentParentBatchSizes: number[] = [];
        const origLinkTax = dest.linkTermTaxonomyParents.bind(dest);
        const origLinkComment = dest.linkCommentParents.bind(dest);
        dest.linkTermTaxonomyParents = async (rows, idMap, byType) => {
          taxParentBatchSizes.push(rows.length);
          return origLinkTax(rows, idMap, byType);
        };
        dest.linkCommentParents = async (rows, cMap) => {
          commentParentBatchSizes.push(rows.length);
          return origLinkComment(rows, cMap);
        };

        const res = await runBlogImport(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--batch-size", "2",
            "--uploads-a", staging.uploadsADir,
            "--uploads-b", staging.uploadsBDir,
          ]),
          {
            fetchDataset: async () => multiDataset,
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => dest,
            writeReportFile: false,
          }
        );

        assert.equal(res.report.applyResult?.status, "COMPLETED");
        assert.deepEqual(taxParentBatchSizes, [2, 2]); // 4 parented categories processed cleanly across 2 batches of 2
        assert.deepEqual(commentParentBatchSizes, [2, 1]); // 3 reply comments processed cleanly across 2 batches (2, 1)
        assert.equal(dest.termTaxonomies.get(111)?.parentId, "tt-100");
        assert.equal(dest.termTaxonomies.get(113)?.parentId, null);
        assert.equal(dest.comments.get(412)?.parentId, "comment-401");
        restoreEnv();
      });

      // 33. MED-01 & MED-02: Resume preserves/accumulates counts & errors; startRun runs BEFORE copyPlans; missing term parent skipped increments
      await testCase(33, "Resume accumulates counts & historical errors, run tracks media-copy failures, and missing parents increment skipped", async () => {
        process.env.WP_DATABASE_URL = "mysql://u:p@host1:3306/wp_blog";
        process.env.DATABASE_URL = "mysql://local:p@127.0.0.1:3307/u232028417_Geeta_Next";
        process.env.BLOG_IMPORT_ALLOW_WRITE = "YES";

        const orderLog: string[] = [];
        const dest = new MockBlogImportDestination();
        dest.failPostId = 2661;

        const origStartRun = dest.startRun.bind(dest);
        dest.startRun = async (params) => {
          orderLog.push("startRun");
          return origStartRun(params);
        };

        const provider = new MockStorageProvider();
        const origSave = provider.save.bind(provider);
        provider.save = async (key, bytes, mime) => {
          orderLog.push(`save:${key}`);
          return origSave(key, bytes, mime);
        };

        // Run #1: fails on post #2661
        const res1 = await runBlogImport(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--batch-size", "2",
            "--copy-media",
            "--uploads-a", staging.uploadsADir,
            "--uploads-b", staging.uploadsBDir,
          ]),
          {
            fetchDataset: async () => createMockImporterDataset(),
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => dest,
            createMediaCopier: () => new BlogMediaCopier(provider),
            writeReportFile: false,
          }
        );

        assert.equal(orderLog[0], "startRun", "Migration run must be created BEFORE media copying starts");
        assert.equal(res1.report.applyResult?.status, "PARTIAL");
        const run1Imported = res1.report.applyResult!.counts.recordsImported;
        assert.ok(run1Imported > 0);
        assert.equal(res1.report.applyResult?.counts.recordsFailed, 1);
        assert.equal(res1.report.applyResult?.errors.length, 1);

        // Run #2: repair post #2661, resume same run -> COMPLETED, prior errors kept & imported counts accumulated without double counting
        dest.failPostId = undefined;
        const res2 = await runBlogImport(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--batch-size", "2",
            "--resume-run", res1.report.applyResult!.runId,
            "--uploads-a", staging.uploadsADir,
            "--uploads-b", staging.uploadsBDir,
          ]),
          {
            fetchDataset: async () => createMockImporterDataset(),
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => dest,
            writeReportFile: false,
          }
        );
        assert.equal(res2.report.applyResult?.status, "COMPLETED");
        assert.equal(res2.report.applyResult?.counts.recordsFailed, 1, "Historical failed count preserved");
        assert.equal(res2.report.applyResult?.errors.length, 1, "Historical error record preserved");
        assert.ok(res2.report.applyResult!.counts.recordsImported > run1Imported, "Resumed session imports added onto prior count");

        // Verify media copy collision records error inside migration run telemetry
        const collisionDest = new MockBlogImportDestination();
        const tamperedProvider = new MockStorageProvider();
        const key901 = "blog-uploads/2026/01/MBA.webp.webp";
        await tamperedProvider.save(key901, Buffer.from("tampered"), "image/webp");
        const resMediaFail = await runBlogImport(
          parseImporterCliArgs([
            "--apply",
            "--confirm-source", "wordpress-blog-a",
            "--batch-size", "20",
            "--copy-media",
            "--uploads-a", staging.uploadsADir,
            "--uploads-b", staging.uploadsBDir,
          ]),
          {
            fetchDataset: async () => createMockImporterDataset(),
            preflightDestination: async () => deployedPreflightMock(),
            createDestination: () => collisionDest,
            createMediaCopier: () => new BlogMediaCopier(tamperedProvider),
            writeReportFile: false,
          }
        );
        assert.equal(resMediaFail.report.applyResult?.status, "PARTIAL");
        assert.ok(resMediaFail.report.applyResult?.errors.some((e) => e.phase === "mediaCopy" && e.wpId === 901));

        // Verify upsertTermTaxonomiesBatch increments skipped when taxonomyId or termId absent
        const skipRes = await dest.upsertTermTaxonomiesBatch(
          [
            {
              wpTermTaxonomyId: 999,
              wpTermId: 999999,
              taxonomyType: "category",
              description: null,
              wpParentTermId: null,
              count: 0,
              seoTitle: null,
              seoDescription: null,
            },
          ],
          new Map([["category", "tax-category"]]),
          new Map()
        );
        assert.equal(skipRes.skipped, 1);
        restoreEnv();
      });
    } finally {
      staging.cleanup();
      restoreEnv();
    }

    console.log(
      `\n[+] All ${results.length}/${results.length} WordPress blog importer tests passed (${skippedChecks.length} OS-restricted symlink check(s) skipped)!`
    );
    if (skippedChecks.length > 0) {
      for (const s of skippedChecks) {
        console.log(`    [SKIP DETAIL] ${s.name}: ${s.reason}`);
      }
    }
  } finally {
    restoreEnv();
  }
}

runImporterTests().catch((err) => {
  console.error("[-] Importer test suite failed:", err);
  process.exitCode = 1;
});
