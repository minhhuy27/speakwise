interface RateLimitBucket {
  timestamps: number[];
  windowMs: number;
}

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const MAX_TRACKED_KEYS = 1000;
const rateLimitStore = new Map<string, RateLimitBucket>();

function pruneStaleEntries(now: number): void {
  for (const [entryKey, bucket] of rateLimitStore.entries()) {
    const cutoff = now - bucket.windowMs;
    const activeTimestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    if (activeTimestamps.length === 0) {
      rateLimitStore.delete(entryKey);
    } else if (activeTimestamps.length !== bucket.timestamps.length) {
      bucket.timestamps = activeTimestamps;
    }
  }
}

/**
 * Evaluates a sliding-window rate limit for the given key and records the request if allowed.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions
): RateLimitResult {
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now();

  if (limit <= 0 || windowMs <= 0) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(Math.max(windowMs, 1000) / 1000)),
    };
  }

  if (rateLimitStore.size > MAX_TRACKED_KEYS) {
    pruneStaleEntries(now);
  }

  const cutoff = now - windowMs;
  const existing = rateLimitStore.get(key);
  const activeTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (activeTimestamps.length >= limit) {
    const oldestInWindow = activeTimestamps[0] ?? now;
    const retryAfterMs = Math.max(0, oldestInWindow + windowMs - now);
    const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));

    rateLimitStore.set(key, { timestamps: activeTimestamps, windowMs });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  activeTimestamps.push(now);
  rateLimitStore.set(key, { timestamps: activeTimestamps, windowMs });

  return {
    allowed: true,
    remaining: Math.max(0, limit - activeTimestamps.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Clears the in-memory sliding-window rate limit store (intended for unit tests).
 */
export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}
