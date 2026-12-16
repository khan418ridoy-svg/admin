import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { isAdmin } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { navigate } from '../../js/core/router.js';
import { confirmDialog } from '../../js/components/modal.js';
import { thumb, badge, iconBtn } from '../../js/components/ui.js';
import { entityForm } from './entityForm.js';
import { loadCatalog, saveCollectionLocal, dropCollectionLocal } from './store.js';

export async function renderCollections(el) {
  el.append(h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));
  let list;
  try { list = await loadCatalog(); } catch (e) { setChildren(el, h('div', { class: 'empty' }, e.message)); return; }
  draw();

  async function refresh() {
    try { list = await loadCatalog(true); draw(); toast('আপডেট হয়েছে', 'success'); } catch (e) { toast(e.message, 'error'); }
  }

  function openForm(col = null) {
    entityForm({
      title: col ? 'Collection সম্পাদনা' : 'নতুন Collection',
      entity: col,
      withImage: true,
      folder: 'nishat/catalog/collections',
      nextOrder: list.length + 1,
      placeholder: 'যেমন: Mens',
      onSubmit: async (body) => {
        const res = col
          ? await api(`/catalog/collections/${col.id}`, { method: 'PATCH', body })
          : await api('/catalog/collections', { method: 'POST', body });
        list = saveCollectionLocal(res.collection);
        draw();
      },
    });
  }

  async function remove(col) {
    const ok = await confirmDialog({
      title: 'Collection মুছবেন?',
      message: `"${col.name}" এবং এর সব category ও subcategory মুছে যাবে।`,
      confirmText: 'মুছুন',
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/catalog/collections/${col.id}`, { method: 'DELETE' });
      list = dropCollectionLocal(col.id);
      draw();
      toast('মুছে গেছে', 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  function row(col) {
    const cats = Object.values(col.categories || {});
    const subs = cats.reduce((n, c) => n + Object.keys(c.subs || {}).length, 0);
    return h('div', { class: 'row', onclick: () => navigate('/catalog/' + col.id) },
      thumb(col.image),
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, col.name),
        h('div', { class: 'row-sub' }, `${cats.length} category, ${subs} subcategory`)),
      badge(col.active),
      h('div', { class: 'row-actions' },
        iconBtn('edit', 'সম্পাদনা', () => openForm(col)),
        isAdmin() ? iconBtn('trash', 'মুছুন', () => remove(col), 'danger') : null),
      icon('chevron-right', 'row-chev'));
  }

  function draw() {
    setChildren(el, 
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Catalog'), h('p', { class: 'muted' }, 'Collection খুলে category ও subcategory সাজান')),
        h('div', { class: 'page-actions' },
          h('button', { class: 'btn btn-secondary icon-only', title: 'রিফ্রেশ', 'aria-label': 'রিফ্রেশ', onclick: refresh }, icon('refresh')),
          h('button', { class: 'btn btn-primary', onclick: () => openForm() }, icon('plus'), 'নতুন Collection'))),
      list.length
        ? h('div', { class: 'list' }, list.map(row))
        : h('div', { class: 'empty' }, icon('category-2'), h('p', {}, 'এখনো কোনো collection নেই। প্রথমটি যোগ করুন, যেমন Mens বা Womens।')));
  }
}
