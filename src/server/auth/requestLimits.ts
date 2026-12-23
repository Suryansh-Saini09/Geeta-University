import { createHash, randomUUID } from "node:crypto";
import { createClient } from "redis";
import { checkRateLimit, resetRateLimit, type RateLimitResult } from "./rateLimiter";

// One atomic sliding window per key across workers. Do not put raw IPs or emails in Redis.
const slidingWindow = `
local now = redis.call('TIME')
local ms = now[1]*1000 + math.floor(now[2]/1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ms-window)
local count = redis.call('ZCARD', KEYS[1])
if count >= limit then
  local first = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, 0, math.ceil((first[2]+window-ms)/1000)}
end
redis.call('ZADD', KEYS[1], ms, ARGV[3])
redis.call('PEXPIRE', KEYS[1], window)
return {1, limit-count-1, window/1000}`;

let connection: ReturnType<typeof connect> | undefined;
let retryAfter = 0;

async function connect(url: string) {
  const client = createClient({
    url, disableOfflineQueue: true,
    socket: { connectTimeout: 1500, reconnectStrategy: false },
    commandOptions: { timeout: 1500 },
  });
  client.on("error", () => console.warn("Shared rate limit connection unavailable"));
  return client.connect();
}

async function sharedStore(url: string) {
  if (Date.now() < retryAfter) throw new Error("Shared limiter unavailable");
  connection ??= connect(url);
  const client = await connection;
  if (!client.isReady) throw new Error("Shared limiter disconnected");
  return client;
}

function unavailable() {
  if (Date.now() < retryAfter) return;
  connection?.then(client => { if (client.isOpen) client.destroy(); }).catch(() => {});
  connection = undefined;
  retryAfter = Date.now() + 15_000;
  console.warn("Falling back to local rate limits for 15 seconds");
}

const storeKey = (key: string) => "gu:limit:" + createHash("sha256").update(key).digest("hex");

export async function limitRequest(key: string, limit: number, seconds: number): Promise<RateLimitResult> {
  const url = process.env.RATE_LIMIT_REDIS_URL;
  const local = checkRateLimit(key, limit, seconds);
  if (!url || !local.success) return local;
  try {
    const client = await sharedStore(url);
    const [allowed, remaining, resetSeconds] = await client.eval(slidingWindow, {
      keys: [storeKey(key)], arguments: [String(seconds * 1000), String(limit), randomUUID()],
    }) as number[];
    return { success: allowed === 1, remaining, resetSeconds };
  } catch {
    unavailable();
    return local;
  }
}

export async function clearRequestLimit(key: string) {
  resetRateLimit(key);
  const url = process.env.RATE_LIMIT_REDIS_URL;
  if (!url) return;
  try {
    await (await sharedStore(url)).del(storeKey(key));
  } catch {
    unavailable();
  }
}
