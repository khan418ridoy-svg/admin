import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { state } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { navigate } from '../../js/core/router.js';
import { taka } from '../../js/core/format.js';
import { thumb } from '../../js/components/ui.js';
import { dataTable } from '../../js/components/table.js';
import { loadCatalog } from '../catalog/store.js';
import { loadProducts, invalidateProducts } from './store.js';

const PAGE = 50;

export async function renderProductList(el) {
  el.append(h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));
  let items;
  let collections = [];
  try {
    items = await loadProducts();
    collections = await loadCatalog().catch(() => []);
  } catch (e) { setChildren(el, h('div', { class: 'empty' }, e.message)); return; }

  const f = { q: '', filter: 'all', collection: '', limit: PAGE };
  const selected = new Set();
  const results = h('div', {});
  const bulk = h('div', { class: 'bulk hidden' });
  const count = h('span', { class: 'muted' });

  const search = h('input', { type: 'search', class: 'search', placeholder: 'নাম, SKU বা barcode দিয়ে খুঁজুন', oninput: debounce((e) => { f.q = e.target.value.trim().toLowerCase(); f.limit = PAGE; draw(); }, 150) });
  const colSel = h('select', { class: 'col-filter', onchange: (e) => { f.collection = e.target.value; f.limit = PAGE; draw(); } },
    h('option', { value: '' }, 'সব collection'),
    collections.map((c) => h('option', { value: c.id }, c.name)));
  const chips = h('div', { class: 'chips filters' });
  const FILTERS = [['all', 'সব'], ['active', 'Active'], ['hidden', 'Hidden'], ['low', 'Low stock']];

  function visible() {
    return items
      .filter((p) => !f.q || [p.name, p.sku, p.barcode, p.slug].some((x) => String(x || '').toLowerCase().includes(f.q)))
      .filter((p) => !f.collection || (p.collectionIds || []).includes(f.collection))
      .filter((p) => f.filter === 'all' || (f.filter === 'low' ? (p.lowVariants ?? 0) > 0 || p.stock <= state.lowStock : p.status === f.filter))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  const priceNode = (p) => h('span', {}, taka(p.discountPrice ?? p.price), p.discountPrice ? h('s', { class: 'old' }, taka(p.price)) : null);
  const stockNode = (p) => h('span', { class: p.stock === 0 ? 'stk out' : p.stock <= state.lowStock ? 'stk low' : 'stk' }, p.stock === 0 ? 'শেষ' : p.stock);

  const columns = [
    { label: 'Product', cls: 'main', render: (p) => h('div', { class: 'p-main' }, thumb({ url: p.image }),
      h('div', { class: 'p-text' },
        h('div', { class: 'row-title' }, p.name),
        h('div', { class: 'row-sub' }, `${p.sku} · ${p.colorCount} রঙ · ${p.variantCount} variant`),
        h('div', { class: 'm-only row-sub' }, priceNode(p), ' · স্টক ', stockNode(p)))) },
    { label: 'দাম', desk: true, render: priceNode },
    { label: 'স্টক', desk: true, render: stockNode },
    { label: 'Status', render: (p) => h('span', { class: `badge ${p.status === 'active' ? 'badge-ok' : 'badge-off'}` }, p.status === 'active' ? 'Active' : 'Hidden') },
  ];

  function draw() {
    const all = visible();
    const rows = all.slice(0, f.limit);
    count.textContent = `${all.length} টি`;
    setChildren(chips, ...FILTERS.map(([k, label]) =>
      h('button', { type: 'button', class: `chip chip-pick ${f.filter === k ? 'on' : ''}`, onclick: () => { f.filter = k; f.limit = PAGE; draw(); } }, label)));

    bulk.classList.toggle('hidden', !selected.size);
    setChildren(bulk, 
      h('span', {}, `${selected.size} টি বাছা`),
      h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: () => setStatus('active') }, 'Active করুন'),
      h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: () => setStatus('hidden') }, 'Hidden করুন'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { selected.clear(); draw(); } }, 'বাতিল'));

    setChildren(results, 
      rows.length
        ? dataTable({
          columns, rows, gridCols: 'minmax(0,3fr) 1.2fr .8fr 110px',
          onRowClick: (p) => navigate(`/products/${p.id}`),
          selected, onToggle: (id) => { selected.has(id) ? selected.delete(id) : selected.add(id); draw(); },
          onToggleAll: (on) => { rows.forEach((r) => (on ? selected.add(r.id) : selected.delete(r.id))); draw(); },
        })
        : h('div', { class: 'empty' }, icon('shirt'), h('p', {}, items.length ? 'কিছু পাওয়া যায়নি' : 'এখনো কোনো product নেই। প্রথমটি যোগ করুন।')),
      all.length > f.limit ? h('button', { class: 'btn btn-secondary more', type: 'button', onclick: () => { f.limit += PAGE; draw(); } }, `আরও দেখান (${all.length - f.limit})`) : null);
  }

  async function setStatus(status) {
    try {
      const { updated } = await api('/products/bulk-status', { method: 'POST', body: { ids: [...selected], status } });
      selected.clear();
      invalidateProducts();
      items = await loadProducts(true);
      draw();
      toast(`${updated} টি আপডেট হয়েছে`, 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function refresh() {
    try { items = await loadProducts(true); draw(); toast('আপডেট হয়েছে', 'success'); } catch (e) { toast(e.message, 'error'); }
  }

  setChildren(el, 
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Products'), count),
      h('div', { class: 'page-actions' },
        h('button', { class: 'btn btn-secondary icon-only', type: 'button', title: 'রিফ্রেশ', 'aria-label': 'রিফ্রেশ', onclick: refresh }, icon('refresh')),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => navigate('/products/new') }, icon('plus'), 'নতুন Product'))),
    h('div', { class: 'toolbar' }, search, colSel),
    chips, bulk, results);
  draw();
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
