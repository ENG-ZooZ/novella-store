
import 'dotenv/config';
import mysql, {
  type Pool,
  type PoolConnection,
} from 'mysql2/promise';

const DB_HOST = (process.env.DB_HOST ?? '127.0.0.1').trim();
const DB_PORT = Number(process.env.DB_PORT ?? 3306);
const DB_USER = (process.env.DB_USER ?? 'root').trim();
const DB_PASSWORD = process.env.DB_PASSWORD ?? '';
const DB_NAME = (process.env.DB_NAME ?? 'novella_store').trim();

// Safety guard: tests must NEVER connect to the real store database.
if (process.env.NODE_ENV === 'test' && DB_NAME !== 'novella_test') {
  throw new Error(
    `Database safety check failed. Tests may only use "novella_test", but DB_NAME is "${DB_NAME}".`
  );
}

export const pool: Pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+00:00',
  ssl: process.env.DB_SSL === 'true'
    ? { minVersion: 'TLSv1.2' }
    : undefined,
});

export async function initializeDatabase(): Promise<void> {
  await pool.query('SELECT 1');
}

export async function getConnection(): Promise<PoolConnection> {
  return pool.getConnection();
}

export async function transaction<T>(
  work: (connection: PoolConnection) => Promise<T>
): Promise<T> {
  const connection = await pool.getConnection();

  await connection.beginTransaction();

  try {
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}

export const db = {
  close: closeDatabase,
};
