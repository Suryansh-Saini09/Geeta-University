import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/client";
import { checkRateLimit, resetRateLimit, rememberWindow, type RateLimitResult } from "./rateLimiter";

const storeKey = (key: string) => createHash("sha256").update(key).digest("hex");
let retryAfter = 0;
let nextCleanup = 0;

function unavailable() {
  if (Date.now() < retryAfter) return;
  retryAfter = Date.now() + 15_000;
  console.warn("MySQL rate limiter unavailable. Using local limits for 15 seconds. Check RateLimitBucket and database permissions.");
}

// Expiration is enforced on every read. Reclaim inactive rows in small indexed
// batches outside the quota transaction, without a cron job or a database event.
async function cleanupExpired() {
  if (Date.now() < nextCleanup) return;
  nextCleanup = Date.now() + 60_000;
  try {
    // Discover candidates without locking the expiry index. Writers and resets
    // lock by primary key first, so cleanup must follow the same lock order.
    const expired = await prisma.$queryRaw<Array<{ keyHash: string }>>`
      SELECT keyHash FROM RateLimitBucket
      WHERE expiresAtMs <= UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000
      ORDER BY expiresAtMs LIMIT 500`;
    if (expired.length) {
      // Check the expiry again in case a request renewed a bucket meanwhile.
      await prisma.$executeRaw`
        DELETE b FROM RateLimitBucket AS b FORCE INDEX (PRIMARY)
        WHERE keyHash IN (${Prisma.join(expired.map(row => row.keyHash).sort())})
        AND expiresAtMs <= UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000`;
    }
    if (expired.length === 500) nextCleanup = Date.now() + 1000;
  } catch {
    console.warn("MySQL rate limit cleanup failed. Check DELETE permission on RateLimitBucket.");
  }
}

async function consume(keyHash: string, limit: number, seconds: number) {
  return prisma.$transaction(async tx => {
    // Upsert takes an exclusive InnoDB lock even for an existing row. The
    // following read sees the last committed window after waiting for the lock.
    await tx.$executeRaw`
      INSERT INTO RateLimitBucket (keyHash, attempts, expiresAtMs)
      VALUES (${keyHash}, '[]', 0)
      ON DUPLICATE KEY UPDATE keyHash = keyHash`;
    const [row] = await tx.$queryRaw<Array<{ attempts: string; nowMs: bigint }>>`
      SELECT attempts, CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000 AS SIGNED) AS nowMs
      FROM RateLimitBucket WHERE keyHash = ${keyHash} FOR UPDATE`;
    const now = Number(row.nowMs);
    const windowMs = seconds * 1000;
    const previous: unknown = JSON.parse(row.attempts);
    if (!Array.isArray(previous) || !previous.every(Number.isSafeInteger)) {
      throw new Error("Invalid rate limit window");
    }
    const times: number[] = previous.filter(time => time > now - windowMs);
    const success = times.length < limit;
    if (success) {
      times.push(now);
      await tx.$executeRaw`
        UPDATE RateLimitBucket
        SET attempts = ${JSON.stringify(times)}, expiresAtMs = ${BigInt(now + windowMs)}
        WHERE keyHash = ${keyHash}`;
    }
    return { times, now, success };
  });
}

export async function limitRequest(key: string, limit: number, seconds: number): Promise<RateLimitResult> {
  const hash = storeKey(key);
  if (process.env.DATABASE_URL && Date.now() >= retryAfter) {
    try {
      const { times, now, success } = await consume(hash, limit, seconds);
      rememberWindow(hash, times, now);
      void cleanupExpired();
      return {
        success,
        remaining: Math.max(0, limit - times.length),
        resetSeconds: success ? seconds : Math.max(1, Math.ceil((times[0] + seconds * 1000 - now) / 1000)),
      };
    } catch {
      unavailable();
    }
  }
  return checkRateLimit(hash, limit, seconds);
}

export async function clearRequestLimit(key: string) {
  const hash = storeKey(key);
  resetRateLimit(hash);
  if (!process.env.DATABASE_URL) return;
  try {
    await prisma.rateLimitBucket.deleteMany({ where: { keyHash: hash } });
  } catch {
    unavailable();
  }
}
