import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { state } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { openModal } from '../../js/components/modal.js';
import { patchProductLocal } from '../product/store.js';

// একটা product এর সব variant এর স্টক এক জায়গায় বদলানো (− / সংখ্যা / +)
export function openStockModal(item, onSaved) {
  const body = h('div', { class: 'stock-body' }, h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));
  const original = new Map();
  const values = new Map();
  let ready = false;

  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'সেভ করুন');
  const sum = h('span', { class: 'muted sm' });

  const changed = () => [...values].filter(([id, v]) => v !== original.get(id));
  const refresh = () => {
    const n = changed().length;
    saveBtn.disabled = !ready || !n;
    sum.textContent = n ? `${n} টি পরিবর্তন` : '';
  };

  const m = openModal({
    title: item.name,
    body,
    footer: (close) => {
      saveBtn.onclick = async () => {
        const stock = Object.fromEntries(changed());
        saveBtn.disabled = true;
        try {
          const { item: next } = await api(`/products/${item.id}/stock`, { method: 'PATCH', body: { stock } });
          patchProductLocal(next);
          toast('স্টক আপডেট হয়েছে', 'success');
          close();
          onSaved?.(next);
        } catch (e) { toast(e.message, 'error'); saveBtn.disabled = false; }
      };
      return [sum, h('span', { class: 'grow' }), h('button', { class: 'btn btn-secondary', type: 'button', onclick: close }, 'বাতিল'), saveBtn];
    },
  });

  api(`/products/${item.id}`).then(({ product }) => {
    const groups = new Map();
    product.variants.forEach((v) => {
      original.set(v.id, v.stock);
      values.set(v.id, v.stock);
      if (!groups.has(v.color)) groups.set(v.color, []);
      groups.get(v.color).push(v);
    });

    const row = (v) => {
      const input = h('input', { type: 'number', min: 0, inputmode: 'numeric', value: v.stock, 'aria-label': `${v.color} ${v.size} স্টক` });
      const mark = () => {
        const n = values.get(v.id);
        wrap.classList.toggle('low', n <= state.lowStock && n > 0);
        wrap.classList.toggle('out', n === 0);
        wrap.classList.toggle('edited', n !== original.get(v.id));
        refresh();
      };
      const set = (n) => { n = Math.max(0, Math.min(100000, Math.round(Number(n) || 0))); values.set(v.id, n); input.value = n; mark(); };
      input.addEventListener('input', () => set(input.value));
      const wrap = h('div', { class: 'srow' },
        h('div', { class: 'srow-label' }, h('strong', {}, v.size), h('span', { class: 'muted sm' }, v.sku)),
        h('div', { class: 'stepper' },
          h('button', { type: 'button', class: 'step', 'aria-label': 'কমান', onclick: () => set(values.get(v.id) - 1) }, icon('minus')),
          input,
          h('button', { type: 'button', class: 'step', 'aria-label': 'বাড়ান', onclick: () => set(values.get(v.id) + 1) }, icon('plus'))));
      mark();
      return wrap;
    };

    setChildren(body, ...[...groups].map(([color, vs]) =>
      h('div', { class: 'sgroup' }, h('div', { class: 'vlabel' }, color), ...vs.map(row))));
    ready = true;
    refresh();
  }).catch((e) => { setChildren(body, h('p', { class: 'muted' }, e.message)); });

  return m;
}
