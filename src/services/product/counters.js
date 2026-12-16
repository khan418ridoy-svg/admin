import { db } from '../../config/firebase.js';

const ref = db.collection('admin_meta').doc('counters');

// SKU ও barcode এর ক্রমিক নম্বর, transaction এ তাই দুইবার একই নম্বর হয় না
export function allocate(skuCount, barcodeCount) {
  return db.runTransaction(async (t) => {
    const s = await t.get(ref);
    const d = s.exists ? s.data() : {};
    const sku = d.sku || 0;
    const barcode = d.barcode || 0;
    t.set(ref, { sku: sku + skuCount, barcode: barcode + barcodeCount }, { merge: true });
    return { skuStart: sku + 1, barcodeStart: barcode + 1 };
  });
}
