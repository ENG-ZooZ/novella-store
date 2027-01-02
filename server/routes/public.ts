import crypto from 'crypto';
import { Router } from 'express';
import { pool, type ResultSetHeader, type RowDataPacket } from '../db.js';
import {
  type AuthenticatedRequest,
  createRateLimiter,
  isValidEmail,
  isValidPhoneNumber,
  normalizePhoneNumber,
  optionalCustomerAuth,
  resolvePublicBaseUrl,
} from '../security.js';
import { createPaymobCardSession, getPaymobConfigurationStatus } from '../services/paymob.js';
import { recordOrderAudit, transitionOrderStatus } from '../services/orders.js';
import { dispatchOrderStatusNotifications } from '../services/notifications.js';

export const publicRouter = Router();

const checkoutLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 15, keyPrefix: 'checkout' });
const contactLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 12, keyPrefix: 'contact' });

function getSessionKey(req: AuthenticatedRequest): string {
  const raw = req.headers['x-session-token'];
  if (typeof raw === 'string' && raw.trim().length >= 8 && raw.trim().length <= 128) return raw.trim();
  return 'guest-default';
}

async function getSettingsMap(): Promise<Record<string, string>> {
  const [rows] = await pool.execute<RowDataPacket[]>('SELECT setting_key, setting_value FROM settings');
  const map: Record<string, string> = {};
  for (const row of rows) map[row.setting_key] = row.setting_value;
  return map;
}


const PRODUCT_COLLECTION_KEYS = ['men_summer', 'men_winter', 'women', 'unisex'] as const;

async function ensureProductCollectionsTable(): Promise<void> {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS product_collections (
      product_id INT NOT NULL,
      collection_key VARCHAR(40) NOT NULL,
      PRIMARY KEY (product_id, collection_key)
    )
  `);
  await pool.execute(
    'CREATE INDEX IF NOT EXISTS idx_product_collections_key ON product_collections (collection_key)'
  );
}

async function hydrateProducts(rows: RowDataPacket[]): Promise<RowDataPacket[]> {
  return Promise.all(rows.map(async (row) => {
    const [images] = await pool.execute<RowDataPacket[]>(
      `SELECT id, image AS image_url, alt_text, is_primary, sort_order
       FROM product_images WHERE product_id=? ORDER BY is_primary DESC, sort_order ASC, id ASC`,
      [row.id]
    );
    const [variants] = await pool.execute<RowDataPacket[]>(
      `SELECT id, size_ml, price, sale_price, stock_quantity, sku
       FROM product_variants WHERE product_id=? AND status='active'
       ORDER BY size_ml ASC`,
      [row.id]
    );
    const [collectionRows] = await pool.execute<RowDataPacket[]>(
      'SELECT collection_key FROM product_collections WHERE product_id=? ORDER BY collection_key',
      [row.id]
    );
    const collections = collectionRows.length
      ? collectionRows.map((item) => item.collection_key).filter((key) => key !== 'none')
      : [row.gender === 'men'
          ? (String(row.season).replace('-', '_') === 'winter' ? 'men_winter' : 'men_summer')
          : row.gender === 'women' ? 'women' : 'unisex'];
    return {
      ...row,
      collections,
      is_active: row.status === 'active' ? 1 : 0,
      is_new_arrival: row.is_new,
      stock_quantity: variants.reduce((sum, variant) => sum + Number(variant.stock_quantity), 0),
      fragrance_notes: {
        top: String(row.top_notes ?? '').split(',').map((value) => value.trim()).filter(Boolean),
        heart: String(row.heart_notes ?? '').split(',').map((value) => value.trim()).filter(Boolean),
        base: String(row.base_notes ?? '').split(',').map((value) => value.trim()).filter(Boolean),
      },
      images,
      sizes: variants,
    };
  }));
}

async function getOrCreateGuestCart(sessionToken: string): Promise<any> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, session_token, coupon_code FROM guest_carts WHERE session_token=? LIMIT 1',
    [sessionToken]
  );
  if (rows.length) return rows[0];
  const [result] = await pool.execute<ResultSetHeader>(
    'INSERT INTO guest_carts (session_token) VALUES (?)',
    [sessionToken]
  );
  return { id: result.insertId, session_token: sessionToken, coupon_code: null };
}

async function buildCartResponse(cart: RowDataPacket): Promise<any> {
  const [items] = await pool.execute<RowDataPacket[]>(
    `SELECT gci.id, pv.product_id, pv.size_ml, gci.quantity,
            p.name, p.slug, p.gender, p.season, p.fragrance_family, p.status,
            pv.price AS size_price, pv.sale_price AS size_sale_price,
            pv.stock_quantity AS size_stock,
            (SELECT image FROM product_images WHERE product_id=pv.product_id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) AS image_url
     FROM guest_cart_items gci
     JOIN product_variants pv ON pv.id=gci.variant_id
     JOIN products p ON p.id=pv.product_id
     WHERE gci.guest_cart_id=? ORDER BY gci.id`,
    [cart.id]
  );

  const formatted = items.map((item) => {
    const unitPrice = item.size_sale_price == null ? Number(item.size_price) : Number(item.size_sale_price);
    const originalPrice = Number(item.size_price);
    const lineTotal = Number((unitPrice * Number(item.quantity)).toFixed(2));
    return {
      id: item.id,
      product_id: item.product_id,
      name: item.name,
      slug: item.slug,
      size_ml: item.size_ml,
      quantity: item.quantity,
      unit_price: unitPrice,
      original_price: originalPrice,
      line_total: lineTotal,
      stock_quantity: item.status === 'active' ? Number(item.size_stock) : 0,
      is_active: item.status === 'active',
      image_url: item.image_url,
    };
  });

  const subtotal = Number(formatted.reduce((sum, item) => sum + item.line_total, 0).toFixed(2));
  let discountAmount = 0;
  let appliedCoupon: { code: string; discount_percent: number } | null = null;
  if (cart.coupon_code) {
    const [couponRows] = await pool.execute<RowDataPacket[]>(
      `SELECT code, discount_type, discount_value, min_order_amount, expiry_date, status
       FROM coupons WHERE code=? LIMIT 1`,
      [cart.coupon_code]
    );
    const coupon = couponRows[0];
    const notExpired = !coupon?.expiry_date || new Date(coupon.expiry_date).getTime() >= Date.now();
    if (coupon && Number(coupon.status) === 1 && notExpired && subtotal >= Number(coupon.min_order_amount)) {
      if (coupon.discount_type === 'percentage') {
        discountAmount = Number((subtotal * Number(coupon.discount_value) / 100).toFixed(2));
      } else {
        discountAmount = Math.min(subtotal, Number(coupon.discount_value));
      }
      appliedCoupon = { code: coupon.code, discount_percent: coupon.discount_type === 'percentage' ? Number(coupon.discount_value) : 0 };
    }
  }

  const settings = await getSettingsMap();
  const freeThreshold = Number(settings.free_shipping_threshold ?? 600);
  const baseShipping = Number(settings.shipping_fee ?? 15);
  const afterDiscount = Math.max(0, subtotal - discountAmount);
const shippingFee = formatted.length === 0 ? 0 : 50;
  return {
    items: formatted,
    itemCount: formatted.reduce((sum, item) => sum + Number(item.quantity), 0),
    subtotal,
    discountAmount,
    shippingFee,
    freeShippingThreshold: freeThreshold,
    total: Number((afterDiscount + shippingFee).toFixed(2)),
    coupon: appliedCoupon,
  };
}

publicRouter.get('/storefront/bootstrap', async (_req, res) => {
  await ensureProductCollectionsTable();
  const settings = await getSettingsMap();
  const [categories] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM categories WHERE status=1 ORDER BY id ASC`
  );
  const [bestRows] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.status='active' AND p.is_best_seller=1
     ORDER BY p.sales_count DESC, p.id DESC LIMIT 6`
  );
  const [newRows] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.status='active' AND p.is_new=1
     ORDER BY p.created_at DESC, p.id DESC LIMIT 6`
  );
  const [families] = await pool.execute<RowDataPacket[]>(
    `SELECT DISTINCT fragrance_family FROM products
     WHERE status='active' AND fragrance_family IS NOT NULL
     ORDER BY fragrance_family`
  );
  const paymob = getPaymobConfigurationStatus();
  res.json({
    settings,
    categories,
    bestSellers: await hydrateProducts(bestRows),
    newArrivals: await hydrateProducts(newRows),
    fragranceFamilies: families.map((row) => row.fragrance_family),
    onlinePaymentEnabled: paymob.configured && settings.online_card_enabled !== 'false',
    codEnabled: settings.cod_enabled !== 'false',
    paymobCurrency: paymob.currency,
    paymobExchangeRate: paymob.exchangeRate,
  });
});

publicRouter.get('/products', async (req, res) => {
  await ensureProductCollectionsTable();
  const conditions = [`p.status='active'`];
  const params: unknown[] = [];
  const gender = typeof req.query.gender === 'string' ? req.query.gender : '';
  const season = typeof req.query.season === 'string' ? req.query.season : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const family = typeof req.query.family === 'string' ? req.query.family : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : NaN;
  const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : NaN;


  const collectionKey =
    gender === 'men' && season === 'summer' ? 'men_summer'
    : gender === 'men' && season === 'winter' ? 'men_winter'
    : gender === 'women' ? 'women'
    : gender === 'unisex' ? 'unisex'
    : '';

  if (collectionKey) {
    conditions.push(`(
      EXISTS (
        SELECT 1 FROM product_collections pc
        WHERE pc.product_id=p.id AND pc.collection_key=?
      )
      OR (
        NOT EXISTS (
          SELECT 1 FROM product_collections pc0
          WHERE pc0.product_id=p.id
        )
        AND ${
          collectionKey === 'men_summer' ? "(p.gender='men' AND p.season='summer')" :
          collectionKey === 'men_winter' ? "(p.gender='men' AND p.season='winter')" :
          collectionKey === 'women' ? "p.gender='women'" : "p.gender='unisex'"
        }
      )
    )`);
    params.push(collectionKey);
  } else if (season === 'all_season') {
    conditions.push(`(
      EXISTS (
        SELECT 1 FROM product_collections pc
        WHERE pc.product_id=p.id AND pc.collection_key='unisex'
      )
      OR (
        NOT EXISTS (
          SELECT 1 FROM product_collections pc0
          WHERE pc0.product_id=p.id
        )
        AND (p.season='all-season' OR p.gender='unisex')
      )
    )`);
  } else {
    if (['men', 'women', 'unisex'].includes(gender)) {
      if (gender === 'men' || gender === 'women') {
        conditions.push("(p.gender=? OR p.gender='unisex')");
        params.push(gender);
      } else {
        conditions.push('p.gender=?');
        params.push(gender);
      }
    }

    if (['summer', 'winter'].includes(season)) {
      conditions.push('p.season=?');
      params.push(season);
    }
  }

  if (category) {
    conditions.push('c.slug=?');
    params.push(category);
  }
  if (family) {
    conditions.push('p.fragrance_family=?');
    params.push(family);
  }
  if (Number.isFinite(minPrice) && minPrice > 0) {
    conditions.push(`EXISTS (
      SELECT 1 FROM product_variants pv
      WHERE pv.product_id=p.id AND pv.status='active' AND pv.size_ml=50
      AND COALESCE(pv.sale_price,pv.price)>=?
    )`);
    params.push(minPrice);
  }
  if (Number.isFinite(maxPrice) && maxPrice > 0) {
    conditions.push(`EXISTS (
      SELECT 1 FROM product_variants pv
      WHERE pv.product_id=p.id AND pv.status='active' AND pv.size_ml=50
      AND COALESCE(pv.sale_price,pv.price)<=?
    )`);
    params.push(maxPrice);
  }
  if (req.query.inStock === 'true') {
    conditions.push(`EXISTS (
      SELECT 1 FROM product_variants pv
      WHERE pv.product_id=p.id AND pv.status='active' AND pv.stock_quantity>0
    )`);
  }
  if (req.query.newArrival === 'true') conditions.push('p.is_new=1');
  if (req.query.bestSeller === 'true') conditions.push('p.is_best_seller=1');
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(p.name ILIKE ? OR p.description ILIKE ? OR p.fragrance_family ILIKE ? OR p.top_notes ILIKE ? OR p.heart_notes ILIKE ? OR p.base_notes ILIKE ?)');
    params.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  let orderBy = 'p.is_featured DESC, p.sales_count DESC, p.id DESC';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : '';
  if (sort === 'price_asc') {
    orderBy = `(SELECT COALESCE(pv.sale_price,pv.price) FROM product_variants pv WHERE pv.product_id=p.id AND pv.status='active' AND pv.size_ml=50 LIMIT 1) ASC`;
  } else if (sort === 'price_desc') {
    orderBy = `(SELECT COALESCE(pv.sale_price,pv.price) FROM product_variants pv WHERE pv.product_id=p.id AND pv.status='active' AND pv.size_ml=50 LIMIT 1) DESC`;
  } else if (sort === 'newest') {
    orderBy = 'p.created_at DESC, p.id DESC';
  } else if (sort === 'popularity') {
    orderBy = 'p.sales_count DESC, p.id DESC';
  }

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${orderBy}`,
    params
  );
  res.json({ products: await hydrateProducts(rows) });
});

publicRouter.get('/products/:slug', async (req, res) => {
  await ensureProductCollectionsTable();
  const slug = req.params.slug;
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     WHERE (p.slug=? OR p.id=?) AND p.status='active' LIMIT 1`,
    [slug, Number(slug) || -1]
  );
  if (!rows.length) {
    res.status(404).json({ error: 'Fragrance not found.' });
    return;
  }
  const [related] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.status='active' AND p.id!=? AND (p.gender=? OR p.fragrance_family=?)
     ORDER BY p.sales_count DESC LIMIT 3`,
    [rows[0].id, rows[0].gender, rows[0].fragrance_family]
  );
  res.json({
    product: (await hydrateProducts([rows[0]]))[0],
    related: await hydrateProducts(related),
  });
});

publicRouter.get('/cart', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const cart = await getOrCreateGuestCart(getSessionKey(req));
  res.json(await buildCartResponse(cart));
});

publicRouter.post('/cart/items', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const cart = await getOrCreateGuestCart(getSessionKey(req));
  const productId = Number(req.body?.productId);
  const sizeMl = Number(req.body?.sizeMl ?? 50);
  const quantity = Number(req.body?.quantity ?? 1);
  if (!Number.isInteger(productId) || ![30, 50, 100].includes(sizeMl) || !Number.isInteger(quantity) || quantity < 1) {
    res.status(400).json({ error: 'Invalid product, size, or quantity.' });
    return;
  }

  const [variantRows] = await pool.execute<RowDataPacket[]>(
    `SELECT pv.id, pv.stock_quantity, p.status
     FROM product_variants pv JOIN products p ON p.id=pv.product_id
     WHERE pv.product_id=? AND pv.size_ml=? AND pv.status='active' LIMIT 1`,
    [productId, sizeMl]
  );
  const variant = variantRows[0];
  if (!variant || variant.status !== 'active') {
    res.status(404).json({ error: 'Selected fragrance or bottle size is unavailable.' });
    return;
  }

  const [existingRows] = await pool.execute<RowDataPacket[]>(
    'SELECT id, quantity FROM guest_cart_items WHERE guest_cart_id=? AND variant_id=? LIMIT 1',
    [cart.id, variant.id]
  );
  const existing = existingRows[0];
  const newQuantity = Number(existing?.quantity ?? 0) + quantity;
  if (newQuantity > Number(variant.stock_quantity)) {
    res.status(400).json({ error: `Only ${variant.stock_quantity} bottles of ${sizeMl}ml remain in stock.` });
    return;
  }
  if (existing) {
    await pool.execute('UPDATE guest_cart_items SET quantity=? WHERE id=?', [newQuantity, existing.id]);
  } else {
    await pool.execute(
      'INSERT INTO guest_cart_items (guest_cart_id, variant_id, quantity) VALUES (?, ?, ?)',
      [cart.id, variant.id, quantity]
    );
  }
  res.json(await buildCartResponse(cart));
});

publicRouter.patch('/cart/items/:itemId', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const cart = await getOrCreateGuestCart(getSessionKey(req));
  const itemId = Number(req.params.itemId);
  const quantity = Number(req.body?.quantity);
  const [itemRows] = await pool.execute<RowDataPacket[]>(
    `SELECT gci.id, pv.product_id, pv.size_ml, pv.stock_quantity, p.status
     FROM guest_cart_items gci
     JOIN product_variants pv ON pv.id=gci.variant_id
     JOIN products p ON p.id=pv.product_id
     WHERE gci.id=? AND gci.guest_cart_id=? LIMIT 1`,
    [itemId, cart.id]
  );
  const item = itemRows[0];
  if (!item) {
    res.status(404).json({ error: 'Cart item not found.' });
    return;
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    await pool.execute('DELETE FROM guest_cart_items WHERE id=?', [item.id]);
  } else if (item.status !== 'active' || quantity > Number(item.stock_quantity)) {
    res.status(400).json({ error: `Only ${item.stock_quantity ?? 0} units available in stock.` });
    return;
  } else {
    await pool.execute('UPDATE guest_cart_items SET quantity=? WHERE id=?', [quantity, item.id]);
  }
  res.json(await buildCartResponse(cart));
});

publicRouter.delete('/cart/items/:itemId', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const cart = await getOrCreateGuestCart(getSessionKey(req));
  await pool.execute(
    'DELETE FROM guest_cart_items WHERE id=? AND guest_cart_id=?',
    [Number(req.params.itemId), cart.id]
  );
  res.json(await buildCartResponse(cart));
});

publicRouter.post('/cart/coupon', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code) {
    res.status(400).json({ error: 'Please enter a coupon code.' });
    return;
  }
  const cart = await getOrCreateGuestCart(getSessionKey(req));
  const current = await buildCartResponse(cart);
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM coupons WHERE code=? LIMIT 1',
    [code]
  );
  const coupon = rows[0];
  if (!coupon || Number(coupon.status) !== 1) {
    res.status(404).json({ error: 'Coupon code is invalid or inactive.' });
    return;
  }
  if (coupon.expiry_date && new Date(coupon.expiry_date).getTime() < Date.now()) {
    res.status(400).json({ error: 'This coupon code has expired.' });
    return;
  }
  if (current.subtotal < Number(coupon.min_order_amount)) {
    res.status(400).json({ error: `Minimum order of $${coupon.min_order_amount} required for ${coupon.code}.` });
    return;
  }
  await pool.execute('UPDATE guest_carts SET coupon_code=? WHERE id=?', [coupon.code, cart.id]);
  cart.coupon_code = coupon.code;
  res.json(await buildCartResponse(cart));
});

publicRouter.delete('/cart/coupon', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const cart = await getOrCreateGuestCart(getSessionKey(req));
  await pool.execute('UPDATE guest_carts SET coupon_code=NULL WHERE id=?', [cart.id]);
  cart.coupon_code = null;
  res.json(await buildCartResponse(cart));
});

publicRouter.get('/wishlist', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const sessionToken = getSessionKey(req);
  let [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM guest_wishlists WHERE session_token=? LIMIT 1',
    [sessionToken]
  );
  if (!rows.length) {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO guest_wishlists (session_token) VALUES (?)',
      [sessionToken]
    );
    rows = [{ id: result.insertId } as RowDataPacket];
  }
  const [items] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM guest_wishlist_items wi
     JOIN products p ON p.id=wi.product_id
     LEFT JOIN categories c ON c.id=p.category_id
     WHERE wi.guest_wishlist_id=? AND p.status='active'
     ORDER BY wi.id DESC`,
    [rows[0].id]
  );
  res.json({ items: await hydrateProducts(items) });
});

publicRouter.post('/wishlist/toggle', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const sessionToken = getSessionKey(req);
  const productId = Number(req.body?.productId);
  if (!Number.isInteger(productId)) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  let [wishlists] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM guest_wishlists WHERE session_token=? LIMIT 1',
    [sessionToken]
  );
  if (!wishlists.length) {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO guest_wishlists (session_token) VALUES (?)',
      [sessionToken]
    );
    wishlists = [{ id: result.insertId } as RowDataPacket];
  }
  const [existingRows] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM guest_wishlist_items WHERE guest_wishlist_id=? AND product_id=? LIMIT 1',
    [wishlists[0].id, productId]
  );
  const existing = existingRows[0];
  if (existing) {
    await pool.execute('DELETE FROM guest_wishlist_items WHERE id=?', [existing.id]);
  } else {
    const [productRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM products WHERE id=? AND status='active' LIMIT 1`,
      [productId]
    );
    if (!productRows.length) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    await pool.execute(
      'INSERT INTO guest_wishlist_items (guest_wishlist_id, product_id) VALUES (?, ?)',
      [wishlists[0].id, productId]
    );
  }
  const [items] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM guest_wishlist_items wi
     JOIN products p ON p.id=wi.product_id
     LEFT JOIN categories c ON c.id=p.category_id
     WHERE wi.guest_wishlist_id=? AND p.status='active'
     ORDER BY wi.id DESC`,
    [wishlists[0].id]
  );
  res.json({ items: await hydrateProducts(items), inWishlist: !existing });
});

publicRouter.post('/checkout', checkoutLimiter, optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const customerUserId = req.auth?.role === 'customer' ? req.auth.sub : null;
  const { fullName, phone, email, city, address, notes, paymentMethod, idempotencyKey,
    whatsappOptIn = true, smsOptIn = false, emailOptIn = true } = req.body ?? {};
  if (typeof fullName !== 'string' || typeof phone !== 'string' || typeof email !== 'string' ||
      typeof city !== 'string' || typeof address !== 'string' ||
      fullName.trim().length < 2 || !isValidPhoneNumber(phone) ||
      !isValidEmail(email.trim()) || city.trim().length < 2 || address.trim().length < 5) {
    res.status(400).json({ error: 'Please enter a valid full name, phone number, email address, city, and delivery address.' });
    return;
  }
console.log('CHECKOUT PAYMENT METHOD:', paymentMethod);

if (paymentMethod !== 'cod') {
  console.log('CHECKOUT BLOCKED:', paymentMethod);

  res.status(400).json({
    error: 'Please select a valid payment method (Cash on Delivery).',
  });
  return;
}
  if (typeof idempotencyKey === 'string' && idempotencyKey.trim()) {
    const [existing] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM orders WHERE idempotency_key=? LIMIT 1',
      [idempotencyKey.trim()]
    );

    if (existing.length) {
      const previousOrder = existing[0];
      const isPreviousOrderOwner =
        customerUserId !== null &&
        String(previousOrder.user_id ?? '') === String(customerUserId);

      const previousEmailMatches =
        String(previousOrder.customer_email ?? '').trim().toLowerCase() === email.trim().toLowerCase();

      if (!isPreviousOrderOwner && !previousEmailMatches) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const [items] = await pool.execute<RowDataPacket[]>(
        'SELECT * FROM order_items WHERE order_id=?',
        [previousOrder.id]
      );

      const duplicateStatusMap: Record<string, string> = {
        pending: 'Pending',
        confirmed: 'Confirmed',
        processing: 'Processing',
        shipped: 'Shipped',
        out_for_delivery: 'Out for Delivery',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
        returned: 'Returned',
      };

      res.status(200).json({
        order: {
          ...previousOrder,
          subtotal: Number(previousOrder.subtotal),
          shipping_cost: Number(previousOrder.shipping_cost),
          shipping_fee: Number(previousOrder.shipping_cost),
          discount_amount: Number(previousOrder.discount_amount),
          total_amount: Number(previousOrder.total_amount),
          status: duplicateStatusMap[previousOrder.order_status] ?? previousOrder.order_status,
          payment_status: previousOrder.payment_method === 'cash_on_delivery' &&
            previousOrder.payment_status === 'pending'
              ? 'unpaid'
              : previousOrder.payment_status,
          items,
        },
        duplicatePrevented: true,
      });
      return;
    }
  }

  const settings = await getSettingsMap();
  if (paymentMethod === 'cod' && settings.cod_enabled === 'false') {
    res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
    return;
  }
  if (paymentMethod === 'online') {
    const paymob = getPaymobConfigurationStatus();
    if (!paymob.configured || settings.online_card_enabled === 'false') {
      res.status(400).json({ error: 'Online payment is currently unavailable.' });
      return;
    }
  }

  const cart = await getOrCreateGuestCart(getSessionKey(req));
  const summary = await buildCartResponse(cart);
  if (!summary.items.length) {
    res.status(400).json({ error: 'Your shopping bag is empty.' });
    return;
  }

  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(16).toString('hex').toUpperCase();
  const orderNumber = `NOV-${datePart}-${randomPart}`;
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = normalizePhoneNumber(phone);
  const baseUrl = resolvePublicBaseUrl(req);
  const storefrontCurrency = (settings.currency_code || 'USD').toUpperCase();

  const connection = await pool.getConnection();
  let orderId = 0;
  try {
    await connection.beginTransaction();
    for (const item of summary.items) {
      const [variantRows] = await connection.execute<RowDataPacket[]>(
        `SELECT pv.id, pv.stock_quantity, pv.sku, p.status
         FROM product_variants pv JOIN products p ON p.id=pv.product_id
         WHERE pv.product_id=? AND pv.size_ml=? AND pv.status='active'
         FOR UPDATE`,
        [item.product_id, item.size_ml]
      );
      const variant = variantRows[0];
      if (!variant || variant.status !== 'active' || Number(variant.stock_quantity) < item.quantity) {
        throw new Error(`Insufficient stock for ${item.name} (${item.size_ml}ml).`);
      }
      await connection.execute(
        'UPDATE product_variants SET stock_quantity=stock_quantity-? WHERE id=?',
        [item.quantity, variant.id]
      );
      await connection.execute(
        `UPDATE products SET sales_count=sales_count+?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        [item.quantity, item.product_id]
      );
    }
    if (summary.coupon) {
      await connection.execute(
        'UPDATE coupons SET used_count=used_count+1 WHERE code=?',
        [summary.coupon.code]
      );
    }

    const [orderResult] = await connection.execute<ResultSetHeader>(
      `INSERT INTO orders
       (order_number, user_id, address_id, subtotal, shipping_cost, discount_amount, total_amount,
        payment_method, payment_status, order_status, notes, customer_name, customer_phone,
        customer_email, city, shipping_address, payment_provider, currency, coupon_code,
        idempotency_key, stock_restored, whatsapp_opt_in, sms_opt_in, email_opt_in)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'pending', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        orderNumber, customerUserId,
        summary.subtotal, summary.shippingFee, summary.discountAmount, summary.total,
        paymentMethod === 'online' ? 'online' : 'cash_on_delivery',
        typeof notes === 'string' ? notes.trim() : '',
        fullName.trim(), normalizedPhone, normalizedEmail, city.trim(), address.trim(),
        paymentMethod === 'online' ? 'paymob' : 'cod',
        storefrontCurrency,
        summary.coupon?.code ?? null,
        typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : null,
        whatsappOptIn ? 1 : 0,
        smsOptIn ? 1 : 0,
        emailOptIn ? 1 : 0,
      ]
    );
    orderId = orderResult.insertId;

    for (const item of summary.items) {
      const [variantRows] = await connection.execute<RowDataPacket[]>(
        'SELECT id, sku FROM product_variants WHERE product_id=? AND size_ml=? LIMIT 1',
        [item.product_id, item.size_ml]
      );
      const variant = variantRows[0];
      await connection.execute(
        `INSERT INTO order_items
         (order_id, variant_id, product_name, size_ml, unit_price, quantity, total_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [orderId, variant?.id ?? null, item.name, item.size_ml, item.unit_price, item.quantity, item.line_total]
      );
      if (variant) {
        await connection.execute(
          `INSERT INTO inventory_logs
           (product_id, variant_id, sku, change_qty, previous_qty, new_qty, reason, reference_order_id, note)
           VALUES (?, ?, ?, ?, ?, ?, 'order_placed', ?, ?)`,
          [item.product_id, variant.id, variant.sku, -item.quantity,
           item.stock_quantity, item.stock_quantity - item.quantity, orderId, `Reserved by order ${orderNumber}`]
        );
      }
    }

    await connection.execute(
      `INSERT INTO payment_transactions
       (order_id, provider, method, amount, currency, status, merchant_order_id)
       VALUES (?, 'cod', 'cod', ?, ?, 'initiated', ?)`,
      [orderId, summary.total, storefrontCurrency, orderNumber]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to place order.' });
    return;
  } finally {
    connection.release();
  }

  await pool.execute('DELETE FROM guest_cart_items WHERE guest_cart_id=?', [cart.id]);
  await pool.execute('UPDATE guest_carts SET coupon_code=NULL WHERE id=?', [cart.id]);

  const [orderRows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE id=? LIMIT 1',
    [orderId]
  );
  const normalizedOrderRow = {
    ...orderRows[0],
    subtotal: Number(orderRows[0].subtotal),
    discount_amount: Number(orderRows[0].discount_amount),
    shipping_cost: Number(orderRows[0].shipping_cost),
    shipping_fee: Number(orderRows[0].shipping_cost),
    total_amount: Number(orderRows[0].total_amount),
  };
  const [items] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM order_items WHERE order_id=?',
    [orderId]
  );
  const order = { ...normalizedOrderRow, status: 'Pending', payment_status: 'unpaid', items };

  if (paymentMethod === 'online') {
    try {
      const paymobItems = items.map((item) => ({
        product_name: item.product_name,
        size_ml: item.size_ml,
        unit_price: Number(item.unit_price),
        quantity: Number(item.quantity),
      }));
      const session = await createPaymobCardSession({
        order: order as any,
        items: paymobItems,
        callbackBaseUrl: baseUrl,
      });
      await pool.execute(
        `UPDATE orders SET payment_method='online', payment_provider='paymob',
         payment_status='pending', updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        [orderId]
      );
      await pool.execute(
        `INSERT INTO payment_transactions
         (order_id, provider, method, amount, currency, status, merchant_order_id, provider_order_id)
         VALUES (?, 'paymob', 'card', ?, ?, 'initiated', ?, ?)`,
        [orderId, Number((session.amountCents / 100).toFixed(2)), session.currency, session.merchantOrderId, session.providerOrderId]
      );
      order.payment_status = 'pending';
      res.status(201).json({
        order,
        paymentSession: {
          checkoutUrl: session.checkoutUrl,
          flow: session.flow,
          currency: session.currency,
          amountCents: session.amountCents,
        },
      });
      return;
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'Paymob payment unavailable.' });
      return;
    }
  }

  await dispatchOrderStatusNotifications({
    order: { ...order, status: 'Pending' } as any,
    statusTrigger: 'Pending',
    baseUrl,
  }).catch(() => undefined);
  res.status(201).json({ order });
});

publicRouter.get('/orders/:orderNumber', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE order_number=? LIMIT 1',
    [req.params.orderNumber]
  );
  if (!rows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const orderRow = rows[0];
  const authenticatedCustomerOwnsOrder =
    req.auth?.role === 'customer' &&
    String(orderRow.user_id ?? '') === String(req.auth.sub);

  const suppliedEmail = typeof req.query.email === 'string'
    ? req.query.email.trim().toLowerCase()
    : '';

  const checkoutEmailMatches =
    !!suppliedEmail &&
    suppliedEmail === String(orderRow.customer_email ?? '').trim().toLowerCase();

  if (!authenticatedCustomerOwnsOrder && !checkoutEmailMatches) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const [items] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM order_items WHERE order_id=?',
    [orderRow.id]
  );
  const statusMap: Record<string, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    processing: 'Processing',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    returned: 'Returned',
  };
  res.json({
    order: {
      ...orderRow,
      status: statusMap[orderRow.order_status] ?? orderRow.order_status,
      payment_status: orderRow.payment_method === 'cash_on_delivery' && orderRow.payment_status === 'pending'
        ? 'unpaid'
        : orderRow.payment_status,
      items,
    },
  });
});

publicRouter.post('/newsletter', contactLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  await pool.execute(
    `INSERT INTO newsletter_subscribers (email, status)
     VALUES (?, 'active')
     ON CONFLICT (email) DO UPDATE SET status='active'`,
    [email]
  );
  res.json({ message: 'Subscribed successfully.' });
});

publicRouter.post('/contact', contactLimiter, async (req, res) => {
  const { name, email, subject, message } = req.body ?? {};
  if (typeof name !== 'string' || typeof email !== 'string' || typeof subject !== 'string' || typeof message !== 'string' ||
      !name.trim() || !isValidEmail(email.trim()) || !subject.trim() || !message.trim()) {
    res.status(400).json({ error: 'Please complete all contact fields.' });
    return;
  }
  await pool.execute(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [name.trim(), email.trim().toLowerCase(), subject.trim(), message.trim()]
  );
  res.json({ message: 'Message received.' });
});
