/**
 * In-memory TTL cache + concurrent in-flight request deduplication.
 * LIMITATION (no external database): Cache and in-flight maps live only in this Node.js
 * process memory and reset whenever the server restarts or redeploys.
 */

export const DEFAULT_CACHE_TTL_MS = (() => {
  const parsed = Number(process.env.LAB_CACHE_TTL_MS);
  if (Number.isFinite(parsed) && parsed >= 60_000 && parsed <= 120_000) {
    return parsed;
  }
  return 90_000; // Default 90s (within 60-120s window)
})();

interface CacheRecord<T> {
  expiresAt: number;
  value: T;
}

export class TtlCache {
  private readonly store = new Map<string, CacheRecord<unknown>>();
  private readonly defaultTtlMs: number;
  private readonly maxEntries: number;

  constructor(defaultTtlMs = DEFAULT_CACHE_TTL_MS, maxEntries = 600) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    const now = Date.now();
    if (this.store.size >= this.maxEntries) {
      for (const [k, v] of this.store.entries()) {
        if (v.expiresAt <= now) {
          this.store.delete(k);
        }
      }
      // If still at capacity, drop oldest entry (Map maintains insertion order)
      if (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey !== undefined) this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      expiresAt: now + ttlMs,
      value,
    });
  }
}

export class InFlightDeduper {
  private readonly pending = new Map<string, Promise<unknown>>();

  run<T>(key: string, factory: () => Promise<T>): Promise<T> {
    const existing = this.pending.get(key);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = factory().finally(() => {
      this.pending.delete(key);
    });
    this.pending.set(key, promise);
    return promise;
  }
}

export function buildLabCacheKey(
  chain: string,
  address: string,
  source: string,
  extra = '',
): string {
  const c = (chain || 'any').toLowerCase().trim();
  const a = (address || 'none').trim();
  const s = source.toLowerCase().trim();
  return extra ? `${c}:${a}:${s}:${extra}` : `${c}:${a}:${s}`;
}
