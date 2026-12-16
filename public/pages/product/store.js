import { api } from '../../js/core/api.js';
import { cacheGet, cacheSet, cacheClear } from '../../js/core/cache.js';

// Product list ও buy price দুটোই সার্ভারে ১ read এ আসে, এখানে আবার cache হয়।
const TTL = 10 * 60 * 1000;
let list = null;
let listAt = 0;
let buy = null;

export async function loadProducts(force = false) {
  if (!force && list && Date.now() - listAt < TTL) return list;
  if (!force && !list) {
    const c = cacheGet('products');
    if (c) { list = c; listAt = Date.now(); return list; }
  }
  const { items } = await api('/products');
  list = items;
  listAt = Date.now();
  cacheSet('products', list, TTL);
  return list;
}

// স্টক বদলের পর সার্ভারের দেওয়া নতুন সারসংক্ষেপ বসায়, আবার পুরো list পড়তে হয় না
export function patchProductLocal(item) {
  if (!list) return;
  const i = list.findIndex((p) => p.id === item.id);
  if (i >= 0) list[i] = item;
  cacheSet('products', list, TTL);
}

export function invalidateProducts() { list = null; listAt = 0; cacheClear('products'); }

// শুধু admin: { items: { productId: { b, v: {variantId: n} } }, updatedAt }
export async function loadBuyPrices(force = false) {
  if (!force && buy) return buy;
  if (!force) {
    const c = cacheGet('buyprices');
    if (c) { buy = c; return buy; }
  }
  buy = await api('/products/buy-prices');
  cacheSet('buyprices', buy, 30 * 60 * 1000);
  return buy;
}

export function setBuyLocal(id, value) {
  if (!buy) return;
  if (value) buy.items[id] = value; else delete buy.items[id];
  cacheSet('buyprices', buy, 30 * 60 * 1000);
}

export function resetProductStores() { list = null; buy = null; }
