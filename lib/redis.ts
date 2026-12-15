import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

const globalForRedis = globalThis as unknown as { __redis?: Redis };

/** Shared command connection. lazyConnect keeps `next build` from dialing Redis. */
export const redis =
  globalForRedis.__redis ??
  new Redis(REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
  });

if (process.env.NODE_ENV !== "production") globalForRedis.__redis = redis;

redis.on("error", (err) => {
  console.error("[redis]", err.message);
});

/** Dedicated connection for SUBSCRIBE (a subscribed connection cannot run other commands). */
export function createSubscriber(): Redis {
  const sub = new Redis(REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
  sub.on("error", (err) => console.error("[redis:sub]", err.message));
  return sub;
}

/** Fixed-window rate limiter. Returns remaining seconds until reset when blocked, else 0. */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<number> {
  const k = `rl:${key}`;
  const count = await redis.incr(k);
  if (count === 1) await redis.expire(k, windowSeconds);
  if (count > limit) {
    const ttl = await redis.ttl(k);
    return ttl > 0 ? ttl : windowSeconds;
  }
  return 0;
}
