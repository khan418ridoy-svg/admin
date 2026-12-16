export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function cleanName(v) {
  const s = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (!s) throw new HttpError(400, 'নাম দিন');
  if (s.length > 80) throw new HttpError(400, 'নাম ৮০ অক্ষরের বেশি হবে না');
  return s;
}

export function cleanOrder(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(9999, Math.round(n))) : 0;
}

export function cleanBool(v, fallback = true) {
  return v === undefined || v === null ? fallback : Boolean(v);
}

export function cleanImage(v) {
  if (!v) return null;
  const url = String(v.url || '');
  const publicId = String(v.publicId || '');
  if (!/^https:\/\/res\.cloudinary\.com\//.test(url) || !publicId) {
    throw new HttpError(400, 'ছবির তথ্য ঠিক নয়');
  }
  return { url, publicId };
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
