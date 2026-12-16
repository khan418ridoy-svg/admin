import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { toast } from '../../js/core/toast.js';
import { field } from '../../js/components/form.js';

// Tag + Status কার্ড। Tag Gemini দিয়ে তৈরি হয়, নিজেও বদলানো যায়।
export function tagsCard(P, getContext) {
  const chips = h('div', { class: 'chips' });
  const input = h('input', { placeholder: 'নতুন tag লিখে Enter চাপুন', maxlength: 30, onkeydown: (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(input.value); input.value = ''; }
  } });
  const gem = h('button', { class: 'btn btn-accent btn-sm', type: 'button', onclick: generate }, icon('sparkles'), 'Gemini দিয়ে তৈরি');

  function add(text) {
    const t = String(text).trim().toLowerCase().slice(0, 30);
    if (t && !P.tags.includes(t) && P.tags.length < 20) { P.tags.push(t); draw(); }
  }

  async function generate() {
    if (!P.name.trim()) { toast('আগে product এর নাম দিন', 'error'); return; }
    gem.disabled = true;
    setChildren(gem, icon('loader-2', 'spin'), 'তৈরি হচ্ছে…');
    try {
      const { tags } = await api('/products/generate-tags', { method: 'POST', body: { name: P.name, description: P.description, ...getContext() } });
      tags.forEach(add);
      toast('Tag তৈরি হয়েছে', 'success');
    } catch (e) { toast(e.message, 'error'); }
    gem.disabled = false;
    setChildren(gem, icon('sparkles'), 'Gemini দিয়ে তৈরি');
  }

  function draw() {
    setChildren(chips, ...P.tags.map((t, i) =>
      h('span', { class: 'chip' },
        h('span', { class: 'chip-name' }, t),
        h('button', { class: 'chip-x', type: 'button', 'aria-label': 'মুছুন', onclick: () => { P.tags.splice(i, 1); draw(); } }, icon('x')))));
    if (!P.tags.length) chips.append(h('span', { class: 'muted sm' }, 'এখনো কোনো tag নেই'));
  }

  const status = h('select', { onchange: (e) => { P.status = e.target.value; } },
    h('option', { value: 'active' }, 'Active (দোকানে দেখাবে)'),
    h('option', { value: 'hidden' }, 'Hidden (লুকানো)'));
  status.value = P.status;

  draw();
  return h('section', { class: 'card pf-card pf-tags' },
    h('div', { class: 'pf-head' }, icon('tags'), h('h3', {}, 'Status ও Tag'), h('span', { class: 'grow' }), gem),
    h('div', { class: 'form-stack' }, field('Status', status), chips, input));
}
