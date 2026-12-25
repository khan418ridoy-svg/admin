
// মূল ফাইল: CSS, auth, router, পেজ সব এখান থেকে include হয়
import { initAuth, onAuth, logout } from './js/core/auth.js';
import { api } from './js/core/api.js';
import { state } from './js/core/state.js';
import { cacheClearAll } from './js/core/cache.js';
import { startRouter } from './js/core/router.js';
import { buildShell } from './js/components/sidebar.js';
import { renderLogin } from './login.js';

import { registerCatalogRoutes } from './pages/catalog/index.js';
import { registerProductRoutes } from './pages/product/index.js';
import { registerDashboardRoutes } from './pages/dashboard/index.js';
import { registerStockRoutes } from './pages/stock/index.js';
import { registerOrdersRoutes } from './pages/orders/index.js';

import { resetCatalog } from './pages/catalog/store.js';
import { resetProductStores } from './pages/product/store.js';
import { registerStockAuditRoutes } from './pages/stockAudit/index.js';

const STYLES = [
  'https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600&display=swap',
  'https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css',
  '/css/base.css',
  '/css/layout.css',
  '/css/components.css',
  '/css/forms.css',
  '/css/catalog/catalog.css',
  '/css/product/product.css',
  '/css/dashboard/dashboard.css',
  '/css/stock/stock.css',
  '/css/orders/orders.css',
  '/css/responsive.css',
  '/css/stockAudit/audit.css',
];

const loadCss = (href) =>
  document.head.append(
    Object.assign(document.createElement('link'), {
      rel: 'stylesheet',
      href,
    })
  );

async function boot() {
  STYLES.forEach(loadCss);

  const app = document.getElementById('app');

  try {
    await initAuth();
  } catch {
    app.textContent =
      'সার্ভারের কনফিগারেশনে সমস্যা আছে (Firebase config)।';
    return;
  }

  registerCatalogRoutes();
  registerProductRoutes();
  registerDashboardRoutes();
  registerStockRoutes();
  registerOrdersRoutes();
  registerStockAuditRoutes();

  onAuth(async (user) => {
    if (!user) {
      state.user = null;
      cacheClearAll();
      resetCatalog();
      resetProductStores();
      renderLogin(app);
      return;
    }

    try {
      state.user = await api('/me');
    } catch (e) {
      state.loginError = e.message;
      await logout();
      return;
    }

    startRouter(buildShell(app, state.user));
  });
}

boot();
