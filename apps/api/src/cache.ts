/**
 * Minimal in-process TTL cache. No dependencies, no background timers: expired
 * entries are dropped lazily on read, and the oldest key is evicted once the
 * cache is full. Intended only for cheap, low-cardinality read paths such as
 * the public home/meta payloads.
 */
export interface TtlCacheOptions {
  ttlMs: number;
  maxEntries?: number;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(options: TtlCacheOptions) {
    this.ttlMs = Math.max(options.ttlMs, 0);
    this.maxEntries = Math.max(options.maxEntries ?? 32, 1);
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    if (!this.store.has(key) && this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next();
      if (!oldest.done) this.store.delete(oldest.value);
    }
    this.store.set(key, { expiresAt: Date.now() + this.ttlMs, value });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}
