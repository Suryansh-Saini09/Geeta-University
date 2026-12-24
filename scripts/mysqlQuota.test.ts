import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { prisma } from "../src/server/db/client";
import { limitRequest, clearRequestLimit } from "../src/server/auth/requestLimits";

// Opt-in only, on a disposable database. The application cleanup may remove
// expired buckets, so never use a staging or production URL for this suite.
test("MySQL serializes a burst, expires entries, reclaims old rows and resets", {
  skip: process.env.GU_TEST_MYSQL !== "1",
}, async () => {
  const db = new URL(process.env.DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(db.hostname) && db.pathname === "/quota_test");
  const id = randomUUID();
  const keyHash = createHash("sha256").update(id).digest("hex");
  const expired = createHash("sha256").update(randomUUID()).digest("hex");
  try {
    await prisma.rateLimitBucket.create({ data: { keyHash: expired, attempts: "[]", expiresAtMs: BigInt(1) } });
    const results = await Promise.all(Array.from({ length: 40 }, () => limitRequest(id, 10, 60)));
    assert.equal(results.filter(r => r.success).length, 10);
    assert.ok(results.every(r => r.resetSeconds > 0 && r.resetSeconds <= 60));
    const row = await prisma.rateLimitBucket.findUniqueOrThrow({ where: { keyHash } });
    const times = JSON.parse(row.attempts);
    assert.equal(times.length, 10);
    assert.ok(times.every(Number.isSafeInteger));
    // Age only one entry. A sliding window must admit exactly one more.
    times[0] -= 61000;
    await prisma.rateLimitBucket.update({ where: { keyHash }, data: { attempts: JSON.stringify(times) } });
    assert.ok((await limitRequest(id, 10, 60)).success);
    assert.ok(!(await limitRequest(id, 10, 60)).success);
    await clearRequestLimit(id);
    assert.equal(await prisma.rateLimitBucket.count({ where: { keyHash } }), 0);
    assert.ok((await limitRequest(id, 1, 1)).success);
    await wait(1100);
    assert.ok((await limitRequest(id, 1, 1)).success);
    assert.equal(await prisma.rateLimitBucket.count({ where: { keyHash: expired } }), 0);
  } finally {
    await prisma.rateLimitBucket.deleteMany({ where: { keyHash: { in: [keyHash, expired] } } });
    await prisma.$disconnect();
  }
});
