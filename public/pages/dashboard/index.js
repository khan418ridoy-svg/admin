import { route } from '../../js/core/router.js';
import { renderDashboard } from './dashboard.js';

export function registerDashboardRoutes() {
  route('/dashboard', renderDashboard);
}
