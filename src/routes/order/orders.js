
import { Router } from 'express';
import {
  db,
  FieldValue,
  FieldPath,
} from '../../config/firebase.js';

import {
  productIndex,
  buildIndexItem,
} from '../../services/product/productIndex.js';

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


async function updateOrderStatusWithRestock({
  orderRef,
  status,
  actor,
}) {
  const indexRef = db
    .collection('admin_meta')
    .doc('product_index');

  const metaRef = db
    .collection('meta')
    .doc('products');

  return db.runTransaction(async (transaction) => {
    // READS
    const orderSnap = await transaction.get(orderRef);

    if (!orderSnap.exists) {
      return { notFound: true };
    }

    const order = orderSnap.data() || {};

    const previousStatus = String(
      order.status || 'pending'
    ).toLowerCase();

    const changed = previousStatus !== status;

    if (!changed) {
      return {
        notFound: false,
        changed: false,
        order: {
          id: orderSnap.id,
          ...order,
        },
      };
    }

    const canRestock =
      status === 'cancelled' &&
      ['pending', 'confirmed', 'processing'].includes(previousStatus) &&
      order.stockDeducted === true &&
      order.stockRestocked !== true;

    const indexSnap = await transaction.get(indexRef);
    const metaSnap = await transaction.get(metaRef);

    let groups = [];
    let productMap = new Map();

    if (canRestock) {
      const items = Array.isArray(order.items)
        ? order.items
        : [];

      const groupMap = new Map();

      for (const item of items) {
        const productId = String(item.productId || '').trim();
        const variantId = String(item.variantId || '').trim();
        const qty = Number(item.qty);

        if (
          !productId ||
          !variantId ||
          !Number.isInteger(qty) ||
          qty < 1
        ) {
          const error = new Error(
            'এই অর্ডারের Product/Variant তথ্য অসম্পূর্ণ। Stock ফেরত দেওয়া হয়নি।'
          );
          error.status = 409;
          throw error;
        }

        const key = `${productId}:${variantId}`;

        const current = groupMap.get(key) || {
          productId,
          variantId,
          qty: 0,
          productSku: item.productSku || '',
          variantSku: item.variantSku || '',
          productName: item.name || '',
          color: item.color || '',
          size: item.size || '',
        };

        current.qty += qty;
        groupMap.set(key, current);
      }

      groups = [...groupMap.values()];

      const productIds = [
        ...new Set(groups.map((item) => item.productId)),
      ];

      for (const productId of productIds) {
        const ref = db.collection('products').doc(productId);
        const snap = await transaction.get(ref);

        if (!snap.exists) {
          const error = new Error(
            `Product ${productId} পাওয়া যায়নি।`
          );
          error.status = 409;
          throw error;
        }

        productMap.set(productId, {
          ref,
          data: snap.data(),
        });
      }
    }

    // VALIDATE
    const changes = [];

    if (canRestock) {
      for (const item of groups) {
        const product = productMap.get(item.productId);

        const variant = product.data.variants?.find(
          (v) => String(v.id) === item.variantId
        );

        if (!variant) {
          const error = new Error(
            'অর্ডারের Variant পাওয়া যায়নি।'
          );
          error.status = 409;
          throw error;
        }

        const oldStock = Number(variant.stock || 0);

        changes.push({
          ...item,
          oldStock,
          newStock: oldStock + item.qty,
        });
      }
    }

    const now = Date.now();
    const updatedAt = new Date();

    // WRITES
    if (canRestock) {
      for (const productId of [
        ...new Set(changes.map((item) => item.productId)),
      ]) {
        const product = productMap.get(productId);

        const variants = product.data.variants.map((variant) => {
          const change = changes.find(
            (item) =>
              item.productId === productId &&
              item.variantId === variant.id
          );

          return change
            ? { ...variant, stock: change.newStock }
            : variant;
        });

        const totalStock = variants.reduce(
          (sum, variant) => sum + Number(variant.stock || 0),
          0
        );

        transaction.update(product.ref, {
          variants,
          totalStock,
          updatedAt: FieldValue.serverTimestamp(),
        });

        if (indexSnap.exists) {
          const indexItem = buildIndexItem({
            ...product.data,
            variants,
            totalStock,
          });

          transaction.update(
            indexRef,
            new FieldPath('items', productId),
            indexItem,
            'updatedAt',
            now
          );
        }
      }

      for (const item of changes) {
        const auditRef = db.collection('stock_audit').doc();

        transaction.create(auditRef, {
          productId: item.productId,
          productName: item.productName,
          sku: item.productSku,
          variantId: item.variantId,
          variantSku: item.variantSku,
          color: item.color,
          size: item.size,

          oldStock: item.oldStock,
          delta: item.qty,
          newStock: item.newStock,

          reason: 'order_cancelled_restock',
          source: 'admin_order_cancel',
          orderId: orderSnap.id,

          actor: {
            type: actor.role || 'staff',
            id: actor.uid || '',
            email: actor.email || '',
          },

          createdAt: FieldValue.serverTimestamp(),
          createdAtMs: now,
        });
      }

      transaction.set(
        metaRef,
        {
          version: now,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    const orderUpdate = {
      status,
      updatedAt,
    };

    if (canRestock) {
      orderUpdate.stockRestocked = true;
      orderUpdate.stockRestockedAt =
        FieldValue.serverTimestamp();
    }

    transaction.update(orderRef, orderUpdate);

    return {
      notFound: false,
      changed: true,
      restocked: canRestock,
      order: {
        id: orderSnap.id,
        ...order,
        ...orderUpdate,
      },
    };
  });
}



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
  const result = await updateOrderStatusWithRestock({
  orderRef,
  status,
  actor: req.user || {},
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
