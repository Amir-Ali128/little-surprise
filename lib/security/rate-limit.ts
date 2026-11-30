/**
 * Small in-memory fixed-window limiter for unlock attempts. It is best-effort
 * (per server instance) — enough to slow down guessing on a tiny private site.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

export class AttemptLimiter {
  private buckets = new Map<string, Bucket>();
  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5000,
  ) {}

  /** Returns `true` if the attempt is allowed and records it. */
  hit(key: string, now = Date.now()): boolean {
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      if (this.buckets.size >= this.maxKeys) this.prune(now);
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    b.count += 1;
    return b.count <= this.maxAttempts;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  retryAfterSeconds(key: string, now = Date.now()): number {
    const b = this.buckets.get(key);
    return b ? Math.max(0, Math.ceil((b.resetAt - now) / 1000)) : 0;
  }

  private prune(now: number): void {
    for (const [k, v] of this.buckets) if (v.resetAt <= now) this.buckets.delete(k);
    if (this.buckets.size >= this.maxKeys) this.buckets.clear();
  }
}
