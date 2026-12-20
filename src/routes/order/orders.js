
import { Router } from 'express';
import { db } from '../../config/firebase.js';

const router = Router();

const ALLOWED_SOURCES = new Set([
  'facebook',
  'website',
  'whatsapp',
  'pos',
]);

const ALLOWED_STATUSES = new Set([
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
  'exchange',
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

  if (typeof value === 'object') {
    if (value._seconds) return value._seconds * 1000;
    if (value.seconds) return value.seconds * 1000;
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

    // সর্বোচ্চ ২০০টি order document read।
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

// PATCH /api/orders/:orderId/status
// শুধু নির্দিষ্ট order-এর status update করবে।
router.patch('/:orderId/status', async (req, res, next) => {
  try {
    const orderId = String(
      req.params.orderId || ''
    ).trim();

    const status = String(
      req.body?.status || ''
    ).trim().toLowerCase();

    if (!orderId) {
      return res.status(400).json({
        error: 'Order ID প্রয়োজন।',
      });
    }

    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({
        error: 'Order status সঠিক নয়।',
        allowedStatuses: [...ALLOWED_STATUSES],
      });
    }

    const orderRef = db
      .collection('orders')
      .doc(orderId);

    const updatedAt = new Date();

    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);

      if (!snapshot.exists) {
        return {
          notFound: true,
        };
      }

      const currentData = snapshot.data() || {};

      transaction.update(orderRef, {
        status,
        updatedAt,
      });

      return {
        notFound: false,
        order: {
          id: snapshot.id,
          ...currentData,
          status,
          updatedAt,
          source: normalizeSource(currentData),
        },
      };
    });

    if (result.notFound) {
      return res.status(404).json({
        error: 'অর্ডার পাওয়া যায়নি।',
      });
    }

    return res.json({
      success: true,
      message: 'অর্ডারের status সফলভাবে পরিবর্তন হয়েছে।',
      order: result.order,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/orders/:orderId
router.get('/:orderId', async (req, res, next) => {
  try {
    const orderId = String(
      req.params.orderId || ''
    ).trim();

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
