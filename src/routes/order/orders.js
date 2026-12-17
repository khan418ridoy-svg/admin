
import { Router } from 'express';
import { db } from '../../config/firebase.js';

const router = Router();

const ALLOWED_SOURCES = new Set([
  'facebook',
  'website',
  'whatsapp',
  'pos',
]);

function normalizeSource(order = {}) {
  const source =
    order.source ||
    order.channel?.source ||
    order.orderSource ||
    '';

  return String(source).trim().toLowerCase();
}

function toMillis(value) {
  if (!value) return 0;

  if (typeof value.toMillis === 'function') {
    return value.toMillis();
  }

  if (typeof value === 'number') {
    return value;
  }

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function serializeOrder(doc) {
  const data = doc.data();

  return {
    id: doc.id,
    ...data,
    source: normalizeSource(data),
    createdAt: data.createdAt ?? null,
  };
}

// GET /api/orders
// GET /api/orders?source=facebook
router.get('/', async (req, res, next) => {
  try {
    const requestedSource = String(
      req.query.source || 'all'
    ).trim().toLowerCase();

    if (
      requestedSource !== 'all' &&
      !ALLOWED_SOURCES.has(requestedSource)
    ) {
      return res.status(400).json({
        error: 'অর্ডারের source সঠিক নয়।',
      });
    }

    // অপ্রয়োজনীয় বড় Firestore read এড়াতে সীমা রাখা হয়েছে।
    const snapshot = await db
      .collection('orders')
      .limit(200)
      .get();

    let orders = snapshot.docs.map(serializeOrder);

    if (requestedSource !== 'all') {
      orders = orders.filter(
        (order) => order.source === requestedSource
      );
    }

    orders.sort(
      (a, b) =>
        toMillis(b.createdAt) - toMillis(a.createdAt)
    );

    return res.json({
      success: true,
      total: orders.length,
      source: requestedSource,
      orders,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/orders/:orderId
router.get('/:orderId', async (req, res, next) => {
  try {
    const orderId = String(req.params.orderId || '').trim();

    if (!orderId) {
      return res.status(400).json({
        error: 'Order ID প্রয়োজন।',
      });
    }

    const snapshot = await db
      .collection('orders')
      .doc(orderId)
      .get();

    if (!snapshot.exists) {
      return res.status(404).json({
        error: 'অর্ডার পাওয়া যায়নি।',
      });
    }

    return res.json({
      success: true,
      order: serializeOrder(snapshot),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
