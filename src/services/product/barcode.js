// EAN-13: প্রথম ১২ অঙ্ক (prefix + ক্রমিক নম্বর) + check digit।
// 20-29 prefix দোকানের নিজস্ব ব্যবহারের জন্য সংরক্ষিত, বাইরের পণ্যের সাথে মিলবে না।
export function ean13(seq) {
  const prefix = process.env.BARCODE_PREFIX || '20';
  const body = prefix + String(seq).padStart(12 - prefix.length, '0');
  if (body.length !== 12) throw new Error('barcode ক্রমিক নম্বর সীমা ছাড়িয়েছে');
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return body + ((10 - (sum % 10)) % 10);
}
