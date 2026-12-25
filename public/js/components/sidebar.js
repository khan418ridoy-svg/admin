
import { h, setChildren, icon } from '../core/dom.js';
import { logout } from '../core/auth.js';

const ITEMS = [
  { href: '#/dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
  { href: '#/products', label: 'Products', icon: 'shirt' },
  { href: '#/orders', label: 'Orders', icon: 'shopping-bag' },
  { href: '#/stock', label: 'Stock', icon: 'packages' },
  { href: '#/catalog', label: 'Catalog', icon: 'category-2' },
  {
    href: '#/stock-audit',
    label: 'Stock Audit',
    icon: 'clipboard-list',
  },
];

let routeHandler = null;

// মোবাইলে hamburger দিয়ে খোলা side menu, ল্যাপটপে স্থায়ী sidebar
export function buildShell(root, user) {
  const close = () => document.body.classList.remove('nav-open');
  const toggle = () => document.body.classList.toggle('nav-open');

  const links = ITEMS.map((it) =>
    h(
      'a',
      {
        class: 'nav-item',
        href: it.href,
        onclick: close,
      },
      icon(it.icon),
      h('span', {}, it.label)
    )
  );

  const sidebar = h(
    'aside',
    { class: 'sidebar' },
    h(
      'div',
      { class: 'brand' },
      h('div', { class: 'brand-logo' }, 'NF'),
      h(
        'div',
        {},
        h('div', { class: 'brand-name' }, 'Nishat Fashion'),
        h('div', { class: 'brand-sub' }, 'Admin panel')
      )
    ),
    h('nav', { class: 'nav' }, links),
    h('div', { class: 'grow' }),
    h(
      'div',
      { class: 'user-box' },
      h(
        'div',
        { class: 'avatar' },
        (user.email || 'A').slice(0, 2).toUpperCase()
      ),
      h(
        'div',
        { class: 'user-info' },
        h('div', { class: 'user-mail' }, user.email),
        h('div', { class: 'user-role' }, user.role)
      ),
      h(
        'button',
        {
          class: 'icon-btn',
          'aria-label': 'লগআউট',
          title: 'লগআউট',
          onclick: () => logout(),
        },
        icon('logout')
      )
    )
  );

  const main = h('main', { class: 'content' });

  setChildren(
    root,
    sidebar,
    h('div', { class: 'overlay', onclick: close }),
    h(
      'div',
      { class: 'main-wrap' },
      h(
        'header',
        { class: 'topbar' },
        h(
          'button',
          {
            class: 'icon-btn menu-btn',
            'aria-label': 'মেনু',
            onclick: toggle,
          },
          icon('menu-2')
        ),
        h('span', { class: 'topbar-title' }, 'Nishat Fashion')
      ),
      main
    )
  );

  if (routeHandler) {
    document.removeEventListener('route', routeHandler);
  }

  routeHandler = () => {
  const currentHash = location.hash.split('?')[0].replace(/\/$/, '');

  links.forEach((a) => {
    const href = a.getAttribute('href');

    a.classList.toggle(
      'active',
      currentHash === href || currentHash.startsWith(`${href}/`)
    );
  });

  close();
};
  document.addEventListener('route', routeHandler);

  return main;
}
