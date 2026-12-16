// memory + localStorage cache (TTL সহ)
const mem = new Map();
const P = 'nf:';

export function cacheGet(key) {
  const m = mem.get(key);
  if (m && m.exp > Date.now()) return m.v;
  try {
    const raw = localStorage.getItem(P + key);
    if (raw) {
      const o = JSON.parse(raw);
      if (o.exp > Date.now()) { mem.set(key, o); return o.v; }
    }
  } catch { /* ignore */ }
  return null;
}

export function cacheSet(key, v, ttlMs = 10 * 60 * 1000) {
  const o = { v, exp: Date.now() + ttlMs };
  mem.set(key, o);
  try { localStorage.setItem(P + key, JSON.stringify(o)); } catch { /* ignore */ }
}

export function cacheClearAll() {
  mem.clear();
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(P)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

export function cacheClear(key) {
  mem.delete(key);
  try { localStorage.removeItem(P + key); } catch { /* ignore */ }
}
