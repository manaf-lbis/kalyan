export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface IRateLimiter {
  consume(key: string): RateLimitResult;
}

/**
 * In-memory sliding-window rate limiter.
 * Single Responsibility: tracks request timestamps per key within a rolling window.
 */
export class SlidingWindowRateLimiter implements IRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  consume(key: string): RateLimitResult {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const existing = this.hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - now) / 1000)
      );
      this.hits.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    recent.push(now);
    this.hits.set(key, recent);

    // Periodic cleanup to prevent unbounded memory growth
    if (this.hits.size > 1000) {
      for (const [k, timestamps] of this.hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: this.maxRequests - recent.length,
      retryAfterSeconds: 0,
    };
  }
}

// Shared limiters (persist across hot reloads in dev via globalThis)
const globalForRateLimit = globalThis as unknown as {
  bulkWriteLimiter?: SlidingWindowRateLimiter;
  writeLimiter?: SlidingWindowRateLimiter;
  pinAttemptLimiter?: SlidingWindowRateLimiter;
};

// Max 20 bulk writes per minute as specified
export const bulkWriteLimiter =
  globalForRateLimit.bulkWriteLimiter ??
  new SlidingWindowRateLimiter(20, 60_000);

// Max 60 single writes per minute
export const writeLimiter =
  globalForRateLimit.writeLimiter ??
  new SlidingWindowRateLimiter(60, 60_000);

// Max 10 PIN attempts per 5 minutes to prevent brute-force
export const pinAttemptLimiter =
  globalForRateLimit.pinAttemptLimiter ??
  new SlidingWindowRateLimiter(10, 5 * 60_000);

if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.bulkWriteLimiter = bulkWriteLimiter;
  globalForRateLimit.writeLimiter = writeLimiter;
  globalForRateLimit.pinAttemptLimiter = pinAttemptLimiter;
}
