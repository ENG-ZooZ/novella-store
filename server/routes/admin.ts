import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../db.ts';
import {
  type AuthenticatedRequest,
  createRateLimiter,
  hashPassword,
  isValidEmail,
  requireAdminAuth,
  requireAdminRole,
  sanitizeSafeImageUrl,
  sanitizeSlug,
  signAuthToken,
  verifyPassword,
  verifyTimingSafeString,
} from '../security.ts';
import { createDatabaseBackup, listDatabaseBackups } from '../services/backup.ts';
import { getPaymobConfigurationStatus } from '../services/paymob.ts';
import { getNotificationConfigurationStatus } from '../services/notifications.ts';

export const adminRouter = Router();
const adminAuthLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20, keyPrefix: 'admin_auth' });

function getAdminEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

async function getSettingsMap(): Promise<Record<string, string>> {
  const [rows] = await pool.execute<RowDataPacket[]>('SELECT setting_key, setting_value FROM settings');
  const map: Record<string, string> = {};
  for (const row of rows) map[row.setting_key] = row.setting_value;
  return map;
}

adminRouter.get('/auth/status', async (_req, res) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM users WHERE role='admin'`
  );
  res.json({
    needsSetup: Number(rows[0].count) === 0 && !getAdminEnvPasscode(),
    envPasscodeActive: Boolean(getAdminEnvPasscode()),
  });
});

adminRouter.post('/auth/setup', adminAuthLimiter, async (req, res) => {
  if (getAdminEnvPasscode()) {
    res.status(403).json({ error: 'Admin setup is locked because ADMIN_PASSCODE is configured on the server.' });
    return;
  }
  const [existing] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM users WHERE role='admin'`
  );
  if (Number(existing[0].count) > 0) {
    res.status(403).json({ error: 'Admin account has already been claimed.' });
    return;
  }
  const { fullName, email, password } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2 ||
    typeof email !== 'string' || !isValidEmail(email.trim()) ||
    typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Valid full name, email, and password are required.' });
    return;
  }
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO users
     (full_name, email, password, role, status, admin_role)
     VALUES (?, ?, ?, 'admin', 'active', 'super_admin')`,
    [fullName.trim(), email.trim().toLowerCase(), hashPassword(password)]
  );
  const token = signAuthToken({
    sub: result.insertId,
    email: email.trim().toLowerCase(),
    role: 'admin',
    adminRole: 'super_admin',
  });
  res.status(201).json({
    token,
    admin: {
      id: result.insertId,
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      role: 'super_admin',
    },
  });
});

adminRouter.post('/auth/login', adminAuthLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const envPasscode = getAdminEnvPasscode();
  if (envPasscode && verifyTimingSafeString(password, envPasscode)) {
    res.json({
      token: signAuthToken({ sub: 0, email: email.trim().toLowerCase(), role: 'admin', adminRole: 'super_admin' }),
      admin: { id: 0, fullName: 'NOVELLA Director', email: email.trim().toLowerCase(), role: 'super_admin' },
    });
    return;
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, full_name, email, password, role, status, admin_role
     FROM users WHERE role='admin' AND email=? LIMIT 1`,
    [email.trim().toLowerCase()]
  );
  const admin = rows[0];
  if (!admin || admin.status !== 'active' || !verifyPassword(password, admin.password)) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }
  const adminRole = admin.admin_role || 'super_admin';
  res.json({
    token: signAuthToken({ sub: admin.id, email: admin.email, role: 'admin', adminRole }),
    admin: {
      id: admin.id,
      fullName: admin.full_name,
      email: admin.email,
      role: adminRole,
    },
  });
});

adminRouter.use(requireAdminAuth);

adminRouter.get('/me', async (req: AuthenticatedRequest, res) => {
  const adminId = Number(req.auth!.sub);
  if (!Number.isInteger(adminId) || adminId <= 0) {
    res.json({
      admin: {
        id: 0,
        fullName: 'NOVELLA Director',
        email: req.auth!.email,
        role: req.auth!.adminRole ?? 'super_admin',
        profileManagedByEnv: true,
      },
    });
    return;
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, full_name, email, role, status, admin_role
     FROM users WHERE id=? AND role='admin' LIMIT 1`,
    [adminId]
  );
  if (!rows.length || rows[0].status !== 'active') {
    res.status(404).json({ error: 'Administrator account was not found or is inactive.' });
    return;
  }

  res.json({
    admin: {
      id: rows[0].id,
      fullName: rows[0].full_name,
      email: rows[0].email,
      role: rows[0].admin_role || 'super_admin',
      profileManagedByEnv: false,
    },
  });
});

adminRouter.put('/me', adminAuthLimiter, async (req: AuthenticatedRequest, res) => {
  const adminId = Number(req.auth!.sub);
  if (!Number.isInteger(adminId) || adminId <= 0) {
    res.status(403).json({ error: 'This administrator account is managed by the server ADMIN_PASSCODE. Update its details in the server environment instead.' });
    return;
  }

  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 2 || fullName.length > 120) {
    res.status(400).json({ error: 'Name must contain between 2 and 120 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password && password.length < 8) {
    res.status(400).json({ error: 'New password must contain at least 8 characters.' });
    return;
  }

  const [currentRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, email, admin_role, status FROM users WHERE id=? AND role='admin' LIMIT 1`,
    [adminId]
  );
  if (!currentRows.length || currentRows[0].status !== 'active') {
    res.status(404).json({ error: 'Administrator account was not found or is inactive.' });
    return;
  }

  const [duplicateRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM users WHERE email=? AND id<>? LIMIT 1`,
    [email, adminId]
  );
  if (duplicateRows.length) {
    res.status(409).json({ error: 'This email address is already in use.' });
    return;
  }

  if (password) {
    await pool.execute(
      `UPDATE users SET full_name=?, email=?, password=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='admin'`,
      [fullName, email, hashPassword(password), adminId]
    );
  } else {
    await pool.execute(
      `UPDATE users SET full_name=?, email=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='admin'`,
      [fullName, email, adminId]
    );
  }

  const adminRole = currentRows[0].admin_role || 'super_admin';
  const token = signAuthToken({ sub: adminId, email, role: 'admin', adminRole });
  res.json({
    updated: true,
    token,
    admin: { id: adminId, fullName, email, role: adminRole },
  });
});


// Product image upload: accepts the data URL sent by AdminProductsPanel.
adminRouter.post('/upload', requireAdminAuth, async (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WEBP image.' });
    return;
  }

  const mimeType = match[1];
  const imageBuffer = Buffer.from(match[2], 'base64');
  if (!imageBuffer.length || imageBuffer.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be no larger than 5 MB.' });
    return;
  }

  const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp';
  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
    const fileName = `product-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${extension}`;
    fs.writeFileSync(path.join(uploadsDir, fileName), imageBuffer, { flag: 'wx' });
    res.status(201).json({ url: `/uploads/${fileName}`, imageUrl: `/uploads/${fileName}` });
  } catch {
    res.status(500).json({ error: 'Unable to save the uploaded image.' });
  }
});


const PRODUCT_COLLECTION_KEYS = ['men_summer', 'men_winter', 'women', 'unisex', 'none'] as const;
type ProductCollectionKey = typeof PRODUCT_COLLECTION_KEYS[number];

async function ensureProductCollectionsTable(): Promise<void> {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS product_collections (
      product_id INT NOT NULL,
      collection_key VARCHAR(40) NOT NULL,
      PRIMARY KEY (product_id, collection_key),
      INDEX idx_product_collections_key (collection_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function normalizeProductCollections(value: unknown): ProductCollectionKey[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is ProductCollectionKey =>
    typeof key === 'string' && (PRODUCT_COLLECTION_KEYS as readonly string[]).includes(key)
  ))];
}

async function saveProductCollections(
  connection: any,
  productId: number,
  collections: ProductCollectionKey[]
): Promise<void> {
  console.log('[COLLECTIONS BEFORE SAVE]', { productId, collections });

  const [dbInfo] = await connection.execute(
    'SELECT DATABASE() AS db, @@hostname AS host, @@port AS port'
  );
  console.log('[COLLECTIONS DATABASE]', dbInfo);

  await connection.execute(
    'DELETE FROM product_collections WHERE product_id=?',
    [productId]
  );

  const storedCollections = collections.length ? collections : ['none'];

  for (const key of storedCollections) {
    await connection.execute(
      'INSERT INTO product_collections (product_id, collection_key) VALUES (?, ?)',
      [productId, key]
    );
  }

  const [savedRows] = await connection.execute(
    'SELECT collection_key FROM product_collections WHERE product_id=?',
    [productId]
  );

  console.log('[COLLECTIONS AFTER SAVE]', { productId, savedRows });
}

function validateProductPayload(body: Record<string, unknown>): { error?: string; price: number; salePrice: number | null; sizes: Array<any>; cleanImages: string[] } {
  const { name, description, price, salePrice, gender, season, sizes, images } = body;
  if (typeof name !== 'string' || !name.trim() || typeof description !== 'string' || !description.trim()) {
    return { error: 'Product name and description are required.', price: 0, salePrice: null, sizes: [], cleanImages: [] };
  }
  if (!['men', 'women', 'unisex'].includes(String(gender)) || !['summer', 'winter', 'all_season'].includes(String(season))) {
    return { error: 'Valid gender and season are required.', price: 0, salePrice: null, sizes: [], cleanImages: [] };
  }
  const basePrice = Number(price);
  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    return { error: 'Base price must be greater than zero.', price: 0, salePrice: null, sizes: [], cleanImages: [] };
  }
  let parsedSale: number | null = null;
  if (salePrice !== null && salePrice !== '' && salePrice !== undefined) {
    parsedSale = Number(salePrice);
    if (!Number.isFinite(parsedSale) || parsedSale <= 0 || parsedSale >= basePrice) {
      return { error: 'Sale price must be positive and strictly lower than regular price.', price: basePrice, salePrice: null, sizes: [], cleanImages: [] };
    }
  }
  const rawSizes = Array.isArray(sizes) && sizes.length > 0
    ? sizes
    : [
      { size_ml: 30, price: Math.round(basePrice * 0.68), sale_price: null, stock_quantity: 12 },
      { size_ml: 50, price: basePrice, sale_price: parsedSale, stock_quantity: 20 },
      { size_ml: 100, price: Math.round(basePrice * 1.4), sale_price: null, stock_quantity: 10 },
    ];
  const validatedSizes: Array<any> = [];
  const seen = new Set<number>();
  for (const size of rawSizes) {
    const s = size as Record<string, unknown>;
    const ml = Number(s.size_ml);
    const szPrice = Number(s.price);
    const stock = Number(s.stock_quantity);
    if (![30, 50, 100].includes(ml) || seen.has(ml)) {
      return { error: 'Invalid or duplicate bottle volume.', price: basePrice, salePrice: parsedSale, sizes: [], cleanImages: [] };
    }
    seen.add(ml);
    if (!Number.isFinite(szPrice) || szPrice <= 0) {
      return { error: `Price for ${ml}ml bottle must be greater than zero.`, price: basePrice, salePrice: parsedSale, sizes: [], cleanImages: [] };
    }
    if (!Number.isInteger(stock) || stock < 0) {
      return { error: `Stock quantity for ${ml}ml bottle cannot be negative.`, price: basePrice, salePrice: parsedSale, sizes: [], cleanImages: [] };
    }
    let szSale: number | null = null;
    if (s.sale_price !== null && s.sale_price !== '' && s.sale_price !== undefined) {
      szSale = Number(s.sale_price);
      if (!Number.isFinite(szSale) || szSale <= 0 || szSale >= szPrice) {
        return { error: 'Sale price must be positive and less than its regular price.', price: basePrice, salePrice: parsedSale, sizes: [], cleanImages: [] };
      }
    }
    validatedSizes.push({ size_ml: ml, price: Number(szPrice.toFixed(2)), sale_price: szSale, stock_quantity: stock });
  }
  const cleanImages: string[] = [];
  if (Array.isArray(images)) {
    for (const image of images) {
      if (typeof image === 'string') {
        const isUploadedLocalImage = /^\/uploads\/[A-Za-z0-9._-]+\.(?:png|jpe?g|webp)$/i.test(image);
        const safe = isUploadedLocalImage ? image : sanitizeSafeImageUrl(image);
        if (!safe) return { error: 'Invalid product image URL.', price: basePrice, salePrice: parsedSale, sizes: [], cleanImages: [] };
        cleanImages.push(safe);
      }
    }
  }
  if (!cleanImages.length) cleanImages.push('/src/assets/images/collection_all_season_1796703600533.jpg');
  return { price: Number(basePrice.toFixed(2)), salePrice: parsedSale, sizes: validatedSizes, cleanImages };
}

adminRouter.get('/products', async (_req, res) => {
  await ensureProductCollectionsTable();
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT p.*, c.name AS category_name
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     ORDER BY p.id DESC`
  );
  for (const product of rows) {
    const [images] = await pool.execute<RowDataPacket[]>(
      'SELECT id, image AS image_url, alt_text, is_primary, sort_order FROM product_images WHERE product_id=? ORDER BY is_primary DESC, sort_order ASC',
      [product.id]
    );
    const [sizes] = await pool.execute<RowDataPacket[]>(
      'SELECT id, size_ml, price, sale_price, stock_quantity, sku, status FROM product_variants WHERE product_id=? ORDER BY size_ml ASC',
      [product.id]
    );
    product.is_active = product.status === 'active' ? 1 : 0;
    product.is_new_arrival = product.is_new;
    product.fragrance_notes = {
      top: String(product.top_notes ?? '').split(',').map((v) => v.trim()).filter(Boolean),
      heart: String(product.heart_notes ?? '').split(',').map((v) => v.trim()).filter(Boolean),
      base: String(product.base_notes ?? '').split(',').map((v) => v.trim()).filter(Boolean),
    };
    const [collectionRows] = await pool.execute<RowDataPacket[]>(
      'SELECT collection_key FROM product_collections WHERE product_id=? ORDER BY collection_key',
      [product.id]
    );
    product.collections = collectionRows.length
      ? collectionRows.map((row) => row.collection_key).filter((key) => key !== 'none')
      : [product.gender === 'men'
        ? (String(product.season).replace('-', '_') === 'winter' ? 'men_winter' : 'men_summer')
        : product.gender === 'women' ? 'women' : 'unisex'];
    product.images = images;
    product.sizes = sizes;
  }
  res.json({ products: rows });
});

adminRouter.post('/products', async (req: AuthenticatedRequest, res) => {
  await ensureProductCollectionsTable();
  const body = req.body as Record<string, unknown>;

  const validation = validateProductPayload(body);
  if (validation.error) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const baseSlug = sanitizeSlug(String(body.name));
  const [slugRows] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM products WHERE slug=? LIMIT 1',
    [baseSlug]
  );
  const finalSlug = slugRows.length ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;
  const finalSku = typeof body.sku === 'string' && body.sku.trim()
    ? body.sku.trim().toUpperCase()
    : `NOV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const [brandRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM brands WHERE slug='novella' OR name='NOVELLA' ORDER BY id LIMIT 1`
  );
  if (!brandRows.length) {
    res.status(400).json({ error: 'NOVELLA brand is missing.' });
    return;
  }
  const brandId = brandRows[0].id;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO products
       (brand_id, category_id, name, slug, description, gender, season, fragrance_family,
        top_notes, heart_notes, base_notes, is_featured, is_new,
        is_best_seller, status, sales_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        brandId,
        body.categoryId ? Number(body.categoryId) : null,
        String(body.name).trim(),
        finalSlug,
        String(body.description).trim(),
        body.gender,
        body.season === 'all_season' ? 'all-season' : body.season,
        typeof body.fragranceFamily === 'string' && body.fragranceFamily.trim()
          ? body.fragranceFamily.trim()
          : null,
        Array.isArray((body.fragranceNotes as any)?.top) && (body.fragranceNotes as any).top.length
          ? (body.fragranceNotes as any).top.join(', ')
          : null,
        Array.isArray((body.fragranceNotes as any)?.heart) && (body.fragranceNotes as any).heart.length
          ? (body.fragranceNotes as any).heart.join(', ')
          : null,
        Array.isArray((body.fragranceNotes as any)?.base) ? (body.fragranceNotes as any).base.join(', ') : null,
        body.isFeatured ? 1 : 0,
        body.isNewArrival ? 1 : 0,
        body.isBestSeller ? 1 : 0,
        body.isActive === false ? 'inactive' : 'active',
      ]
    );
    const productId = result.insertId;
    const selectedCollections = normalizeProductCollections(body.collections);
    await saveProductCollections(connection, productId, selectedCollections);
    for (let index = 0; index < validation.cleanImages.length; index++) {
      await connection.execute(
        `INSERT INTO product_images
         (product_id, image, alt_text, is_primary, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [productId, validation.cleanImages[index], String(body.name).trim(), index === 0 ? 1 : 0, index]
      );
    }
    for (const size of validation.sizes) {
      const sizeSku = `${finalSku}-${size.size_ml}ML`;
      await connection.execute(
        `INSERT INTO product_variants
         (product_id, size_ml, sku, price, sale_price, stock_quantity, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`,
        [productId, size.size_ml, sizeSku, size.price, size.sale_price, size.stock_quantity]
      );
    }
    await connection.commit();
    res.status(201).json({ id: productId });
  } catch (error) {
    await connection.rollback();
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to create product.' });
  } finally {
    connection.release();
  }
});

adminRouter.put('/products/:id', async (req: AuthenticatedRequest, res) => {
  await ensureProductCollectionsTable();
  const productId = Number(req.params.id);
  const [existingRows] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM products WHERE id=? LIMIT 1',
    [productId]
  );
  if (!existingRows.length) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const validation = validateProductPayload(req.body as Record<string, unknown>);
  if (validation.error) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const body = req.body as Record<string, unknown>;
  console.log('[UPDATE PRODUCT COLLECTIONS]', {
  productId,
  collections: body.collections,
});
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `UPDATE products SET
       category_id=?, name=?, description=?, gender=?, season=?, fragrance_family=?,
       top_notes=?, heart_notes=?, base_notes=?,
       is_featured=?, is_new=?, is_best_seller=?,
       status=?, updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [
        body.categoryId ? Number(body.categoryId) : null,
        String(body.name).trim(),
        String(body.description).trim(),
        body.gender,
        body.season === 'all_season' ? 'all-season' : body.season,
        typeof body.fragranceFamily === 'string' ? body.fragranceFamily.trim() : 'Woody Amber',
        Array.isArray((body.fragranceNotes as any)?.top) ? (body.fragranceNotes as any).top.join(', ') : null,
        Array.isArray((body.fragranceNotes as any)?.heart) ? (body.fragranceNotes as any).heart.join(', ') : null,
        Array.isArray((body.fragranceNotes as any)?.base) ? (body.fragranceNotes as any).base.join(', ') : null,
        body.isFeatured ? 1 : 0,
        body.isNewArrival ? 1 : 0,
        body.isBestSeller ? 1 : 0,
        body.isActive === false ? 'inactive' : 'active',
        productId,
      ]
    );
    await saveProductCollections(connection, productId, normalizeProductCollections(body.collections));
    await connection.execute('DELETE FROM product_images WHERE product_id=?', [productId]);
    for (let index = 0; index < validation.cleanImages.length; index++) {
      await connection.execute(
        `INSERT INTO product_images
         (product_id, image, alt_text, is_primary, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [productId, validation.cleanImages[index], String(body.name).trim(), index === 0 ? 1 : 0, index]
      );
    }
    await connection.execute(
      "UPDATE product_variants SET status='inactive' WHERE product_id=?",
      [productId]
    );
    for (const size of validation.sizes) {
      const [existingSizes] = await connection.execute<RowDataPacket[]>(
        'SELECT id, stock_quantity, sku FROM product_variants WHERE product_id=? AND size_ml=? LIMIT 1',
        [productId, size.size_ml]
      );
      if (existingSizes.length) {
        const current = existingSizes[0];
        await connection.execute(
          `UPDATE product_variants
           SET price=?, sale_price=?, stock_quantity=?, status='active'
           WHERE id=?`,
          [size.price, size.sale_price, size.stock_quantity, current.id]
        );
        if (Number(current.stock_quantity) !== size.stock_quantity) {
          await connection.execute(
            `INSERT INTO inventory_logs
             (product_id, variant_id, sku, change_qty, previous_qty, new_qty, reason, admin_id, note)
             VALUES (?, ?, ?, ?, ?, ?, 'admin_adjustment', ?, 'Updated via product editor')`,
            [
              productId,
              current.id,
              current.sku,
              size.stock_quantity - Number(current.stock_quantity),
              Number(current.stock_quantity),
              size.stock_quantity,
              req.auth!.sub,
            ]
          );
        }
      } else {
        const sku = `${String(body.sku ?? '').trim() || `NOV-${productId}`}-${size.size_ml}ML`;
        const [insertResult] = await connection.execute<ResultSetHeader>(
          `INSERT INTO product_variants
           (product_id, size_ml, sku, price, sale_price, stock_quantity, status)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`,
          [productId, size.size_ml, sku, size.price, size.sale_price, size.stock_quantity]
        );
        await connection.execute(
          `INSERT INTO inventory_logs
           (product_id, variant_id, sku, change_qty, previous_qty, new_qty, reason, admin_id, note)
           VALUES (?, ?, ?, ?, 0, ?, 'admin_adjustment', ?, 'Added variant via product editor')`,
          [productId, insertResult.insertId, sku, size.stock_quantity, size.stock_quantity, req.auth!.sub]
        );
      }
    }
    await connection.commit();
    res.json({ updated: true });
  } catch (error) {
    await connection.rollback();
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to update product.' });
  } finally {
    connection.release();
  }
});
// Archive product
adminRouter.post(
  '/products/:id/archive',
  requireAdminRole(['super_admin', 'manager']),
  async (req, res) => {
    const productId = Number(req.params.id);

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE products
       SET status='inactive', updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [productId]
    );

    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    res.json({ archived: true, message: 'Product archived successfully.' });
  }
);

// Restore product
adminRouter.post(
  '/products/:id/restore',
  requireAdminRole(['super_admin', 'manager']),
  async (req, res) => {
    const productId = Number(req.params.id);

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE products
       SET status='active', updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [productId]
    );

    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    res.json({ restored: true, message: 'Product restored successfully.' });
  }
);

adminRouter.delete('/products/:id', requireAdminRole(['super_admin', 'manager']), async (req, res) => {
  await ensureProductCollectionsTable();

  const productId = Number(req.params.id);

  const [productRows] = await pool.execute<RowDataPacket[]>(
    'SELECT id, name, status FROM products WHERE id=? LIMIT 1',
    [productId]
  );

  if (!productRows.length) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const [orderRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count
     FROM order_items
     WHERE variant_id IN (
       SELECT id FROM product_variants WHERE product_id=?
     )`,
    [productId]
  );

  const isActive =
    String(productRows[0].status).toLowerCase() === 'active';

  const hasOrders = Number(orderRows[0].count) > 0;

  // Archive active products when they have historical orders.
  if (
    isActive &&
    (hasOrders || req.query.archive === 'true')
  ) {
    await pool.execute(
      `UPDATE products
       SET status='inactive', updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [productId]
    );

    res.json({
      deleted: false,
      archived: true,
      message: `${productRows[0].name} was archived safely.`,
    });
    return;
  }

  // Permanently delete archived products or products without orders.
  await pool.execute(
    'DELETE FROM product_collections WHERE product_id=?',
    [productId]
  );

  await pool.execute(
    'DELETE FROM products WHERE id=?',
    [productId]
  );

  res.json({
    deleted: true,
    archived: false,
    message: `${productRows[0].name} was permanently deleted.`,
  });
});


adminRouter.get('/categories', async (_req, res) => {
  const [categories] = await pool.execute<RowDataPacket[]>(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) AS product_count
     FROM categories c ORDER BY c.id ASC`
  );
  res.json({ categories });
});

adminRouter.post('/categories', async (req, res) => {
  const { name, description, imageUrl, isActive } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = sanitizeSlug(name);
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO categories (name, slug, description, image, status)
       VALUES (?, ?, ?, ?, ?)`,
      [name.trim(), slug, typeof description === 'string' ? description.trim() : '', imageUrl || null, isActive === false ? 0 : 1]
    );
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(409).json({ error: `Category '${name.trim()}' already exists.` });
  }
});

adminRouter.put('/categories/:id', async (req, res) => {
  const { name, description, imageUrl, isActive } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  await pool.execute(
    `UPDATE categories
     SET name=?, slug=?, description=?, image=?, status=?
     WHERE id=?`,
    [name.trim(), sanitizeSlug(name), typeof description === 'string' ? description.trim() : '', imageUrl || null, isActive === false ? 0 : 1, Number(req.params.id)]
  );
  res.json({ updated: true });
});

adminRouter.delete('/categories/:id', requireAdminRole(['super_admin', 'manager']), async (req, res) => {
  const categoryId = Number(req.params.id);
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT COUNT(*) AS count FROM products WHERE category_id=?',
    [categoryId]
  );
  if (Number(rows[0].count) > 0) {
    res.status(409).json({ error: `Cannot delete category with linked products.` });
    return;
  }
  await pool.execute('DELETE FROM categories WHERE id=?', [categoryId]);
  res.json({ deleted: true });
});

adminRouter.get('/orders', async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const paymentStatus = typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : '';
  const paymentMethod = typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const offset = (page - 1) * limit;
  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];
  if (status) {
    const statusMap: Record<string, string> = {
      Pending: 'pending', Confirmed: 'confirmed', Processing: 'processing',
      Shipped: 'shipped', 'Out for Delivery': 'out_for_delivery',
      Delivered: 'delivered', Cancelled: 'cancelled', Returned: 'returned',
    };
    if (statusMap[status]) { conditions.push('order_status=?'); params.push(statusMap[status]); }
  }
  if (paymentStatus) {
    const dbPaymentStatus = paymentStatus === 'unpaid' ? 'pending' : paymentStatus;
    conditions.push('payment_status=?');
    params.push(dbPaymentStatus);
  }
  if (paymentMethod) {
    conditions.push('payment_method=?');
    params.push(paymentMethod === 'cod' ? 'cash_on_delivery' : 'online');
  }
  if (search) {
    conditions.push('(order_number LIKE ? OR customer_email LIKE ? OR customer_phone LIKE ?)');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }
  const where = conditions.join(' AND ');
  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM orders WHERE ${where}`,
    params
  );
  const [orders] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM orders WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  for (const order of orders) {
    const [items] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM order_items WHERE order_id=?',
      [order.id]
    );
    const statusNames: Record<string, string> = {
      pending: 'Pending', confirmed: 'Confirmed', processing: 'Processing',
      shipped: 'Shipped', out_for_delivery: 'Out for Delivery',
      delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned',
    };
    order.status = statusNames[order.order_status] ?? order.order_status;
    order.payment_status = order.payment_method === 'cash_on_delivery' && order.payment_status === 'pending'
      ? 'unpaid'
      : order.payment_status;
    order.shipping_fee = order.shipping_cost;
    order.items = items;
  }
  res.json({
    orders,
    total: Number(countRows[0].count),
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(Number(countRows[0].count) / limit)),
  });
});

adminRouter.get('/orders/:id', async (req, res) => {
  const [orderRows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE id=? LIMIT 1',
    [Number(req.params.id)]
  );
  if (!orderRows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const [items] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM order_items WHERE order_id=?',
    [orderRows[0].id]
  );
  const [audits] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM order_audit_logs WHERE order_id=? ORDER BY id DESC',
    [orderRows[0].id]
  );
  const [transactions] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM payment_transactions WHERE order_id=? ORDER BY id DESC',
    [orderRows[0].id]
  );
  const [notifications] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM order_notifications WHERE order_id=? ORDER BY id DESC',
    [orderRows[0].id]
  );
  const statusNames: Record<string, string> = {
    pending: 'Pending', confirmed: 'Confirmed', processing: 'Processing',
    shipped: 'Shipped', out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned',
  };
  const order = {
    ...orderRows[0],
    status: statusNames[orderRows[0].order_status] ?? orderRows[0].order_status,
    payment_status: orderRows[0].payment_method === 'cash_on_delivery' && orderRows[0].payment_status === 'pending'
      ? 'unpaid'
      : orderRows[0].payment_status,
    shipping_fee: orderRows[0].shipping_cost,
  };
  res.json({ order: { ...order, items }, auditLogs: audits, transactions, notifications });
});

adminRouter.patch('/orders/:id/status', async (req: AuthenticatedRequest, res) => {
  const status = req.body?.status;
  const allowed: Record<string, string> = {
    Pending: 'pending',
    Confirmed: 'confirmed',
    Processing: 'processing',
    Shipped: 'shipped',
    'Out for Delivery': 'out_for_delivery',
    Delivered: 'delivered',
    Cancelled: 'cancelled',
    Returned: 'returned',
  };
  const dbStatus = allowed[status];
  if (!dbStatus) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }
  const [orderRows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE id=? LIMIT 1',
    [Number(req.params.id)]
  );
  if (!orderRows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const order = orderRows[0];
  const stateMap: Record<string, string[]> = {
    pending: ['confirmed', 'processing', 'cancelled'],
    confirmed: ['processing', 'shipped', 'cancelled'],
    processing: ['shipped', 'out_for_delivery', 'cancelled'],
    shipped: ['out_for_delivery', 'delivered', 'returned'],
    out_for_delivery: ['delivered', 'returned', 'cancelled'],
    delivered: ['returned'],
    cancelled: [],
    returned: [],
  };
  if (order.order_status !== dbStatus && !(stateMap[order.order_status] ?? []).includes(dbStatus)) {
    res.status(400).json({
      error: `Cannot change order status from ${order.order_status} to ${dbStatus}.`,
    });
    return;
  }
  let stockRestoredNow = false;

  if ((dbStatus === 'cancelled' || dbStatus === 'returned') && !order.stock_restored) {
    const [items] = await pool.execute<RowDataPacket[]>(
      'SELECT variant_id, quantity FROM order_items WHERE order_id=?',
      [order.id]
    );
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      for (const item of items) {
        if (!item.variant_id) continue;
        await connection.execute(
          'UPDATE product_variants SET stock_quantity=stock_quantity+? WHERE id=?',
          [item.quantity, item.variant_id]
        );
      }
      await connection.execute(
        'UPDATE orders SET stock_restored=1, order_status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
        [dbStatus, order.id]
      );
      await connection.commit();
      stockRestoredNow = true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } else {
    await pool.execute(
      'UPDATE orders SET order_status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
      [dbStatus, order.id]
    );
  }
  await pool.execute(
    `INSERT INTO order_audit_logs
     (order_id, actor_type, actor_id, action, old_status, new_status, note)
     VALUES (?, 'admin', ?, 'status_changed', ?, ?, ?)`,
    [order.id, req.auth!.sub, order.order_status, dbStatus, typeof req.body?.note === 'string' ? req.body.note : 'Status updated']
  );
  await pool.execute(
    `INSERT INTO order_notifications
     (order_id, channel, recipient, status_trigger, template_name, message_body, provider, delivery_status)
     VALUES (?, 'email', ?, ?, '', 'Status notification', 'unconfigured', 'skipped_unconfigured')`,
    [order.id, order.customer_email || '', status]
  );
  res.json({ status, changed: true, stockRestored: stockRestoredNow });
});

adminRouter.get('/customers', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const offset = (page - 1) * limit;
  const conditions: string[] = ['u.role=\'customer\''];
  const params: unknown[] = [];
  if (status === 'active') conditions.push('u.status=\'active\'');
  if (status === 'inactive') conditions.push('u.status=\'blocked\'');
  if (search) {
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }
  const where = conditions.join(' AND ');
  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM users u WHERE ${where}`,
    params
  );
  const [customers] = await pool.query<RowDataPacket[]>(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status,
            u.whatsapp_opt_in, u.sms_opt_in, u.email_opt_in, u.created_at,
            COUNT(o.id) AS order_count,
            COALESCE(SUM(CASE WHEN o.order_status NOT IN ('cancelled','returned') THEN o.total_amount ELSE 0 END),0) AS total_spent
     FROM users u LEFT JOIN orders o ON o.user_id=u.id
     WHERE ${where}
     GROUP BY u.id
     ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json({
    customers: customers.map((customer) => ({ ...customer, is_active: customer.status === 'active' ? 1 : 0 })),
    total: Number(countRows[0].count),
    page,
    totalPages: Math.max(1, Math.ceil(Number(countRows[0].count) / limit)),
  });
});

adminRouter.put('/customers/:id', async (req, res) => {
  const { fullName, phone, isActive } = req.body ?? {};
  await pool.execute(
    `UPDATE users
     SET full_name=?, phone=?, status=?, updated_at=CURRENT_TIMESTAMP
     WHERE id=?`,
    [
      typeof fullName === 'string' ? fullName.trim() : '',
      typeof phone === 'string' ? phone.trim() : '',
      isActive ? 'active' : 'blocked',
      Number(req.params.id),
    ]
  );
  res.json({ updated: true });
});

adminRouter.get('/inventory', async (_req, res) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
`SELECT pv.id AS size_id, pv.product_id, pv.size_ml, pv.price, pv.sale_price,
        pv.stock_quantity, pv.sku, pv.status AS variant_status,
        p.name AS product_name, p.gender, p.season, p.status AS is_active
 FROM product_variants pv
 JOIN products p ON p.id = pv.product_id
 ORDER BY pv.stock_quantity ASC, p.name ASC`
  );
  res.json({ inventory: rows.map((row) => ({ ...row, is_active: row.is_active === 'active' ? 1 : 0 })) });
});

adminRouter.patch('/inventory/:sizeId', async (req: AuthenticatedRequest, res) => {
  const stockQuantity = Number(req.body?.stockQuantity);
  if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
    res.status(400).json({ error: 'Valid non-negative integer stock quantity is required.' });
    return;
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT id, product_id, stock_quantity, sku FROM product_variants WHERE id=? LIMIT 1',
    [Number(req.params.sizeId)]
  );
  if (!rows.length) {
    res.status(404).json({ error: 'Inventory SKU not found.' });
    return;
  }
  const current = rows[0];
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('UPDATE product_variants SET stock_quantity=? WHERE id=?', [stockQuantity, current.id]);
    await connection.execute(
      `INSERT INTO inventory_logs
       (product_id, variant_id, sku, change_qty, previous_qty, new_qty, reason, admin_id, note)
       VALUES (?, ?, ?, ?, ?, ?, 'admin_adjustment', ?, ?)`,
      [
        current.product_id,
        current.id,
        current.sku,
        stockQuantity - Number(current.stock_quantity),
        Number(current.stock_quantity),
        stockQuantity,
        req.auth!.sub,
        typeof req.body?.note === 'string' ? req.body.note : 'Manual inventory adjustment',
      ]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ updated: true });
});

adminRouter.post('/orders/:id/collect-cod', async (req: AuthenticatedRequest, res) => {
  const orderId = Number(req.params.id);
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT id, payment_status, payment_method FROM orders WHERE id=? LIMIT 1',
    [orderId]
  );
  if (!rows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (rows[0].payment_method !== 'cash_on_delivery') {
    res.status(400).json({ error: 'Only COD orders can be collected.' });
    return;
  }
  await pool.execute(
    `UPDATE orders
     SET payment_status='paid', cod_collected_by=?, cod_collected_at=CURRENT_TIMESTAMP,
         updated_at=CURRENT_TIMESTAMP
     WHERE id=?`,
    [req.auth!.sub, orderId]
  );
  await pool.execute(
    `UPDATE payment_transactions SET status='paid', updated_at=CURRENT_TIMESTAMP
     WHERE order_id=? AND provider='cod'`,
    [orderId]
  );
  res.json({ collected: true });
});

adminRouter.post('/payments/:orderId/refund', async (req: AuthenticatedRequest, res) => {
  const orderId = Number(req.params.orderId);
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT id, payment_status FROM orders WHERE id=? LIMIT 1',
    [orderId]
  );
  if (!rows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  await pool.execute(
    `UPDATE orders SET payment_status='refunded', updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [orderId]
  );
  await pool.execute(
    `UPDATE payment_transactions SET status='refunded', updated_at=CURRENT_TIMESTAMP
     WHERE order_id=?`,
    [orderId]
  );
  res.json({ refunded: true });
});

adminRouter.get('/reports/financial', async (req, res) => {
  const [orders] = await pool.execute<RowDataPacket[]>(
    `SELECT payment_method, payment_status, order_status, total_amount, card_brand
     FROM orders`
  );
  let collectedRevenue = 0;
  let pendingCodAmount = 0;
  let codCollectedAmount = 0;
  let onlinePaidAmount = 0;
  let visaRevenue = 0;
  let refundedAmount = 0;
  for (const order of orders) {
    const amount = Number(order.total_amount);
    if (order.payment_status === 'refunded') {
      refundedAmount += amount;
    } else if (order.payment_method === 'cash_on_delivery') {
      if (order.payment_status === 'paid') {
        codCollectedAmount += amount;
        collectedRevenue += amount;
      } else if (order.order_status !== 'cancelled' && order.order_status !== 'returned') {
        pendingCodAmount += amount;
      }
    } else if (order.payment_method === 'online' && order.payment_status === 'paid') {
      onlinePaidAmount += amount;
      collectedRevenue += amount;
      if (order.card_brand === 'visa') visaRevenue += amount;
    }
  }
  res.json({
    report: {
      collectedRevenue: Number(collectedRevenue.toFixed(2)),
      pendingCodAmount: Number(pendingCodAmount.toFixed(2)),
      codCollectedAmount: Number(codCollectedAmount.toFixed(2)),
      onlinePaidAmount: Number(onlinePaidAmount.toFixed(2)),
      visaRevenue: Number(visaRevenue.toFixed(2)),
      refundedAmount: Number(refundedAmount.toFixed(2)),
    },
  });
});

adminRouter.post('/notifications/preview', async (req, res) => {
  const { orderId, status } = req.body ?? {};
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT order_number FROM orders WHERE id=? LIMIT 1',
    [Number(orderId)]
  );
  if (!rows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  res.json({
    messageBody: `NOVELLA order ${rows[0].order_number} is now ${status || 'updated'}.`,
  });
});

adminRouter.get('/coupons', async (_req, res) => {
  const [coupons] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM coupons ORDER BY id DESC'
  );
  res.json({ coupons });
});

adminRouter.post('/coupons', async (req, res) => {
  const { code, discountPercent, minOrderAmount, expiresAt, isActive } = req.body ?? {};
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const pct = Number(discountPercent);
  if (!cleanCode || !Number.isFinite(pct) || pct <= 0 || pct > 90) {
    res.status(400).json({ error: 'Valid coupon code and discount percentage (1-90) are required.' });
    return;
  }
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO coupons
       (code, discount_type, discount_value, min_order_amount, expiry_date, status)
       VALUES (?, 'percentage', ?, ?, ?, ?)`,
      [
        cleanCode,
        pct,
        Math.max(0, Number(minOrderAmount) || 0),
        typeof expiresAt === 'string' && expiresAt.trim() ? expiresAt.trim() : null,
        isActive === false ? 0 : 1,
      ]
    );
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(409).json({ error: 'Coupon code already exists.' });
  }
});

adminRouter.patch('/coupons/:id', async (req, res) => {
  const { isActive, discountPercent, expiresAt } = req.body ?? {};
  await pool.execute(
    `UPDATE coupons SET
     status=COALESCE(?, status),
     discount_value=COALESCE(?, discount_value),
     expiry_date=COALESCE(?, expiry_date)
     WHERE id=?`,
    [
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      discountPercent !== undefined ? Number(discountPercent) : null,
      expiresAt !== undefined ? expiresAt : null,
      Number(req.params.id),
    ]
  );
  res.json({ updated: true });
});

adminRouter.get('/inventory/logs', async (req: AuthenticatedRequest, res) => {
  try {
    const requestedLimit = Number(req.query.limit ?? 60);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 200)
      : 60;

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT
    il.id,
    il.product_id,
    il.variant_id,
    il.sku,
    il.change_qty,
    il.previous_qty,
    il.new_qty,
    il.reason,
    il.admin_id,
    il.note,
    il.created_at,
    p.name AS product_name
  FROM inventory_logs il
  LEFT JOIN products p ON p.id = il.product_id
  ORDER BY il.id DESC
  LIMIT ?`,
      [limit]
    );

    res.json({
      logs: rows.map((row) => ({
        ...row,
        change_qty: Number(row.change_qty ?? 0),
        previous_qty: Number(row.previous_qty ?? 0),
        new_qty: Number(row.new_qty ?? 0),
        admin_id: row.admin_id == null ? null : Number(row.admin_id),
      })),
    });
  } catch (error) {
    console.error('Admin inventory logs error:', error);

    res.status(500).json({
      error: 'Unable to load inventory logs.',
    });
  }
});


adminRouter.delete('/coupons/:id', requireAdminRole(['super_admin', 'manager']), async (req, res) => {
  await pool.execute('DELETE FROM coupons WHERE id=?', [Number(req.params.id)]);
  res.json({ deleted: true });
});

adminRouter.get('/settings', async (_req, res) => {
  res.json({ settings: await getSettingsMap() });
});

adminRouter.put('/settings', requireAdminRole(['super_admin', 'manager']), async (req, res) => {
  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Settings payload is required.' });
    return;
  }
  const blocked = ['PAYMOB_SECRET', 'PAYMOB_API_KEY', 'PAYMOB_HMAC', 'WHATSAPP_ACCESS_TOKEN', 'SMTP_PASS'];
  for (const [key, value] of Object.entries(updates)) {
    if (typeof key !== 'string' || typeof value !== 'string') continue;
    if (blocked.some((prefix) => key.toUpperCase().startsWith(prefix))) continue;
    await pool.execute(
      `INSERT INTO settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value), updated_at=CURRENT_TIMESTAMP`,
      [key, value]
    );
  }
  res.json({ updated: true });
});

adminRouter.get('/subscribers', async (_req, res) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM newsletter_subscribers ORDER BY id DESC'
  );
  res.json({ subscribers: rows });
});

adminRouter.get('/messages', async (_req, res) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM contact_messages ORDER BY id DESC'
  );
  res.json({ messages: rows });
});

adminRouter.patch('/messages/:id', async (req, res) => {
  const status = req.body?.status;
  if (!['new', 'read', 'replied'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  await pool.execute('UPDATE contact_messages SET status=? WHERE id=?', [status, Number(req.params.id)]);
  res.json({ updated: true });
});


adminRouter.get('/stats', async (_req, res) => {
  try {
    const [productCount] = await pool.execute<RowDataPacket[]>(
      'SELECT COUNT(*) AS count FROM products'
    );

    const [customerCount] = await pool.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS count FROM users WHERE role = 'customer'`
    );

    const [orderStats] = await pool.execute<RowDataPacket[]>(
      `SELECT
        COUNT(*) AS total_orders,
        COALESCE(
          SUM(CASE
            WHEN order_status = 'pending' THEN 1
            ELSE 0
          END), 0
        ) AS pending_orders,
        COALESCE(
          SUM(CASE
            WHEN order_status = 'delivered'
            THEN total_amount
            ELSE 0
          END), 0
        ) AS delivered_revenue
      FROM orders`
    );
        const [orderStatusRows] = await pool.execute<RowDataPacket[]>(
      `SELECT
        LOWER(TRIM(order_status)) AS status,
        COUNT(*) AS count
       FROM orders
       GROUP BY LOWER(TRIM(order_status))`
    );

    const [recentOrders] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM orders ORDER BY id DESC LIMIT 6'
    );
    const orderStatusNames: Record<string, string> = {
      pending: 'Pending', confirmed: 'Confirmed', processing: 'Processing',
      shipped: 'Shipped', out_for_delivery: 'Out for Delivery',
      delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned',
    };
    const normalizedRecentOrders = recentOrders.map((order) => ({
      ...order,
      status: orderStatusNames[String(order.order_status ?? '').toLowerCase()] ?? String(order.order_status ?? 'Pending'),
      payment_status: String(order.payment_status ?? 'pending').toLowerCase(),
      payment_method: String(order.payment_method ?? '').toLowerCase(),
      total_amount: Number(order.total_amount ?? 0),
      customer_name: String(order.customer_name ?? '').trim() || 'Guest customer',
    }));

    res.json({
      stats: {
        totalOrders: Number(orderStats[0]?.total_orders ?? 0),
        totalProducts: Number(productCount[0]?.count ?? 0),
        totalCustomers: Number(customerCount[0]?.count ?? 0),
        pendingOrders: Number(orderStats[0]?.pending_orders ?? 0),
        totalRevenue: Number(orderStats[0]?.delivered_revenue ?? 0),
        deliveredRevenue: Number(orderStats[0]?.delivered_revenue ?? 0),
        orderStatusBreakdown: orderStatusRows.map((row) => ({
          status:
            orderStatusNames[String(row.status ?? '').toLowerCase()] ??
            String(row.status ?? 'Pending'),
          count: Number(row.count ?? 0),
        })),
      },
      recentOrders: normalizedRecentOrders,
    });
  } catch (error) {
    console.error('Admin stats error:', error);
    res.status(500).json({
      message: 'Failed to load dashboard statistics',
    });
  }
});


    adminRouter.get('/system/health', async (_req, res) => {
      let dbHealthy = false;
      let migrationsApplied: Array<RowDataPacket> = [];
      try {
        await pool.execute('SELECT 1');
        dbHealthy = true;
        const [rows] = await pool.execute<RowDataPacket[]>(
          'SELECT run_id AS migration_name, started_at AS applied_at FROM migration_runs ORDER BY id ASC'
        );
        migrationsApplied = rows;
      } catch {
        dbHealthy = false;
      }
      res.json({
        dbHealthy,
        migrationsApplied,
        paymob: getPaymobConfigurationStatus(),
        notifications: getNotificationConfigurationStatus(),
        backups: listDatabaseBackups(),
      });
    });

    adminRouter.post('/system/backup', requireAdminRole(['super_admin', 'manager']), async (_req, res) => {
      try {
        const entry = await createDatabaseBackup('manual');
        res.status(201).json({ entry, backups: listDatabaseBackups() });
      } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Backup failed.' });
      }
    });
