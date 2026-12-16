import { db } from '../../config/firebase.js';
import { HttpError, cleanImage } from '../../utils/validators.js';

export const ID_RE = /^[A-Za-z0-9]{10,30}$/;
const VID_RE = /^v[a-z0-9]{5,12}$/;
const KEY_RE = /^[a-z0-9_-]+$/i;

function str(v, label, max, required = false) {
  const s = String(v ?? '').trim().replace(/[ \t]+/g, ' ');
  if (required && !s) throw new HttpError(400, `${label} দিন`);
  if (s.length > max) throw new HttpError(400, `${label} ${max} অক্ষরের বেশি হবে না`);
  return s;
}

function money(v, label, required = false) {
  if (v === null || v === undefined || v === '') {
    if (required) throw new HttpError(400, `${label} দিন`);
    return null;
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 10000000) throw new HttpError(400, `${label} ঠিক নয়`);
  return Math.round(n * 100) / 100;
}

async function cleanCatalog(input) {
  const sel = Array.isArray(input) ? input.slice(0, 10) : [];
  if (!sel.length) throw new HttpError(400, 'অন্তত একটা collection বাছুন');
  const ids = sel.map((s) => String(s?.collectionId || ''));
  if (ids.some((i) => !KEY_RE.test(i))) throw new HttpError(400, 'Collection ঠিক নয়');
  const snaps = await Promise.all(ids.map((i) => db.collection('catalog').doc(i).get()));

  const catalog = [];
  const collectionIds = [];
  const categoryKeys = [];
  const subcategoryKeys = [];
  sel.forEach((s, i) => {
    const snap = snaps[i];
    if (!snap.exists) throw new HttpError(400, `Collection পাওয়া যায়নি: ${ids[i]}`);
    const cid = snap.id;
    if (collectionIds.includes(cid)) return;
    collectionIds.push(cid);
    const cats = snap.data().categories || {};
    const outCats = [];
    for (const c of Array.isArray(s.categories) ? s.categories : []) {
      const ck = String(c?.categoryId || '');
      const cat = cats[ck];
      if (!cat) throw new HttpError(400, `Category পাওয়া যায়নি: ${ck}`);
      if (outCats.some((x) => x.categoryId === ck)) continue;
      const subs = [];
      for (const sk of Array.isArray(c.subcategoryIds) ? c.subcategoryIds : []) {
        if (!cat.subs?.[sk]) throw new HttpError(400, `Subcategory পাওয়া যায়নি: ${sk}`);
        if (!subs.includes(sk)) subs.push(sk);
      }
      outCats.push({ categoryId: ck, subcategoryIds: subs });
      categoryKeys.push(`${cid}/${ck}`);
      subs.forEach((sk) => subcategoryKeys.push(`${cid}/${ck}/${sk}`));
    }
    catalog.push({ collectionId: cid, categories: outCats });
  });
  return { catalog, collectionIds, categoryKeys, subcategoryKeys };
}

export async function validateProduct(body, id) {
  const name = str(body.name, 'নাম', 150, true);
  const description = str(body.description, 'বিবরণ', 3000);
  const price = money(body.price, 'দাম', true);
  if (price <= 0) throw new HttpError(400, 'দাম শূন্যের বেশি হতে হবে');
  const discountPrice = money(body.discountPrice, 'ডিসকাউন্ট দাম');
  if (discountPrice !== null && discountPrice >= price) {
    throw new HttpError(400, 'ডিসকাউন্ট দাম মূল দামের কম হতে হবে');
  }
  const status = body.status === 'hidden' ? 'hidden' : 'active';

  // ছবি অবশ্যই এই product এর নিজের ফোল্ডারের হতে হবে (অন্যের ছবি মুছে যাওয়া ঠেকাতে)
  const img = (x) => {
    const c = cleanImage(x);
    if (!c || !c.publicId.startsWith(`nishat/products/${id}/`)) {
      throw new HttpError(400, 'ছবি এই product এর ফোল্ডারে নেই');
    }
    return c;
  };
  const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

  const images = arr(body.images, 12).map(img);

  const seenColors = new Set();
  const colors = arr(body.colors, 30).map((c) => {
    const nm = str(c?.name, 'রঙের নাম', 30, true);
    const k = nm.toLowerCase();
    if (seenColors.has(k)) throw new HttpError(400, `রঙ "${nm}" দুইবার আছে`);
    seenColors.add(k);
    return { name: nm, images: arr(c.images, 8).map(img) };
  });

  const rawVariants = arr(body.variants, 120);
  if (!rawVariants.length) throw new HttpError(400, 'অন্তত একটা রঙ ও সাইজ (variant) দিন');
  const seenKeys = new Set();
  const seenIds = new Set();
  const variants = rawVariants.map((v) => {
    const color = str(v?.color, 'রঙ', 30, true);
    if (!seenColors.has(color.toLowerCase())) throw new HttpError(400, `"${color}" রঙটি তালিকায় নেই`);
    const size = str(v.size, 'সাইজ', 20, true);
    const key = `${color.toLowerCase()}|${size.toLowerCase()}`;
    if (seenKeys.has(key)) throw new HttpError(400, `${color} এ সাইজ ${size} দুইবার আছে`);
    seenKeys.add(key);
    const vid = String(v.id || '');
    if (!VID_RE.test(vid) || seenIds.has(vid)) throw new HttpError(400, 'variant id ঠিক নয়');
    seenIds.add(vid);
    const stock = Number(v.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) throw new HttpError(400, `${color} ${size} এর স্টক ঠিক নয়`);
    const vp = money(v.price, `${color} ${size} এর দাম`);
    const vd = money(v.discountPrice, `${color} ${size} এর ডিসকাউন্ট`);
    if (vd !== null && vd >= (vp ?? price)) throw new HttpError(400, `${color} ${size} এর ডিসকাউন্ট দামের কম হতে হবে`);
    return { id: vid, color, size, stock, price: vp, discountPrice: vd };
  });
  for (const c of colors) {
    if (!variants.some((v) => v.color.toLowerCase() === c.name.toLowerCase())) {
      throw new HttpError(400, `"${c.name}" রঙে অন্তত একটা সাইজ দিন`);
    }
  }

  const tags = [...new Set(arr(body.tags, 40).map((t) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 20);

  return {
    name, description, price, discountPrice, status, images, colors, variants, tags,
    totalStock: variants.reduce((n, v) => n + v.stock, 0),
    ...(await cleanCatalog(body.catalog)),
  };
}

// buy = { b: 950, v: { variantId: 970 } }। undefined হলে null (কিছু বদলাবে না)
export function cleanBuy(buy, variantIds) {
  if (buy === undefined || buy === null) return null;
  const ids = new Set(variantIds);
  const v = {};
  for (const [k, val] of Object.entries(buy.v || {})) {
    if (!ids.has(k)) continue;
    const n = money(val, 'Buy price');
    if (n !== null) v[k] = n;
  }
  return { b: money(buy.b, 'Buy price'), v };
}
