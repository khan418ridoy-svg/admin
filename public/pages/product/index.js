import { route } from '../../js/core/router.js';
import { renderProductList } from './list.js';
import { renderProductForm } from './form.js';

export function registerProductRoutes() {
  route('/products', renderProductList);
  route('/products/new', renderProductForm); // :id এর আগে রাখতে হবে
  route('/products/:id', renderProductForm);
}
