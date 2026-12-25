
import { route } from '../../js/core/router.js';
import { renderStockAudit } from './audit.js';

export function registerStockAuditRoutes() {
  route('/stock-audit', renderStockAudit);
}
