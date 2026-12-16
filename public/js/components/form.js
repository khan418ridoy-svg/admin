import { h } from '../core/dom.js';

export function field(label, control, hint) {
  return h('div', { class: 'field' },
    h('label', { class: 'field-label' }, label),
    control,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

export function toggleRow(label, checked, onChange) {
  const input = h('input', { type: 'checkbox', checked, onchange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'toggle-row' },
    h('span', {}, label),
    h('span', { class: 'switch' }, input, h('span', { class: 'slider' })));
}
