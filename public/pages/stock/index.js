import { route } from '../../js/core/router.js';
import { renderStock } from './stock.js';

export function registerStockRoutes() {
  route('/stock', renderStock);
  route('/stock/:filter', renderStock); // /stock/low, /stock/out
}
