# Remote WordPress Inventory Execution Guide (Windows PowerShell -> Hostinger MySQL)

This guide explains how to run the strictly read-only WordPress database inventory ([scripts/wordpress-migration/inventory.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/inventory.ts)) from your Windows development machine against Hostinger's **Remote MySQL / External Connections** endpoint.

---

## 1. Prerequisites in Hostinger hPanel

1. **Create or verify a read-only MySQL user (recommended):**
   - Grant **only** `SELECT` (and `SHOW VIEW`) on the WordPress database to a dedicated inventory user from your current public IPv4 address.
   - Even with a standard user, `inventory.ts` enforces `SET SESSION TRANSACTION READ ONLY`, `multipleStatements: false`, and `assertReadOnlySql()` on every query.
2. **Allowlist your Windows IP in Hostinger hPanel:**
   - Open **hPanel -> Databases -> Remote MySQL** and add your current public IPv4 address (avoid `%` wildcard access).
3. **Verify Hostinger MySQL hostname & port:**
   - Use the remote hostname shown in Hostinger Remote MySQL (typically `srvXXXX.hstgr.io` or your Hostinger MySQL remote host, **not** `localhost`), port `3306`, and the canonical **WordPress installation A** database name.

---

## 2. SSL/TLS Behaviour in `config.ts`

[scripts/wordpress-migration/config.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/config.ts) enforces the following TLS rules for remote hosts:

- **Default for remote hostnames:** TLS is enabled automatically with `rejectUnauthorized: true` and SNI `servername` set to the remote hostname.
- **Explicit TLS query options:** `?ssl=true`, `?ssl-mode=required`, `?ssl-mode=verify_ca`, and `?ssl-mode=verify_identity` all enforce `rejectUnauthorized: true` (certificate validation is never disabled).
- **Custom CA certificate (if provided by Hostinger):** Pass `?sslcert=path\to\ca.pem` (or `?sslca=...`, or `$env:WP_SSL_CA`) to pin a specific CA with `rejectUnauthorized: true`.
- **Blocked insecure modes:** `?ssl=false` and `?ssl-mode=disabled` are rejected with an error.
- **Loopback (`127.0.0.1` / `localhost`) over SSH tunnel:** TLS is optional unless `?ssl=true` or `?sslcert=...` is specified.

---

## 3. Recommended PowerShell Invocation (Masked Password Input, Zero History Leak)

Run these commands from `d:\Geeta Edu\projects\Geeta-University` in **PowerShell**. Using `Read-Host -AsSecureString` keeps your password out of PowerShell command history and terminal scrollback, and `[System.Uri]::EscapeDataString` safely encodes special characters (`@`, `#`, `?`, `/`, `%`, etc.):

```powershell
# 1. Enter non-secret connection details
$wpHost = Read-Host "Hostinger Remote MySQL Host (e.g. srvXXXX.hstgr.io)"
$wpPort = "3306"
$wpDb   = Read-Host "WordPress Database Name"
$wpUser = Read-Host "Read-Only MySQL Username"

# 2. Enter password securely (masked) and URL-encode it
$secPass = Read-Host "MySQL Password" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass)
try {
    $plainPass = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    $encUser = [System.Uri]::EscapeDataString($wpUser)
    $encPass = [System.Uri]::EscapeDataString($plainPass)
    $encDb   = [System.Uri]::EscapeDataString($wpDb)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Variable plainPass -ErrorAction SilentlyContinue
}

# 3. Set WP_DATABASE_URL for this PowerShell session only (never write to .env)
$env:WP_DATABASE_URL = "mysql://${encUser}:${encPass}@${wpHost}:${wpPort}/${encDb}?ssl=true"
Remove-Variable encUser, encPass, secPass -ErrorAction SilentlyContinue

# Optional: set WP_TABLE_PREFIX only if multiple WP prefixes exist in the same DB
# $env:WP_TABLE_PREFIX = "wp_"

# 4. Run the strictly read-only WordPress inventory
try {
    npx tsx scripts/wordpress-migration/inventory.ts
} finally {
    # 5. Clear session environment variables immediately after run
    Remove-Item Env:WP_DATABASE_URL -ErrorAction SilentlyContinue
    Remove-Item Env:WP_TABLE_PREFIX -ErrorAction SilentlyContinue
}
```

### Alternative: Using an SSH Local Port Forward (If Direct Port 3306 Is Blocked or Preferred)

If you prefer tunneling over SSH (without exposing MySQL externally):

```powershell
# Terminal 1: open local tunnel to Hostinger MySQL (replace SSH host/port)
ssh -N -L 13306:127.0.0.1:3306 u232028417@<HOSTINGER_SSH_HOST> -p <SSH_PORT>
```

Then in Terminal 2, set `$wpHost = "127.0.0.1"` and `$wpPort = "13306"` (without `?ssl=true` if localhost socket inside Hostinger has no TLS), run `npx tsx scripts/wordpress-migration/inventory.ts`, and clear `Env:WP_DATABASE_URL` afterward.

---

## 4. Expected Outputs & Post-Run Checks

On success (exit code `0`), the script writes:
- `reports/wordpress-source-inventory.json` (gitignored via [.gitignore](file:///d:/Geeta%20Edu/projects/Geeta-University/.gitignore#L29-L30))
- [docs/wordpress-source-inventory.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-source-inventory.md)

After the run:
1. Verify `docs/wordpress-source-inventory.md` shows the expected table prefix, post counts, active SEO plugin, and zero secret/email/IP disclosures.
2. Remove your temporary IPv4 rule in Hostinger **Remote MySQL** when inventory is complete.
3. Do **not** run any importer or Prisma SQL migration until the inventory report has been reviewed.
