# WordPress Blog Migration Utilities (Phase 4 — Read-Only Inventory)

This directory contains **strictly read-only** inventory and validation utilities for preparing the Geeta University WordPress-to-Next.js/MySQL blog migration.

## Files

| File | Purpose |
| :--- | :--- |
| `config.ts` | Parses `WP_DATABASE_URL`, validates `WP_TABLE_PREFIX`, enforces `assertReadOnlySql()`, and redacts secrets. Never reads or writes Next.js `DATABASE_URL`. |
| `inventory-core.ts` | Pure WordPress dataset analyzer, PHP-serialization detector/reader, SEO plugin detector, duplicate/orphan/schema checker, and Markdown report renderer. |
| `inventory.ts` | Read-only MariaDB CLI inventory runner (`SET SESSION TRANSACTION READ ONLY`, `SELECT` / `INFORMATION_SCHEMA` only). |
| `media-inventory-core.ts` | Pure read-only filesystem walker, streaming SHA-256 calculator, duplicate/high-risk file detector, and DB attachment cross-checker. |
| `media-inventory.ts` | Read-only uploads directory CLI runner producing JSON, CSV, and Markdown manifests. |
| `fixtures/sampleWordPressSource.ts` | Representative offline fixture dataset covering posts, drafts, scheduled, private, pages, CPTs, attachments, revisions, serialized PHP, taxonomies, comments, shortcodes, Gutenberg blocks, duplicate slugs, and missing media. |
| `inventory.test.ts` | Offline automated test suite (`node:assert/strict`) requiring zero database access. |

## Environment Variables

Set these **only in your shell session** (never commit credentials to `.env*`):

- `WP_DATABASE_URL` — Read-only MySQL connection URI for WordPress installation A (must differ from `DATABASE_URL`).
- `WP_TABLE_PREFIX` — *(Optional)* Explicit table prefix (e.g., `wp_` or custom). If omitted, `inventory.ts` auto-detects the prefix from `INFORMATION_SCHEMA.TABLES`.
- `WP_UPLOADS_DIR` — *(Optional)* Path to the `wp-content/uploads` directory for media inventory (defaults to `/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-content/uploads`).

## Commands

### 1. Run Offline Automated Tests (No DB Required)

```bash
npx tsx scripts/wordpress-migration/inventory.test.ts
```

### 2. Run Read-Only WordPress Database Inventory (After Backups & Approval)

For **Windows PowerShell** against Hostinger Remote MySQL (with masked password prompt, URL encoding, and automatic env cleanup), follow [docs/wordpress-inventory-remote-connection.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-inventory-remote-connection.md).

```bash
WP_DATABASE_URL="mysql://readonly_user:PASSWORD@REMOTE_HOST:3306/WP_DB?ssl=true" \
  npx tsx scripts/wordpress-migration/inventory.ts
```

> **TLS Note:** Remote hosts default to TLS with `rejectUnauthorized: true`. Use `?sslcert=path/to/ca.pem` if a custom CA is required; `ssl=false` and `ssl-mode=disabled` are prohibited.

Outputs:
- `reports/wordpress-source-inventory.json`
- `docs/wordpress-source-inventory.md`

### 3. Run Read-Only WordPress Media Filesystem Inventory (On Hostinger or Local Mirror)

```bash
npx tsx scripts/wordpress-migration/media-inventory.ts \
  --uploads-dir "/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-content/uploads" \
  --db-inventory "reports/wordpress-source-inventory.json"
```

Outputs:
- `reports/wordpress-media-inventory.json`
- `reports/wordpress-media-inventory.csv`
- `docs/wordpress-media-inventory.md`

## Safety Guarantees

1. `inventory.ts` sets `SET SESSION TRANSACTION READ ONLY`, sets `multipleStatements: false`, and validates every SQL query with `assertReadOnlySql()` before execution.
2. `users` and `comments` queries project only non-sensitive metadata (emails, passwords, activation keys, session tokens, IPs, user agents, and salts are **never** queried or emitted).
3. `media-inventory.ts` only opens files for streaming SHA-256 hashing; it never modifies, moves, deletes, or executes any file (including suspicious `.php` files under `uploads/`).
4. Both CLIs exit with code `1` on incomplete detection, missing paths, or query errors.

---

## Blog Importer (Phase 5B)

In addition to the Phase 4 read-only inventory tools above, this directory now contains the repeatable, resumable WordPress-to-Next.js blog importer:

| File | Purpose |
| :--- | :--- |
| `importer-config.ts` | CLI flags (`--dry-run` default, `--apply`), double write-gate authorization, Disk B 8-path allowlist, URL password normalization, and Next.js connection parser. |
| `importer-source.ts` | Read-only WordPress dataset loader (`SET SESSION TRANSACTION READ ONLY`, `SELECT`-only, non-PII `users`/`comments` projections). |
| `importer-media.ts` | Media resolver (`-scaled` + `original_image` + `sizes` + allowlisted Disk B + SHA-256) and `BlogMediaCopier` backed by `StorageProvider`. |
| `importer-transform.ts` | Deterministic transformation for all 14 Prisma `Blog*` models, FAQ JSON-LD builder, Rank Math SEO mapper, and HTML hazard detector. |
| `importer-destination.ts` | Read-only destination schema preflight, fail-closed apply preconditions, and resumable `PrismaBlogImportDestination`. |
| `importer-report.ts` | PII-free JSON dry-run/apply report generator (`reports/blog-import-dry-run.json`). |
| `importer-core.ts` & `importer.ts` | Orchestrator and CLI entry point. |
| `importer.test.ts` & `fixtures/importerFixtures.ts` | 25 automated offline tests covering safety gates, transforms, `-scaled` media, allowlisted recovery, and resume/collision guards. |

### Importer Tests & Dry-Run Help

```bash
npx tsx scripts/wordpress-migration/importer.test.ts
npx tsx scripts/wordpress-migration/importer.ts --help
```

See [docs/blog-importer-implementation.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-implementation.md) and [docs/blog-importer-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-runbook.md) for architecture and safe Phase 5C dry-run / cutover instructions.
