import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { POST as searchSyncPost } from "../src/app/api/sync/search/route";

/**
 * Security test suite for `/api/sync/search` webhook authentication & fail-closed behavior.
 * Runs completely offline without touching the database.
 */

function makeWebhookRequest(
  body: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest("https://geetauniversity.edu.in/api/sync/search", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function runTests(): Promise<void> {
  const prevSyncSecret = process.env.SYNC_SECRET_TOKEN;
  const prevWebhookSecret = process.env.CMS_WEBHOOK_SECRET;

  try {
    // 1. Verify hardcoded fallback literal is completely absent from route source
    const routeSource = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/sync/search/route.ts"),
      "utf8"
    );
    assert.equal(
      routeSource.includes("gu_cms_sync_secret_2026"),
      false,
      "Hardcoded fallback secret must not exist in search sync route"
    );
    assert.ok(
      routeSource.includes("timingSafeEqual"),
      "Search sync route must use crypto.timingSafeEqual"
    );

    // 2. Confirm CMS-4B Prisma blog search sync has zero dependency on external webhook
    const blogSyncSource = fs.readFileSync(
      path.join(process.cwd(), "src/server/services/blogSearchSync.ts"),
      "utf8"
    );
    assert.equal(blogSyncSource.includes("/api/sync/search"), false);
    assert.equal(blogSyncSource.includes("SYNC_SECRET_TOKEN"), false);
    assert.equal(blogSyncSource.includes("CMS_WEBHOOK_SECRET"), false);
    console.log("[PASS] 1. Source guarantees: fallback removed & CMS-4B independent");

    // 3. Fail closed with HTTP 503 when neither SYNC_SECRET_TOKEN nor CMS_WEBHOOK_SECRET is configured
    delete process.env.SYNC_SECRET_TOKEN;
    delete process.env.CMS_WEBHOOK_SECRET;

    const resMissingNoHeader = await searchSyncPost(
      makeWebhookRequest({ action: "reindex" })
    );
    assert.equal(resMissingNoHeader.status, 503);

    // Must still reject old fallback secret with 503 when unconfigured
    const resMissingLegacySecret = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer gu_cms_sync_secret_2026" }
      )
    );
    assert.equal(resMissingLegacySecret.status, 503);

    // Whitespace-only env vars must also fail closed with 503
    process.env.SYNC_SECRET_TOKEN = "   \t  ";
    process.env.CMS_WEBHOOK_SECRET = "   ";
    const resWhitespaceEnv = await searchSyncPost(
      makeWebhookRequest({ action: "reindex" }, { "x-sync-token": "anything" })
    );
    assert.equal(resWhitespaceEnv.status, 503);
    console.log("[PASS] 2. Missing / blank secrets fail closed with HTTP 503");

    // 4. Per-request secret reading & trimming with SYNC_SECRET_TOKEN
    process.env.SYNC_SECRET_TOKEN = "  prod_sync_secret_token_alpha_9988  ";
    delete process.env.CMS_WEBHOOK_SECRET;

    // Missing token -> 401
    const resNoAuth = await searchSyncPost(
      makeWebhookRequest({ action: "reindex" })
    );
    assert.equal(resNoAuth.status, 401);

    // Wrong length (shorter) -> 401 (no timingSafeEqual RangeError)
    const resShortToken = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer short" }
      )
    );
    assert.equal(resShortToken.status, 401);

    // Wrong length (longer) -> 401
    const resLongToken = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        {
          Authorization:
            "Bearer prod_sync_secret_token_alpha_9988_with_extra_bytes_here",
        }
      )
    );
    assert.equal(resLongToken.status, 401);

    // Same length, invalid characters -> 401
    const resSameLenWrong = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer prod_sync_secret_token_alpha_9989" }
      )
    );
    assert.equal(resSameLenWrong.status, 401);

    // Old hardcoded secret must be 401 when configured
    const resOldFallbackRejected = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer gu_cms_sync_secret_2026" }
      )
    );
    assert.equal(resOldFallbackRejected.status, 401);

    // Empty Bearer token must not bypass even if non-empty header wrapper is sent
    const resEmptyBearer = await searchSyncPost(
      makeWebhookRequest({ action: "reindex" }, { Authorization: "Bearer   " })
    );
    assert.equal(resEmptyBearer.status, 401);

    // Valid Bearer credential (including trimmed env secret) -> 200
    const resValidBearer = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer prod_sync_secret_token_alpha_9988" }
      )
    );
    assert.equal(resValidBearer.status, 200);
    const validBearerJson = await resValidBearer.json();
    assert.equal(validBearerJson.success, true);
    assert.equal(validBearerJson.action, "reindex_triggered");

    // Valid x-sync-token credential -> 200
    const resValidHeader = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { "x-sync-token": "prod_sync_secret_token_alpha_9988" }
      )
    );
    assert.equal(resValidHeader.status, 200);
    console.log("[PASS] 3. Invalid tokens / wrong lengths -> 401; valid Bearer & x-sync-token -> 200");

    // 5. Fallback env var CMS_WEBHOOK_SECRET works when SYNC_SECRET_TOKEN is unset or blank
    process.env.SYNC_SECRET_TOKEN = "   ";
    process.env.CMS_WEBHOOK_SECRET = " webhook_alt_secret_beta_7766\n";

    const resWebhookAuth = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { "x-sync-token": "webhook_alt_secret_beta_7766" }
      )
    );
    assert.equal(resWebhookAuth.status, 200);

    // Malformed JSON after valid auth returns safe 400 (not 500 error leak)
    const resBadJson = await searchSyncPost(
      makeWebhookRequest("{not-valid-json", {
        Authorization: "Bearer webhook_alt_secret_beta_7766",
      })
    );
    assert.equal(resBadJson.status, 400);
    const badJsonPayload = await resBadJson.json();
    assert.equal(
      JSON.stringify(badJsonPayload).includes("webhook_alt_secret_beta_7766"),
      false
    );

    // Unsupported action still validates cleanly -> 400
    const resBadAction = await searchSyncPost(
      makeWebhookRequest(
        { action: "unknown_op" },
        { Authorization: "Bearer webhook_alt_secret_beta_7766" }
      )
    );
    assert.equal(resBadAction.status, 400);

    // Secret updates dynamically per request without restarting module
    process.env.SYNC_SECRET_TOKEN = "rotated_secret_gamma_1122";
    const resOldRotatedOut = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer webhook_alt_secret_beta_7766" }
      )
    );
    assert.equal(resOldRotatedOut.status, 401);
    const resNewRotatedIn = await searchSyncPost(
      makeWebhookRequest(
        { action: "reindex" },
        { Authorization: "Bearer rotated_secret_gamma_1122" }
      )
    );
    assert.equal(resNewRotatedIn.status, 200);
    console.log("[PASS] 4. CMS_WEBHOOK_SECRET support, per-request rotation & safe error responses");

    console.log("\nALL SEARCH WEBHOOK SECURITY TESTS PASSED.");
  } finally {
    if (prevSyncSecret === undefined) delete process.env.SYNC_SECRET_TOKEN;
    else process.env.SYNC_SECRET_TOKEN = prevSyncSecret;

    if (prevWebhookSecret === undefined) delete process.env.CMS_WEBHOOK_SECRET;
    else process.env.CMS_WEBHOOK_SECRET = prevWebhookSecret;
  }
}

runTests().catch((err) => {
  console.error("Search webhook security test failed:", err);
  process.exit(1);
});
