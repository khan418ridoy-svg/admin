import { h, icon } from '../core/dom.js';

// footer: (close) => [buttons]. মোবাইলে নিচ থেকে উঠে আসা sheet, ল্যাপটপে মাঝখানে।
export function openModal({ title, body, footer, onClose }) {
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('modal-open');
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const overlay = h('div', { class: 'modal-overlay', onmousedown: (e) => { if (e.target === overlay) close(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-head' },
        h('h3', {}, title),
        h('button', { class: 'icon-btn', 'aria-label': 'বন্ধ করুন', onclick: close }, icon('x'))),
      h('div', { class: 'modal-body' }, body),
      footer ? h('div', { class: 'modal-foot' }, footer(close)) : null));
  document.addEventListener('keydown', onKey);
  document.body.classList.add('modal-open');
  document.body.append(overlay);
  return { close, el: overlay };
}

export function confirmDialog({ title, message, confirmText = 'নিশ্চিত', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v, close) => { done = true; resolve(v); close(); };
    openModal({
      title,
      body: h('p', { class: 'muted' }, message),
      onClose: () => { if (!done) { done = true; resolve(false); } },
      footer: (close) => [
        h('button', { class: 'btn btn-secondary', onclick: () => finish(false, close) }, 'বাতিল'),
        h('button', { class: `btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`, onclick: () => finish(true, close) }, confirmText),
      ],
    });
  });
}
