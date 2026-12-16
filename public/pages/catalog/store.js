import { api } from '../../js/core/api.js';
import { cacheGet, cacheSet } from '../../js/core/cache.js';

// সব collection একবার পড়া হয় (collection সংখ্যা N হলে N read), তারপর cache।
// নিজের save/delete এ cache নিজেই আপডেট হয়, নতুন read লাগে না।
const KEY = 'catalog';
const TTL = 10 * 60 * 1000;
let current = null;
let loadedAt = 0;

const byOrder = (a, b) => (a.order - b.order) || String(a.name).localeCompare(String(b.name));
const sortList = (l) => [...l].sort(byOrder);

export async function loadCatalog(force = false) {
  if (!force && current && Date.now() - loadedAt < TTL) return current;
  if (!force && !current) {
    const c = cacheGet(KEY);
    if (c) { current = c; loadedAt = Date.now(); return current; }
  }
  const { collections } = await api('/catalog');
  current = sortList(collections);
  loadedAt = Date.now();
  cacheSet(KEY, current, TTL);
  return current;
}

export function saveCollectionLocal(col) {
  current = sortList([...(current || []).filter((c) => c.id !== col.id), col]);
  cacheSet(KEY, current, TTL);
  return current;
}

export function dropCollectionLocal(id) {
  current = (current || []).filter((c) => c.id !== id);
  cacheSet(KEY, current, TTL);
  return current;
}

export function resetCatalog() { current = null; loadedAt = 0; }

export const sortedEntries = (obj) =>
  Object.entries(obj || {}).map(([key, v]) => ({ key, ...v })).sort(byOrder);
