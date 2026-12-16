import { h } from './dom.js';

const routes = [];
let outlet = null;

export function route(pattern, handler) {
  routes.push({ re: new RegExp('^' + pattern.replace(/:[^/]+/g, '([^/]+)') + '$'), handler });
}

export const navigate = (path) => { location.hash = path; };

export function startRouter(el) {
  outlet = el;
  window.removeEventListener('hashchange', render);
  window.addEventListener('hashchange', render);
  render();
}

function render() {
  const path = location.hash.slice(1) || '/dashboard';
  // প্রতিবার নতুন container: দেরিতে আসা পুরনো পেজ নতুন পেজে মিশবে না
  const page = h('div', { class: 'page' });
  outlet.replaceChildren(page);
  window.scrollTo(0, 0);
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) {
      r.handler(page, ...m.slice(1).map(decodeURIComponent));
      document.dispatchEvent(new CustomEvent('route', { detail: path }));
      return;
    }
  }
  page.append(h('div', { class: 'empty' }, 'পেজ পাওয়া যায়নি'));
}
