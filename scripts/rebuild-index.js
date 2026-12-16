// product_index নতুন করে বানায় (Phase 2 এর পুরনো product থাকলে একবার চালান)
// ব্যবহার: node scripts/rebuild-index.js
import 'dotenv/config';
import { db } from '../src/config/firebase.js';
import { buildIndexItem, productIndex } from '../src/services/product/productIndex.js';

const snap = await db.collection('products').get();
const items = {};
snap.forEach((d) => {
  const data = d.data();
  items[d.id] = { ...buildIndexItem(data), updatedAt: data.updatedAt?.toMillis?.() ?? Date.now() };
});
await productIndex.ref.set({ items, updatedAt: Date.now() });
console.log(`${snap.size} টি product এর index তৈরি হয়েছে`);
process.exit(0);
