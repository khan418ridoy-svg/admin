import { h } from '../../js/core/dom.js';
import { toast } from '../../js/core/toast.js';
import { openModal } from '../../js/components/modal.js';
import { field, toggleRow } from '../../js/components/form.js';
import { imageUploader } from '../../js/components/imageUploader.js';

// Collection / Category / Subcategory তিনটার জন্য একই modal ফর্ম
export function entityForm({ title, entity = null, withImage = false, folder, nextOrder = 1, placeholder = '', onSubmit }) {
  const data = {
    active: entity?.active ?? true,
    image: entity?.image || null,
  };
  const nameIn = h('input', { value: entity?.name || '', placeholder, maxlength: 80, autocomplete: 'off' });
  const orderIn = h('input', { type: 'number', min: 0, value: entity?.order ?? nextOrder, inputmode: 'numeric' });

  const body = h('div', { class: 'form-stack' },
    field('নাম', nameIn, entity ? `Slug: ${entity.slug} (অটো, বদলায় না)` : 'Slug নাম থেকে অটো তৈরি হবে'),
    field('ক্রম', orderIn),
    toggleRow('সবাইকে দেখানো হবে (Active)', data.active, (v) => { data.active = v; }),
    withImage
      ? field('ছবি', imageUploader({ folder, value: data.image, onChange: (img) => { data.image = img; } }))
      : null);

  const save = async (close, btn) => {
    const name = nameIn.value.trim();
    if (!name) { toast('নাম দিন', 'error'); nameIn.focus(); return; }
    btn.disabled = true;
    try {
      const payload = { name, order: orderIn.value, active: data.active };
      if (withImage) payload.image = data.image;
      await onSubmit(payload);
      toast('সেভ হয়েছে', 'success');
      close();
    } catch (e) {
      toast(e.message, 'error');
      btn.disabled = false;
    }
  };

  const m = openModal({
    title,
    body,
    footer: (close) => [
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: close }, 'বাতিল'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: (e) => save(close, e.currentTarget) }, 'সেভ করুন'),
    ],
  });
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.el.querySelector('.btn-primary').click(); });
  setTimeout(() => nameIn.focus(), 50);
}
