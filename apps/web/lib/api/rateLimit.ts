/**
 * In-memory sliding-window rate limiter.
 *
 * Limits are per process: serverless instances each keep their own counters,
 * so this is abuse friction, not a hard global quota. Good enough for the free
 * tier; move to a DB-backed counter only if the product needs hard guarantees.
 */

const CLEANUP_THRESHOLD = 10_000;
const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterMs: number;
}

function sweep(now: number, windowMs: number): void {
  for (const [key, hits] of buckets) {
    const live = hits.filter((timestamp) => now - timestamp < windowMs);
    if (live.length === 0) buckets.delete(key);
    else buckets.set(key, live);
  }
}

/** Record a hit for `key`; returns whether it is allowed under `limit` per `windowMs`. */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  if (buckets.size > CLEANUP_THRESHOLD) sweep(now, windowMs);

  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
  const oldest = hits[0];

  if (hits.length >= limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterMs: oldest === undefined ? windowMs : Math.max(0, oldest + windowMs - now),
    };
  }

  hits.push(now);
  buckets.set(key, hits);
  return { ok: true, remaining: limit - hits.length, retryAfterMs: 0 };
}

/** Test helper: forget every bucket. */
export function resetRateLimits(): void {
  buckets.clear();
}
