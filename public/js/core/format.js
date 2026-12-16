export const taka = (n) => '৳' + Number(n || 0).toLocaleString('en-IN');
export const asciiSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const uid = (prefix = 'v') => prefix + crypto.randomUUID().replace(/-/g, '').slice(0, 8);
