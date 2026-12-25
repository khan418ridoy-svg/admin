
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { requireAuth } from './src/middleware/auth.js';

import catalogRoutes from './src/routes/collection/catalog.js';
import uploadRoutes from './src/routes/product/upload.js';
import productRoutes from './src/routes/product/products.js';
import ordersRoutes from './src/routes/order/orders.js';

import { LOW_STOCK } from './src/services/product/productIndex.js';
import stockAuditRoutes from './src/routes/stockAudit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

app.use('/api/stock-audit', requireAuth, stockAuditRoutes);
app.get('/health', (req, res) => res.send('ok'));

// Public Firebase web config for login
app.get('/api/config', (req, res) => {
  res.json({
    lowStock: LOW_STOCK,
    firebase: {
      apiKey: process.env.FIREBASE_WEB_API_KEY,
      authDomain: process.env.FIREBASE_AUTH_DOMAIN,
      projectId: process.env.FIREBASE_PROJECT_ID,
      appId: process.env.FIREBASE_APP_ID,
    },
  });
});

// Authentication
app.get('/api/me', requireAuth, (req, res) => {
  res.json(req.user);
});

// Protected API routes
app.use('/api/catalog', requireAuth, catalogRoutes);
app.use('/api/upload', requireAuth, uploadRoutes);
app.use('/api/products', requireAuth, productRoutes);
app.use('/api/orders', requireAuth, ordersRoutes);

// API 404
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'পাওয়া যায়নি',
  });
});

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Application shell
const shell = `<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#ffffff">
<title>Nishat Fashion Admin</title>
</head>
<body>
<div id="app"></div>
<script type="module" src="/index.js"></script>
</body>
</html>`;

app.get('*', (req, res) => {
  res.type('html').send(shell);
});

// Error handler
app.use((err, req, res, next) => {
  const status = err.status || 500;

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({
    error: status >= 500
      ? 'সার্ভারে সমস্যা হয়েছে'
      : err.message,
  });
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Nishat admin running on :${port}`);
});
