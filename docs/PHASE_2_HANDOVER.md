# Phase 2 application security handover

Geeta University staging website, 23 December 2026

**Decision:** Ready for a controlled staging deployment. Production sign-off remains open. This record covers the local working tree based on 8bf492f. Phase 1 completion was reported by the site owner. Leave the existing MFA, institutional email settings and administrator keys in place.

## What changed and what still needs evidence

| Audit items | Local result | Staging acceptance |
|---|---|---|
| 6–8. CSP, frames and headers | Nonce-based scripts, self-only frame ancestors and the five requested headers passed locally. Inline script event attributes are explicitly blocked. Inline CSS remains enabled for dynamic styling and embedded widgets. | Check header preservation after CDN processing, layout, chat, maps, video and admissions. Record the CSS exception and any widget dependencies. |
| 9. Sessions | Sensitive admin and diagnostic responses now request private, uncached handling and suppress referrers. The existing session expiry and revocation rules remain. | Confirm fresh sign-in, logout, expiry and session revocation on staging. |
| 10. Server quotas | MySQL now controls the decision when available, including resets across workers. The local fallback remains active during outages. Nonempty public search requests now have a 120/minute per-IP limit. | Confirm trusted client addresses and cross-worker enforcement. Check for MySQL fallback warnings. |
| 11–12. Input and files | Actual byte limits remain 50,000 for careers and 10,000 for enquiry and chat. Search terms are capped at 500 characters, category at 100. Authenticated search sync accepts JSON or application/*+json up to 2 MiB. Careers still accepts no file attachments. | Confirm legitimate submissions and the largest normal sync event fit. Check that the deployed form has no separate file uploader. |
| 13–14. Chat and errors | Local chat still limits input to 500 characters. Search no longer returns raw error details. Diagnostics return controlled errors. The careers success log omits applicant names and departments. | Confirm end-to-end chat, redacted error responses and vendor spending limits. |
| 15. Permissions | Added server checks for news, live page sections, published translations, SEO page creation and media library reads. News drafts remain available to Editors. Direct writes to published page sections now require Admin or Super Admin. | Test the role matrix below with staging accounts. Record any CMS screens that still present restricted save options to Editors. |
| 16–19. Enrolyx and URL privacy | University forms strip query strings and fragments from page attribution. The API also removes URL credentials. Vendor script requests use origin-only referrers. This does not control what a vendor script reads or transmits after loading. | Inspect registration and login using synthetic details. Obtain the provider evidence below. |

## Staging operator checklist

1. **Prepare the database and deploy** following [the MySQL rollout](MYSQL_RATE_LIMITS.md). Apply only the new RateLimitBucket SQL before deploying. Keep existing MFA settings.
2. **Confirm proxy configuration** with the hosting operator. If Hostinger is the trusted ingress, set `TRUSTED_PROXY_PROVIDER=hostinger`. Verify it replaces client-supplied IP headers and the origin is restricted to the proxy. If a different trusted service terminates traffic, use the appropriate supported provider. Confirm distinct networks have separate quotas. A missing or shared client address can group visitors under one limit.
3. **Check the existing database connection.** Workers share MySQL quotas using DATABASE_URL. Confirm the new table is writable and check for fallback warnings.
4. **Verify shared quotas** with the phpMyAdmin check and the two-process test in [the MySQL rollout](MYSQL_RATE_LIMITS.md).
5. **Verify the deployed pages** using `node scripts/checkPhase2Headers.mjs https://YOUR-STAGING-HOST` from the repository. Replace the placeholder with the canonical HTTPS origin. The script makes four ordinary page requests without credentials. It expects HTTP 200, the five headers, a different nonce per response, matching inline script nonces and no-store for login. If staging has an access gate, verify the same properties in the signed-in browser. Keep HTML out of shared CDN caches and clear stale cached HTML after deployment. Static assets can remain cached.
6. **Exercise normal flows** on desktop and mobile. Use a test CRM destination and synthetic details. Confirm contact, PhD and careers submissions arrive once. Confirm search results, chat, registration, video, maps and embedded forms work. Review browser console CSP messages. Check that network requests and redirects exclude passwords, OTPs and personal details from URLs. Do not attach raw network exports containing cookies or secrets.
7. **Verify authenticated roles** with approved accounts. Editors can create news drafts and use media. They must be denied publication, reordering, deletion, editing published news and direct live section changes. Admins can publish and delete news. Only Super Admins can view detailed storage and database diagnostics. Test logout, session revocation and expiry in separate browser sessions. Record expected and actual outcomes.
8. **Obtain vendor evidence** using the request below. Attach the dated response, redacted screenshots, staging release identifier, test results and reviewer sign-off to the action report. Keep any failed or unverified item open for retest.

## Request for Enrolyx

Please provide dated security evidence for the Geeta University admissions widget and campus chatbot. Include the OTP expiry, failed-attempt threshold and lockout period, SMS resend cooldown and quotas, and evidence of server-side CAPTCHA validation. Confirm which scripts and domains are required, what student data is collected, where it is sent, retention periods and whether any personal data or OTPs appear in URLs or redirects. Please also provide the chatbot request limits, spending caps and billing alerts. Redact credentials and student records.

## Local verification record

- The production webpack build and TypeScript checks passed with an isolated, disconnected database. CMS fallback warnings were expected. Targeted ESLint reported 0 errors and 82 warnings.
- Nine security tests, the search webhook authentication suite and 59 mocked PhD enquiry checks passed. Both npm audit scans returned zero advisories.
- The MySQL 8.4 tests covered shared quota decisions, resets, expiry, cleanup and 40 simultaneous requests. The local fallback was also tested with an unreachable database.
- The header check passed locally. Anonymous media diagnostics returned 401 and admin users redirected to login. With the database disconnected, public health returned 503 with status and timestamp only. Search rejected an oversized term and defaulted invalid pagination safely.
- No hosted settings, accounts, production data or vendor systems were changed. Live authentication, successful database writes, CDN behaviour and third-party assurances remain outside the local results.
