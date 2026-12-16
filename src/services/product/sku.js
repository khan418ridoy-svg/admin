const prefix = () => (process.env.SKU_PREFIX || 'NF').toUpperCase();

export const formatSku = (n) => `${prefix()}-${String(n).padStart(4, '0')}`;

const letters = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
const sizeCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'X';

function colorCode(color, used, n) {
  const base = letters(color).slice(0, 3) || `C${n}`;
  let code = base;
  let i = 2;
  while (used.has(code)) code = base.slice(0, 2) + i++;
  return code;
}

/*
  নতুন variant এ SKU (NF-0012-RED-M) ও barcode বসায়। আগের variant এর SKU/barcode কখনো বদলায় না।
*/
export function normalizeVariants(clean, existing, productSku, nextBarcode) {
  const byId = new Map(existing.map((v) => [v.id, v]));
  const codeByColor = new Map();
  const usedCodes = new Set();
  const usedSkus = new Set(existing.map((v) => v.sku));
  for (const v of existing) {
    const k = v.color.toLowerCase();
    if (!codeByColor.has(k)) {
      const c = v.sku.slice(productSku.length + 1).split('-')[0];
      codeByColor.set(k, c);
      usedCodes.add(c);
    }
  }
  let n = 1;
  return clean.map((v) => {
    const ex = byId.get(v.id);
    if (ex) return { ...v, sku: ex.sku, barcode: ex.barcode };
    const k = v.color.toLowerCase();
    if (!codeByColor.has(k)) {
      const c = colorCode(v.color, usedCodes, n++);
      codeByColor.set(k, c);
      usedCodes.add(c);
    }
    const base = `${productSku}-${codeByColor.get(k)}-${sizeCode(v.size)}`;
    let sku = base;
    let i = 2;
    while (usedSkus.has(sku)) sku = `${base}-${i++}`;
    usedSkus.add(sku);
    return { ...v, sku, barcode: nextBarcode() };
  });
}
