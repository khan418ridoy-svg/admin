import { h, icon } from './dom.js';

let box;
const ICONS = { error: 'alert-circle', success: 'circle-check', info: 'info-circle' };

export function toast(message, type = 'info') {
  if (!box) { box = h('div', { class: 'toast-box', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: `toast toast-${type}` }, icon(ICONS[type] || ICONS.info), h('span', {}, message));
  box.append(t);
  setTimeout(() => t.classList.add('out'), 2800);
  setTimeout(() => t.remove(), 3200);
}
