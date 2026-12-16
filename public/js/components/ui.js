import { h, icon } from '../core/dom.js';

export const thumbUrl = (url, w = 160) => (url ? url.replace('/upload/', `/upload/f_auto,q_auto,w_${w}/`) : '');

export function thumb(image, cls = '') {
  return h('div', { class: `thumb ${cls}`.trim() },
    image?.url ? h('img', { src: thumbUrl(image.url), alt: '', loading: 'lazy' }) : icon('photo'));
}

export const badge = (active) =>
  h('span', { class: `badge ${active ? 'badge-ok' : 'badge-off'}` }, active ? 'Active' : 'Hidden');

// row এর ভেতরের বাটন row-click ট্রিগার করে না
export function iconBtn(name, label, fn, cls = '') {
  return h('button', {
    class: `icon-btn ${cls}`.trim(), type: 'button', title: label, 'aria-label': label,
    onclick: (e) => { e.stopPropagation(); fn(); },
  }, icon(name));
}
