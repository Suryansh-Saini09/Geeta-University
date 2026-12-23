// Use a unique, expiring test quota. No live account or form counters are touched.
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { clearRequestLimit, limitRequest } from "../src/server/auth/requestLimits";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in this process.");
  const key = process.env.GU_QUOTA_TEST_ID;
  if (key) {
    if (!/^test-[a-f0-9-]{36}$/.test(key)) throw new Error("Invalid test ID");
    const result = await limitRequest(key, 1, 60);
    assert.equal(result.success, false, "Second worker did not see the shared limit");
    assert.ok(result.resetSeconds > 0 && result.resetSeconds <= 60);
    await clearRequestLimit(key);
    return;
  }
  const id = "test-" + randomUUID();
  const { prisma } = await import("../src/server/db/client");
  const { createHash } = await import("node:crypto");
  const where = { keyHash: createHash("sha256").update(id).digest("hex") };
  assert.ok((await limitRequest(id, 1, 60)).success);
  assert.equal(await prisma.rateLimitBucket.count({ where }), 1, "Missing test row");
  const second = spawnSync(process.execPath, ["--import", "tsx", process.argv[1]], {
    env: { ...process.env, GU_QUOTA_TEST_ID: id }, timeout: 15000, stdio: "inherit",
  });
  assert.equal(second.status, 0, "Shared limit verification failed");
  assert.ok((await limitRequest(id, 1, 60)).success, "Shared reset failed");
  await clearRequestLimit(id);
  assert.equal(await prisma.rateLimitBucket.count({ where }), 0, "Failed to clear test row");
  console.log("PASS two workers shared and reset one temporary quota.");
}
main().then(() => process.exit(0), error => {
  console.error(error instanceof Error ? error.message : "Quota check failed");
  process.exit(1);
});
