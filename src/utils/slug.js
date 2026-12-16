// ইংরেজি নাম থেকে slug। বাংলা নাম হলে ছোট অটো id বসে।
export function slugify(text) {
  const s = String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || 'item-' + Math.random().toString(36).slice(2, 7);
}

export function uniqueKey(base, taken) {
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}
