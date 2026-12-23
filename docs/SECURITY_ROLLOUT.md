# Geeta University security rollout

23 December 2026 • Staging first • No schema migration required

This follow-up supersedes the implementation status in [the original 25-point review](SECURITY_ACTION_REVIEW_2026-12-23.md). It records code changes and remaining checks. The changes have not been deployed or independently signed off.

## Protect access during rollout

1. Back up the database and hosting configuration. Confirm the hosting operator can update secrets and restart all workers independently of CMS access. Plan for administrators to sign in again. This release changes the session hash and changing the admin policy settings later also invalidates existing sessions.
2. Set `ADMIN_EMAIL_DOMAINS` to the approved comma-separated domains. The default is `geetauniversity.edu.in`. Initially leave `ADMIN_ENFORCE_EMAIL=false` and `ADMIN_MFA_REQUIRED=false`. Keep `ADMIN_TOTP_KEYS` empty until ready for enrollment. Install the lockfile with `npm ci`, run `npm run build` against the staging environment, then start the application.
3. Review **Admin → Users**. Use a second authorized Super Admin to change the current Super Admin's address because self-editing is disabled. Confirm the new address works before retiring old access. Replace Gmail and .local addresses, suspend unused accounts, revoke old sessions and record the reviewer and date. Update SEED_ADMIN_EMAIL in local and hosted secrets if used. Do not run the seed to migrate accounts, as it can reset a password and grant Super Admin rights.
4. Enroll each active CMS user, including Editors. Use the immutable user ID from the admin edit URL or an authorized database export. Generate a different key per person in a private terminal in the repository. Do not paste secrets in tickets or audit evidence.

```sh
node --input-type=module -e 'import {Secret} from "otpauth"; console.log(new Secret({size:20}).base32)'
```

5. Provision the key privately in that person's authenticator as time-based, SHA-1, six digits, 30 seconds. Store the same key in the hosting secret manager. Set the server-only environment variable `ADMIN_TOTP_KEYS` to a single JSON object shaped like `{"USER_ID":"32_UPPERCASE_BASE32_CHARACTERS"}` with real IDs and generated keys. Use identical settings on all workers. Never use NEXT_PUBLIC for these settings. Synchronize server and phone clocks. A mapped account requires its code immediately even during enrollment. Each code works once during its current 30-second window.
6. Restart and confirm sign-in in a fresh browser for enrolled accounts. Verify missing or incorrect codes are denied and that a second authorized Super Admin can log in. Only after all active accounts have been tested, set **ADMIN_MFA_REQUIRED=true** and **ADMIN_ENFORCE_EMAIL=true**. Restart all workers and test again. Unmapped users will be denied, including newly created accounts until provisioned. Invalid JSON can prevent all sign-ins.
7. For a lost device, verify identity through the university's recovery process, revoke sessions and replace only that user's key in the secret manager. Restart and repeat enrollment. Preserve audited hosting access for emergency rotation. There is no self-service reset or backup-code flow.

## Hosting and staging checks

- Set `TRUSTED_PROXY_PROVIDER=hostinger` only for that proxy configuration. Verify the trusted proxy overwrites incoming client-IP headers, the origin only accepts proxy traffic, and distinct networks receive separate quotas. For shared enforcement set `RATE_LIMIT_REDIS_URL` to a private Redis connection using TLS. Use separate staging and production stores. Check the shared counters across workers and monitor fallback warnings. With Redis missing or unavailable each process enforces its own limits.
- Keep HTML dynamic. Verify the CDN preserves the per-response CSP and matching script nonces. Do not cache HTML independently of its headers. Purge stale HTML when releasing. Test navigation, admin editing, embedded forms, chatbot, maps, video and admissions across mobile and desktop. Inline CSS remains permitted for existing dynamic styles and third-party widgets. Check browser CSP messages before release.
- Confirm database grants, backup encryption, restricted storage, retention and a restore into a separate environment. See [least privilege](DATABASE_LEAST_PRIVILEGE_SPEC.md) and [recovery](DATABASE_BACKUP_RESTORE_RUNBOOK.md). Review hosted secrets and scan the actual release bundle. Check DNSSEC and CAA on the final domain with the DNS operator.
- Request Enrolyx evidence for OTP lockout, SMS limits, CAPTCHA enforcement, data handling, chatbot charges and script dependencies. Inspect redirects and requests with synthetic student data for sensitive URL parameters.
- Commission the final VAPT and retest. Record each finding's owner, target date, evidence, exceptions and closure approval. Keep personal data, keys, codes and session cookies out of screenshots.

## Audit cross-reference

| Items | Code outcome | Evidence still needed |
|---|---|---|
| 1–2 | Authenticator verification and institutional account policy added. Creation and seeding enforce approved domains. Existing-account enforcement is staged. | Enrollment, account changes and strict-mode sign-in |
| 3–5 | Footer uses navigation privileges. Dashboard log query and display require audit access. Role matrix retained. | Test each role with real staging sessions and document account review |
| 6–9 | Per-request script nonce, frame restrictions and five headers. Existing session expiry and logout retained. | CDN headers, widget compatibility, session expiry and logout |
| 10–11 | Optional Redis sliding windows, local fallback, streamed byte limits and field validation | Shared quotas, proxy configuration and successful form delivery |
| 12–13 | Careers remains JSON-only. Local chat retains length and rate caps. | Confirm deployed form and external chatbot costs |
| 14–15 | Public validation errors use fixed messages. Detailed database and media diagnostics limited to Super Admin. | Role-by-role staging regression and endpoint coverage |
| 16–19 | Vendor scripts remain allowed by CSP. | Vendor evidence and traffic review |
| 20–21 | Updated dependencies and lockfile. Both npm scans reported zero advisories. No exact matches for three local secret values across 235 built JS files. | Repeat on final release and verify hosted configuration |
| 22–25 | Existing grant and recovery procedures available. | Infrastructure evidence, DNS, VAPT and final approval |

## Local verification

- TypeScript passed. The Next.js production webpack build passed with an intentionally disconnected database, producing expected CMS fallback warnings. Rebuild with staging data before deployment.
- `npx tsx --test scripts/securityControls.test.ts` passed six tests. Both `npm audit` and `npm audit --omit=dev` returned zero findings. Targeted lint reported warnings and no errors.
- Local production server returned 200 on login, home and careers with nonce-matched inline scripts. Browser check confirmed the OTP field and interactive password visibility toggle. All three public POST routes returned 400 for invalid JSON objects and 413 for oversized requests. Anonymous media diagnostics returned 401.
- Successful database logins, replay rejection in a real database, role transitions, Redis, CRM delivery, third-party widgets and production infrastructure still require staging or operator verification.
