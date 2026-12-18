// SQLite storage (node:sqlite, no dependencies). Holds analytics events, leads,
// licences, payments and contact messages. Never holds GST data or uploaded files.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.env.DATA_DIR || './.data';
mkdirSync(DIR, { recursive: true });
export const db = new DatabaseSync(join(DIR, process.env.DB_FILE || 'app.db'));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, type TEXT NOT NULL, vid TEXT, sid TEXT, path TEXT,
  ref TEXT, utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, meta TEXT);
CREATE INDEX IF NOT EXISTS ev_ts ON events(ts);
CREATE INDEX IF NOT EXISTS ev_type_ts ON events(type, ts);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, email TEXT UNIQUE NOT NULL, source TEXT, consent INTEGER DEFAULT 0, meta TEXT);
CREATE TABLE IF NOT EXISTS licenses (
  key TEXT PRIMARY KEY, ts INTEGER NOT NULL, plan TEXT NOT NULL, email TEXT, expires_at INTEGER, source TEXT NOT NULL,
  note TEXT, revoked INTEGER DEFAULT 0, last_check INTEGER, activations INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, provider TEXT, event TEXT, amount_cents INTEGER, currency TEXT,
  email TEXT, ref TEXT, raw TEXT, UNIQUE(provider, ref, event));
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, email TEXT, name TEXT, company TEXT, message TEXT, handled INTEGER DEFAULT 0);
`);

export const q = (sql) => db.prepare(sql);
export const now = () => Date.now();
