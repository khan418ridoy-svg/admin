
import { db, FieldValue, FieldPath } from '../../config/firebase.js';
import { destroyImage, destroyFolder } from '../../config/cloudinary.js';
import { HttpError } from '../../utils/validators.js';
import { allocate } from './counters.js';
import { formatSku, normalizeVariants } from './sku.js';
import { ean13 } from './barcode.js';
import { makeSlug } from './slug.js';
import { validateProduct, cleanBuy, ID_RE } from './productValidator.js';
import { productIndex, buildIndexItem } from './productIndex.js';
import { buyMeta } from './buyPriceMeta.js';

/*
  products/{id}            : পুরো product (buy price নেই)
  admin_meta/product_index : list এর জন্য সারসংক্ষেপ (১ read)
  admin_meta/buy_prices    : buy price (শুধু admin পড়ে ও লেখে)
*/

const products = () => db.collection('products');
const ts = () => FieldValue.serverTimestamp();
const NOT_FOUND = 'Product পাওয়া যায়নি';

const CONFLICT =
  'এই Product অন্য জায়গা থেকে পরিবর্তন হয়েছে। আপনার পরিবর্তনগুলো কপি করে Refresh করে আবার Edit করুন।';

const STOCK_CONFLICT =
  'এই Product-এর স্টক অন্য Admin পরিবর্তন করেছেন। আপনার দেওয়া স্টক সংরক্ষিত হয়নি। Modal বন্ধ করে আবার Stock খুলে নতুন স্টক দিন।';

const publicIds = (p) =>
  [
    ...(p.images || []),
    ...(p.colors || []).flatMap((c) => c.images || []),
  ].map((i) => i.publicId);

const touched = () => {
  productIndex.invalidate();
  buyMeta.invalidate();
};

export async function listIndex() {
  const d = await productIndex.read();

  return {
    items: Object.entries(d.items).map(([id, v]) => ({
      id,
      ...v,
    })),
    updatedAt: d.updatedAt,
  };
}

export const newId = () => products().doc().id;

export async function getProduct(id) {
  const snap = await products().doc(id).get();

  if (!snap.exists) {
    throw new HttpError(404, NOT_FOUND);
  }

  const d = snap.data();

  return {
    id: snap.id,
    ...d,
    createdAt: d.createdAt?.toMillis?.() ?? null,
    updatedAt: d.updatedAt?.toMillis?.() ?? null,
  };
}

export async function createProduct(body, user) {
  const id = String(body.id || '');

  if (!ID_RE.test(id)) {
    throw new HttpError(400, 'product id ঠিক নয়');
  }

  const ref = products().doc(id);

  if ((await ref.get()).exists) {
    throw new HttpError(409, 'এই product আগেই সেভ হয়েছে');
  }

  const clean = await validateProduct(body, id);

  const buy = user.role === 'admin'
    ? cleanBuy(body.buy, clean.variants.map((v) => v.id))
    : null;

  const { skuStart, barcodeStart } = await allocate(
    1,
    1 + clean.variants.length
  );

  const sku = formatSku(skuStart);

  let bc = barcodeStart;

  const nextBarcode = () => ean13(bc++);
  const barcode = nextBarcode();

  const variants = normalizeVariants(
    clean.variants,
    [],
    sku,
    nextBarcode
  );

  const slug = await makeSlug(clean.name, sku);

  const doc = {
    ...clean,
    variants,
    sku,
    barcode,
    slug,
    createdAt: ts(),
    updatedAt: ts(),
  };

  await Promise.all([
    productIndex.ensure(),
    buyMeta.ensure(),
  ]);

  const batch = db.batch();

  batch.create(ref, doc);

  productIndex.batchSet(
    batch,
    id,
    buildIndexItem(doc)
  );

  if (buy && (buy.b !== null || Object.keys(buy.v).length)) {
    buyMeta.batchSet(batch, id, buy);
  }

  await batch.commit();

  touched();

  return id;
}

export async function updateProduct(id, body, user) {
  const ref = products().doc(id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new HttpError(404, NOT_FOUND);
  }

  const old = snap.data();

  // Form খোলার সময়কার version যাচাই।
  const currentUpdatedAt = old.updatedAt?.toMillis?.() ?? null;

  if (
    typeof body.updatedAt !== 'number' ||
    !Number.isFinite(body.updatedAt) ||
    currentUpdatedAt === null ||
    body.updatedAt !== currentUpdatedAt
  ) {
    throw new HttpError(409, CONFLICT);
  }

  const clean = await validateProduct(body, id);
  const variantIds = clean.variants.map((v) => v.id);

  const buy = user.role === 'admin'
    ? cleanBuy(body.buy, variantIds)
    : null;

  const known = new Set(old.variants.map((v) => v.id));

  const newCount = clean.variants.filter(
    (v) => !known.has(v.id)
  ).length;

  let nextBarcode = () => {
    throw new Error('barcode বরাদ্দ হয়নি');
  };

  if (newCount) {
    let bc = (await allocate(0, newCount)).barcodeStart;
    nextBarcode = () => ean13(bc++);
  }

  const variants = normalizeVariants(
    clean.variants,
    old.variants,
    old.sku,
    nextBarcode
  );

  const fields = {
    ...clean,
    variants,
    updatedAt: ts(),
  };

  await Promise.all([
    productIndex.ensure(),
    buyMeta.ensure(),
  ]);

  const batch = db.batch();

  // Version check-এর পরেও অন্য কেউ product বদলালে
  // Firestore এই batch commit করতে দেবে না।
  batch.update(ref, fields, {
    lastUpdateTime: snap.updateTime,
  });

  productIndex.batchSet(
    batch,
    id,
    buildIndexItem({ ...old, ...fields })
  );

  if (buy) {
    if (buy.b !== null || Object.keys(buy.v).length) {
      buyMeta.batchSet(batch, id, buy);
    } else {
      buyMeta.batchRemove(batch, id);
    }
  } else if (user.role !== 'admin') {
    // মুছে যাওয়া variant-এর buy price সরানো।
    const cur = await buyMeta.item(id);

    if (cur?.v) {
      const keep = Object.fromEntries(
        Object.entries(cur.v).filter(([k]) =>
          variantIds.includes(k)
        )
      );

      if (
        Object.keys(keep).length !==
        Object.keys(cur.v).length
      ) {
        buyMeta.batchSet(batch, id, {
          ...cur,
          v: keep,
        });
      }
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    if (
      error.code === 9 ||
      error.code === 'failed-precondition'
    ) {
      touched();

      throw new HttpError(409, CONFLICT);
    }

    throw error;
  }

  touched();

  const keep = new Set(publicIds(fields));

  publicIds(old)
    .filter((p) => !keep.has(p))
    .forEach(destroyImage);
}

export async function deleteProduct(id) {
  const ref = products().doc(id);

  if (!(await ref.get()).exists) {
    throw new HttpError(404, NOT_FOUND);
  }

  await Promise.all([
    productIndex.ensure(),
    buyMeta.ensure(),
  ]);

  const batch = db.batch();

  batch.delete(ref);
  productIndex.batchRemove(batch, id);
  buyMeta.batchRemove(batch, id);

  await batch.commit();

  touched();

  destroyFolder(`nishat/products/${id}`);
}

export async function bulkStatus(ids, status) {
  if (!['active', 'hidden'].includes(status)) {
    throw new HttpError(400, 'Status ঠিক নয়');
  }

  const list = (Array.isArray(ids) ? ids : [])
    .map(String)
    .filter((i) => ID_RE.test(i));

  const idx = await productIndex.read();

  const valid = [...new Set(list)]
    .filter((i) => idx.items[i])
    .slice(0, 200);

  if (!valid.length) {
    throw new HttpError(400, 'কোনো product বাছা হয়নি');
  }

  const batch = db.batch();

  valid.forEach((id) =>
    batch.update(products().doc(id), {
      status,
      updatedAt: ts(),
    })
  );

  await batch.commit();

  const pairs = valid.flatMap((id) => [
    new FieldPath('items', id, 'status'),
    status,
  ]);

  await productIndex.ref.update(
    'updatedAt',
    Date.now(),
    ...pairs
  );

  touched();

  return valid.length;
}

// শুধু স্টক বদলানোর দ্রুত পথ।
// expectedUpdatedAt দিয়ে Modal খোলার সময়কার Product version যাচাই হয়।

export async function updateStock(
  id,
  input,
  expectedUpdatedAt,
  reason,
  actor = {}
) {
  if (
    typeof expectedUpdatedAt !== 'number' ||
    !Number.isFinite(expectedUpdatedAt)
  ) {
    throw new HttpError(409, STOCK_CONFLICT);
  }

  reason = String(reason || '').trim();

  if (reason.length < 3 || reason.length > 160) {
    throw new HttpError(
      400,
      'Stock পরিবর্তনের কারণ ৩ থেকে ১৬০ অক্ষরের মধ্যে লিখুন।'
    );
  }

  const entries = Object.entries(
    input && typeof input === 'object' ? input : {}
  );

  if (!entries.length) {
    throw new HttpError(400, 'কোনো পরিবর্তন নেই');
  }

  for (const [key, value] of entries) {
    if (
      !/^v[a-z0-9]{5,12}$/.test(key) ||
      !Number.isInteger(Number(value)) ||
      Number(value) < 0 ||
      Number(value) > 100000
    ) {
      throw new HttpError(400, 'স্টকের মান ঠিক নয়');
    }
  }

  const map = new Map(
    entries.map(([key, value]) => [key, Number(value)])
  );

  await productIndex.ensure();

  const ref = products().doc(id);
  const metaRef = db.collection('meta').doc('products');

  const item = await db.runTransaction(async (transaction) => {
    // READS
    const snap = await transaction.get(ref);

    if (!snap.exists) {
      throw new HttpError(404, NOT_FOUND);
    }

    const indexSnap = await transaction.get(productIndex.ref);
    const metaSnap = await transaction.get(metaRef);

    const d = snap.data();

    const currentUpdatedAt =
      d.updatedAt?.toMillis?.() ?? null;

    if (
      currentUpdatedAt === null ||
      currentUpdatedAt !== expectedUpdatedAt
    ) {
      throw new HttpError(409, STOCK_CONFLICT);
    }

    for (const key of map.keys()) {
      if (!d.variants.some((v) => v.id === key)) {
        throw new HttpError(400, 'variant পাওয়া যায়নি');
      }
    }

    const audit = [];

    const variants = d.variants.map((variant) => {
      if (!map.has(variant.id)) return variant;

      const oldStock = Number(variant.stock || 0);
      const newStock = map.get(variant.id);

      if (oldStock === newStock) return variant;

      audit.push({
        productId: id,
        productName: d.name,
        sku: d.sku,
        variantId: variant.id,
        variantSku: variant.sku,
        color: variant.color,
        size: variant.size,
        oldStock,
        delta: newStock - oldStock,
        newStock,
      });

      return {
        ...variant,
        stock: newStock,
      };
    });

    if (!audit.length) {
      throw new HttpError(400, 'স্টকে কোনো পরিবর্তন নেই');
    }

    const totalStock = variants.reduce(
      (sum, variant) => sum + Number(variant.stock || 0),
      0
    );

    const updatedAt = ts();
    const now = Date.now();

    // WRITES
    transaction.update(ref, {
      variants,
      totalStock,
      updatedAt,
    });

    const next = buildIndexItem({
      ...d,
      variants,
      totalStock,
    });

    if (indexSnap.exists) {
      transaction.update(
        productIndex.ref,
        new FieldPath('items', id),
        next,
        'updatedAt',
        now
      );
    }

    // Bot cache invalidation
    transaction.set(
      metaRef,
      {
        version: now,
        updatedAt: ts(),
      },
      { merge: true }
    );

    for (const entry of audit) {
      const auditRef = db.collection('stock_audit').doc();

      transaction.create(auditRef, {
        ...entry,
        reason,
        source: 'admin_manual',

        actor: {
          type: actor.role || 'staff',
          id: actor.uid || '',
          email: actor.email || '',
        },

        createdAt: ts(),
        createdAtMs: now,
      });
    }

    return next;
  });

  productIndex.invalidate();

  return {
    id,
    ...item,
  };
}
