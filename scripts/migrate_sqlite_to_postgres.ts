import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { pool, closeDatabase, type PoolConnection, type ResultSetHeader } from '../server/db.ts';

const SQLITE_PATH = path.resolve(process.cwd(), 'data', 'novella.db');
const SCHEMA_PATH = path.resolve(process.cwd(), 'db/migrations/001_novella_schema.sql');

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function executeSchemaFile(filePath: string): Promise<void> {
  const sql = fs.readFileSync(filePath, 'utf8');
  const connection = await pool.getConnection();
  try {
    for (const statement of splitSqlStatements(sql)) {
      await connection.query(statement);
    }
  } finally {
    connection.release();
  }
}

async function mapId(
  connection: PoolConnection,
  sourceTable: string,
  sourceId: number,
  targetTable: string,
  targetId: number
): Promise<void> {
  await connection.execute(
    `INSERT INTO migration_id_map
     (source_system, source_table, source_id, target_table, target_id)
     VALUES ('sqlite', ?, ?, ?, ?)
     ON CONFLICT (source_system, source_table, source_id) DO NOTHING`,
    [sourceTable, String(sourceId), targetTable, targetId]
  );
}

async function targetId(
  connection: PoolConnection,
  sourceTable: string,
  sourceId: number,
  targetTable: string
): Promise<number | null> {
  const [rows] = await connection.execute<Array<{ target_id: number }>>(
    `SELECT target_id FROM migration_id_map
     WHERE source_system='sqlite' AND source_table=? AND source_id=? AND target_table=? LIMIT 1`,
    [sourceTable, String(sourceId), targetTable]
  );
  return rows[0]?.target_id ?? null;
}

async function migrateData(): Promise<void> {
  if (!fs.existsSync(SQLITE_PATH)) {
    throw new Error('SQLite source database not found.');
  }
  const sqlite = new Database(SQLITE_PATH, { readonly: true, fileMustExist: true });
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const collectionSeeds = [
      { name: "Men's Summer", slug: 'mens-summer', gender: 'men', season: 'summer', description: 'Crisp Mediterranean bergamot, marine salt, and sunlit neroli compositions.', image_url: '/src/assets/images/collection_mens_summer_1796703599349.jpg', sort_order: 1 },
      { name: "Men's Winter", slug: 'mens-winter', gender: 'men', season: 'winter', description: 'Smoked oud, charred cedarwood, black cardamom, and resinous amber.', image_url: '/src/assets/images/collection_mens_winter_1796703599350.jpg', sort_order: 2 },
      { name: "Men's All Season", slug: 'mens-all-season', gender: 'men', season: 'all_season', description: 'Balanced signature woods and dry spices.', image_url: '/src/assets/images/hero_novella_perfume_1796703599371.jpg', sort_order: 3 },
      { name: "Women's Collection", slug: 'womens-collection', gender: 'women', season: null, description: 'Luminous Damask rose, Florentine iris, and skin-warm white musks.', image_url: '/src/assets/images/collection_womens_1796703599655.jpg', sort_order: 4 },
      { name: "Women's All Season", slug: 'womens-all-season', gender: 'women', season: 'all_season', description: 'Effortless day-to-evening florals.', image_url: '/src/assets/images/collection_all_season_1796703600533.jpg', sort_order: 5 },
      { name: 'All Season Signature', slug: 'all-season', gender: 'unisex', season: 'all_season', description: 'Architectural unisex extraits for every climate.', image_url: '/src/assets/images/collection_all_season_1796703600533.jpg', sort_order: 6 },
    ];

    for (const collection of collectionSeeds) {
      await connection.execute(
        `INSERT INTO storefront_collections
         (name, slug, gender, season, description, image_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT (slug) DO UPDATE SET
           name=EXCLUDED.name,
           gender=EXCLUDED.gender,
           season=EXCLUDED.season,
           description=EXCLUDED.description,
           image_url=EXCLUDED.image_url,
           sort_order=EXCLUDED.sort_order,
           is_active=EXCLUDED.is_active`,
        [collection.name, collection.slug, collection.gender, collection.season, collection.description, collection.image_url, collection.sort_order]
      );
    }

    const [brandRows] = await connection.execute<Array<{ id: number }>>(
      `SELECT id FROM brands WHERE name='NOVELLA' OR slug='novella' ORDER BY id LIMIT 1`
    );
    if (brandRows.length === 0) {
      throw new Error('Existing NOVELLA brand was not found.');
    }
    const brandId = brandRows[0].id;

    const sourceCategories = sqlite.prepare(
      'SELECT id, slug FROM categories ORDER BY id'
    ).all() as Array<{ id: number; slug: string }>;
    for (const sourceCategory of sourceCategories) {
      const [targetRows] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM storefront_collections WHERE slug=? LIMIT 1',
        [sourceCategory.slug]
      );
      if (targetRows[0]) {
        await mapId(connection, 'categories', sourceCategory.id, 'storefront_collections', targetRows[0].id);
      }
    }

    const products = sqlite.prepare(
      'SELECT * FROM products ORDER BY id'
    ).all() as Array<Record<string, any>>;
    for (const product of products) {
      const existingMap = await targetId(connection, 'products', product.id, 'products');
      if (existingMap) {
        const [targetExisting] = await connection.execute<Array<{ id: number }>>(
          'SELECT id FROM products WHERE id=? LIMIT 1',
          [existingMap]
        );
        if (targetExisting.length) continue;
      }

      let parsedNotes: { top?: unknown[]; heart?: unknown[]; base?: unknown[] } = {};
      try {
        parsedNotes = JSON.parse(product.fragrance_notes);
      } catch {
        parsedNotes = {};
      }
      const topNotes = Array.isArray(parsedNotes.top) ? parsedNotes.top.filter((x) => typeof x === 'string').join(', ') : null;
      const heartNotes = Array.isArray(parsedNotes.heart) ? parsedNotes.heart.filter((x) => typeof x === 'string').join(', ') : null;
      const baseNotes = Array.isArray(parsedNotes.base) ? parsedNotes.base.filter((x) => typeof x === 'string').join(', ') : null;
      const season = product.season === 'all_season' ? 'all-season' : product.season;

      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM products WHERE id=? OR slug=? LIMIT 1',
        [product.id, product.slug]
      );
      let targetIdValue: number;
      if (targetExisting.length) {
        targetIdValue = targetExisting[0].id;
      } else {
        const [result] = await connection.execute<ResultSetHeader>(
          `INSERT INTO products
           (id, category_id, brand_id, name, slug, description, gender, season, fragrance_family,
            top_notes, heart_notes, base_notes, is_featured, is_new,
            status, is_best_seller, sales_count, created_at, updated_at)
           VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            product.id,
            brandId,
            product.name,
            product.slug,
            product.description,
            product.gender,
            season,
            product.fragrance_family,
            topNotes,
            heartNotes,
            baseNotes,
            product.is_featured,
            product.is_new_arrival,
            product.is_active ? 'active' : 'inactive',
            product.is_best_seller,
            product.sales_count,
            product.created_at,
            product.updated_at,
          ]
        );
        targetIdValue = result.insertId || product.id;
      }
      await mapId(connection, 'products', product.id, 'products', targetIdValue);
    }

    const variants = sqlite.prepare('SELECT * FROM product_sizes ORDER BY id').all() as Array<Record<string, any>>;
    for (const variant of variants) {
      const existingMap = await targetId(connection, 'product_sizes', variant.id, 'product_variants');
      if (existingMap) {
        const [targetExisting] = await connection.execute<Array<{ id: number }>>(
          'SELECT id FROM product_variants WHERE id=? LIMIT 1',
          [existingMap]
        );
        if (targetExisting.length) continue;
      }
      const targetProductId = await targetId(connection, 'products', variant.product_id, 'products');
      if (!targetProductId) continue;

      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM product_variants WHERE id=? OR sku=? LIMIT 1',
        [variant.id, variant.sku]
      );
      if (targetExisting.length) {
        await mapId(connection, 'product_sizes', variant.id, 'product_variants', targetExisting[0].id);
        continue;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO product_variants
         (id, product_id, size_ml, sku, price, sale_price, stock_quantity, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [variant.id, targetProductId, variant.size_ml, variant.sku, variant.price, variant.sale_price, variant.stock_quantity]
      );
      await mapId(connection, 'product_sizes', variant.id, 'product_variants', result.insertId || variant.id);
    }

    const images = sqlite.prepare('SELECT * FROM product_images ORDER BY id').all() as Array<Record<string, any>>;
    for (const image of images) {
      const existingMap = await targetId(connection, 'product_images', image.id, 'product_images');
      if (existingMap) continue;
      const targetProductId = await targetId(connection, 'products', image.product_id, 'products');
      if (!targetProductId) continue;
      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM product_images WHERE id=? LIMIT 1',
        [image.id]
      );
      if (targetExisting.length) {
        await mapId(connection, 'product_images', image.id, 'product_images', targetExisting[0].id);
        continue;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO product_images
         (id, product_id, image, alt_text, is_primary, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [image.id, targetProductId, image.image_url, image.alt_text, image.is_primary, image.sort_order, image.created_at]
      );
      await mapId(connection, 'product_images', image.id, 'product_images', result.insertId || image.id);
    }

    const coupons = sqlite.prepare('SELECT * FROM coupons ORDER BY id').all() as Array<Record<string, any>>;
    for (const coupon of coupons) {
      const existingMap = await targetId(connection, 'coupons', coupon.id, 'coupons');
      if (existingMap) continue;
      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM coupons WHERE id=? OR code=? LIMIT 1',
        [coupon.id, coupon.code]
      );
      if (targetExisting.length) {
        await mapId(connection, 'coupons', coupon.id, 'coupons', targetExisting[0].id);
        continue;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO coupons
         (id, code, discount_type, discount_value, min_order_amount, used_count, expiry_date, status, created_at)
         VALUES (?, ?, 'percentage', ?, ?, ?, ?, ?, ?)`,
        [coupon.id, coupon.code, coupon.discount_percent, coupon.min_order_amount, coupon.usage_count, coupon.expires_at, coupon.is_active, coupon.created_at]
      );
      await mapId(connection, 'coupons', coupon.id, 'coupons', result.insertId || coupon.id);
    }

    const settings = sqlite.prepare('SELECT * FROM settings ORDER BY setting_key').all() as Array<Record<string, any>>;
    for (const setting of settings) {
      await connection.execute(
        `INSERT INTO settings (setting_key, setting_value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT (setting_key) DO UPDATE SET
           setting_value=EXCLUDED.setting_value,
           updated_at=EXCLUDED.updated_at`,
        [setting.setting_key, setting.setting_value, setting.updated_at]
      );
    }

    const admins = sqlite.prepare('SELECT * FROM admins ORDER BY id').all() as Array<Record<string, any>>;
    for (const admin of admins) {
      const existingMap = await targetId(connection, 'admins', admin.id, 'users');
      if (existingMap) continue;
      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM users WHERE id=? OR email=? LIMIT 1',
        [admin.id, admin.email]
      );
      if (targetExisting.length) {
        await mapId(connection, 'admins', admin.id, 'users', targetExisting[0].id);
        continue;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO users
         (id, full_name, email, password, role, status, created_at, updated_at, admin_role)
         VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?, 'super_admin')`,
        [admin.id, admin.full_name, admin.email.toLowerCase(), admin.password_hash, admin.created_at, admin.updated_at]
      );
      await mapId(connection, 'admins', admin.id, 'users', result.insertId || admin.id);
    }

    const carts = sqlite.prepare('SELECT * FROM cart ORDER BY id').all() as Array<Record<string, any>>;
    for (const cart of carts) {
      if (cart.user_id) continue;
      const existingMap = await targetId(connection, 'cart', cart.id, 'guest_carts');
      if (existingMap) continue;
      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM guest_carts WHERE session_token=? LIMIT 1',
        [cart.session_token]
      );
      if (targetExisting.length) {
        await mapId(connection, 'cart', cart.id, 'guest_carts', targetExisting[0].id);
        continue;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO guest_carts (session_token, coupon_code, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
        [cart.session_token, cart.coupon_code, cart.created_at, cart.updated_at]
      );
      await mapId(connection, 'cart', cart.id, 'guest_carts', result.insertId);
    }

    const wishlists = sqlite.prepare('SELECT * FROM wishlists ORDER BY id').all() as Array<Record<string, any>>;
    for (const wishlist of wishlists) {
      if (wishlist.user_id) continue;
      const existingMap = await targetId(connection, 'wishlists', wishlist.id, 'guest_wishlists');
      if (existingMap) continue;
      const [targetExisting] = await connection.execute<Array<{ id: number }>>(
        'SELECT id FROM guest_wishlists WHERE session_token=? LIMIT 1',
        [wishlist.session_token]
      );
      if (targetExisting.length) {
        await mapId(connection, 'wishlists', wishlist.id, 'guest_wishlists', targetExisting[0].id);
        continue;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO guest_wishlists (session_token, created_at, updated_at)
         VALUES (?, ?, ?)`,
        [wishlist.session_token, wishlist.created_at, wishlist.updated_at]
      );
      await mapId(connection, 'wishlists', wishlist.id, 'guest_wishlists', result.insertId);
    }

    const wishlistItems = sqlite.prepare('SELECT * FROM wishlist_items ORDER BY id').all() as Array<Record<string, any>>;
    for (const item of wishlistItems) {
      const targetWishlistId = await targetId(connection, 'wishlists', item.wishlist_id, 'guest_wishlists');
      const targetProductId = await targetId(connection, 'products', item.product_id, 'products');
      if (!targetWishlistId || !targetProductId) continue;
      await connection.execute(
        `INSERT INTO guest_wishlist_items
         (guest_wishlist_id, product_id, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT (guest_wishlist_id, product_id) DO NOTHING`,
        [targetWishlistId, targetProductId, item.created_at]
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    sqlite.close();
  }
}

async function main(): Promise<void> {
  try {
    await executeSchemaFile(SCHEMA_PATH);

    const runId = crypto.randomUUID();
    await pool.execute(
      `INSERT INTO migration_runs (run_id, source_name, status)
       VALUES (?, 'sqlite-to-postgres', 'running')`,
      [runId]
    );
    try {
      await migrateData();
      await pool.execute(
        `UPDATE migration_runs SET status='completed', completed_at=CURRENT_TIMESTAMP
         WHERE run_id=?`,
        [runId]
      );
    } catch (error) {
      await pool.execute(
        `UPDATE migration_runs SET status='failed', completed_at=CURRENT_TIMESTAMP
         WHERE run_id=?`,
        [runId]
      );
      throw error;
    }

    console.log('POSTGRES_MIGRATION_COMPLETED');
  } finally {
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
