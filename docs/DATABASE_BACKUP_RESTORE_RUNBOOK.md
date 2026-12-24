# Geeta University database backup and recovery runbook

## 1. Managed backups

Use Hostinger’s managed backup workflow for the Hostinger database. For an older Aiven environment, use the provider’s managed snapshots or point-in-time recovery where available. Confirm the selected database, recent backup status, retention, encryption, and access restrictions before a migration. Store any downloaded database export in an approved encrypted location outside the repository and public web directories.

## 2. Isolated restore verification

1. Select a dated backup and record the source environment and backup time.
2. Restore into a separate recovery environment and an explicitly selected empty database. Use a recovery account scoped to that database.
3. Compare row counts and sample records for the CMS, administrator, and submissions tables. Check the restored schema and application read access before approving recovery.
4. Record the backup identifier, restore target, date, reviewer, and verification results. Keep recovery credentials and exported data private.

## 3. Backward-Compatible Migration & Application Rollback Runbook

### Pre-Deployment Checklist:
1. Take a verified backup through the hosting provider before running a migration.
2. Ensure migrations only contain additive, backward-compatible schema changes (e.g., adding nullable columns, adding new tables). Never drop or rename columns in the same deployment as the application code change.
3. Test migration on staging:
   ```bash
   npx prisma migrate deploy
   ```

### Rollback Strategy:
If an application deployment fails after migration:
1. **Application Rollback:** Re-deploy the previous container / git commit hash on Hostinger/Vercel.
2. **Database Schema State:** Because migrations follow the Expand/Contract (Additive) pattern, the older application code will continue to function seamlessly on the newly added schema columns.
3. **Emergency Schema Rollback:** If a migration must be reverted, generate a down-migration script using Prisma CLI or apply the inverse DDL manually via `avnadmin`.
