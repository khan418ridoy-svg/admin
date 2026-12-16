import { h } from '../core/dom.js';
import { openModal } from './modal.js';

// একাধিক বাছাই modal। options: [{ key, label }], selected: key এর array। বাতিল করলে null।
export function pickMany({ title, options, selected = [] }) {
  return new Promise((resolve) => {
    let done = false;
    const chosen = new Set(selected);
    const body = options.length
      ? h('div', { class: 'pick-list' }, options.map((o) =>
        h('label', { class: 'pick-item' },
          h('input', { type: 'checkbox', checked: chosen.has(o.key), onchange: (e) => (e.target.checked ? chosen.add(o.key) : chosen.delete(o.key)) }),
          h('span', {}, o.label))))
      : h('p', { class: 'muted' }, 'এখানে বাছার মতো কিছু নেই। আগে Catalog এ যোগ করুন।');
    openModal({
      title,
      body,
      onClose: () => { if (!done) { done = true; resolve(null); } },
      footer: (close) => [
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: close }, 'বাতিল'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { done = true; resolve(options.filter((o) => chosen.has(o.key)).map((o) => o.key)); close(); } }, 'ঠিক আছে'),
      ],
    });
  });
}
