# MySQL rate limits on Hostinger

Use the web application's current MySQL database and the existing DATABASE_URL. This release needs one new InnoDB table. No additional service, credentials, scheduler or changes to MFA are needed. Counters from old in-memory or Redis windows start fresh on cutover.

## Staging rollout

1. Back up the database. Confirm the database name and host against the staging application's DATABASE_URL privately. If MySQL is hosted elsewhere, run the SQL there. Do not create another database.
2. In [Hostinger hPanel](https://www.hostinger.com/support/1583545-how-to-access-phpmyadmin-at-hostinger/) open Websites → Manage site → Databases → phpMyAdmin beside the matching database. Select that database. Use the SQL tab to run only [the new table definition](../prisma/migrations/20261223110000_add_rate_limit_bucket/migration.sql) or import that file. Check that RateLimitBucket exists with the exact capitalisation, primary key and expiry index. If a table of that name already exists, inspect its definition before proceeding.
3. The database operator needs CREATE for setup. The website account needs SELECT, INSERT, UPDATE and DELETE on this table. It does not need permission to create tables. The project documents historical schema drift. Do not apply all pending migrations, reset the database, push the full schema or run the seed for this change.
4. Deploy the whole reviewed working tree including the lockfile, schema, migration and scripts. Use the normal clean install and npm run build, which regenerates the Prisma client. Keep DATABASE_URL, the MFA keys, email enforcement and proxy settings unchanged. Remove RATE_LIMIT_REDIS_URL if present. Restart all workers together. The previous release may still need its old configuration for rollback.
5. Sign in using your usual account. Run the read-only query below in phpMyAdmin. Login counters are cleared after success, so use a nonempty site search as a separate check. A non-cached search should add or update a row. Check hosting logs for fallback or cleanup warnings.
6. If you have shell access with the application environment and development dependencies, run `node --import tsx scripts/checkSharedLimits.ts` in the project directory. This uses a random test identifier to verify a shared limit and reset in two processes, then deletes the test entry. The script needs DATABASE_URL in the process environment. Never paste credentials into a command, screenshot or support ticket.
7. Repeat for production only after staging approval. Use a separate database per environment where available. Workers using the same database share counters.

```sql
SELECT COUNT(*) AS active_windows
FROM RateLimitBucket
WHERE expiresAtMs > UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000;
```

## Behaviour and recovery

- Each key stores a SHA-256 digest of the scoped identifier and accepted request times. No raw email, IP, password, form body or OTP enters the table. Treat hashes as pseudonymous data.
- Limits remain five login attempts per IP and per email in 15 minutes, ten per IP per hour for each form, 60 chat requests per IP per minute and 120 nonempty searches per IP per minute. A successful login clears both login windows.
- Expired attempts stop counting immediately. Traffic triggers removal of up to 500 expired rows per batch. Expired rows may remain while idle. No cron task is needed.
- A database error triggers per-process limits for 15 seconds before retry. Outage activity is local and is not replayed into MySQL. Database-dependent operations such as signing in may still fail during a database outage. Investigate recurring warnings, query latency, pool utilisation and the database permissions.
- For rollback, restore the previous application release and its environment. Leave the additive table in place. No existing table needs to be restored or deleted for this code rollback.

## Local validation on 23 December 2026

The new SQL was applied twice to disposable MySQL 8.4.11. Both the default Prisma driver and the optional MariaDB adapter passed a 40-request burst against a 10-request limit, sliding-window expiry, cleanup and two-process reset checks. A separate unavailable-database check confirmed local fallback. The production build passed. The local application stored 80 accepted attempts across the three public POST routes and returned HTTP 429 with Retry-After on the next request to each. Nine security tests and the header checks passed. The hosted environment was not changed.

For the disposable full-schema fixture only, two existing scholarship TEXT defaults required parentheses in generated SQL on MySQL 8.4. The rate-limit migration ran unchanged. This does not require a change to existing scholarship data or tables.
