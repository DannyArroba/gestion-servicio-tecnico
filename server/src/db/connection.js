// Conexión única a la base de datos SQLite (archivo local, sin servidor externo).
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '../..');

const dbPath = process.env.DB_PATH
  ? path.resolve(SERVER_ROOT, process.env.DB_PATH)
  : path.join(SERVER_ROOT, 'data', 'galaxias.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const DB_PATH = dbPath;

/** Crea las tablas que falten (idempotente). */
export function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(sql);
}

/** Ejecuta fn dentro de una transacción: si algo falla, nada se guarda. */
export function tx(fn) {
  return db.transaction(fn)();
}
