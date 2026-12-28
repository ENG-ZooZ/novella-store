import fs from 'fs';
import path from 'path';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../db.ts';

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export function getBackupsDir(): string {
  const dir = path.resolve(process.cwd(), 'backups');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function quoteSql(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

export async function createDatabaseBackup(reason = 'manual'): Promise<BackupEntry> {
  const backupsDir = getBackupsDir();
  const stamp = new Date().toISOString().replace(/:/g, '-');
  const safeReason = reason.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 24) || 'manual';
  const filename = `novella-mariadb-${safeReason}-${stamp}.sql`;
  const targetPath = path.join(backupsDir, filename);

  const [tableRows] = await pool.execute<RowDataPacket[]>(
    `SELECT TABLE_NAME
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'
     ORDER BY TABLE_NAME`
  );
  let sql = `-- NOVELLA MariaDB logical backup\\nSET FOREIGN_KEY_CHECKS=0;\\n`;
  for (const tableRow of tableRows) {
    const tableName = tableRow.TABLE_NAME as string;
    const [createRows] = await pool.execute<RowDataPacket[]>(`SHOW CREATE TABLE \`${tableName}\``);
    if (createRows[0]?.['Create Table']) {
      sql += `\\n${createRows[0]['Create Table']};\\n`;
    }
    const [rows] = await pool.execute<RowDataPacket[]>(`SELECT * FROM \`${tableName}\``);
    for (const row of rows) {
      const columns = Object.keys(row);
      const values = columns.map((column) => quoteSql(row[column]));
      sql += `INSERT INTO \`${tableName}\` (\`${columns.join('`,`')}\`) VALUES (${values.join(',')});\\n`;
    }
  }
  sql += `SET FOREIGN_KEY_CHECKS=1;\\n`;
  fs.writeFileSync(targetPath, sql, 'utf8');
  const stat = fs.statSync(targetPath);
  return { filename, sizeBytes: stat.size, createdAt: stat.birthtime.toISOString() };
}

export function listDatabaseBackups(): BackupEntry[] {
  const dir = getBackupsDir();
  return fs.readdirSync(dir)
    .filter((filename) => filename.startsWith('novella-mariadb-') && filename.endsWith('.sql'))
    .map((filename) => {
      const fullPath = path.join(dir, filename);
      const stat = fs.statSync(fullPath);
      return { filename, sizeBytes: stat.size, createdAt: stat.birthtime.toISOString() };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
