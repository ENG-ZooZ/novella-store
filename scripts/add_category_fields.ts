import { pool, closeDatabase } from '../server/db.ts';

async function main(): Promise<void> {
  await pool.execute(
    'ALTER TABLE categories ADD COLUMN IF NOT EXISTS gender VARCHAR(30) DEFAULT NULL'
  );
  await pool.execute(
    'ALTER TABLE categories ADD COLUMN IF NOT EXISTS season VARCHAR(40) DEFAULT NULL'
  );
  await closeDatabase();
  console.log('CATEGORY_COLUMNS_OK');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
