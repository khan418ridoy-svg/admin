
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

const STATUSES = [
  ['pending', 'Pending'],
  ['confirmed', 'Confirmed'],
  ['processing', 'Processing'],
  ['shipped', 'Shipped'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
  ['returned', 'Returned'],
  ['exchange', 'Exchange'],
];

const STATUS_LABELS = Object.fromEntries(STATUSES);

const SOURCE_LABELS = {
  facebook: 'Facebook',
  website: 'Website',
  whatsapp: 'WhatsApp',
  pos: 'POS',
};

const STATUS_CLASSES = {
  pending: 'status-pending',
  confirmed: 'status-confirmed',
  processing: 'status-processing',
  shipped: 'status-shipped',
  delivered: 'status-delivered',
  cancelled: 'status-cancelled',
  returned: 'status-returned',
  exchange: 'status-exchange',
};

const ORDERS_CACHE_TTL = 30 * 60 * 1000;
const ordersCache = new Map();

function getCacheKey() {
  const uid = state.user?.uid || state.user?.id || 'admin';
  return `orders:${uid}`;
}

function getCachedOrders() {
  const key = getCacheKey();
  const cached = ordersCache.get(key);

  if (!cached || cached.expiresAt <= Date.now()) {
    ordersCache.delete(key);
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

function customerAddress(order) {
  return (
    order.customer?.address ||
    order.address ||
    'ঠিকানা পাওয়া যায়নি'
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

function statusClass(status) {
  const key = String(status || 'pending').toLowerCase();
  return STATUS_CLASSES[key] || 'status-pending';
}

function statusBadge(status) {
  return h(
    'span',
    {
      class: `badge order-status-badge ${statusClass(status)}`,
    },
    statusLabel(status)
  );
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
    h(
      'strong',
      {},
      value == null || value === '' ? '—' : String(value)
    )
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function printCourierReceipt(order) {
  const items = orderItems(order);
  const subtotal = Number(order.subtotal ?? 0);
  const delivery = Number(order.deliveryCharge ?? 0);
  const total = Number(orderTotal(order));

  const itemRows = items.map((item, index) => {
    const name = item.name || item.title || `Product ${index + 1}`;
    const qty = Number(item.qty || item.quantity || 1);
    const price = Number(item.price || item.unitPrice || 0);
    const lineTotal = Number(item.lineTotal ?? price * qty);

    const variant = [
      item.color ? `রং: ${item.color}` : '',
      item.size ? `সাইজ: ${item.size}` : '',
      item.variantLabel || '',
    ].filter(Boolean).join(' / ');

    return `
      <tr>
        <td>
          ${escapeHtml(name)}
          ${variant ? `<small>${escapeHtml(variant)}</small>` : ''}
          ${item.productSku ? `<small>SKU: ${escapeHtml(item.productSku)}</small>` : ''}
        </td>
        <td>${qty}</td>
        <td>${money(price)}</td>
        <td>${money(lineTotal)}</td>
      </tr>
    `;
  }).join('');

  const printWindow = window.open('', '_blank', 'width=800,height=900');

  if (!printWindow) {
    toast('Print window খুলতে পারেনি। Browser popup অনুমতি দিন।', 'error');
    return;
  }

  const html = `
    <!doctype html>
    <html lang="bn">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Courier Receipt - ${escapeHtml(order.id)}</title>
      <style>
        * { box-sizing: border-box; }
        body {
          margin: 0;
          padding: 24px;
          color: #111;
          font-family: Arial, "Noto Sans Bengali", sans-serif;
          font-size: 13px;
        }
        .receipt {
          width: 100%;
          max-width: 720px;
          margin: auto;
        }
        h1 { margin: 0 0 5px; font-size: 24px; }
        h2 { margin: 0 0 18px; font-size: 17px; }
        .muted { color: #555; }
        .top, .bottom {
          display: flex;
          justify-content: space-between;
          gap: 16px;
        }
        .section {
          margin-top: 18px;
          padding-top: 12px;
          border-top: 1px solid #bbb;
        }
        .section h3 {
          margin: 0 0 10px;
          font-size: 15px;
        }
        .info {
          line-height: 1.8;
          overflow-wrap: anywhere;
        }
        table {
          width: 100%;
          margin-top: 10px;
          border-collapse: collapse;
        }
        th, td {
          padding: 9px 6px;
          border: 1px solid #bbb;
          text-align: left;
          vertical-align: top;
        }
        th { background: #eee; }
        td small {
          display: block;
          margin-top: 4px;
          color: #555;
        }
        .totals {
          width: 280px;
          margin: 15px 0 0 auto;
        }
        .total-row {
          display: flex;
          justify-content: space-between;
          padding: 5px 0;
        }
        .grand {
          border-top: 1px solid #222;
          margin-top: 5px;
          padding-top: 9px;
          font-size: 17px;
          font-weight: bold;
        }
        .cod {
          margin-top: 18px;
          padding: 13px;
          border: 2px solid #111;
          text-align: center;
          font-size: 19px;
          font-weight: bold;
        }
        .footer {
          margin-top: 25px;
          text-align: center;
          color: #555;
        }
        @media print {
          body { padding: 8mm; }
          @page { margin: 8mm; }
        }
      </style>
    </head>
    <body>
      <main class="receipt">
        <div class="top">
          <div>
            <h1>Nishat Fashion</h1>
            <div class="muted">Courier Delivery Receipt</div>
          </div>
          <div class="info">
            <strong>Order ID:</strong> ${escapeHtml(order.id)}<br>
            <strong>Date:</strong> ${escapeHtml(dateText(order.createdAt))}<br>
            <strong>Status:</strong> ${escapeHtml(statusLabel(order.status))}
          </div>
        </div>

        <section class="section">
          <h3>Customer Information</h3>
          <div class="info">
            <strong>Name:</strong> ${escapeHtml(customerName(order))}<br>
            <strong>Phone:</strong> ${escapeHtml(customerPhone(order))}<br>
            <strong>Address:</strong> ${escapeHtml(customerAddress(order))}
          </div>
        </section>

        <section class="section">
          <h3>Product Details</h3>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Qty</th>
                <th>Price</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemRows || '<tr><td colspan="4">No product information</td></tr>'}
            </tbody>
          </table>
        </section>

        <div class="totals">
          <div class="total-row">
            <span>Subtotal</span>
            <strong>${money(subtotal)}</strong>
          </div>
          <div class="total-row">
            <span>Delivery Charge</span>
            <strong>${money(delivery)}</strong>
          </div>
          <div class="total-row grand">
            <span>COD Amount</span>
            <strong>${money(total)}</strong>
          </div>
        </div>

        ${order.note || order.customerNote ? `
          <section class="section">
            <h3>Note</h3>
            <div>${escapeHtml(order.note || order.customerNote)}</div>
          </section>
        ` : ''}

        <div class="cod">
          Courier থেকে সংগ্রহযোগ্য টাকা: ${money(total)}
        </div>

        <div class="footer">
          Thank you · Nishat Fashion
        </div>
      </main>
      <script>
        window.onload = () => {
          window.focus();
          window.print();
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

function openOrderDetails(order, onUpdated) {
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
                  item.productSku || item.sku ? `SKU: ${item.productSku || item.sku}` : '',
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

  let currentStatus = String(order.status || 'pending').toLowerCase();

    const isMessengerOrder =
    String(order.channel?.type || '').trim().toLowerCase() ===
    'facebook_messenger';

  const messengerInboxButton = isMessengerOrder
    ? h(
        'button',
        {
          class: 'btn btn-secondary',
          type: 'button',
          onclick: (event) => {
            openMessengerInbox(order, event.currentTarget);
          },
        },
        icon('message-circle'),
        ' Open Messenger Inbox'
      )
    : null;



  const statusSelect = h(
    'select',
    { class: 'input order-status-select' },
    ...STATUSES.map(([value, label]) =>
      h(
        'option',
        {
          value,
          selected: value === currentStatus,
        },
        label
      )
    )
  );

  const statusText = h(
    'strong',
    {},
    statusLabel(currentStatus)
  );

  const saveButton = h(
    'button',
    {
      class: 'btn btn-primary',
      type: 'button',
      onclick: async () => {
        const newStatus = statusSelect.value;

        if (!STATUSES.some(([value]) => value === newStatus)) {
          toast('সঠিক status নির্বাচন করুন।', 'error');
          return;
        }

        if (newStatus === currentStatus) {
          toast('কোনো পরিবর্তন করা হয়নি।', 'info');
          return;
        }

        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';

        try {
          const response = await api(
            `/orders/${encodeURIComponent(order.id)}/status`,
            {
              method: 'PATCH',
              body: { status: newStatus },
            }
          );

          if (!response.success) {
            throw new Error('Status update সফল হয়নি।');
          }

          order.status = newStatus;

          if (response.order?.updatedAt) {
            order.updatedAt = response.order.updatedAt;
          }

          currentStatus = newStatus;

          onUpdated(order);

          setChildren(statusText, statusLabel(newStatus));
          statusText.className = `order-status-text ${statusClass(newStatus)}`;

          toast('Order status update হয়েছে', 'success');
        } catch (error) {
          toast(error.message || 'Status update ব্যর্থ হয়েছে।', 'error');
        } finally {
          saveButton.disabled = false;
          saveButton.textContent = 'Save Status';
        }
      },
    },
    'Save Status'
  );

  statusText.className = `order-status-text ${statusClass(currentStatus)}`;

  const body = h(
    'div',
    { class: 'order-detail' },
    detailRow('Order ID', order.id),
    detailRow('Customer', customerName(order)),
    detailRow('Phone', customerPhone(order)),
    detailRow('Source', sourceLabel(order.source)),
        messengerInboxButton,
    h(
      'div',
      { class: 'order-detail-row' },
      h('span', { class: 'muted' }, 'Current Status'),
      statusText
    ),
    h(
      'div',
      { class: 'order-status-control' },
      h('label', {}, 'Change Order Status'),
      statusSelect,
      saveButton
    ),
    detailRow('Order Date', dateText(order.createdAt)),
    h('h4', {}, 'Products'),
    itemList,
    h(
      'div',
      { class: 'order-detail-total' },
      detailRow('Subtotal', money(order.subtotal)),
      detailRow('Delivery Charge', money(order.deliveryCharge)),
      detailRow('Total / COD', money(orderTotal(order)))
    ),
    detailRow('Address', customerAddress(order)),
    order.note || order.customerNote
      ? detailRow('Note', order.note || order.customerNote)
      : null
  );

  openModal({
    title: 'Order Details',
    body,
    footer: () => [
      h(
        'button',
        {
          class: 'btn btn-secondary',
          type: 'button',
          onclick: () => printCourierReceipt(order),
        },
        icon('printer'),
        ' Print Courier Receipt'
      ),
    ],
  });
}

async function openMessengerInbox(order, button) {
  // API response আসার আগেই tab খুলে রাখি,
  // যাতে browser popup block না করে।
  const newTab = window.open('about:blank', '_blank');

  if (!newTab) {
    toast('নতুন tab খোলার অনুমতি দিন।', 'error');
    return;
  }

  newTab.document.write('Messenger Inbox খোঁজা হচ্ছে…');
  button.disabled = true;

  try {
    const response = await api(
      `/orders/${encodeURIComponent(order.id)}/messenger-inbox`,
      { method: 'POST' }
    );

    if (
      !response.success ||
      typeof response.inboxUrl !== 'string' ||
      !response.inboxUrl.startsWith('https://business.facebook.com/')
    ) {
      throw new Error(response.error || 'Inbox link পাওয়া যায়নি।');
    }

    newTab.location.replace(response.inboxUrl);

    toast(
      response.conversationFound
        ? 'Customer conversation খোলা হচ্ছে।'
        : 'Page Inbox খোলা হচ্ছে।',
      'success'
    );
  } catch (error) {
    newTab.close();
    toast(error.message || 'Messenger Inbox খুলতে সমস্যা হয়েছে।', 'error');
  } finally {
    button.disabled = false;
  }
}





export async function renderOrders(el) {
  setChildren(el, h('div', { class: 'skeleton' }, 'অর্ডার লোড হচ্ছে…'));

  const filterState = {
    source: 'all',
    status: 'all',
    search: '',
  };

  let orders = [];
  let loading = false;

  const count = h('span', { class: 'muted' });
  const cacheInfo = h('span', { class: 'muted sm' });
  const filters = h('div', { class: 'orders-filter-bar' });
  const sourceFilters = h('div', { class: 'chips filters' });
  const results = h('div', {});

  const statusFilter = h(
    'select',
    {
      class: 'input order-status-filter',
      'aria-label': 'Filter by status',
      onchange: (event) => {
        filterState.status = event.target.value;
        draw();
      },
    },
    h('option', { value: 'all', selected: true }, 'All Status'),
    ...STATUSES.map(([value, label]) =>
      h('option', { value }, label)
    )
  );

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

      if (
        filterState.status !== 'all' &&
        String(order.status || 'pending').toLowerCase() !== filterState.status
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

  function updateOrderCache(updatedOrder) {
    const index = orders.findIndex(
      (item) => item.id === updatedOrder.id
    );

    if (index !== -1) {
      orders[index] = updatedOrder;
    }

    setCachedOrders(orders);
    draw();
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
      render: (order) => statusBadge(order.status),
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
      sourceFilters,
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
            onRowClick: (order) =>
              openOrderDetails(order, updateOrderCache),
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

  setChildren(
    filters,
    sourceFilters,
    h(
      'label',
      { class: 'order-status-filter-wrap' },
      h('span', {}, 'Status:'),
      statusFilter
    )
  );

  await loadOrders();
}
