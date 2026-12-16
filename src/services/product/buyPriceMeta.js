import { MetaDoc } from './metaDoc.js';

// admin_meta/buy_prices: { items: { productId: { b: 950, v: { variantId: 970 } } } }
export const buyMeta = new MetaDoc('buy_prices');
export const getAllBuyPrices = () => buyMeta.read();
