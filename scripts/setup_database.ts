import fs from 'fs';
import path from 'path';
import { pool, closeDatabase, type RowDataPacket } from '../server/db.ts';

const FILES = [
  path.resolve(process.cwd(), 'db/migrations/001_novella_schema.sql'),
  path.resolve(process.cwd(), 'db/seed.sql'),
];

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement && !statement.split('\n').every((line) => line.trim().startsWith('--')));
}

async function main(): Promise<void> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const file of FILES) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const statement of splitSqlStatements(sql)) {
        await connection.query(statement);
      }
    }
    await connection.commit();

    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT (SELECT COUNT(*) FROM settings) AS settings,
              (SELECT COUNT(*) FROM brands) AS brands,
              (SELECT COUNT(*) FROM categories) AS categories,
              (SELECT COUNT(*) FROM storefront_collections) AS collections,
              (SELECT COUNT(*) FROM products) AS products,
              (SELECT COUNT(*) FROM product_variants) AS variants,
              (SELECT COUNT(*) FROM product_images) AS images,
              (SELECT COUNT(*) FROM product_collections) AS product_collections`
    );
    console.log('DATABASE_SETUP_OK', JSON.stringify(rows[0]));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
