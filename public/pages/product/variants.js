import { h, setChildren, icon } from '../../js/core/dom.js';
import { openModal, confirmDialog } from '../../js/components/modal.js';
import { field } from '../../js/components/form.js';
import { iconBtn } from '../../js/components/ui.js';
import { toast } from '../../js/core/toast.js';
import { asciiSlug, uid } from '../../js/core/format.js';
import { imageGallery } from './images.js';

const COLORS = ['Red', 'Black', 'White', 'Blue', 'Navy', 'Green', 'Yellow', 'Pink', 'Maroon', 'Grey', 'Brown', 'Purple', 'Orange', 'Beige'];
const HEX = { red: '#c0392b', black: '#1c1c1a', white: '#ffffff', blue: '#2c6bd1', navy: '#1b2a5c', green: '#1e8449', yellow: '#f1c40f', pink: '#ec7fa9', maroon: '#7b1e2b', grey: '#8e8e8a', gray: '#8e8e8a', brown: '#7a4a2b', purple: '#7d3c98', orange: '#e67e22', beige: '#d9c7a3' };
const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'Free'];
const NUM_SIZES = ['28', '30', '32', '34', '36', '38', '40'];

/*
  P.colors   = [{ name, slug, images: [] }]
  P.variants = [{ id, color, size, stock, price, discountPrice, buy, sku?, barcode? }]
  দাম ফাঁকা রাখলে product এর মূল দাম ব্যবহার হয়।
*/
export function variantsCard(P, { admin }) {
  const body = h('div', { class: 'form-stack' });
  const dot = (name) => h('span', { class: 'cdot', style: `background:${HEX[name.toLowerCase()] || '#cfcdc6'}` });

  const colorSlug = (name) => asciiSlug(name) || `c${P.colors.length + 1}`;

  function chipPicker(options, chosen, disabled = new Set()) {
    return h('div', { class: 'chips' }, options.map((o) => {
      const btn = h('button', { type: 'button', class: `chip chip-pick ${chosen.has(o) || disabled.has(o) ? 'on' : ''}`, disabled: disabled.has(o), onclick: () => {
        if (chosen.has(o)) chosen.delete(o); else chosen.add(o);
        btn.classList.toggle('on', chosen.has(o));
      } }, o);
      return btn;
    }));
  }

  function addColor() {
    const input = h('input', { placeholder: 'রঙের নাম, যেমন Red', maxlength: 30, autocomplete: 'off' });
    const sugg = h('div', { class: 'chips' }, COLORS.map((c) =>
      h('button', { type: 'button', class: 'chip chip-pick', onclick: () => { input.value = c; input.focus(); } }, h('span', { class: 'cdot', style: `background:${HEX[c.toLowerCase()]}` }), c)));
    const save = (close) => {
      const name = input.value.trim();
      if (!name) { toast('রঙের নাম দিন', 'error'); return; }
      if (P.colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) { toast('এই রঙ আগেই আছে', 'error'); return; }
      const color = { name, slug: colorSlug(name), images: [] };
      P.colors.push(color);
      draw();
      close();
      addSizes(color);
    };
    const m = openModal({
      title: 'নতুন রঙ',
      body: h('div', { class: 'form-stack' }, field('নাম', input), sugg),
      footer: (close) => [
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: close }, 'বাতিল'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => save(close) }, 'যোগ করুন'),
      ],
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.el.querySelector('.btn-primary').click(); });
    setTimeout(() => input.focus(), 50);
  }

  function addSizes(color) {
    const existing = new Set(P.variants.filter((v) => v.color === color.name).map((v) => v.size));
    const chosen = new Set();
    const custom = h('input', { placeholder: 'অন্য সাইজ, যেমন 3XL', maxlength: 20 });
    const addCustom = () => {
      const s = custom.value.trim();
      if (s && !existing.has(s)) { chosen.add(s); custom.value = ''; toast(`${s} যোগ হবে`, 'info'); }
    };
    custom.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
    openModal({
      title: `${color.name} এর সাইজ`,
      body: h('div', { class: 'form-stack' },
        h('div', {}, h('div', { class: 'vlabel' }, 'পোশাকের সাইজ'), chipPicker(SIZES, chosen, existing)),
        h('div', {}, h('div', { class: 'vlabel' }, 'প্যান্ট/জুতার সাইজ'), chipPicker(NUM_SIZES, chosen, existing)),
        h('div', { class: 'inline-add' }, custom, h('button', { class: 'btn btn-secondary', type: 'button', onclick: addCustom }, 'যোগ'))),
      footer: (close) => [
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: close }, 'বাতিল'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => {
          addCustom();
          chosen.forEach((size) => P.variants.push({ id: uid(), color: color.name, size, stock: 0, price: '', discountPrice: '', buy: '' }));
          draw();
          close();
        } }, 'ঠিক আছে'),
      ],
    });
  }

  async function removeColor(c) {
    const has = P.variants.some((v) => v.color === c.name) || c.images.length;
    if (has && !(await confirmDialog({ title: `${c.name} মুছবেন?`, message: 'এই রঙের সব সাইজ ও ছবি মুছে যাবে।', confirmText: 'মুছুন', danger: true }))) return;
    P.colors = P.colors.filter((x) => x !== c);
    P.variants = P.variants.filter((v) => v.color !== c.name);
    draw();
  }

  const num = (label, v, key, placeholder = '') =>
    field(label, h('input', { type: 'number', min: 0, inputmode: 'decimal', value: v[key], placeholder, oninput: (e) => { v[key] = e.target.value; } }));

  function sizeCard(v) {
    return h('div', { class: 'vsize' },
      h('div', { class: 'vsize-head' },
        h('strong', {}, v.size),
        v.sku ? h('span', { class: 'muted sm' }, v.sku) : null,
        h('span', { class: 'grow' }),
        iconBtn('x', 'সাইজ সরান', () => { P.variants = P.variants.filter((x) => x !== v); draw(); })),
      h('div', { class: 'vgrid' },
        num('স্টক', v, 'stock', '0'),
        num('Real price', v, 'price', 'মূল দাম'),
        num('Discount', v, 'discountPrice', 'মূল দাম'),
        admin ? num('Buy price', v, 'buy', 'মূল দাম') : null));
  }

  function colorBlock(c) {
    const vs = P.variants.filter((v) => v.color === c.name);
    return h('div', { class: 'vcolor' },
      h('div', { class: 'vcolor-head' }, dot(c.name), h('strong', {}, c.name), h('span', { class: 'muted sm' }, `${vs.length} সাইজ`), h('span', { class: 'grow' }), iconBtn('trash', 'রঙ মুছুন', () => removeColor(c), 'danger')),
      h('div', { class: 'vlabel' }, `${c.name} এর ছবি (না দিলে মূল ছবি দেখাবে)`),
      imageGallery({ folder: `nishat/products/${P.id}/colors/${c.slug}`, images: c.images, max: 6 }),
      h('div', { class: 'vlabel' }, 'সাইজ'),
      h('div', { class: 'vsizes' }, vs.map(sizeCard)),
      h('button', { class: 'chip chip-add', type: 'button', onclick: () => addSizes(c) }, icon('plus'), 'সাইজ'));
  }

  function draw() {
    const total = P.variants.reduce((n, v) => n + (Number(v.stock) || 0), 0);
    setChildren(body, 
      ...P.colors.map(colorBlock),
      P.colors.length ? h('p', { class: 'muted sm' }, `মোট ${P.variants.length} variant, মোট স্টক ${total}। দাম ফাঁকা রাখলে product এর মূল দাম ব্যবহার হবে।`)
        : h('div', { class: 'empty small' }, icon('versions'), h('p', {}, 'এখনো কোনো রঙ নেই। "রঙ" বাটনে চাপুন।')));
  }

  draw();
  return h('section', { class: 'card pf-card pf-variants' },
    h('div', { class: 'pf-head' }, icon('versions'), h('h3', {}, 'Variant (রঙ ও সাইজ)'), h('span', { class: 'grow' }),
      h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: addColor }, icon('plus'), 'রঙ')),
    body);
}
