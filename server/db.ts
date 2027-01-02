import 'dotenv/config';
import dotenv from 'dotenv';
import { Pool as PgPool, type PoolClient, type QueryResult } from 'pg';

// Backend env also lives in .env.local (Vite's default env file).
dotenv.config({ path: '.env.local' });

export interface RowDataPacket {
  [column: string]: any;
}

export interface ResultSetHeader {
  insertId: number;
  affectedRows: number;
}

const DATABASE_URL = (process.env.DATABASE_URL ?? '').trim();
const DB_HOST = (process.env.DB_HOST ?? '127.0.0.1').trim();
const DB_PORT = Number(process.env.DB_PORT ?? 5432);
const DB_USER = (process.env.DB_USER ?? 'postgres').trim();
const DB_PASSWORD = process.env.DB_PASSWORD ?? '';
const DB_NAME = (process.env.DB_NAME ?? 'novella_store').trim();

function databaseNameFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.replace(/^\/+/, '')) || null;
  } catch {
    return null;
  }
}

const effectiveDbName = DATABASE_URL ? databaseNameFromUrl(DATABASE_URL) ?? DB_NAME : DB_NAME;

// Safety guard: tests must NEVER connect to the real store database.
if (process.env.NODE_ENV === 'test' && effectiveDbName !== 'novella_test') {
  throw new Error(
    `Database safety check failed. Tests may only use "novella_test", but the target database is "${effectiveDbName}".`
  );
}

const sslEnabled = process.env.DB_SSL === 'true'
  || /(?:^|[?&])sslmode=(?:require|verify-ca|verify-full)\b/i.test(DATABASE_URL);

// pg-connection-string's sslmode overrides config.ssl with certificate verification.
function connectionStringWithoutSslMode(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.delete('sslmode');
  return parsed.toString();
}

const pgPool = new PgPool(
  DATABASE_URL
    ? {
        connectionString: connectionStringWithoutSslMode(DATABASE_URL),
        max: Number(process.env.DB_POOL_MAX ?? 10),
        ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
      }
    : {
        host: DB_HOST,
        port: DB_PORT,
        family: 4,
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
        max: Number(process.env.DB_POOL_MAX ?? 10),
        ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
      }
);

const TABLES_WITHOUT_ID = new Set(['settings', 'product_collections', 'migration_id_map']);

function toPgPlaceholders(sql: string): string {
  let index = 0;
  let inSingleQuote = false;
  let output = '';

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    if (char === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        output += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      output += char;
      continue;
    }
    if (char === '?' && !inSingleQuote) {
      index += 1;
      output += `$${index}`;
      continue;
    }
    output += char;
  }

  return output;
}

interface Queryable {
  query(text: string, values?: unknown[]): Promise<QueryResult>;
}

async function runStatement<T>(
  client: Queryable,
  sql: string,
  params: unknown[] = []
): Promise<[T, undefined]> {
  let text = toPgPlaceholders(sql);
  const isInsert = /^\s*insert\s+into\b/i.test(text);

  if (isInsert && !/\breturning\b/i.test(text)) {
    const tableMatch = text.match(/^\s*insert\s+into\s+(?:"?public"?\.)?"?([a-z_][a-z0-9_]*)"?/i);
    const tableName = tableMatch?.[1]?.toLowerCase() ?? '';
    if (!TABLES_WITHOUT_ID.has(tableName)) {
      text = text.replace(/;\s*$/, '');
      text += ' RETURNING id';
    }
  }

  const result = await client.query(text, params);
  const command = result.command?.toUpperCase();

  if (command === 'SELECT' || command === 'SHOW' || command === 'WITH') {
    return [result.rows as unknown as T, undefined];
  }

  const header: ResultSetHeader = {
    insertId: command === 'INSERT' ? Number(result.rows[0]?.id ?? 0) : 0,
    affectedRows: result.rowCount ?? 0,
  };

  return [header as unknown as T, undefined];
}

export class PgConnection {
  constructor(private readonly client: PoolClient) {}

  async execute<T = any>(sql: string, params: unknown[] = []): Promise<[T, undefined]> {
    return runStatement<T>(this.client, sql, params);
  }

  async query<T = any>(sql: string, params: unknown[] = []): Promise<[T, undefined]> {
    return runStatement<T>(this.client, sql, params);
  }

  async beginTransaction(): Promise<void> {
    await this.client.query('BEGIN');
  }

  async commit(): Promise<void> {
    await this.client.query('COMMIT');
  }

  async rollback(): Promise<void> {
    await this.client.query('ROLLBACK');
  }

  release(): void {
    this.client.release();
  }
}

export type PoolConnection = PgConnection;

export const pool = {
  execute<T = any>(sql: string, params: unknown[] = []): Promise<[T, undefined]> {
    return runStatement<T>(pgPool, sql, params);
  },
  query<T = any>(sql: string, params: unknown[] = []): Promise<[T, undefined]> {
    return runStatement<T>(pgPool, sql, params);
  },
  async getConnection(): Promise<PoolConnection> {
    const client = await pgPool.connect();
    return new PgConnection(client);
  },
  async end(): Promise<void> {
    await pgPool.end();
  },
};

export type Pool = typeof pool;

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
  await pgPool.end();
}

export const db = {
  close: closeDatabase,
};
