import { auth } from '../config/firebase.js';

const adminEmails = () =>
  (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'লগইন করুন' });
  try {
    const decoded = await auth.verifyIdToken(token);
    let role = decoded.role;
    if (!role && decoded.email && adminEmails().includes(decoded.email.toLowerCase())) role = 'admin';
    if (role !== 'admin' && role !== 'staff') {
      return res.status(403).json({ error: 'এই অ্যাকাউন্টে প্রবেশের অনুমতি নেই' });
    }
    req.user = { uid: decoded.uid, email: decoded.email, role };
    next();
  } catch {
    res.status(401).json({ error: 'সেশন শেষ, আবার লগইন করুন' });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role === 'admin') return next();
  res.status(403).json({ error: 'শুধু admin এই কাজ করতে পারবে' });
}
