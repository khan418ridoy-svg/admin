import { Router } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import { asyncHandler as ah } from '../../utils/validators.js';
import * as svc from '../../services/collection/catalogService.js';

const r = Router();
const withCol = async (res, colId, status = 200) =>
  res.status(status).json({ collection: await svc.getCollection(colId) });

r.get('/', ah(async (req, res) => res.json({ collections: await svc.listCollections() })));

/* Collection */
r.post('/collections', ah(async (req, res) => withCol(res, await svc.createCollection(req.body), 201)));
r.patch('/collections/:colId', ah(async (req, res) => {
  await svc.updateCollection(req.params.colId, req.body);
  await withCol(res, req.params.colId);
}));
r.delete('/collections/:colId', requireAdmin, ah(async (req, res) => {
  await svc.deleteCollection(req.params.colId);
  res.json({ ok: true });
}));

/* Category */
r.post('/collections/:colId/categories', ah(async (req, res) => {
  await svc.addCategory(req.params.colId, req.body);
  await withCol(res, req.params.colId, 201);
}));
r.patch('/collections/:colId/categories/:catKey', ah(async (req, res) => {
  await svc.updateCategory(req.params.colId, req.params.catKey, req.body);
  await withCol(res, req.params.colId);
}));
r.delete('/collections/:colId/categories/:catKey', requireAdmin, ah(async (req, res) => {
  await svc.deleteCategory(req.params.colId, req.params.catKey);
  await withCol(res, req.params.colId);
}));

/* Subcategory */
r.post('/collections/:colId/categories/:catKey/subcategories', ah(async (req, res) => {
  await svc.addSubcategory(req.params.colId, req.params.catKey, req.body);
  await withCol(res, req.params.colId, 201);
}));
r.patch('/collections/:colId/categories/:catKey/subcategories/:subKey', ah(async (req, res) => {
  await svc.updateSubcategory(req.params.colId, req.params.catKey, req.params.subKey, req.body);
  await withCol(res, req.params.colId);
}));
r.delete('/collections/:colId/categories/:catKey/subcategories/:subKey', requireAdmin, ah(async (req, res) => {
  await svc.deleteSubcategory(req.params.colId, req.params.catKey, req.params.subKey);
  await withCol(res, req.params.colId);
}));

export default r;
