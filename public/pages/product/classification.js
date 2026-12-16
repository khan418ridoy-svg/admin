import { h, setChildren, icon } from '../../js/core/dom.js';
import { pickMany } from '../../js/components/picker.js';
import { sortedEntries } from '../catalog/store.js';

/*
  P.selection = { [collectionId]: { [categoryKey]: [subKey, ...] } }
  Collection বাছলে তার category, category বাছলে তার subcategory থেকে বাছা যায়।
*/
export function classificationCard(P, catalog) {
  const body = h('div', { class: 'form-stack' });
  const colDoc = (id) => catalog.find((c) => c.id === id);
  const label = (o) => `${o.name}${o.active === false ? ' (Hidden)' : ''}`;

  async function pickCollections() {
    const keys = await pickMany({
      title: 'Collection বাছুন',
      options: catalog.map((c) => ({ key: c.id, label: label(c) })),
      selected: Object.keys(P.selection),
    });
    if (!keys) return;
    const next = {};
    keys.forEach((k) => { next[k] = P.selection[k] || {}; });
    P.selection = next;
    draw();
  }

  async function pickCategories(cid) {
    const cats = sortedEntries(colDoc(cid)?.categories);
    const keys = await pickMany({
      title: `${colDoc(cid)?.name || cid} এর category`,
      options: cats.map((c) => ({ key: c.key, label: label(c) })),
      selected: Object.keys(P.selection[cid]),
    });
    if (!keys) return;
    const next = {};
    keys.forEach((k) => { next[k] = P.selection[cid][k] || []; });
    P.selection[cid] = next;
    draw();
  }

  async function pickSubs(cid, ck) {
    const subs = sortedEntries(colDoc(cid)?.categories?.[ck]?.subs);
    const keys = await pickMany({
      title: `${colDoc(cid)?.categories?.[ck]?.name || ck} এর subcategory`,
      options: subs.map((s) => ({ key: s.key, label: label(s) })),
      selected: P.selection[cid][ck],
    });
    if (!keys) return;
    P.selection[cid][ck] = keys;
    draw();
  }

  const chip = (text, onRemove, cls = '') =>
    h('span', { class: `chip ${cls}`.trim() },
      h('span', { class: 'chip-name' }, text),
      h('button', { class: 'chip-x', type: 'button', 'aria-label': 'সরান', onclick: onRemove }, icon('x')));
  const addBtn = (text, fn) => h('button', { class: 'chip chip-add', type: 'button', onclick: fn }, icon('plus'), text);

  function collectionBlock(cid) {
    const doc = colDoc(cid);
    const cats = P.selection[cid];
    return h('div', { class: 'cls-block' },
      h('div', { class: 'cls-head' },
        h('strong', {}, doc?.name || `${cid} (মুছে গেছে)`),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Collection সরান', onclick: () => { delete P.selection[cid]; draw(); } }, icon('x'))),
      Object.keys(cats).map((ck) => {
        const cat = doc?.categories?.[ck];
        return h('div', { class: 'cls-cat' },
          h('div', { class: 'chips' },
            chip(cat?.name || `${ck} (মুছে গেছে)`, () => { delete cats[ck]; draw(); }, 'chip-cat'),
            ...cats[ck].map((sk) => chip(cat?.subs?.[sk]?.name || sk, () => { cats[ck] = cats[ck].filter((x) => x !== sk); draw(); }, 'chip-sub')),
            addBtn('Subcategory', () => pickSubs(cid, ck))));
      }),
      h('div', { class: 'chips' }, addBtn('Category', () => pickCategories(cid))));
  }

  function draw() {
    setChildren(body, 
      ...Object.keys(P.selection).map(collectionBlock),
      h('div', { class: 'chips' }, addBtn(Object.keys(P.selection).length ? 'আরেকটি Collection' : 'Collection বাছুন', pickCollections)));
  }

  draw();
  return h('section', { class: 'card pf-card pf-class' },
    h('div', { class: 'pf-head' }, icon('category-2'), h('h3', {}, 'শ্রেণি')),
    h('p', { class: 'muted sm' }, 'একটা product একাধিক collection, category ও subcategory তে রাখা যায়।'),
    body);
}
