import { h, icon } from './js/core/dom.js';
import { login } from './js/core/auth.js';
import { state } from './js/core/state.js';

const MESSAGES = {
  'auth/invalid-credential': 'ইমেইল বা পাসওয়ার্ড ভুল',
  'auth/invalid-email': 'ইমেইল ঠিকমতো লিখুন',
  'auth/too-many-requests': 'অনেকবার চেষ্টা হয়েছে, একটু পরে আবার চেষ্টা করুন',
  'auth/network-request-failed': 'ইন্টারনেট সংযোগ দেখুন',
};

export function renderLogin(root) {
  const email = h('input', { type: 'email', placeholder: 'ইমেইল', autocomplete: 'username', required: true });
  const pass = h('input', { type: 'password', placeholder: 'পাসওয়ার্ড', autocomplete: 'current-password', required: true });
  const msg = h('div', { class: 'form-error', role: 'alert' }, state.loginError || '');
  state.loginError = '';
  const btn = h('button', { class: 'btn btn-primary block', type: 'submit' }, 'লগইন করুন');

  const form = h('form', {
    class: 'login-card',
    onsubmit: async (e) => {
      e.preventDefault();
      msg.textContent = '';
      btn.disabled = true;
      try {
        await login(email.value.trim(), pass.value);
      } catch (err) {
        msg.textContent = MESSAGES[err.code] || 'লগইন করা যায়নি';
        btn.disabled = false;
      }
    },
  },
    h('div', { class: 'brand' },
      h('div', { class: 'brand-logo' }, 'NF'),
      h('div', {}, h('div', { class: 'brand-name' }, 'Nishat Fashion'), h('div', { class: 'brand-sub' }, 'Admin panel'))),
    h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'ইমেইল'), email),
    h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'পাসওয়ার্ড'), pass),
    msg, btn);

  root.replaceChildren(h('div', { class: 'login-wrap' }, form));
  email.focus();
}
