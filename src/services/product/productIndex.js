import { MetaDoc } from './metaDoc.js';

export const LOW_STOCK = Number(process.env.LOW_STOCK) || 5;

// admin_meta/product_index: list পেজ ১ read এ। Buy price এখানে কখনো থাকে না।
export const productIndex = new MetaDoc('product_index');

export function buildIndexItem(p) {
  const img = p.images[0] || p.colors.find((c) => c.images[0])?.images[0] || null;
  return {
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    barcode: p.barcode,
    price: p.price,
    discountPrice: p.discountPrice ?? null,
    image: img?.url || null,
    stock: p.totalStock,
    lowVariants: p.variants.filter((v) => v.stock <= LOW_STOCK).length,
    outVariants: p.variants.filter((v) => v.stock === 0).length,
    variantCount: p.variants.length,
    colorCount: p.colors.length,
    status: p.status,
    collectionIds: p.collectionIds,
    categoryKeys: p.categoryKeys,
    updatedAt: Date.now(),
  };
}
