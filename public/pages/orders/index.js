
import { route } from '../../js/core/router.js';
import { renderOrders } from './orders.js';

export function registerOrdersRoutes() {
  route('/orders', renderOrders);
}
