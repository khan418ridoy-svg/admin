import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { isAdmin } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { navigate } from '../../js/core/router.js';
import { confirmDialog } from '../../js/components/modal.js';
import { thumb, badge, iconBtn } from '../../js/components/ui.js';
import { entityForm } from './entityForm.js';
import { loadCatalog, saveCollectionLocal, sortedEntries } from './store.js';

export async function renderCategories(el, colId) {
  el.append(h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));
  let col;
  try {
    let list = await loadCatalog();
    col = list.find((c) => c.id === colId);
    if (!col) { list = await loadCatalog(true); col = list.find((c) => c.id === colId); }
  } catch (e) { setChildren(el, h('div', { class: 'empty' }, e.message)); return; }
  if (!col) {
    setChildren(el, h('div', { class: 'empty' }, 'Collection পাওয়া যায়নি'),
      h('button', { class: 'btn btn-secondary', onclick: () => navigate('/catalog') }, 'Catalog এ ফিরুন'));
    return;
  }

  const base = `/catalog/collections/${encodeURIComponent(colId)}`;
  const enc = encodeURIComponent;

  // সার্ভার আপডেট হওয়া পুরো collection ফেরত দেয়, cache ও স্ক্রিন সেটা দিয়েই বদলায়
  const apply = (res) => {
    col = saveCollectionLocal(res.collection).find((c) => c.id === colId);
    draw();
  };

  const call = (path, method, body) => api(base + path, { method, body });

  const addCat = () => entityForm({
    title: 'নতুন Category', withImage: true, folder: 'nishat/catalog/categories',
    nextOrder: Object.keys(col.categories || {}).length + 1, placeholder: 'যেমন: Shirt',
    onSubmit: async (body) => apply(await call('/categories', 'POST', body)),
  });

  const editCat = (cat) => entityForm({
    title: 'Category সম্পাদনা', entity: cat, withImage: true, folder: 'nishat/catalog/categories',
    onSubmit: async (body) => apply(await call(`/categories/${enc(cat.key)}`, 'PATCH', body)),
  });

  const addSub = (cat) => entityForm({
    title: `নতুন Subcategory (${cat.name})`, nextOrder: Object.keys(cat.subs || {}).length + 1, placeholder: 'যেমন: T-shirt',
    onSubmit: async (body) => apply(await call(`/categories/${enc(cat.key)}/subcategories`, 'POST', body)),
  });

  const editSub = (cat, sub) => entityForm({
    title: 'Subcategory সম্পাদনা', entity: sub,
    onSubmit: async (body) => apply(await call(`/categories/${enc(cat.key)}/subcategories/${enc(sub.key)}`, 'PATCH', body)),
  });

  async function del(title, message, path) {
    const ok = await confirmDialog({ title, message, confirmText: 'মুছুন', danger: true });
    if (!ok) return;
    try { apply(await call(path, 'DELETE')); toast('মুছে গেছে', 'success'); } catch (e) { toast(e.message, 'error'); }
  }

  const delCat = (cat) => del('Category মুছবেন?', `"${cat.name}" ও এর সব subcategory মুছে যাবে।`, `/categories/${enc(cat.key)}`);
  const delSub = (cat, sub) => del('Subcategory মুছবেন?', `"${sub.name}" মুছে যাবে।`, `/categories/${enc(cat.key)}/subcategories/${enc(sub.key)}`);

  function chip(cat, sub) {
    return h('span', { class: `chip ${sub.active ? '' : 'chip-off'}` },
      h('button', { class: 'chip-name', type: 'button', onclick: () => editSub(cat, sub) }, sub.name),
      isAdmin() ? h('button', { class: 'chip-x', type: 'button', 'aria-label': 'মুছুন', onclick: () => delSub(cat, sub) }, icon('x')) : null);
  }

  function card(cat) {
    const subs = sortedEntries(cat.subs);
    return h('section', { class: 'card cat-card' },
      h('div', { class: 'cat-head' },
        thumb(cat.image),
        h('div', { class: 'row-main' },
          h('div', { class: 'row-title' }, cat.name),
          h('div', { class: 'row-sub' }, `${subs.length} subcategory`)),
        badge(cat.active),
        iconBtn('edit', 'সম্পাদনা', () => editCat(cat)),
        isAdmin() ? iconBtn('trash', 'মুছুন', () => delCat(cat), 'danger') : null),
      h('div', { class: 'chips' },
        subs.map((s) => chip(cat, s)),
        h('button', { class: 'chip chip-add', type: 'button', onclick: () => addSub(cat) }, icon('plus'), 'Subcategory')));
  }

  function draw() {
    const cats = sortedEntries(col.categories);
    setChildren(el, 
      h('button', { class: 'back', onclick: () => navigate('/catalog') }, icon('arrow-left'), 'Catalog'),
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, col.name), h('p', { class: 'muted' }, `${cats.length} category`)),
        h('button', { class: 'btn btn-primary', onclick: addCat }, icon('plus'), 'নতুন Category')),
      cats.length
        ? h('div', { class: 'cat-grid' }, cats.map(card))
        : h('div', { class: 'empty' }, icon('hanger'), h('p', {}, `${col.name} এ এখনো কোনো category নেই। যেমন Shirt বা Pant যোগ করুন।`)));
  }

  draw(); // সব const/function তৈরি হওয়ার পর
}
