import { h } from '../core/dom.js';

const check = (checked, fn) => h('input', { type: 'checkbox', checked, onchange: (e) => fn(e.target.checked) });

/*
  ল্যাপটপে টেবিল, মোবাইলে কার্ড সারি। column: { label, cls, desk, render(row) }
  desk: true হলে শুধু ল্যাপটপে দেখায়। gridCols: ল্যাপটপের grid-template-columns
*/
export function dataTable({ columns, rows, gridCols, rowId = (r) => r.id, onRowClick, selected, onToggle, onToggleAll }) {
  const sel = !!selected;
  const cls = (c) => `dt-cell ${c.cls || ''} ${c.desk ? 'desk' : ''}`.trim();
  const allOn = sel && rows.length > 0 && rows.every((r) => selected.has(rowId(r)));
  return h('div', { class: 'dt', style: `--cols:${sel ? '34px ' : ''}${gridCols}` },
    h('div', { class: 'dt-head' },
      sel ? h('div', { class: 'dt-cell dt-check' }, check(allOn, onToggleAll)) : null,
      columns.map((c) => h('div', { class: cls(c) }, c.label))),
    rows.map((r) =>
      h('div', { class: 'dt-row', onclick: () => onRowClick?.(r) },
        sel ? h('div', { class: 'dt-cell dt-check', onclick: (e) => e.stopPropagation() }, check(selected.has(rowId(r)), () => onToggle(rowId(r)))) : null,
        columns.map((c) => h('div', { class: cls(c) }, c.render(r))))));
}
