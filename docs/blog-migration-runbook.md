# Geeta University Blog Migration — Secure Hostinger Backup & Verification Runbook

**Document Version:** 1.0.0  
**Target Backup Root:** `/home/u232028417/backups/geeta-blog-migration/`  
**Execution Policy:** **Manual execution only** by the repository/account owner over SSH (`u232028417`). Do **not** store passwords in shell command lines (`--password=...`), scripts, or logs.

---

## 0. Security & Quota Rules (Read Before Running Anything)

1. **Authoritative Quota Check (Hostinger hPanel):** Before running any archive or dump command, open **Hostinger hPanel -> Hosting -> Resource Usage / Disk Usage & Inodes** and verify sufficient free disk space and inode headroom for all backups (~1.5–2.5 GB estimated combined archives + existing usage). Do **not** rely on old disk estimates.
2. **Comparison with Existing `scripts/ops/backup-db.sh` & Encrypted Transport vs Authenticated TLS:**
   - [scripts/ops/backup-db.sh](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/ops/backup-db.sh#L61) currently passes `--password=${pass}` in shell arguments (visible in `ps` / process listings), defaults to bare `--ssl` when no local `ca.pem` is found, and targets the older Aiven setup. Do **not** use `scripts/ops/backup-db.sh` for Geeta Blog production backups.
   - **Encrypted transport is NOT authenticated TLS:** Options such as `--ssl`, `--ssl-mode=REQUIRED`, or `--ssl-mode=PREFERRED` only encrypt the wire stream; they **do not** validate the CA trust chain or verify server hostname/IP SAN identity and therefore remain vulnerable to active MITM interception.
   - Both WordPress and Next.js dump procedures below enforce **authenticated TLS verification** (`--ssl-mode=VERIFY_IDENTITY` on MySQL 8.0+ `mysqldump`, or `--ssl-verify-server-cert` on MariaDB `mariadb-dump` / MariaDB-backed `mysqldump`, paired with a trusted CA certificate) and **abort fail-closed** if client verification flags or trusted CA/identity validation are unavailable. **Never** pass `--skip-ssl`, `--ssl-mode=DISABLED`, or `--ssl-mode=REQUIRED`, and never fall back silently to unverified TLS.
3. **Never touch source installations:** All commands below only **read** source directories and databases and write exclusively into `/home/u232028417/backups/geeta-blog-migration/`.
4. **Never place backups inside any public directory** (`public_html/`, `blog/`, `.next/`, `media_storage/`).

---

## 1. Pre-Flight Verification Commands (Run via SSH)

Connect to Hostinger via SSH (from PowerShell: `ssh u232028417@<HOSTINGER_SSH_HOST> -p <SSH_PORT>`), then run:

```bash
set -euo pipefail

BACKUP_ROOT="/home/u232028417/backups/geeta-blog-migration"
WP_A_ROOT="/home/u232028417/domains/geetauniversity.edu.in/public_html/blog"
WP_A_UPLOADS="$WP_A_ROOT/wp-content/uploads"
WP_B_ROOT="/home/u232028417/domains/blog.geetauniversity.edu.in/public_html"
WP_B_UPLOADS="$WP_B_ROOT/wp-content/uploads"
PHP_PUBLIC_HTML="/home/u232028417/domains/geetauniversity.edu.in/public_html"
NEXT_MEDIA_ROOT="/home/u232028417/media_storage"

# 1. Confirm current user & create protected backup directory outside public_html
echo "Current user: $(id -un)"
mkdir -p /home/u232028417/backups
mkdir -p "$BACKUP_ROOT"
chmod 700 /home/u232028417/backups "$BACKUP_ROOT"

# 2. Verify destination is NOT a symbolic link and has safe ownership/permissions
if [ -L "/home/u232028417/backups" ] || [ -L "$BACKUP_ROOT" ]; then
  echo "ERROR: Backup destination or parent is a symlink. Aborting." >&2
  exit 1
fi
stat -c "Path: %n | Owner: %U:%G | Mode: %a" /home/u232028417/backups "$BACKUP_ROOT"

# 3. Verify backup root is NOT inside any public web root or media_storage
case "$BACKUP_ROOT" in
  "$PHP_PUBLIC_HTML"*|"$WP_B_ROOT"*|"$NEXT_MEDIA_ROOT"*)
    echo "ERROR: Backup path is inside a public/media directory!" >&2
    exit 1
    ;;
esac
echo "[OK] Backup destination path safety verified."

# 4. Inspect filesystem free space & existing backup files (confirm against hPanel quota too)
df -h /home/u232028417
ls -la "$BACKUP_ROOT"

# 5. Measure live source directory sizes (read-only)
du -sh "$WP_A_ROOT" "$WP_A_UPLOADS" "$WP_B_ROOT" "$WP_B_UPLOADS" "$PHP_PUBLIC_HTML" "$NEXT_MEDIA_ROOT"
```

---

## 2. Verify Shared Database Relationship Between WordPress A and B (No Secret Output)

Before dumping SQL, confirm read-only whether `wp-config.php` in A and B point to the exact same `DB_NAME`, `DB_HOST`, `DB_USER`, and `$table_prefix` **without printing passwords or salts**:

```bash
python3 - <<'PY'
import re, pathlib

def extract_non_secret(path):
    text = pathlib.Path(path).read_text(encoding="utf-8", errors="ignore")
    out = {}
    for key in ("DB_NAME", "DB_USER", "DB_HOST"):
        m = re.search(rf"define\(\s*['\"]{key}['\"]\s*,\s*['\"]([^'\"]+)['\"]\s*\)", text)
        out[key] = m.group(1) if m else None
    mp = re.search(r"\$table_prefix\s*=\s*['\"]([^'\"]+)['\"]\s*;", text)
    out["table_prefix"] = mp.group(1) if mp else None
    return out

a = extract_non_secret("/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-config.php")
b = extract_non_secret("/home/u232028417/domains/blog.geetauniversity.edu.in/public_html/wp-config.php")
print("WP A (non-secret):", a)
print("WP B (non-secret):", b)
print("Same DB_NAME + DB_HOST + DB_USER + table_prefix?:", a == b)
PY
```

- **If `True`:** WordPress A and B share one canonical database. Take **one** canonical SQL dump (`wp_shared_db_<TS>.sql.gz`) and record the shared-database verification in `backup-manifest.json` so you do not create confusing duplicate dumps of identical tables.
- **If `False`:** Dump both databases separately (`wp_a_db_<TS>.sql.gz` and `wp_b_db_<TS>.sql.gz`) using the protected option-file method below.

---

## 3. Protected Filesystem Archives (Items 1, 2, 5, 6, 8, 9)

Set a single timestamp for this backup batch and create a timestamped folder (`chmod 700`):

```bash
export TS="$(date -u +'%Y%m%d_%H%M%SZ')"
export RUN_DIR="/home/u232028417/backups/geeta-blog-migration/run_${TS}"
mkdir -p "$RUN_DIR"
chmod 700 "$RUN_DIR"
```

Create archives cleanly (notice: for the old PHP `public_html`, we exclude `./blog` so the 554 MB WordPress directory is not duplicated inside the PHP archive, while preserving everything else under `public_html`):

```bash
# 1. Full Primary WordPress Installation A (~554 MB)
tar -C "/home/u232028417/domains/geetauniversity.edu.in/public_html" \
  -czf "$RUN_DIR/wp_a_full_${TS}.tar.gz" blog

# 2. Dedicated Primary WordPress Uploads Directory A (~290 MB)
tar -C "/home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-content" \
  -czf "$RUN_DIR/wp_a_uploads_${TS}.tar.gz" uploads

# 3. Full Secondary WordPress Installation B (~218 MB)
tar -C "/home/u232028417/domains/blog.geetauniversity.edu.in" \
  -czf "$RUN_DIR/wp_b_full_${TS}.tar.gz" public_html

# 4. Dedicated Secondary WordPress Uploads Directory B (~24 MB)
tar -C "/home/u232028417/domains/blog.geetauniversity.edu.in/public_html/wp-content" \
  -czf "$RUN_DIR/wp_b_uploads_${TS}.tar.gz" uploads

# 5. Existing Next.js Persistent Media Storage (/home/u232028417/media_storage)
tar -C "/home/u232028417" \
  -czf "$RUN_DIR/nextjs_media_storage_${TS}.tar.gz" media_storage

# 6. Full Old Main PHP/Laravel Website Directory (excluding ./blog which is archived above)
tar -C "/home/u232028417/domains/geetauniversity.edu.in" \
  --exclude="./public_html/blog" \
  -czf "$RUN_DIR/legacy_php_public_html_excl_blog_${TS}.tar.gz" public_html

chmod 600 "$RUN_DIR"/*.tar.gz
```

---

## 4. Protected SQL Database Backups (Items 3, 4, 7 — Zero CLI Password Exposure & Authenticated TLS)

Use a `chmod 600` temporary `--defaults-extra-file` inside a `chmod 700` `mktemp -d` directory with automatic `trap` cleanup so passwords never appear in `ps`, shell history, or logs.

### TLS Verification Policy (Both WordPress & Next.js Dumps)

1. **Client capability check (Observed Flag Matrix):**
   - **Oracle MySQL 8.0+ (`mysqldump`):** Requires `--ssl-ca=<trusted_ca_pem>` **and** `--ssl-mode=VERIFY_IDENTITY`. *(Note: `--ssl-mode=REQUIRED` only encrypts transport without verifying certificate chain or hostname identity and is prohibited.)*
   - **MariaDB (`mariadb-dump` 10.x/11.x — including `mariadb-dump 11.8.9` / `client 10.20`, or Debian/RHEL `mysqldump` linked to MariaDB):** Does **not** support `--ssl-mode=...`; supports `--ssl-ca=<trusted_ca_pem>` **and** `--ssl-verify-server-cert` (verified directly via `mariadb-dump --help`).
   - **Unsupported older client:** If `--help` shows neither `--ssl-mode` (`VERIFY_IDENTITY`) nor `--ssl-verify-server-cert`, the script **aborts**. Install/upgrade to MariaDB Client >= 10.6 (`mariadb-client`) or MySQL 8.0+ Client (`mysql-client`) before dumping over TCP.
2. **CA certificate preference:** Prefer a provider-supplied CA PEM (`prisma/ca.pem` or downloaded Hostinger CA cert). If no custom CA file is needed because the server certificate is signed by a public/system CA, pass the OS system truststore (e.g., `/etc/ssl/certs/ca-certificates.crt` on Debian/Ubuntu or `/etc/pki/tls/certs/ca-bundle.crt` on RHEL/AlmaLinux) explicitly via `--ssl-ca=...`. If no CA file exists at all, abort.
3. **IP-literal endpoint rule (e.g., `82.25.121.78`):** Hostname verification fails if the leaf certificate lacks an `IP Address:<host>` SAN. Before connecting to an IP literal, inspect the live certificate SANs:
   ```bash
   openssl s_client -connect "<HOST>:<PORT>" -starttls mysql </dev/null 2>/dev/null \
     | openssl x509 -noout -subject -ext subjectAltName
   ```
   *(If MySQL negotiates raw TLS after initial greeting cleanly via Hostinger driver or stunnel/native client, confirm IP SAN directly; otherwise use the **verified provider hostname** confirmed in Hostinger hPanel rather than disabling identity checks.)* **Never** pass `--skip-ssl`, `--ssl-mode=DISABLED`, or fall back to unverified TLS.
4. **Host-local Unix socket note (`localhost` inside authenticated SSH only):** A Unix domain socket on the DB server itself uses OS file permissions rather than TCP. Even so, remote Hostinger shared/managed MySQL often runs on TCP (`srvXXXX.hstgr.io` / `127.0.0.1` vs `localhost` socket); therefore any TCP host enforces strict TLS CA + identity verification below.

### Shared Client TLS Detection Helper (Used by Both 4A & 4B)

Define this helper function in your interactive shell session before running 4A or 4B:

```bash
resolve_dump_tls_flags() {
  local dump_bin="$1"
  local host="$2"
  local ca_path="$3"

  if [ -z "$ca_path" ]; then
    for sys_ca in /etc/ssl/certs/ca-certificates.crt /etc/pki/tls/certs/ca-bundle.crt /etc/ssl/cert.pem; do
      if [ -r "$sys_ca" ]; then
        ca_path="$sys_ca"
        break
      fi
    done
  fi

  if [ -z "$ca_path" ] || [ ! -r "$ca_path" ]; then
    echo "ERROR: Trusted CA PEM file not found or unreadable. Refusing unverified TLS." >&2
    return 1
  fi

  local help_text
  help_text="$("$dump_bin" --help 2>&1 || true)"
  if echo "$help_text" | grep -q -- "--ssl-mode"; then
    # MySQL 8.0+ client: VERIFY_IDENTITY verifies CA chain AND hostname / IP SAN
    printf '%s\n' "--ssl-ca=${ca_path}" "--ssl-mode=VERIFY_IDENTITY"
    return 0
  elif echo "$help_text" | grep -q -- "--ssl-verify-server-cert"; then
    # MariaDB client (10.x / 11.x): --ssl-verify-server-cert implies TLS + verifies CA + identity
    printf '%s\n' "--ssl-ca=${ca_path}" "--ssl-verify-server-cert"
    return 0
  else
    echo "ERROR: $dump_bin lacks --ssl-mode=VERIFY_IDENTITY and --ssl-verify-server-cert. Upgrade mysql-client/mariadb-client before dumping over TCP." >&2
    return 1
  fi
}
```

### 4A. WordPress SQL Database Dump (Authenticated TLS)

> **Policy Note:** Always use the verified WordPress provider hostname (`srv1996.hstgr.io` or hPanel-verified host) over TCP with `resolve_dump_tls_flags`. Never pass `--skip-ssl` or unverified `--ssl-mode=REQUIRED`.

```bash
(
  set -euo pipefail
  DUMP_BIN="$(command -v mariadb-dump || command -v mysqldump)"
  TMP_CRED_DIR="$(mktemp -d)"
  chmod 700 "$TMP_CRED_DIR"
  trap 'rm -rf "$TMP_CRED_DIR"' EXIT

  # Prompt interactively so secrets are not stored in shell history
  read -r -p "WP DB Host (verified hostname, e.g. srv1996.hstgr.io): " WP_HOST
  read -r -p "WP DB Port [3306]: " WP_PORT
  WP_PORT="${WP_PORT:-3306}"
  read -r -p "WP DB Name: " WP_DB
  read -r -p "WP DB User: " WP_USER
  read -r -p "Trusted CA PEM path (blank = OS system CA bundle): " WP_CA
  read -r -s -p "WP DB Password: " WP_PASS
  echo ""

  mapfile -t TLS_FLAGS < <(resolve_dump_tls_flags "$DUMP_BIN" "$WP_HOST" "$WP_CA")
  if [ "${#TLS_FLAGS[@]}" -lt 2 ]; then
    echo "ERROR: TLS verification flags unavailable. Aborting dump." >&2
    exit 1
  fi

  cat > "$TMP_CRED_DIR/wp.cnf" <<EOF
[client]
host=${WP_HOST}
port=${WP_PORT}
user=${WP_USER}
password=${WP_PASS}
EOF
  chmod 600 "$TMP_CRED_DIR/wp.cnf"
  unset WP_PASS

  "$DUMP_BIN" --defaults-extra-file="$TMP_CRED_DIR/wp.cnf" \
    "${TLS_FLAGS[@]}" \
    --single-transaction --quick --routines --triggers --hex-blob \
    "$WP_DB" | gzip -c > "$RUN_DIR/wp_a_shared_db_${TS}.sql.gz"

  chmod 600 "$RUN_DIR/wp_a_shared_db_${TS}.sql.gz"
)
```

*(If Step 2 showed WordPress B uses a different `DB_NAME`, repeat Section 4A saving to `wp_b_db_${TS}.sql.gz`.)*

### 4B. Existing Next.js MySQL Database Dump (Authenticated TLS — Zero `--ssl-mode=REQUIRED` Fallback)

Provide a verified MySQL hostname from Hostinger hPanel (`NEXT_HOST`). If your Next.js environment uses an IP literal (e.g., `82.25.121.78`), either resolve and confirm an `IP Address:<host>` SAN in the server certificate or use the **verified provider hostname** mapped to that database service:

```bash
(
  set -euo pipefail
  DUMP_BIN="$(command -v mariadb-dump || command -v mysqldump)"
  TMP_CRED_DIR="$(mktemp -d)"
  chmod 700 "$TMP_CRED_DIR"
  trap 'rm -rf "$TMP_CRED_DIR"' EXIT

  read -r -p "Next.js DB Host (verified hostname, or IP only if leaf cert carries IP SAN): " NEXT_HOST
  read -r -p "Next.js DB Port [3306]: " NEXT_PORT
  NEXT_PORT="${NEXT_PORT:-3306}"
  read -r -p "Next.js DB Name: " NEXT_DB
  read -r -p "Next.js DB User: " NEXT_USER
  read -r -p "Trusted CA PEM path (e.g. prisma/ca.pem, or blank = OS system CA bundle): " NEXT_CA
  read -r -s -p "Next.js DB Password: " NEXT_PASS
  echo ""

  mapfile -t TLS_FLAGS < <(resolve_dump_tls_flags "$DUMP_BIN" "$NEXT_HOST" "$NEXT_CA")
  if [ "${#TLS_FLAGS[@]}" -lt 2 ]; then
    echo "ERROR: Authenticated TLS verification flags unavailable. Refusing unverified --ssl-mode=REQUIRED fallback." >&2
    exit 1
  fi

  cat > "$TMP_CRED_DIR/next.cnf" <<EOF
[client]
host=${NEXT_HOST}
port=${NEXT_PORT}
user=${NEXT_USER}
password=${NEXT_PASS}
EOF
  chmod 600 "$TMP_CRED_DIR/next.cnf"
  unset NEXT_PASS

  "$DUMP_BIN" --defaults-extra-file="$TMP_CRED_DIR/next.cnf" \
    "${TLS_FLAGS[@]}" \
    --single-transaction --quick --routines --triggers --hex-blob \
    "$NEXT_DB" | gzip -c > "$RUN_DIR/nextjs_mysql_db_${TS}.sql.gz"

  chmod 600 "$RUN_DIR/nextjs_mysql_db_${TS}.sql.gz"
)
```

---

## 5. Archive Integrity, File Count & SHA-256 Verification (Item 10)

Run this verification block on `$RUN_DIR` to validate every archive, compare counts, generate `MANIFEST.sha256` and `backup-manifest.json`, and confirm zero failures:

```bash
set -euo pipefail
cd "$RUN_DIR"

echo "=== 1. Verifying gzip & tar integrity ==="
for f in *.tar.gz; do
  echo -n "Testing $f ... "
  gzip -t "$f"
  COUNT=$(tar -tzf "$f" | wc -l)
  SIZE=$(stat -c "%s" "$f")
  echo "OK (entries: $COUNT, bytes: $SIZE)"
done

for f in *.sql.gz; do
  echo -n "Testing $f ... "
  gzip -t "$f"
  UNCOMPRESSED_HEAD=$(gzip -dc "$f" | head -n 5 | grep -c "MySQL dump\|MariaDB dump\|Dump completed" || true)
  SIZE=$(stat -c "%s" "$f")
  echo "OK (bytes: $SIZE, header_check: $UNCOMPRESSED_HEAD)"
done

echo "=== 2. Comparing source file counts vs archive counts ==="
echo "WP A source files: $(find /home/u232028417/domains/geetauniversity.edu.in/public_html/blog -type f | wc -l)"
echo "WP A archive entries: $(tar -tzf "wp_a_full_${TS}.tar.gz" | wc -l)"
echo "WP A uploads files: $(find /home/u232028417/domains/geetauniversity.edu.in/public_html/blog/wp-content/uploads -type f | wc -l)"
echo "WP A uploads archive entries: $(tar -tzf "wp_a_uploads_${TS}.tar.gz" | wc -l)"
echo "Next.js media_storage files: $(find /home/u232028417/media_storage -type f | wc -l)"
echo "Next.js media_storage archive entries: $(tar -tzf "nextjs_media_storage_${TS}.tar.gz" | wc -l)"

echo "=== 3. Generating SHA-256 checksums & manifest ==="
sha256sum *.tar.gz *.sql.gz > MANIFEST.sha256
chmod 600 MANIFEST.sha256
sha256sum -c MANIFEST.sha256

python3 - <<'PY'
import json, os, hashlib, glob
from datetime import datetime, timezone

entries = []
for fn in sorted(glob.glob("*.tar.gz") + glob.glob("*.sql.gz")):
    h = hashlib.sha256()
    with open(fn, "rb") as fp:
        for chunk in iter(lambda: fp.read(1024 * 1024), b""):
            h.update(chunk)
    entries.append({
        "file": fn,
        "sizeBytes": os.path.getsize(fn),
        "sha256": h.hexdigest(),
    })

manifest = {
    "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
    "backupDir": os.getcwd(),
    "artifacts": entries,
}
with open("backup-manifest.json", "w", encoding="utf-8") as out:
    json.dump(manifest, out, indent=2)
os.chmod("backup-manifest.json", 0o600)
print("[OK] Wrote backup-manifest.json with", len(entries), "verified artifacts.")
PY
```

### Optional Local Verification via PowerShell (After Downloading Offsite Copy)

```powershell
# Verify downloaded checksums in PowerShell
Get-Content .\MANIFEST.sha256 | ForEach-Object {
  $parts = $_ -split '\s+', 2
  $expected = $parts[0].Trim().ToUpper()
  $file = $parts[1].Trim()
  $actual = (Get-FileHash -Algorithm SHA256 -Path $file).Hash.ToUpper()
  [PSCustomObject]@{ File = $file; Match = ($expected -eq $actual) }
}
```

---

## 6. Next Step After Backup Completion

Once all checksums pass and you have verified hPanel quota headroom:
1. Run the read-only pre-extraction archive inspection utility (`scripts/wordpress-migration/inspect-upload-archive.ts`) against any `.tar` or `.tar.gz` WordPress uploads archive **before** extracting files onto the staging filesystem:
   ```powershell
   npx tsx scripts/wordpress-migration/inspect-upload-archive.ts "<path-to-uploads-archive.tar.gz>"
   ```
   Confirm the inspector reports `verdict: "SAFE"` with zero rejected entries (no path traversal, absolute/UNC/drive paths, backslashes, symlinks, hardlinks, special files, duplicates, case collisions, or malformed headers) before extracting.
2. Complete all Hostinger identity, storage, DDL review, least-privilege grant, source-freeze, and responsive browser QA checks in [blog-production-preflight-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-production-preflight-runbook.md).
3. Run the read-only WordPress filesystem media inventory on Hostinger (`scripts/wordpress-migration/media-inventory.ts`) or locally against a read-only mirror.
4. Provide a **read-only** MySQL user connection in `WP_DATABASE_URL` and run `scripts/wordpress-migration/inventory.ts`.
5. Review `reports/wordpress-source-inventory.json`, `docs/wordpress-source-inventory.md`, `reports/wordpress-media-inventory.json`, and `docs/wordpress-media-inventory.md` before authorizing Phase 5/6 import.
6. Follow the Phase 6G.2 hardened controls in [blog-importer-runbook.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/blog-importer-runbook.md) (source media containment, `--confirm-target <host>:<port>/<database>`, `--batch-size <= 20` on remote targets, and clean `--resume-run` recovery). Production commands require manual target verification and explicit owner approval prior to execution.
