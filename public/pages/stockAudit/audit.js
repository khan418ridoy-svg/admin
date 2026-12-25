
import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { toast } from '../../js/core/toast.js';

const PAGE_SIZE = 50;

function dateText(value) {
  const time = Number(value || 0);

  if (!time) return '—';

  return new Date(time).toLocaleString('bn-BD');
}

function reasonText(reason) {
  const labels = {
    order_placed: 'অর্ডার কনফার্ম',
    order_cancelled_restock: 'অর্ডার Cancel Restock',
    admin_manual: 'Manual Adjustment',
  };

  return labels[reason] || reason || '—';
}

function signed(value) {
  const number = Number(value || 0);

  return number > 0 ? `+${number}` : String(number);
}

export async function renderStockAudit(el) {
  let entries = [];
  let cursor = null;
  let loading = false;
  let hasMore = true;

  const search = h('input', {
    type: 'search',
    class: 'search',
    placeholder: 'Product, SKU অথবা Order ID খুঁজুন',
  });

  const typeFilter = h(
    'select',
    { class: 'input stock-audit-filter' },
    h('option', { value: 'all' }, 'সব পরিবর্তন'),
    h('option', { value: 'order_placed' }, 'Stock Deduction'),
    h('option', { value: 'order_cancelled_restock' }, 'Restock'),
    h('option', { value: 'admin_manual' }, 'Manual Adjustment')
  );

  const count = h('span', { class: 'muted' });
  const results = h('div', { class: 'stock-audit-list' });
  const moreButton = h(
    'button',
    {
      class: 'btn btn-secondary',
      type: 'button',
      onclick: () => load(false),
    },
    'আরও দেখুন'
  );

  function filteredEntries() {
    const q = search.value.trim().toLowerCase();
    const type = typeFilter.value;

    return entries.filter((item) => {
      if (type !== 'all' && item.reason !== type) {
        return false;
      }

      if (!q) return true;

      const value = [
        item.productName,
        item.sku,
        item.variantSku,
        item.orderId,
        item.color,
        item.size,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return value.includes(q);
    });
  }

  function draw() {
    const visible = filteredEntries();

    count.textContent = `${visible.length} টি Audit`;

    setChildren(
      results,
      ...visible.map((item) => {
        const delta = Number(item.delta || 0);

        const card = h(
          'article',
          { class: 'stock-audit-card' },

          h(
            'div',
            { class: 'stock-audit-head' },
            h(
              'strong',
              {},
              item.productName || item.sku || 'Product'
            ),
            h(
              'span',
              {
                class:
                  delta > 0
                    ? 'stock-audit-positive'
                    : delta < 0
                      ? 'stock-audit-negative'
                      : '',
              },
              signed(delta)
            )
          ),

          h(
            'div',
            { class: 'stock-audit-meta' },
            [
              item.sku ? `SKU: ${item.sku}` : '',
              item.variantSku ? `Variant: ${item.variantSku}` : '',
              item.color ? `রং: ${item.color}` : '',
              item.size ? `সাইজ: ${item.size}` : '',
            ].filter(Boolean).join(' · ')
          ),

          h(
            'div',
            { class: 'stock-audit-values' },
            h('span', {}, `আগে: ${item.oldStock ?? '—'}`),
            h('span', {}, `পরিবর্তন: ${signed(delta)}`),
            h('span', {}, `পরে: ${item.newStock ?? '—'}`)
          ),

          h(
            'div',
            { class: 'stock-audit-meta' },
            `কারণ: ${reasonText(item.reason)}`
          ),

          item.orderId
            ? h(
                'div',
                { class: 'stock-audit-meta' },
                `Order ID: ${item.orderId}`
              )
            : null,

          h(
            'div',
            { class: 'stock-audit-meta' },
            `Actor: ${item.actor?.email || item.actor?.id || item.actor?.type || '—'}`
          ),

          h(
            'div',
            { class: 'stock-audit-date' },
            dateText(item.createdAtMs)
          )
        );

        return card;
      }),
      visible.length
        ? null
        : h(
            'div',
            { class: 'empty' },
            icon('clipboard-list'),
            h('p', {}, 'কোনো Stock Audit পাওয়া যায়নি।')
          )
    );

    moreButton.hidden = !hasMore;
  }

  async function load(reset = false) {
    if (loading) return;

    if (reset) {
      entries = [];
      cursor = null;
      hasMore = true;
    }

    if (!hasMore && !reset) return;

    loading = true;
    moreButton.disabled = true;

    try {
      const query = cursor
        ? `?cursor=${encodeURIComponent(cursor)}`
        : '';

      const response = await api(`/stock-audit${query}`);

      const next = Array.isArray(response.entries)
        ? response.entries
        : [];

      entries = reset
        ? next
        : [...entries, ...next];

      cursor = response.nextCursor || null;
      hasMore = Boolean(cursor);

      draw();

      if (reset) {
        toast('Audit History আপডেট হয়েছে।', 'success');
      }
    } catch (error) {
      toast(error.message || 'Audit লোড হয়নি।', 'error');
    } finally {
      loading = false;
      moreButton.disabled = false;
    }
  }

  const refreshButton = h(
    'button',
    {
      class: 'btn btn-secondary icon-only',
      type: 'button',
      title: 'Refresh',
      'aria-label': 'Refresh',
      onclick: () => load(true),
    },
    icon('refresh')
  );

  search.addEventListener('input', draw);
  typeFilter.addEventListener('change', draw);

  setChildren(
    el,
    h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        {},
        h('h1', {}, 'Stock Audit'),
        count
      ),
      refreshButton
    ),

    h(
      'div',
      { class: 'toolbar stock-audit-toolbar' },
      search,
      typeFilter
    ),

    results,
    moreButton
  );

  await load(true);
}
