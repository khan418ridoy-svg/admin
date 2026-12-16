import { h, icon } from '../core/dom.js';
import { api } from '../core/api.js';
import { toast } from '../core/toast.js';
import { thumbUrl } from './ui.js';

async function toWebp(file, max = 1600) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('এই ছবির ফরম্যাট সাপোর্ট করে না'); }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => (b ? res(b) : c.toBlob(res, 'image/jpeg', 0.85)), 'image/webp', 0.85));
}

export async function uploadImage(file, folder) {
  const blob = await toWebp(file);
  const s = await api('/upload/sign', { method: 'POST', body: { folder } });
  const fd = new FormData();
  fd.append('file', blob, 'image.webp');
  fd.append('api_key', s.apiKey);
  fd.append('timestamp', s.timestamp);
  fd.append('signature', s.signature);
  fd.append('folder', s.folder);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${s.cloudName}/image/upload`, { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'আপলোড ব্যর্থ হয়েছে');
  return { url: data.secure_url, publicId: data.public_id };
}

// ব্রাউজারেই WebP তে ছোট করে, signed আপলোড হয়। onChange({url, publicId} | null)
export function imageUploader({ folder, value = null, onChange }) {
  let current = value;
  const input = h('input', { type: 'file', accept: 'image/*', class: 'hidden', onchange: onPick });
  const box = h('div', { class: 'uploader' }, input);

  function draw(busy = false) {
    box.replaceChildren(input);
    if (busy) {
      box.append(h('div', { class: 'uploader-empty' }, icon('loader-2', 'spin'), 'আপলোড হচ্ছে…'));
    } else if (current) {
      box.append(
        h('img', { src: thumbUrl(current.url, 300), alt: '' }),
        h('div', { class: 'uploader-actions' },
          h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => input.click() }, 'বদলান'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { current = null; onChange(null); draw(); } }, 'সরান')));
    } else {
      box.append(h('button', { type: 'button', class: 'uploader-empty', onclick: () => input.click() }, icon('photo-plus'), 'ছবি যোগ করুন'));
    }
  }

  async function onPick() {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    draw(true);
    try {
      current = await uploadImage(file, folder);
      onChange(current);
    } catch (e) {
      toast(e.message, 'error');
    }
    draw();
  }

  draw();
  return box;
}
