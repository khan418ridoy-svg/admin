
import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { state } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { dataTable } from '../../js/components/table.js';
import { openModal } from '../../js/components/modal.js';

const SOURCES = [
  ['all', 'All Orders'],
  ['facebook', 'Facebook'],
  ['website', 'Website'],
  ['whatsapp', 'WhatsApp'],
  ['pos', 'POS'],
];

const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  exchange: 'Exchange',
};

const SOURCE_LABELS = {
  facebook: 'Facebook',
  website: 'Website',
  whatsapp: 'WhatsApp',
  pos: 'POS',
};

// ৩০ মিনিটের in-memory cache.
// Firestore-এ cache সংরক্ষণ করা হয় না।
const ORDERS_CACHE_TTL = 30 * 60 * 1000;
const ordersCache = new Map();

function getCacheKey() {
  const uid = state.user?.uid || state.user?.id || 'admin';
  return `orders:${uid}`;
}

function getCachedOrders() {
  const cached = ordersCache.get(getCacheKey());

  if (!cached || cached.expiresAt <= Date.now()) {
    ordersCache.delete(getCacheKey());
    return null;
  }

  return cached.orders;
}

function setCachedOrders(orders) {
  ordersCache.set(getCacheKey(), {
    orders,
    expiresAt: Date.now() + ORDERS_CACHE_TTL,
  });
}

function clearOrdersCache() {
  ordersCache.delete(getCacheKey());
}

function money(value) {
  const amount = Number(value || 0);
  return `৳${amount.toLocaleString('en-BD')}`;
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

function dateText(value) {
  if (!value) return 'তারিখ নেই';

  const timestamp = toMillis(value);
  if (!timestamp) return 'তারিখ নেই';

  return new Date(timestamp).toLocaleString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function customerName(order) {
  return (
    order.customer?.name ||
    order.customerName ||
    order.name ||
    order.channel?.senderName ||
    'নাম পাওয়া যায়নি'
  );
}

function customerPhone(order) {
  return (
    order.customer?.phone ||
    order.customer?.mobile ||
    order.phone ||
    order.mobile ||
    'নম্বর পাওয়া যায়নি'
  );
}

function orderTotal(order) {
  return order.total ?? order.grandTotal ?? order.amount ?? 0;
}

function orderItems(order) {
  return Array.isArray(order.items) ? order.items : [];
}

function statusLabel(status) {
  const key = String(status || 'pending').toLowerCase();
  return STATUS_LABELS[key] || key;
}

function sourceLabel(source) {
  const key = String(source || '').toLowerCase();
  return SOURCE_LABELS[key] || key || 'Unknown';
}

function detailRow(label, value) {
  return h(
    'div',
    { class: 'order-detail-row' },
    h('span', { class: 'muted' }, label),
    h('strong', {}, value == null || value === '' ? '—' : String(value))
  );
}

function openOrderDetails(order) {
  const items = orderItems(order);

  const itemList = items.length
    ? h(
        'div',
        { class: 'order-detail-items' },
        ...items.map((item, index) =>
          h(
            'div',
            { class: 'order-detail-item' },
            h(
              'div',
              {},
              h('strong', {}, item.name || item.title || `Product ${index + 1}`),
              h(
                'div',
                { class: 'muted sm' },
                [
                  item.sku ? `SKU: ${item.sku}` : '',
                  item.color ? `রং: ${item.color}` : '',
                  item.size ? `সাইজ: ${item.size}` : '',
                  item.variantLabel || '',
                ].filter(Boolean).join(' · ')
              )
            ),
            h(
              'strong',
              {},
              `${Number(item.qty || item.quantity || 1)} × ${money(item.price || item.unitPrice || 0)}`
            )
          )
        )
      )
    : h('div', { class: 'empty' }, 'এই অর্ডারে কোনো পণ্য পাওয়া যায়নি।');

  const body = h(
    'div',
    { class: 'order-detail' },
    detailRow('Order ID', order.id),
    detailRow('Customer', customerName(order)),
    detailRow('Phone', customerPhone(order)),
    detailRow('Source', sourceLabel(order.source)),
    detailRow('Status', statusLabel(order.status)),
    detailRow('Order Date', dateText(order.createdAt)),
    h('h4', {}, 'Products'),
    itemList,
    h(
      'div',
      { class: 'order-detail-total' },
      detailRow('Subtotal', money(order.subtotal)),
      detailRow('Delivery Charge', money(order.deliveryCharge)),
      detailRow('Total', money(orderTotal(order)))
    ),
    order.address || order.customer?.address
      ? detailRow('Address', order.address || order.customer?.address)
      : null,
    order.note || order.customerNote
      ? detailRow('Note', order.note || order.customerNote)
      : null
  );

  openModal({
    title: 'Order Details',
    body,
  });
}

export async function renderOrders(el) {
  setChildren(el, h('div', { class: 'skeleton' }, 'অর্ডার লোড হচ্ছে…'));

  const filterState = {
    source: 'all',
    search: '',
  };

  let orders = [];
  let loading = false;

  const count = h('span', { class: 'muted' });
  const cacheInfo = h('span', {
    class: 'muted sm',
  });

  const filters = h('div', { class: 'chips filters' });
  const results = h('div', {});

  const search = h('input', {
    type: 'search',
    class: 'search',
    placeholder: 'Order ID, customer name বা phone',
    oninput: (event) => {
      filterState.search = event.target.value.trim().toLowerCase();
      draw();
    },
  });

  const refreshButton = h(
    'button',
    {
      class: 'btn btn-secondary icon-only',
      type: 'button',
      title: 'Refresh',
      'aria-label': 'Refresh',
      onclick: () => loadOrders(true),
    },
    icon('refresh')
  );

  function visibleOrders() {
    return orders.filter((order) => {
      if (
        filterState.source !== 'all' &&
        order.source !== filterState.source
      ) {
        return false;
      }

      if (!filterState.search) return true;

      const searchable = [
        order.id,
        customerName(order),
        customerPhone(order),
        order.customer?.email,
        order.sku,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(filterState.search);
    });
  }

  const columns = [
    {
      label: 'Order',
      cls: 'main',
      render: (order) =>
        h(
          'div',
          {},
          h('div', { class: 'row-title' }, customerName(order)),
          h('div', { class: 'row-sub' }, `#${order.id}`),
          h(
            'div',
            { class: 'm-only row-sub' },
            `${sourceLabel(order.source)} · ${dateText(order.createdAt)}`
          )
        ),
    },
    {
      label: 'Source',
      desk: true,
      render: (order) => sourceLabel(order.source),
    },
    {
      label: 'Date',
      desk: true,
      render: (order) => dateText(order.createdAt),
    },
    {
      label: 'Status',
      desk: true,
      render: (order) =>
        h('span', { class: 'badge badge-off' }, statusLabel(order.status)),
    },
    {
      label: 'Total',
      render: (order) => h('strong', {}, money(orderTotal(order))),
    },
    {
      label: '',
      render: () => icon('chevron-right', 'row-chev'),
    },
  ];

  function draw() {
    const filtered = visibleOrders();

    count.textContent = `${filtered.length} টি অর্ডার`;

    setChildren(
      filters,
      ...SOURCES.map(([key, label]) =>
        h(
          'button',
          {
            type: 'button',
            class: `chip chip-pick ${filterState.source === key ? 'on' : ''}`,
            onclick: () => {
              filterState.source = key;
              draw();
            },
          },
          label
        )
      )
    );

    setChildren(
      results,
      filtered.length
        ? dataTable({
            columns,
            rows: filtered,
            gridCols: 'minmax(0, 2.5fr) 1fr 1.5fr 1fr 1fr 24px',
            onRowClick: openOrderDetails,
          })
        : h(
            'div',
            { class: 'empty' },
            icon('receipt'),
            h(
              'p',
              {},
              orders.length
                ? 'এই ফিল্টারে কোনো অর্ডার নেই।'
                : 'এখনো কোনো অর্ডার পাওয়া যায়নি।'
            )
          )
    );
  }

  async function loadOrders(forceRefresh = false) {
    if (loading) return;

    // Refresh না হলে ৩০ মিনিটের cache ব্যবহার হবে।
    if (!forceRefresh) {
      const cached = getCachedOrders();

      if (cached) {
        orders = cached;
        cacheInfo.textContent = 'Cached · ৩০ মিনিট';
        draw();
        return;
      }
    }

    loading = true;
    refreshButton.disabled = true;
    refreshButton.title = 'Loading...';

    try {
      // সব source একবারে আনা হবে।
      // Source filter browser-এ হবে, ফলে প্রতিটি filter-এ নতুন Firestore read লাগবে না।
      const response = await api('/orders');

      orders = Array.isArray(response.orders)
        ? response.orders
        : [];

      setCachedOrders(orders);

      cacheInfo.textContent = 'সর্বশেষ data';
      draw();

      if (forceRefresh) {
        toast('অর্ডার নতুন করে লোড হয়েছে', 'success');
      }
    } catch (error) {
      setChildren(
        results,
        h(
          'div',
          { class: 'empty' },
          icon('alert-circle'),
          h('p', {}, error.message)
        )
      );

      if (forceRefresh) {
        toast(error.message, 'error');
      }
    } finally {
      loading = false;
      refreshButton.disabled = false;
      refreshButton.title = 'Refresh';
    }
  }

  setChildren(
    el,
    h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        {},
        h('h1', {}, 'Orders'),
        count,
        cacheInfo
      ),
      refreshButton
    ),
    h('div', { class: 'toolbar' }, search),
    filters,
    results
  );

  await loadOrders();
}
