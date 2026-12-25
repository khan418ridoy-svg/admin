
import { Router } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import { asyncHandler as ah, HttpError } from '../../utils/validators.js';
import * as svc from '../../services/product/productService.js';
import { getAllBuyPrices } from '../../services/product/buyPriceMeta.js';
import { generateTags } from '../../services/product/tagService.js';
import { ID_RE } from '../../services/product/productValidator.js';

const r = Router();

const checkId = (id) => {
  if (!ID_RE.test(id)) {
    throw new HttpError(400, 'product id ঠিক নয়');
  }

  return id;
};

// list: ১ read এ সব product এর সারসংক্ষেপ (buy price নেই)
r.get('/', ah(async (req, res) => {
  res.json(await svc.listIndex());
}));

// নতুন product এর id আগে থেকে নিলে ছবি product এর ফোল্ডারে আপলোড করা যায়
r.get('/new-id', (req, res) => {
  res.json({ id: svc.newId() });
});

// ১ read এ সব buy price। শুধু admin
r.get('/buy-prices', requireAdmin, ah(async (req, res) => {
  res.json(await getAllBuyPrices());
}));

r.post('/generate-tags', ah(async (req, res) => {
  if (!String(req.body?.name || '').trim()) {
    throw new HttpError(400, 'আগে product এর নাম দিন');
  }

  res.json({ tags: await generateTags(req.body) });
}));

r.post('/bulk-status', ah(async (req, res) => {
  res.json({
    updated: await svc.bulkStatus(
      req.body?.ids,
      req.body?.status
    ),
  });
}));

r.get('/:id', ah(async (req, res) => {
  res.json({
    product: await svc.getProduct(checkId(req.params.id)),
  });
}));

// Stock update: stock values + Modal খোলার সময়কার version
// Stock update
r.patch('/:id/stock', ah(async (req, res) => {
  const id = checkId(req.params.id);

  const item = await svc.updateStock(
    id,
    req.body?.stock,
    req.body?.updatedAt,
    req.body?.reason,
    req.user
  );

  res.json({ item });
}));

r.post('/', ah(async (req, res) => {
  const id = await svc.createProduct(req.body || {}, req.user);

  res.status(201).json({
    id,
    product: await svc.getProduct(id),
  });
}));

r.put('/:id', ah(async (req, res) => {
  const id = checkId(req.params.id);

  await svc.updateProduct(
    id,
    { ...req.body, id },
    req.user
  );

  res.json({
    product: await svc.getProduct(id),
  });
}));

r.delete('/:id', requireAdmin, ah(async (req, res) => {
  await svc.deleteProduct(checkId(req.params.id));

  res.json({ ok: true });
}));

export default r;
