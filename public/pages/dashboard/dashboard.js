import { h, setChildren, icon } from '../../js/core/dom.js';
import { state } from '../../js/core/state.js';
import { navigate } from '../../js/core/router.js';
import { thumb } from '../../js/components/ui.js';
import { loadProducts } from '../product/store.js';
import { openStockModal } from '../stock/stockModal.js';

// সব সংখ্যা product_index (১ read) থেকে। আলাদা কোনো ভারী query নেই।
export async function renderDashboard(el) {
  el.append(h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));
  let items;
  try { items = await loadProducts(); } catch (e) { setChildren(el, h('div', { class: 'empty' }, e.message)); return; }
  draw();

  function draw() {
    const isLow = (p) => (p.lowVariants ?? 0) > 0 || p.stock <= state.lowStock;
    const low = items.filter(isLow).sort((a, b) => (b.outVariants ?? 0) - (a.outVariants ?? 0) || a.stock - b.stock);
    const out = items.filter((p) => p.stock === 0);
    const active = items.filter((p) => p.status === 'active').length;
    const units = items.reduce((n, p) => n + (p.stock || 0), 0);
    const recent = [...items].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 5);

    const stat = (label, value, ic, { to, tone } = {}) =>
      h(to ? 'button' : 'div', { class: `stat ${tone ? `stat-${tone}` : ''} ${to ? 'stat-link' : ''}`.trim(), type: to ? 'button' : null, onclick: to ? () => navigate(to) : null },
        h('div', { class: 'stat-ic' }, icon(ic)),
        h('div', { class: 'stat-val' }, value.toLocaleString('en-IN')),
        h('div', { class: 'stat-label' }, label));

    const lowRow = (p) => h('div', { class: 'row', onclick: () => openStockModal(p, (n) => { items = items.map((x) => (x.id === n.id ? n : x)); draw(); }) },
      thumb({ url: p.image }),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, p.name), h('div', { class: 'row-sub' }, `${p.sku} · মোট স্টক ${p.stock}`)),
      (p.outVariants ?? 0) ? h('span', { class: 'badge badge-out' }, `${p.outVariants} শেষ`) : h('span', { class: 'badge badge-low' }, 'কম'),
      icon('chevron-right', 'row-chev'));

    const recentRow = (p) => h('div', { class: 'row', onclick: () => navigate(`/products/${p.id}`) },
      thumb({ url: p.image }),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, p.name), h('div', { class: 'row-sub' }, p.sku)),
      icon('chevron-right', 'row-chev'));

    setChildren(el, 
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Dashboard'), h('p', { class: 'muted' }, state.user?.email)),
        h('div', { class: 'page-actions' },
          h('button', { class: 'btn btn-primary', type: 'button', onclick: () => navigate('/products/new') }, icon('plus'), 'নতুন Product'))),
      h('div', { class: 'stat-grid' },
        stat('মোট Product', items.length, 'shirt', { to: '/products' }),
        stat('Active', active, 'eye', { tone: 'ok' }),
        stat('Hidden', items.length - active, 'eye-off'),
        stat('মোট স্টক (পিস)', units, 'packages', { to: '/stock' }),
        stat('কম স্টক', low.length, 'alert-triangle', { to: '/stock/low', tone: low.length ? 'warn' : '' }),
        stat('স্টক শেষ', out.length, 'package-off', { to: '/stock/out', tone: out.length ? 'bad' : '' })),
      h('div', { class: 'dash-cols' },
        h('section', {},
          h('div', { class: 'sec-head' }, h('h3', {}, 'কম স্টকের product'), low.length > 8 ? h('a', { href: '#/stock/low' }, `সব ${low.length} টি`) : null),
          low.length ? h('div', { class: 'list' }, low.slice(0, 8).map(lowRow))
            : h('div', { class: 'empty small' }, icon('circle-check'), h('p', {}, items.length ? 'সব ঠিক আছে, কোনো product এর স্টক কম নয়।' : 'এখনো কোনো product নেই।'))),
        h('section', {},
          h('div', { class: 'sec-head' }, h('h3', {}, 'সর্বশেষ আপডেট'), h('a', { href: '#/products' }, 'সব Product')),
          recent.length ? h('div', { class: 'list' }, recent.map(recentRow)) : h('div', { class: 'empty small' }, icon('shirt'), h('p', {}, 'এখনো কিছু নেই')))));
  }
}
