import { pool, closeDatabase } from '../server/db.ts';

async function main(): Promise<void> {
  const connection = await pool.getConnection();
  try {
    const [genderRows] = await connection.query(
      "SHOW COLUMNS FROM categories LIKE 'gender'"
    );
    if (!Array.isArray(genderRows) || genderRows.length === 0) {
      await connection.query(
        "ALTER TABLE categories ADD COLUMN gender ENUM('men','women','unisex') NOT NULL DEFAULT 'unisex'"
      );
    }
    const [seasonRows] = await connection.query(
      "SHOW COLUMNS FROM categories LIKE 'season'"
    );
    if (!Array.isArray(seasonRows) || seasonRows.length === 0) {
      await connection.query(
        "ALTER TABLE categories ADD COLUMN season VARCHAR(30) NOT NULL DEFAULT 'all_season'"
      );
    }
  } finally {
    connection.release();
  }
  await closeDatabase();
  console.log('CATEGORY_COLUMNS_OK');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
