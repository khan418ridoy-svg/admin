import { db } from '../../config/firebase.js';

// ইংরেজি নাম থেকে slug; বাংলা নাম হলে SKU থেকে (nf-0012)। তৈরির পর slug আর বদলায় না।
export async function makeSlug(name, sku) {
  const base =
    String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) ||
    sku.toLowerCase();
  let slug = base;
  let i = 2;
  while (!(await db.collection('products').where('slug', '==', slug).limit(1).get()).empty) slug = `${base}-${i++}`;
  return slug;
}
