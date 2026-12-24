# Geeta University security action review

23 December 2026 · Local working tree at 42f03dd, including existing edits to next.config.ts and SiteChrome.tsx. Numbering follows section 9 of the supplied audit. The five headers form one action.

**6 implemented · 9 partial · 3 need fixes · 6 need evidence · 1 not applicable**

Implemented means the control exists in source. Partial means an observable gap or incomplete coverage remains. Evidence means the decision requires records outside this review. This is a source review and npm dependency scan. No deployed configuration, account records, live traffic or vendor systems were tested. No production clearance is implied. Paths are relative to the repository.

## A. Administrative access

| # | Action | Status | Evidence and next step |
|---|---|---|---|
| 1 | Privileged MFA | Fix | src/features/admin/auth/actions.ts lines 69–95 creates a session after password verification. Require a second factor before issuing privileged sessions. |
| 2 | Institutional identities | Fix | Local SEED_ADMIN_EMAIL still uses a .local domain. prisma/seed.mjs line 28 reads it. src/validations/adminUser.ts line 6 accepts any valid email. Correct seed configuration and verify or migrate existing accounts separately. Live Gmail status is unknown. |
| 3 | Restrict sensitive settings and logs | Partial | The settings and activity pages enforce Super Admin permissions. src/features/admin/footer/actions.ts lines 62, 117, 172, 630 and 685 allow Editors via manageContent. src/server/services/adminDashboard.ts line 101 fetches six audit entries and src/app/admin/(secure)/page.tsx line 274 renders them without viewAuditLogs. Restrict both data retrieval and display, align footer permissions and test Editor access. |
| 4 | Role matrix | Implemented | src/server/auth/permissions.ts lines 3–13 maps roles to capabilities. Confirm the business owner approves the mapping and address inconsistent use under item 3. |
| 5 | Review active accounts | Evidence | src/features/admin/users/actions.ts supports status changes and revocation. Obtain a dated account review and revocation record including test accounts. |

## B. Website and sessions

| # | Action | Status | Evidence and next step |
|---|---|---|---|
| 6 | Strict CSP | Fix | next.config.ts lines 213–214 still allow unsafe-inline for scripts and styles. Migrate to approved hashes or nonces where appropriate and test widget compatibility. |
| 7 | Frame restrictions | Implemented | next.config.ts lines 218, 222 and 273 define frame sources, self-only ancestors and SAMEORIGIN. Confirm the allowed hosts with the site owner. |
| 8 | Five security headers | Implemented | next.config.ts lines 272–280 sets nosniff, Referrer-Policy, SAMEORIGIN, HSTS and Permissions-Policy. Capture actual deployed responses after CDN processing. |
| 9 | Session expiry and logout | Implemented | src/server/auth/session.ts lines 32–68, 102–104 and 135–154 implement expiry, HttpOnly, production Secure, SameSite and database revocation. src/features/admin/auth/actions.ts line 110 invokes revocation. Verify expiry and logout in staging. |

## C. API and backend

| # | Action | Status | Evidence and next step |
|---|---|---|---|
| 10 | Server rate limits | Implemented | src/app/api/{careers,enquiry,chat}/route.ts sets per-IP limits of 10/hour for each form and 60/minute for chat, with 429 responses. src/server/auth/rateLimiter.ts stores counters in process memory. Verify proxy IP handling and shared enforcement if multiple workers run. |
| 11 | Input and payload limits | Partial | The three routes use schemas and check declared Content-Length against 50,000 bytes for careers and 10,000 for chat and enquiry. Confirm actual byte limits at ingress or enforce them during reads. src/validations/careerApplication.ts limits LinkedIn text length but does not validate URL format. |
| 12 | Careers uploads | N/A | src/components/careers/CareersForm.tsx line 274 submits JSON. The careers route and schema have no file field or storage path. Confirm staging uses this version. This finding covers careers only. |
| 13 | Chat prompt and cost limits | Implemented | src/app/api/chat/route.ts caps messages at 500 characters and limits requests. src/lib/chat/riyaKnowledge.ts line 128 uses local data and search. No paid model call found there. Check separate Enrolyx chatbot billing under item 19. |
| 14 | Safe API errors | Partial | careers/route.ts lines 47–52 returns flattened field errors. Chat and enquiry return the first schema message. Map errors to approved user-facing messages and restrict detailed database diagnostics to authorized operators. |
| 15 | Protected endpoint authorization | Partial | Admin media diagnostics checks manageContent, scheduled publishing and search sync verify secrets. src/app/api/db-health/route.ts distinguishes session presence but has no operator role check for detailed diagnostics. Resolve item 3 and verify each protected operation against the matrix. |

## D. Admissions integration

| # | Action | Status | Evidence and next step |
|---|---|---|---|
| 16 | OTP lockout | Evidence | Request Enrolyx failed-attempt limits, lockout duration and test evidence. |
| 17 | SMS throttling and CAPTCHA | Evidence | Obtain Enrolyx SMS quotas and evidence of server-side CAPTCHA validation. |
| 18 | Sensitive URL parameters | Partial | src/components/integrations/MerittoEnquiryWidget.tsx lines 12–16 uses a site identifier and campaign tags. No applicant data appears in this URL. Verify vendor-generated requests and redirects using synthetic data. |
| 19 | Widget permissions and scripts | Partial | MerittoEnquiryWidget.tsx line 103 injects an external script. src/components/layout/SiteChrome.tsx lines 48–50 loads a separate campus chatbot. Confirm required origins, downstream scripts, data access and vendor usage limits. |

## E. Deployment and validation

| # | Action | Status | Evidence and next step |
|---|---|---|---|
| 20 | Dependency scan | Partial | Scan completed with outstanding findings below. Update affected dependencies, regression-test and rescan. |
| 21 | Server secrets | Partial | .env is untracked. src/lib/env.ts reads server settings. Only NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_SOCIAL_API_URL were found as public variables in src. Verify hosting settings and scan the release bundle. |
| 22 | Database access and recovery | Partial | docs/DATABASE_LEAST_PRIVILEGE_SPEC.md, docs/DATABASE_BACKUP_RESTORE_RUNBOOK.md and scripts/ops/backup-db.sh and restore-db.sh exist. Obtain actual grants, backup access settings, recent job results and a successful restore record. |
| 23 | DNSSEC and CAA | Evidence | Confirm both against the final institutional domain and retain DNS evidence. |
| 24 | Comprehensive VAPT and closure | Evidence | The supplied assessment was limited to external black-box testing and internal admin review. Obtain comprehensive testing and remediation records for the release candidate. |
| 25 | Final validation | Evidence | Attach retest results, owners, dates, unresolved exceptions and final technical sign-off to the Action Taken Report. |

## Dependency results

| Command | Critical | High | Moderate | Total |
|---|---:|---:|---:|---:|
| npm audit --audit-level=high | 1 | 4 | 9 | 14 |
| npm audit --omit=dev --audit-level=high | 0 | 4 | 2 | 6 |

The critical cross-spawn entry drops out when development dependencies are omitted. The four high entries are domutils, effect, @prisma/config and prisma. The latter three are in the same dependency chain. The two production moderate entries are sanitize-html and semver. These counts describe affected packages and do not establish runtime exploitability. npm suggested a major prerelease Prisma upgrade. Review supported versions before applying changes. No automatic fixes were applied.
