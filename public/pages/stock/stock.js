import { h, setChildren, icon } from '../../js/core/dom.js';
import { state } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { thumb } from '../../js/components/ui.js';
import { dataTable } from '../../js/components/table.js';
import { loadProducts } from '../product/store.js';
import { openStockModal } from './stockModal.js';

const PAGE = 50;
const FILTERS = [['all', 'সব'], ['low', 'কম স্টক'], ['out', 'শেষ']];

export async function renderStock(el, filter = 'all') {
  el.append(h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));
  let items;
  try { items = await loadProducts(); } catch (e) { setChildren(el, h('div', { class: 'empty' }, e.message)); return; }

  const f = { q: '', filter: FILTERS.some(([k]) => k === filter) ? filter : 'all', limit: PAGE };
  const count = h('span', { class: 'muted' });
  const chips = h('div', { class: 'chips filters' });
  const results = h('div', {});
  const search = h('input', { type: 'search', class: 'search', placeholder: 'নাম, SKU বা barcode', oninput: (e) => { f.q = e.target.value.trim().toLowerCase(); f.limit = PAGE; draw(); } });

  const isLow = (p) => (p.lowVariants ?? 0) > 0 || p.stock <= state.lowStock;

  function visible() {
    return items
      .filter((p) => !f.q || [p.name, p.sku, p.barcode].some((x) => String(x || '').toLowerCase().includes(f.q)))
      .filter((p) => f.filter === 'all' || (f.filter === 'low' ? isLow(p) : p.stock === 0 || (p.outVariants ?? 0) > 0))
      .sort((a, b) => (b.outVariants ?? 0) - (a.outVariants ?? 0) || a.stock - b.stock);
  }

  const alert = (p) => {
    const out = p.outVariants ?? 0;
    const low = Math.max((p.lowVariants ?? 0) - out, 0);
    return h('div', { class: 'chips' },
      out ? h('span', { class: 'badge badge-out' }, `${out} variant শেষ`) : null,
      low ? h('span', { class: 'badge badge-low' }, `${low} variant কম`) : null,
      !out && !low ? h('span', { class: 'muted sm' }, 'ঠিক আছে') : null);
  };

  const columns = [
    { label: 'Product', cls: 'main', render: (p) => h('div', { class: 'p-main' }, thumb({ url: p.image }),
      h('div', { class: 'p-text' },
        h('div', { class: 'row-title' }, p.name),
        h('div', { class: 'row-sub' }, `${p.sku} · মোট স্টক ${p.stock}`),
        h('div', { class: 'm-only' }, alert(p)))) },
    { label: 'মোট স্টক', desk: true, render: (p) => h('strong', { class: p.stock === 0 ? 'stk out' : isLow(p) ? 'stk low' : 'stk' }, p.stock) },
    { label: 'সতর্কতা', desk: true, render: alert },
    { label: '', render: () => icon('chevron-right', 'row-chev') },
  ];

  function draw() {
    const all = visible();
    count.textContent = `${all.length} টি`;
    setChildren(chips, ...FILTERS.map(([k, label]) =>
      h('button', { type: 'button', class: `chip chip-pick ${f.filter === k ? 'on' : ''}`, onclick: () => { f.filter = k; f.limit = PAGE; draw(); } }, label)));
    const rows = all.slice(0, f.limit);
    setChildren(results, 
      rows.length
        ? dataTable({
          columns, rows, gridCols: 'minmax(0,3fr) .8fr 2fr 30px',
          onRowClick: (p) => openStockModal(p, (next) => { items = items.map((x) => (x.id === next.id ? next : x)); draw(); }),
        })
        : h('div', { class: 'empty' }, icon('packages'), h('p', {}, items.length ? 'এই ফিল্টারে কিছু নেই' : 'এখনো কোনো product নেই')),
      all.length > f.limit ? h('button', { class: 'btn btn-secondary more', type: 'button', onclick: () => { f.limit += PAGE; draw(); } }, `আরও দেখান (${all.length - f.limit})`) : null);
  }

  async function refresh() {
    try { items = await loadProducts(true); draw(); toast('আপডেট হয়েছে', 'success'); } catch (e) { toast(e.message, 'error'); }
  }

  setChildren(el, 
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Stock'), count),
      h('button', { class: 'btn btn-secondary icon-only', type: 'button', title: 'রিফ্রেশ', 'aria-label': 'রিফ্রেশ', onclick: refresh }, icon('refresh'))),
    h('div', { class: 'toolbar' }, search),
    chips, results);
  draw();
}
