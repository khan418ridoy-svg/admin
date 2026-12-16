import { db, FieldValue, FieldPath } from '../../config/firebase.js';
import { destroyImage } from '../../config/cloudinary.js';
import { slugify, uniqueKey } from '../../utils/slug.js';
import { HttpError, cleanName, cleanOrder, cleanBool, cleanImage } from '../../utils/validators.js';

/*
  catalog/{collectionId}
    name, slug, image, order, active, createdAt, updatedAt
    categories: { [catKey]: { name, slug, image, order, active, subs: { [subKey]: { name, slug, order, active } } } }
  একটা collection = একটা doc = ১ read এ category + subcategory সব।
*/

const col = () => db.collection('catalog');
const ts = () => FieldValue.serverTimestamp();
const NOT_FOUND_COL = 'Collection পাওয়া যায়নি';

function toJson(doc) {
  const d = doc.data();
  return { id: doc.id, ...d, createdAt: d.createdAt?.toMillis?.() ?? null, updatedAt: d.updatedAt?.toMillis?.() ?? null };
}

// base = ['categories', catKey] ইত্যাদি। শুধু যে field এসেছে সেটাই বদলায়।
function patchArgs(base, body, current, withImage) {
  const args = [];
  let oldImage = null;
  if ('name' in body) args.push(new FieldPath(...base, 'name'), cleanName(body.name));
  if ('order' in body) args.push(new FieldPath(...base, 'order'), cleanOrder(body.order));
  if ('active' in body) args.push(new FieldPath(...base, 'active'), cleanBool(body.active));
  if (withImage && 'image' in body) {
    const img = cleanImage(body.image);
    args.push(new FieldPath(...base, 'image'), img);
    if (current.image && current.image.publicId !== img?.publicId) oldImage = current.image.publicId;
  }
  return { args, oldImage };
}

async function getSnap(colId) {
  const snap = await col().doc(colId).get();
  if (!snap.exists) throw new HttpError(404, NOT_FOUND_COL);
  return snap;
}

async function inUse(field, value) {
  const q = await db.collection('products').where(field, 'array-contains', value).limit(1).get();
  return !q.empty;
}

/* ---------- Collection ---------- */

export async function listCollections() {
  const snap = await col().get();
  return snap.docs.map(toJson);
}

export async function getCollection(id) {
  return toJson(await getSnap(id));
}

export async function createCollection(body) {
  const name = cleanName(body.name);
  const taken = new Set((await col().listDocuments()).map((d) => d.id));
  const id = uniqueKey(slugify(name), taken);
  await col().doc(id).create({
    name,
    slug: id,
    image: cleanImage(body.image),
    order: cleanOrder(body.order),
    active: cleanBool(body.active),
    categories: {},
    createdAt: ts(),
    updatedAt: ts(),
  });
  return id;
}

export async function updateCollection(id, body) {
  const snap = await getSnap(id);
  const { args, oldImage } = patchArgs([], body, snap.data(), true);
  await col().doc(id).update('updatedAt', ts(), ...args);
  destroyImage(oldImage);
}

export async function deleteCollection(id) {
  const snap = await getSnap(id);
  if (await inUse('collectionIds', id)) {
    throw new HttpError(409, 'এই collection এ product আছে। আগে product থেকে সরান।');
  }
  const data = snap.data();
  const ids = [data.image?.publicId, ...Object.values(data.categories || {}).map((c) => c.image?.publicId)];
  await col().doc(id).delete();
  ids.forEach(destroyImage);
}

/* ---------- Category ---------- */

export async function addCategory(colId, body) {
  const name = cleanName(body.name);
  const ref = col().doc(colId);
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists) throw new HttpError(404, NOT_FOUND_COL);
    const key = uniqueKey(slugify(name), new Set(Object.keys(snap.data().categories || {})));
    t.update(
      ref,
      new FieldPath('categories', key),
      {
        name,
        slug: key,
        image: cleanImage(body.image),
        order: cleanOrder(body.order),
        active: cleanBool(body.active),
        subs: {},
      },
      'updatedAt',
      ts()
    );
    return key;
  });
}

export async function updateCategory(colId, catKey, body) {
  const snap = await getSnap(colId);
  const cat = snap.data().categories?.[catKey];
  if (!cat) throw new HttpError(404, 'Category পাওয়া যায়নি');
  const { args, oldImage } = patchArgs(['categories', catKey], body, cat, true);
  await col().doc(colId).update('updatedAt', ts(), ...args);
  destroyImage(oldImage);
}

export async function deleteCategory(colId, catKey) {
  const snap = await getSnap(colId);
  const cat = snap.data().categories?.[catKey];
  if (!cat) throw new HttpError(404, 'Category পাওয়া যায়নি');
  if (await inUse('categoryKeys', `${colId}/${catKey}`)) {
    throw new HttpError(409, 'এই category তে product আছে। আগে product থেকে সরান।');
  }
  await col().doc(colId).update(new FieldPath('categories', catKey), FieldValue.delete(), 'updatedAt', ts());
  destroyImage(cat.image?.publicId);
}

/* ---------- Subcategory ---------- */

export async function addSubcategory(colId, catKey, body) {
  const name = cleanName(body.name);
  const ref = col().doc(colId);
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists) throw new HttpError(404, NOT_FOUND_COL);
    const cat = snap.data().categories?.[catKey];
    if (!cat) throw new HttpError(404, 'Category পাওয়া যায়নি');
    const key = uniqueKey(slugify(name), new Set(Object.keys(cat.subs || {})));
    t.update(
      ref,
      new FieldPath('categories', catKey, 'subs', key),
      { name, slug: key, order: cleanOrder(body.order), active: cleanBool(body.active) },
      'updatedAt',
      ts()
    );
    return key;
  });
}

export async function updateSubcategory(colId, catKey, subKey, body) {
  const snap = await getSnap(colId);
  const sub = snap.data().categories?.[catKey]?.subs?.[subKey];
  if (!sub) throw new HttpError(404, 'Subcategory পাওয়া যায়নি');
  const { args } = patchArgs(['categories', catKey, 'subs', subKey], body, sub, false);
  await col().doc(colId).update('updatedAt', ts(), ...args);
}

export async function deleteSubcategory(colId, catKey, subKey) {
  const snap = await getSnap(colId);
  const sub = snap.data().categories?.[catKey]?.subs?.[subKey];
  if (!sub) throw new HttpError(404, 'Subcategory পাওয়া যায়নি');
  if (await inUse('subcategoryKeys', `${colId}/${catKey}/${subKey}`)) {
    throw new HttpError(409, 'এই subcategory তে product আছে। আগে product থেকে সরান।');
  }
  await col()
    .doc(colId)
    .update(new FieldPath('categories', catKey, 'subs', subKey), FieldValue.delete(), 'updatedAt', ts());
}
