import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { BlogMigrationStatus } from "@prisma/client";
import type { StorageMetadata, StorageProvider, StorageSaveResult, StreamResult } from "../../../src/server/media/provider";
import { ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS } from "../importer-config";
import type {
  BlogImportDestination,
  MigrationRecordError,
  MigrationRunCheckpoint,
  MigrationWriteCounts,
} from "../importer-destination";
import type { WordPressImporterDataset } from "../importer-source";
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
} from "../importer-transform";

export function createTempMediaStagingFixture(): {
  rootDir: string;
  uploadsADir: string;
  uploadsBDir: string;
  cleanup: () => void;
} {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "gu-blog-importer-test-"));
  const uploadsADir = path.join(rootDir, "wp-a-uploads", "uploads");
  const uploadsBDir = path.join(rootDir, "wp-b-uploads", "uploads");
  fs.mkdirSync(uploadsADir, { recursive: true });
  fs.mkdirSync(uploadsBDir, { recursive: true });

  const writeFileRel = (base: string, rel: string, content: string | Buffer) => {
    const abs = path.join(base, ...rel.split("/"));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  };

  // Standard Disk A image + derivatives + -scaled case (matching #65 style)
  writeFileRel(uploadsADir, "2024/03/photo-1448932223592-d1fc686e76ea-scaled.jpg", Buffer.from("scaled-primary-bytes-65"));
  writeFileRel(uploadsADir, "2024/03/photo-1448932223592-d1fc686e76ea.jpg", Buffer.from("unscaled-original-bytes-65"));
  writeFileRel(uploadsADir, "2024/03/photo-1448932223592-d1fc686e76ea-300x200.jpg", Buffer.from("deriv-300x200-65"));
  writeFileRel(uploadsADir, "2024/03/photo-1448932223592-d1fc686e76ea-scaled-768x512.jpg", Buffer.from("deriv-scaled-768x512-65"));

  // Allowlisted Installation B asset + derivative (absent from Disk A)
  const allowlistedRel = ALLOWLISTED_INSTALLATION_B_PRIMARY_PATHS[0]; // "2026/01/MBA.webp.webp"
  writeFileRel(uploadsBDir, allowlistedRel, Buffer.from("recovered-b-mba-webp-bytes"));
  writeFileRel(uploadsBDir, "2026/01/MBA-300x200.webp", Buffer.from("recovered-b-mba-deriv-300x200"));

  // Non-allowlisted file on Disk B (must NEVER be recovered!)
  writeFileRel(uploadsBDir, "2026/01/unapproved-secret.jpg", Buffer.from("not-allowlisted-on-b"));

  // High-risk files present on disk that must NEVER be resolved/copied
  writeFileRel(uploadsADir, "terbyf3s2dvl.php", Buffer.from("<?php echo 'evil'; ?>"));
  writeFileRel(uploadsBDir, "terbyf3s2dvl.php", Buffer.from("<?php echo 'evil-b'; ?>"));

  return {
    rootDir,
    uploadsADir,
    uploadsBDir,
    cleanup: () => fs.rmSync(rootDir, { recursive: true, force: true }),
  };
}

export function createMockImporterDataset(): WordPressImporterDataset {
  const faqSerialized =
    'a:2:{i:0;a:2:{s:8:"question";s:23:"What is B.Tech tuition?";s:6:"answer";s:33:"Refer to the official fee portal.";}i:1;a:2:{s:8:"question";s:22:"Are hostels available?";s:6:"answer";s:31:"Yes, separate hostels for boys.";}}';

  const scaledMetaSerialized =
    'a:6:{s:5:"width";i:2560;s:6:"height";i:1707;s:4:"file";s:50:"2024/03/photo-1448932223592-d1fc686e76ea-scaled.jpg";s:8:"filesize";i:23;s:5:"sizes";a:2:{s:6:"medium";a:4:{s:4:"file";s:42:"photo-1448932223592-d1fc686e76ea-300x200.jpg";s:5:"width";i:300;s:6:"height";i:200;s:9:"mime-type";s:10:"image/jpeg";}s:12:"medium_large";a:4:{s:4:"file";s:49:"photo-1448932223592-d1fc686e76ea-scaled-768x512.jpg";s:5:"width";i:768;s:6:"height";i:512;s:9:"mime-type";s:10:"image/jpeg";}}s:14:"original_image";s:34:"photo-1448932223592-d1fc686e76ea.jpg";}';

  const bRecoverMetaSerialized =
    'a:5:{s:5:"width";i:1200;s:6:"height";i:800;s:4:"file";s:20:"2026/01/MBA.webp.webp";s:8:"filesize";i:26;s:5:"sizes";a:1:{s:6:"medium";a:4:{s:4:"file";s:15:"MBA-300x200.webp";s:5:"width";i:300;s:6:"height";i:200;s:9:"mime-type";s:10:"image/webp";}}}';

  return {
    sourceLabel: "wordpress-blog-a",
    tablePrefix: "jnub_",
    detectedTables: [
      "jnub_posts",
      "jnub_postmeta",
      "jnub_terms",
      "jnub_term_taxonomy",
      "jnub_term_relationships",
      "jnub_termmeta",
      "jnub_users",
      "jnub_usermeta",
      "jnub_comments",
      "jnub_commentmeta",
      "jnub_options",
    ],
    allPostsSummary: [
      { ID: 101, post_type: "post", post_status: "publish", post_parent: 0, post_title: "Published B.Tech Guide", post_name: "published-btech-guide" },
      { ID: 2062, post_type: "post", post_status: "draft", post_parent: 0, post_title: "", post_name: "" },
      { ID: 2661, post_type: "post", post_status: "draft", post_parent: 0, post_title: "AI Careers & Admissions!", post_name: "" },
      { ID: 2611, post_type: "post", post_status: "draft", post_parent: 0, post_title: "Named Zero-Date Draft", post_name: "named-zero-date-draft" },
      { ID: 3225, post_type: "post", post_status: "auto-draft", post_parent: 0, post_title: "Auto Draft", post_name: "" },
      { ID: 500, post_type: "page", post_status: "publish", post_parent: 0, post_title: "Privacy Policy", post_name: "privacy-policy" },
      { ID: 600, post_type: "acf-field-group", post_status: "publish", post_parent: 0, post_title: "Blog FAQs", post_name: "group_blog_faqs" },
      { ID: 65, post_type: "attachment", post_status: "inherit", post_parent: 101, post_title: "Scaled Image", post_name: "scaled-image" },
      { ID: 901, post_type: "attachment", post_status: "inherit", post_parent: 101, post_title: "MBA Hero", post_name: "mba-hero" },
      { ID: 2386, post_type: "attachment", post_status: "inherit", post_parent: 0, post_title: "Missing Legacy Media", post_name: "missing-legacy" },
      { ID: 999, post_type: "revision", post_status: "inherit", post_parent: 101, post_title: "Published B.Tech Guide", post_name: "101-revision-v1" },
      { ID: 1000, post_type: "revision", post_status: "inherit", post_parent: 101, post_title: "Published B.Tech Guide", post_name: "101-autosave-v1" },
      { ID: 1001, post_type: "revision", post_status: "inherit", post_parent: 500, post_title: "Page Revision (excluded)", post_name: "500-revision-v1" },
    ],
    editorialPosts: [
      {
        ID: 101,
        post_author: 1,
        post_date: "2025-11-15 10:00:00",
        post_date_gmt: "2025-11-15 04:30:00",
        post_modified: "2025-11-20 12:00:00",
        post_modified_gmt: "2025-11-20 06:30:00",
        post_title: "Published B.Tech Guide",
        post_name: "published-btech-guide",
        post_excerpt: "Overview of B.Tech admissions at Geeta University.",
        post_status: "publish",
        post_type: "post",
        post_parent: 0,
        menu_order: 0,
        comment_status: "open",
        ping_status: "closed",
        guid: "https://geetauniversity.edu.in/blog/?p=101",
        post_mime_type: "",
        post_content:
          '<!-- wp:paragraph --><p>Welcome [faq_accordion]!</p><!-- /wp:paragraph --><script>alert(1)</script><p onclick="steal()">Link</p>',
        content_length: 124,
        excerpt_length: 49,
      },
      {
        ID: 2062,
        post_author: 1,
        post_date: "0000-00-00 00:00:00",
        post_date_gmt: "0000-00-00 00:00:00",
        post_modified: "2025-10-10 09:00:00",
        post_modified_gmt: "2025-10-10 03:30:00",
        post_title: "",
        post_name: "",
        post_excerpt: "",
        post_status: "draft",
        post_type: "post",
        post_parent: 0,
        menu_order: 0,
        comment_status: "open",
        ping_status: "open",
        guid: "https://geetauniversity.edu.in/blog/?p=2062",
        post_mime_type: "",
        post_content: "<p>Draft body</p>",
        content_length: 17,
        excerpt_length: 0,
      },
      {
        ID: 2661,
        post_author: 1,
        post_date: "0000-00-00 00:00:00",
        post_date_gmt: "0000-00-00 00:00:00",
        post_modified: "2025-11-01 09:00:00",
        post_modified_gmt: "2025-11-01 03:30:00",
        post_title: "AI Careers & Admissions!",
        post_name: "",
        post_excerpt: null,
        post_status: "draft",
        post_type: "post",
        post_parent: 0,
        menu_order: 0,
        comment_status: "open",
        ping_status: "open",
        guid: "https://geetauniversity.edu.in/blog/?p=2661",
        post_mime_type: "",
        post_content: "<p>Draft with title only.</p>",
        content_length: 29,
        excerpt_length: 0,
      },
      {
        ID: 2611,
        post_author: 1,
        post_date: "0000-00-00 00:00:00",
        post_date_gmt: "0000-00-00 00:00:00",
        post_modified: "2025-11-02 09:00:00",
        post_modified_gmt: "2025-11-02 03:30:00",
        post_title: "Named Zero-Date Draft",
        post_name: "named-zero-date-draft",
        post_excerpt: null,
        post_status: "draft",
        post_type: "post",
        post_parent: 0,
        menu_order: 0,
        comment_status: "closed",
        ping_status: "closed",
        guid: "https://geetauniversity.edu.in/blog/?p=2611",
        post_mime_type: "",
        post_content: "<p>Named zero date draft.</p>",
        content_length: 29,
        excerpt_length: 0,
      },
    ],
    attachments: [
      {
        ID: 65,
        post_author: 1,
        post_date: "2024-03-01 10:00:00",
        post_date_gmt: "2024-03-01 04:30:00",
        post_modified: "2024-03-01 10:00:00",
        post_modified_gmt: "2024-03-01 04:30:00",
        post_title: "Scaled Image",
        post_name: "scaled-image",
        post_excerpt: "Campus students",
        post_status: "inherit",
        post_type: "attachment",
        post_parent: 101,
        menu_order: 0,
        comment_status: "open",
        ping_status: "closed",
        guid: "https://geetauniversity.edu.in/blog/wp-content/uploads/2024/03/photo-1448932223592-d1fc686e76ea-scaled.jpg",
        post_mime_type: "image/jpeg",
        post_content: "Student photo description",
        content_length: 25,
        excerpt_length: 15,
      },
      {
        ID: 901,
        post_author: 1,
        post_date: "2026-01-15 10:00:00",
        post_date_gmt: "2026-01-15 04:30:00",
        post_modified: "2026-01-15 10:00:00",
        post_modified_gmt: "2026-01-15 04:30:00",
        post_title: "MBA Hero",
        post_name: "mba-hero",
        post_excerpt: null,
        post_status: "inherit",
        post_type: "attachment",
        post_parent: 101,
        menu_order: 0,
        comment_status: "open",
        ping_status: "closed",
        guid: "https://geetauniversity.edu.in/blog/wp-content/uploads/2026/01/MBA.webp.webp",
        post_mime_type: "image/webp",
        post_content: null,
        content_length: 0,
        excerpt_length: 0,
      },
      {
        ID: 2386,
        post_author: 1,
        post_date: "2025-02-01 10:00:00",
        post_date_gmt: "2025-02-01 04:30:00",
        post_modified: "2025-02-01 10:00:00",
        post_modified_gmt: "2025-02-01 04:30:00",
        post_title: "Missing Legacy Media",
        post_name: "missing-legacy",
        post_excerpt: null,
        post_status: "inherit",
        post_type: "attachment",
        post_parent: 0,
        menu_order: 0,
        comment_status: "open",
        ping_status: "closed",
        guid: "https://geetauniversity.edu.in/blog/wp-content/uploads/2025/02/gone.png",
        post_mime_type: "image/png",
        post_content: null,
        content_length: 0,
        excerpt_length: 0,
      },
    ],
    revisions: [
      {
        ID: 999,
        post_author: 1,
        post_date: "2025-11-15 09:00:00",
        post_date_gmt: "2025-11-15 03:30:00",
        post_modified: "2025-11-15 09:00:00",
        post_modified_gmt: "2025-11-15 03:30:00",
        post_title: "Published B.Tech Guide",
        post_name: "101-revision-v1",
        post_excerpt: "",
        post_content: "<p>v1</p>",
        post_status: "inherit",
        post_type: "revision",
        post_parent: 101,
      },
      {
        ID: 1000,
        post_author: 1,
        post_date: "2025-11-16 09:00:00",
        post_date_gmt: "2025-11-16 03:30:00",
        post_modified: "2025-11-16 09:00:00",
        post_modified_gmt: "2025-11-16 03:30:00",
        post_title: "Published B.Tech Guide",
        post_name: "101-autosave-v1",
        post_excerpt: "",
        post_content: "<p>autosave</p>",
        post_status: "inherit",
        post_type: "revision",
        post_parent: 101,
      },
      {
        ID: 1001,
        post_author: 1,
        post_date: "2025-11-16 10:00:00",
        post_date_gmt: "2025-11-16 04:30:00",
        post_modified: "2025-11-16 10:00:00",
        post_modified_gmt: "2025-11-16 04:30:00",
        post_title: "Page Revision",
        post_name: "500-revision-v1",
        post_excerpt: "",
        post_content: "<p>should be excluded</p>",
        post_status: "inherit",
        post_type: "revision",
        post_parent: 500,
      },
    ],
    postmeta: [
      { meta_id: 1, post_id: 101, meta_key: "_thumbnail_id", meta_value: "65" },
      { meta_id: 2, post_id: 101, meta_key: "_post_faqs", meta_value: faqSerialized },
      { meta_id: 3, post_id: 101, meta_key: "rank_math_title", meta_value: "B.Tech Guide 2026 | Geeta University" },
      { meta_id: 4, post_id: 101, meta_key: "rank_math_description", meta_value: "Comprehensive B.Tech admissions guide." },
      { meta_id: 5, post_id: 101, meta_key: "rank_math_primary_category", meta_value: "10" },
      { meta_id: 6, post_id: 101, meta_key: "rank_math_og_content_image", meta_value: "a:1:{i:0;s:9:\"secretimg\";}" },
      { meta_id: 7, post_id: 101, meta_key: "rank_math_robots", meta_value: "a:1:{i:0;s:7:\"noindex\";}" },
      { meta_id: 8, post_id: 2661, meta_key: "rank_math_primary_category", meta_value: "999" },
      { meta_id: 9, post_id: 2661, meta_key: "_thumbnail_id", meta_value: "77777" },
      { meta_id: 10, post_id: 65, meta_key: "_wp_attached_file", meta_value: "2024/03/photo-1448932223592-d1fc686e76ea-scaled.jpg" },
      { meta_id: 11, post_id: 65, meta_key: "_wp_attachment_metadata", meta_value: scaledMetaSerialized },
      { meta_id: 12, post_id: 65, meta_key: "_wp_attachment_image_alt", meta_value: "Campus Alt" },
      { meta_id: 13, post_id: 901, meta_key: "_wp_attached_file", meta_value: "2026/01/MBA.webp.webp" },
      { meta_id: 14, post_id: 901, meta_key: "_wp_attachment_metadata", meta_value: bRecoverMetaSerialized },
      { meta_id: 15, post_id: 2386, meta_key: "_wp_attached_file", meta_value: "2025/02/gone.png" },
      { meta_id: 16, post_id: 500, meta_key: "_wp_page_template", meta_value: "default" },
    ],
    terms: [
      { term_id: 10, name: "Engineering", slug: "engineering", term_group: 0 },
      { term_id: 11, name: "Computer Science", slug: "computer-science", term_group: 0 },
      { term_id: 20, name: "BTech", slug: "btech", term_group: 0 },
      { term_id: 30, name: "Internal Schema", slug: "internal-schema", term_group: 0 },
    ],
    termTaxonomy: [
      { term_taxonomy_id: 100, term_id: 10, taxonomy: "category", description: "Engineering blogs", parent: 0, count: 1 },
      { term_taxonomy_id: 101, term_id: 11, taxonomy: "category", description: "CSE subtopic", parent: 10, count: 0 },
      { term_taxonomy_id: 200, term_id: 20, taxonomy: "post_tag", description: "", parent: 0, count: 1 },
      { term_taxonomy_id: 300, term_id: 30, taxonomy: "rank_math_schema_template", description: "Ignored CPT schema", parent: 0, count: 0 },
    ],
    termRelationships: [
      { object_id: 101, term_taxonomy_id: 100, term_order: 0 },
      { object_id: 101, term_taxonomy_id: 200, term_order: 1 },
      { object_id: 2661, term_taxonomy_id: 101, term_order: 0 },
      { object_id: 500, term_taxonomy_id: 100, term_order: 0 },
    ],
    termmeta: [
      { meta_id: 51, term_id: 10, meta_key: "rank_math_title", meta_value: "Engineering Articles" },
      { meta_id: 52, term_id: 30, meta_key: "ignored_key", meta_value: "ignored_val" },
    ],
    users: [
      {
        ID: 1,
        user_login: "guadmin",
        user_nicename: "gu",
        user_url: "http://localhost/jnu-blog",
        display_name: "GU",
        user_registered: "2024-01-01 00:00:00",
      },
    ],
    usermeta: [
      { user_id: 1, meta_key: "first_name", meta_value: "Geeta" },
      { user_id: 1, meta_key: "last_name", meta_value: "University" },
      { user_id: 1, meta_key: "description", meta_value: "Editorial team" },
      { user_id: 1, meta_key: "jnub_capabilities", meta_value: 'a:1:{s:13:"administrator";b:1;}' },
    ],
    comments: [
      {
        comment_ID: 401,
        comment_post_ID: 101,
        comment_author: "Aarav Sharma",
        comment_author_url: "https://aarav.example.com",
        comment_content: "Helpful article!",
        comment_date_gmt: "2025-11-18 05:30:00",
        comment_approved: "1",
        comment_type: "comment",
        comment_parent: 0,
        user_id: 0,
      },
      {
        comment_ID: 402,
        comment_post_ID: 101,
        comment_author: "Priya Verma",
        comment_author_url: "",
        comment_content: "Awaiting moderation reply",
        comment_date_gmt: "2025-11-19 05:30:00",
        comment_approved: "0",
        comment_type: "",
        comment_parent: 401,
        user_id: 0,
      },
    ],
    allCommentsSummary: [
      { comment_ID: 401, comment_approved: "1", comment_type: "comment" },
      { comment_ID: 402, comment_approved: "0", comment_type: "" },
      { comment_ID: 403, comment_approved: "trash", comment_type: "comment" },
      { comment_ID: 404, comment_approved: "spam", comment_type: "comment" },
      { comment_ID: 405, comment_approved: "1", comment_type: "pingback" },
      { comment_ID: 406, comment_approved: "1", comment_type: "trackback" },
    ],
    commentmeta: [
      { meta_id: 81, comment_id: 401, meta_key: "rating", meta_value: "5" },
      { meta_id: 82, comment_id: 403, meta_key: "_wp_trash_meta_status", meta_value: "1" },
    ],
    options: [
      { option_name: "siteurl", option_value: "https://geetauniversity.edu.in/blog" },
      { option_name: "home", option_value: "https://geetauniversity.edu.in/blog" },
      { option_name: "blogname", option_value: "Geeta University Blog" },
      { option_name: "blogdescription", option_value: "Insights and Campus Stories" },
      { option_name: "posts_per_page", option_value: "120" },
    ],
  };
}

export class MockStorageProvider implements StorageProvider {
  readonly driver = "local" as const;
  readonly files = new Map<string, { bytes: Buffer; mimeType: string; sha256: string }>();

  async save(key: string, bytes: Buffer, mimeType: string): Promise<StorageSaveResult> {
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const copy = Buffer.from(bytes);
    this.files.set(key, { bytes: copy, mimeType, sha256 });
    return {
      key,
      url: `/api/media/local?key=${encodeURIComponent(key)}`,
      sizeBytes: copy.byteLength,
      sha256,
    };
  }

  async read(key: string): Promise<Buffer> {
    const entry = this.files.get(key);
    if (!entry) throw new Error(`Missing mock storage file: ${key}`);
    return Buffer.from(entry.bytes);
  }

  async readStream(): Promise<StreamResult> {
    throw new Error("Not implemented in MockStorageProvider");
  }

  async exists(key: string): Promise<boolean> {
    return this.files.has(key);
  }

  async delete(key: string): Promise<void> {
    this.files.delete(key);
  }

  getPublicUrl(key: string): string {
    return `/api/media/local?key=${encodeURIComponent(key)}`;
  }

  getPhysicalPath(key: string): string {
    return `/mock/${key}`;
  }

  async getMetadata(key: string): Promise<StorageMetadata | null> {
    const entry = this.files.get(key);
    if (!entry) return null;
    return { sizeBytes: entry.bytes.byteLength, mimeType: entry.mimeType, sha256: entry.sha256 };
  }

  async verifyIntegrity(key: string, expectedSize?: number, expectedSha256?: string) {
    const entry = this.files.get(key);
    if (!entry) return { valid: false, reason: "Missing" };
    if (expectedSize !== undefined && entry.bytes.byteLength !== expectedSize) {
      return { valid: false, reason: "Size mismatch", sizeBytes: entry.bytes.byteLength, sha256: entry.sha256 };
    }
    if (expectedSha256 && entry.sha256 !== expectedSha256) {
      return { valid: false, reason: "SHA mismatch", sizeBytes: entry.bytes.byteLength, sha256: entry.sha256 };
    }
    return { valid: true, sizeBytes: entry.bytes.byteLength, sha256: entry.sha256 };
  }
}

export class MockBlogImportDestination implements BlogImportDestination {
  readonly kind = "mock-memory";
  readonly authors = new Map<number, TransformAuthorRecord & { id: string }>();
  readonly media = new Map<number, TransformMediaRecord & { id: string }>();
  readonly taxonomies = new Map<string, TransformTaxonomyRecord & { id: string }>();
  readonly terms = new Map<number, TransformTermRecord & { id: string }>();
  readonly termMeta = new Map<number, TransformTermMetaRecord & { id: string }>();
  readonly termTaxonomies = new Map<number, TransformTermTaxonomyRecord & { id: string; parentId: string | null }>();
  readonly posts = new Map<number, TransformPostRecord & { id: string }>();
  readonly postTaxonomies = new Map<string, TransformPostTaxonomyRecord>();
  readonly postMeta = new Map<number, TransformPostMetaRecord & { id: string }>();
  readonly revisions = new Map<number, TransformPostRevisionRecord & { id: string }>();
  readonly comments = new Map<number, TransformCommentRecord & { id: string; parentId: string | null }>();
  readonly commentMeta = new Map<number, TransformCommentMetaRecord & { id: string }>();
  settings: TransformSettingsRecord | null = null;
  readonly runs = new Map<
    string,
    {
      id: string;
      status: BlogMigrationStatus;
      sourceIdentifier: string;
      checkpoint: MigrationRunCheckpoint;
      counts: MigrationWriteCounts;
      errors: MigrationRecordError[];
    }
  >();
  private runCounter = 0;
  failPostId?: number;

  async startRun(params: {
    resumeRunId?: string;
    mode: string;
    sourceIdentifier: string;
    wpTablePrefix: string;
    recordsExamined: number;
    summary: Record<string, unknown>;
  }) {
    if (params.resumeRunId) {
      const existing = this.runs.get(params.resumeRunId);
      if (!existing) throw new Error(`Missing run ${params.resumeRunId}`);
      if (existing.sourceIdentifier !== params.sourceIdentifier) {
        throw new Error(`Cannot resume run "${params.resumeRunId}": source mismatch.`);
      }
      existing.status = "RUNNING";
      return {
        runId: existing.id,
        checkpoint: {
          completedPhases: [...existing.checkpoint.completedPhases],
          phaseCursors: { ...existing.checkpoint.phaseCursors },
        },
        counts: {
          ...existing.counts,
          recordsExamined: params.recordsExamined,
        },
        errors: existing.errors.map((e) => ({ ...e })),
        isResume: true,
      };
    }
    const id = `mock-run-${++this.runCounter}`;
    const checkpoint: MigrationRunCheckpoint = { completedPhases: [], phaseCursors: {} };
    const counts: MigrationWriteCounts = {
      recordsExamined: params.recordsExamined,
      recordsImported: 0,
      recordsUpdated: 0,
      recordsSkipped: 0,
      recordsFailed: 0,
    };
    this.runs.set(id, {
      id,
      status: "RUNNING",
      sourceIdentifier: params.sourceIdentifier,
      checkpoint,
      counts: { ...counts },
      errors: [],
    });
    return { runId: id, checkpoint, counts, errors: [], isResume: false };
  }

  async saveCheckpoint(
    runId: string,
    checkpoint: MigrationRunCheckpoint,
    counts: MigrationWriteCounts,
    errors: MigrationRecordError[]
  ) {
    const r = this.runs.get(runId);
    if (r) {
      r.checkpoint = {
        completedPhases: [...checkpoint.completedPhases],
        phaseCursors: { ...checkpoint.phaseCursors },
      };
      r.counts = { ...counts };
      r.errors = [...errors];
    }
  }

  async finalizeRun(params: {
    runId: string;
    status: BlogMigrationStatus;
    counts: MigrationWriteCounts;
    checkpoint: MigrationRunCheckpoint;
    summary: Record<string, unknown>;
    warnings: unknown[];
    errors: MigrationRecordError[];
  }) {
    const r = this.runs.get(params.runId);
    if (r) {
      r.status = params.status;
      r.counts = { ...params.counts };
      r.checkpoint = {
        completedPhases: [...params.checkpoint.completedPhases],
        phaseCursors: { ...params.checkpoint.phaseCursors },
      };
      r.errors = [...params.errors];
    }
  }

  async upsertAuthorsBatch(rows: TransformAuthorRecord[]) {
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    for (const r of rows) {
      const id = `author-${r.wpUserId}`;
      if (this.authors.has(r.wpUserId)) updated++;
      else created++;
      this.authors.set(r.wpUserId, { ...r, id });
      idMap.set(r.wpUserId, id);
    }
    return { created, updated, idMap };
  }

  async upsertMediaBatch(rows: TransformMediaRecord[]) {
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    for (const r of rows) {
      const id = `media-${r.wpAttachmentId}`;
      if (this.media.has(r.wpAttachmentId)) updated++;
      else created++;
      this.media.set(r.wpAttachmentId, { ...r, id });
      idMap.set(r.wpAttachmentId, id);
    }
    return { created, updated, idMap };
  }

  async upsertTaxonomiesBatch(rows: TransformTaxonomyRecord[]) {
    const idMap = new Map<string, string>();
    let created = 0;
    let updated = 0;
    for (const r of rows) {
      const id = `tax-${r.key}`;
      if (this.taxonomies.has(r.key)) updated++;
      else created++;
      this.taxonomies.set(r.key, { ...r, id });
      idMap.set(r.key, id);
    }
    return { created, updated, idMap };
  }

  async upsertTermsBatch(rows: TransformTermRecord[]) {
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    for (const r of rows) {
      const id = `term-${r.wpTermId}`;
      if (this.terms.has(r.wpTermId)) updated++;
      else created++;
      this.terms.set(r.wpTermId, { ...r, id });
      idMap.set(r.wpTermId, id);
    }
    return { created, updated, idMap };
  }

  async upsertTermMetaBatch(rows: TransformTermMetaRecord[], termIdMap: Map<number, string>) {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!termIdMap.has(r.wpTermId)) {
        skipped++;
        continue;
      }
      if (this.termMeta.has(r.wpMetaId)) updated++;
      else created++;
      this.termMeta.set(r.wpMetaId, { ...r, id: `tm-${r.wpMetaId}` });
    }
    return { created, updated, skipped };
  }

  async upsertTermTaxonomiesBatch(
    rows: TransformTermTaxonomyRecord[],
    taxonomyIdMap: Map<string, string>,
    termIdMap: Map<number, string>
  ) {
    const idMap = new Map<number, string>();
    const idByTypeAndTerm = new Map<string, string>();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!taxonomyIdMap.has(r.taxonomyType) || !termIdMap.has(r.wpTermId)) {
        skipped++;
        continue;
      }
      const id = `tt-${r.wpTermTaxonomyId}`;
      if (this.termTaxonomies.has(r.wpTermTaxonomyId)) updated++;
      else created++;
      this.termTaxonomies.set(r.wpTermTaxonomyId, { ...r, id, parentId: null });
      idMap.set(r.wpTermTaxonomyId, id);
      idByTypeAndTerm.set(`${r.taxonomyType}::${r.wpTermId}`, id);
    }
    return { created, updated, skipped, idMap, idByTypeAndTerm };
  }

  async linkTermTaxonomyParents(
    rows: TransformTermTaxonomyRecord[],
    idMap: Map<number, string>,
    idByTypeAndTerm: Map<string, string>
  ) {
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (r.wpParentTermId === null) continue;
      const entry = this.termTaxonomies.get(r.wpTermTaxonomyId);
      const childId = idMap.get(r.wpTermTaxonomyId);
      if (!entry || !childId) {
        skipped++;
        continue;
      }
      const parentId = idByTypeAndTerm.get(`${r.taxonomyType}::${r.wpParentTermId}`) ?? null;
      if (parentId && childId !== parentId) {
        entry.parentId = parentId;
        updated++;
      }
    }
    return { created: 0, updated, skipped };
  }

  async upsertPostsBatch(rows: TransformPostRecord[]) {
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    for (const r of rows) {
      if (this.failPostId === r.wpPostId) {
        throw new Error(`Simulated persistent failure on post #${r.wpPostId}`);
      }
      const id = `post-${r.wpPostId}`;
      if (this.posts.has(r.wpPostId)) updated++;
      else created++;
      this.posts.set(r.wpPostId, { ...r, id });
      idMap.set(r.wpPostId, id);
    }
    return { created, updated, idMap };
  }

  async upsertPostTaxonomiesBatch(
    rows: TransformPostTaxonomyRecord[],
    postIdMap: Map<number, string>,
    termTaxonomyIdMap: Map<number, string>
  ) {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!postIdMap.has(r.wpPostId) || !termTaxonomyIdMap.has(r.wpTermTaxonomyId)) {
        skipped++;
        continue;
      }
      const key = `${r.wpPostId}::${r.wpTermTaxonomyId}`;
      if (this.postTaxonomies.has(key)) updated++;
      else created++;
      this.postTaxonomies.set(key, { ...r });
    }
    return { created, updated, skipped };
  }

  async upsertPostMetaBatch(rows: TransformPostMetaRecord[], postIdMap: Map<number, string>) {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!postIdMap.has(r.wpPostId)) {
        skipped++;
        continue;
      }
      if (this.postMeta.has(r.wpMetaId)) updated++;
      else created++;
      this.postMeta.set(r.wpMetaId, { ...r, id: `pm-${r.wpMetaId}` });
    }
    return { created, updated, skipped };
  }

  async upsertRevisionsBatch(rows: TransformPostRevisionRecord[], postIdMap: Map<number, string>) {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!postIdMap.has(r.wpParentPostId)) {
        skipped++;
        continue;
      }
      if (this.revisions.has(r.wpRevisionId)) updated++;
      else created++;
      this.revisions.set(r.wpRevisionId, { ...r, id: `rev-${r.wpRevisionId}` });
    }
    return { created, updated, skipped };
  }

  async upsertCommentsBatch(rows: TransformCommentRecord[], postIdMap: Map<number, string>) {
    const idMap = new Map<number, string>();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!postIdMap.has(r.wpPostId)) {
        skipped++;
        continue;
      }
      const id = `comment-${r.wpCommentId}`;
      if (this.comments.has(r.wpCommentId)) updated++;
      else created++;
      this.comments.set(r.wpCommentId, { ...r, id, parentId: null });
      idMap.set(r.wpCommentId, id);
    }
    return { created, updated, skipped, idMap };
  }

  async linkCommentParents(rows: TransformCommentRecord[], commentIdMap: Map<number, string>) {
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (r.wpParentCommentId === null) continue;
      const entry = this.comments.get(r.wpCommentId);
      const childId = commentIdMap.get(r.wpCommentId);
      if (!entry || !childId) {
        skipped++;
        continue;
      }
      const parentId = commentIdMap.get(r.wpParentCommentId) ?? null;
      if (parentId && childId !== parentId) {
        entry.parentId = parentId;
        updated++;
      }
    }
    return { created: 0, updated, skipped };
  }

  async upsertCommentMetaBatch(rows: TransformCommentMetaRecord[], commentIdMap: Map<number, string>) {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!commentIdMap.has(r.wpCommentId)) {
        skipped++;
        continue;
      }
      if (this.commentMeta.has(r.wpMetaId)) updated++;
      else created++;
      this.commentMeta.set(r.wpMetaId, { ...r, id: `cm-${r.wpMetaId}` });
    }
    return { created, updated, skipped };
  }

  async upsertSettings(settings: TransformSettingsRecord) {
    const existed = this.settings !== null;
    this.settings = { ...settings };
    return existed ? { created: 0, updated: 1 } : { created: 1, updated: 0 };
  }

  async loadExistingIdMaps() {
    const authorIdMap = new Map<number, string>();
    for (const [k, v] of this.authors.entries()) authorIdMap.set(k, v.id);
    const mediaIdMap = new Map<number, string>();
    for (const [k, v] of this.media.entries()) mediaIdMap.set(k, v.id);
    const taxonomyIdMap = new Map<string, string>();
    for (const [k, v] of this.taxonomies.entries()) taxonomyIdMap.set(k, v.id);
    const termIdMap = new Map<number, string>();
    for (const [k, v] of this.terms.entries()) termIdMap.set(k, v.id);
    const termTaxonomyIdMap = new Map<number, string>();
    const termTaxonomyByTypeAndTerm = new Map<string, string>();
    for (const [k, v] of this.termTaxonomies.entries()) {
      termTaxonomyIdMap.set(k, v.id);
      termTaxonomyByTypeAndTerm.set(`${v.taxonomyType}::${v.wpTermId}`, v.id);
    }
    const postIdMap = new Map<number, string>();
    for (const [k, v] of this.posts.entries()) postIdMap.set(k, v.id);
    const commentIdMap = new Map<number, string>();
    for (const [k, v] of this.comments.entries()) commentIdMap.set(k, v.id);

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

  async close() {}
}
