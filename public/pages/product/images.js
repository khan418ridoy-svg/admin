import { h, setChildren, icon } from '../../js/core/dom.js';
import { toast } from '../../js/core/toast.js';
import { uploadImage } from '../../js/components/imageUploader.js';
import { thumbUrl } from '../../js/components/ui.js';

// একাধিক ছবি: যোগ, সরানো, ক্রম বদল (তীর বাটন)। images অ্যারেটি সরাসরি বদলায়।
export function imageGallery({ folder, images, max = 10, mainLabel = false }) {
  const box = h('div', { class: 'gallery' });
  let busy = 0;
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden', onchange: onPick });

  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    [images[i], images[j]] = [images[j], images[i]];
    draw();
  };
  const btn = (name, label, fn) => h('button', { type: 'button', class: 'g-btn', title: label, 'aria-label': label, onclick: fn }, icon(name));

  function draw() {
    setChildren(box, 
      input,
      images.map((img, i) =>
        h('div', { class: 'g-tile' },
          h('img', { src: thumbUrl(img.url, 300), alt: '', loading: 'lazy' }),
          mainLabel && i === 0 ? h('span', { class: 'g-main' }, 'Main') : null,
          h('div', { class: 'g-ctl' },
            i > 0 ? btn('chevron-left', 'আগে নিন', () => move(i, -1)) : null,
            btn('x', 'সরান', () => { images.splice(i, 1); draw(); }),
            i < images.length - 1 ? btn('chevron-right', 'পরে নিন', () => move(i, 1)) : null))),
      Array.from({ length: busy }, () => h('div', { class: 'g-tile g-busy' }, icon('loader-2', 'spin'))),
      images.length + busy < max
        ? h('button', { type: 'button', class: 'g-tile g-add', onclick: () => input.click() }, icon('photo-plus'), h('span', {}, 'ছবি'))
        : null);
  }

  async function onPick() {
    const files = [...input.files].slice(0, max - images.length - busy);
    input.value = '';
    if (!files.length) return;
    busy = files.length;
    draw();
    for (const f of files) {
      try { images.push(await uploadImage(f, folder)); } catch (e) { toast(e.message, 'error'); }
      busy--;
      draw();
    }
  }

  draw();
  return box;
}
