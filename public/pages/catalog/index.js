import { route } from '../../js/core/router.js';
import { renderCollections } from './collections.js';
import { renderCategories } from './categories.js';

export function registerCatalogRoutes() {
  route('/catalog', renderCollections);
  route('/catalog/:colId', renderCategories);
}
