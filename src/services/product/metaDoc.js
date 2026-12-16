import { db, FieldValue, FieldPath } from '../../config/firebase.js';

/*
  admin_meta/{name} = { items: { [productId]: value }, updatedAt }
  একটা doc এ সব product, তাই ১ read এ ৩০০ product। সার্ভার memory তে ৫ মিনিট cache,
  লেখার পর cache মুছে যায়। Client rules এ admin_meta পুরো বন্ধ রাখবেন (শুধু Admin SDK পড়বে)।
*/
const TTL = 5 * 60 * 1000;

export class MetaDoc {
  constructor(name) {
    this.ref = db.collection('admin_meta').doc(name);
    this.cache = null;
    this.at = 0;
    this.ready = false;
  }

  async ensure() {
    if (this.ready) return;
    const s = await this.ref.get();
    if (!s.exists) await this.ref.set({ items: {}, updatedAt: Date.now() });
    this.ready = true;
  }

  async read() {
    if (this.cache && Date.now() - this.at < TTL) return this.cache;
    const s = await this.ref.get();
    if (!s.exists) {
      await this.ref.set({ items: {}, updatedAt: Date.now() });
      this.cache = { items: {}, updatedAt: Date.now() };
    } else {
      const d = s.data();
      this.cache = { items: d.items || {}, updatedAt: d.updatedAt || 0 };
    }
    this.ready = true;
    this.at = Date.now();
    return this.cache;
  }

  invalidate() { this.cache = null; }
  async item(id) { return (await this.read()).items[id] ?? null; }

  // শুধু ওই product এর field বদলায় (items.PRODUCT_ID), পুরো doc নয়
  batchSet(batch, id, value) {
    batch.update(this.ref, new FieldPath('items', id), value, 'updatedAt', Date.now());
  }
  batchRemove(batch, id) {
    batch.update(this.ref, new FieldPath('items', id), FieldValue.delete(), 'updatedAt', Date.now());
  }
}
