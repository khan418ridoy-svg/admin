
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

// Facebook Messenger-এ status notification পাঠাবে।
async function notifyFacebookOrderStatus(order, status) {
  const channelType = String(
    order.channel?.type || ''
  ).trim().toLowerCase();

  if (channelType !== 'facebook_messenger') {
    return {
      sent: false,
      reason: 'not_facebook_messenger',
    };
  }

  const pageId = String(order.pageId || '').trim();
  const psid = String(order.channel?.senderId || '').trim();

  if (!pageId || !psid) {
    return {
      sent: false,
      reason: 'missing_page_or_customer_id',
    };
  }

  const notificationUrl = process.env.FACE_ORDER_STATUS_URL;
  const secret = process.env.ORDER_STATUS_WEBHOOK_SECRET;

  if (!notificationUrl || !secret) {
    return {
      sent: false,
      reason: 'notification_environment_not_configured',
    };
  }

  try {
    const response = await fetch(notificationUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-order-status-secret': secret,
      },
      body: JSON.stringify({
        pageId,
        psid,
        orderId: order.id,
        status,
        customerName:
          order.customer?.name ||
          order.customerName ||
          '',
        total:
          order.grandTotal ??
          order.total ??
          order.totalAmount ??
          0,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      return {
        sent: false,
        reason: 'facebook_service_rejected',
        httpStatus: response.status,
      };
    }

    const result = await response.json().catch(() => ({}));

    return {
      sent: result.success === true,
      reason: result.success === true
        ? 'sent'
        : 'facebook_service_failed',
    };
  } catch (error) {
    console.error(
      '[ORDER STATUS NOTIFICATION]',
      error.message
    );

    return {
      sent: false,
      reason: 'notification_request_failed',
    };
  }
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

    // Transaction-এর মধ্যে শুধু Firestore কাজ হবে।
    // Facebook API call transaction-এর বাইরে থাকবে।
    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);

      if (!snapshot.exists) {
        return {
          notFound: true,
        };
      }

      const currentData = snapshot.data() || {};
      const previousStatus = String(
        currentData.status || ''
      ).trim().toLowerCase();

      const changed = previousStatus !== status;

      // একই status হলে অপ্রয়োজনীয় write হবে না।
      if (changed) {
        transaction.update(orderRef, {
          status,
          updatedAt,
        });
      }

      return {
        notFound: false,
        changed,
        order: {
          id: snapshot.id,
          ...currentData,
          status,
          updatedAt: changed
            ? updatedAt
            : currentData.updatedAt ?? null,
          source: normalizeSource(currentData),
        },
      };
    });

    if (result.notFound) {
      return res.status(404).json({
        error: 'অর্ডার পাওয়া যায়নি।',
      });
    }

    let notification = {
      sent: false,
      reason: result.changed
        ? 'not_sent'
        : 'status_unchanged',
    };

    // শুধু প্রকৃত status পরিবর্তনের পর notification।
    if (result.changed) {
      notification = await notifyFacebookOrderStatus(
        result.order,
        status
      );
    }

    return res.json({
      success: true,
      message: result.changed
        ? 'অর্ডারের status সফলভাবে পরিবর্তন হয়েছে।'
        : 'অর্ডারের status আগে থেকেই একই ছিল।',
      changed: result.changed,
      notification,
      order: result.order,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/orders/:orderId/messenger-inbox
// শুধু Messenger order-এর নির্দিষ্ট conversation খুঁজবে।
router.post('/:orderId/messenger-inbox', async (req, res, next) => {
  try {
    const orderId = String(
      req.params.orderId || ''
    ).trim();

    if (!orderId) {
      return res.status(400).json({
        success: false,
        error: 'Order ID প্রয়োজন।',
      });
    }

    const inboxUrl = process.env.FACE_ORDER_MESSENGER_INBOX_URL;
    const secret = process.env.ORDER_STATUS_WEBHOOK_SECRET;

    if (!inboxUrl || !secret) {
      return res.status(503).json({
        success: false,
        error: 'Messenger Inbox service configure করা হয়নি।',
      });
    }

    // Button click ছাড়া এই Firestore read হবে না।
    const snapshot = await db
      .collection('orders')
      .doc(orderId)
      .get();

    if (!snapshot.exists) {
      return res.status(404).json({
        success: false,
        error: 'অর্ডার পাওয়া যায়নি।',
      });
    }

    const order = snapshot.data() || {};

    const channelType = String(
      order.channel?.type || ''
    ).trim().toLowerCase();

    if (channelType !== 'facebook_messenger') {
      return res.status(400).json({
        success: false,
        error: 'এই অর্ডারটি Facebook Messenger-এর নয়।',
      });
    }

    const pageId = String(order.pageId || '').trim();
    const psid = String(order.channel?.senderId || '').trim();

    if (!/^\d+$/.test(pageId) || !/^\d+$/.test(psid)) {
      return res.status(400).json({
        success: false,
        error: 'Messenger Page ID অথবা Customer ID পাওয়া যায়নি।',
      });
    }

    const response = await fetch(inboxUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-order-status-secret': secret,
      },
      body: JSON.stringify({
        pageId,
        psid,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success !== true) {
      console.error('[ORDER MESSENGER INBOX]', {
        orderId,
        httpStatus: response.status,
        reason: result.reason || 'service_rejected',
      });

      return res.status(502).json({
        success: false,
        error: 'Messenger Inbox link তৈরি করা যায়নি।',
      });
    }

    if (
      typeof result.inboxUrl !== 'string' ||
      !result.inboxUrl.startsWith('https://business.facebook.com/')
    ) {
      return res.status(502).json({
        success: false,
        error: 'Facebook Inbox URL সঠিক নয়।',
      });
    }

    return res.json({
      success: true,
      conversationFound: result.conversationFound === true,
      inboxUrl: result.inboxUrl,
      message: result.message || 'Inbox link তৈরি হয়েছে।',
    });
  } catch (error) {
    console.error(
      '[ORDER MESSENGER INBOX]',
      error.message
    );

    if (error.name === 'TimeoutError') {
      return res.status(504).json({
        success: false,
        error: 'Facebook Inbox service response দিতে দেরি করছে।',
      });
    }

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
