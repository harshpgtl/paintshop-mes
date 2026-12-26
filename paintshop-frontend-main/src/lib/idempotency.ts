interface CachedEntry {
  status: number;
  body: unknown;
  expiresAt: number;
}

const TTL_MS = 60_000;
const cache = new Map<string, CachedEntry>();

export function getIdempotentResponse(key: string | null): CachedEntry | null {
  if (!key) return null;
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry;
}

export function setIdempotentResponse(key: string | null, status: number, body: unknown): void {
  if (!key) return;
  const now = Date.now();
  if (cache.size > 500) {
    for (const [k, v] of cache.entries()) {
      if (now > v.expiresAt) cache.delete(k);
    }
  }
  cache.set(key, { status, body, expiresAt: now + TTL_MS });
}
