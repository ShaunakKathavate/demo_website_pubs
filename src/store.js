import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCHEMA, validate } from './schema.js';

export function openStore(dataDir) {
  const memory = dataDir === ':memory:';
  if (!memory) mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(memory ? ':memory:' : join(dataDir, 'pub.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS content (name TEXT PRIMARY KEY, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, ref TEXT NOT NULL,
      date TEXT NOT NULL, start INTEGER NOT NULL, stay INTEGER NOT NULL, party INTEGER NOT NULL,
      name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, notes TEXT NOT NULL,
      marketing INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','arrived','cancelled','no-show')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE INDEX IF NOT EXISTS bookings_date ON bookings (date);
    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
      date TEXT NOT NULL, guests INTEGER, message TEXT NOT NULL, marketing INTEGER NOT NULL DEFAULT 0,
      done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, name TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, name));
  `);

  const cache = new Map();
  const seed = (name) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url), 'utf8'));

  return {
    db,
    /** Saved content, or the starting content in /content if staff have not edited it yet. */
    get(name) {
      if (!cache.has(name)) {
        const row = db.prepare('SELECT json FROM content WHERE name = ?').get(name);
        cache.set(name, row ? JSON.parse(row.json) : validate(name, seed(name)));
      }
      return cache.get(name);
    },
    set(name, data) {
      const clean = validate(name, data);
      db.prepare('INSERT INTO content VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET json = excluded.json').run(name, JSON.stringify(clean));
      cache.set(name, clean);
      return clean;
    },
    all() { return Object.fromEntries(Object.keys(SCHEMA).map((n) => [n, this.get(n)])); },
    count(day, name) {
      db.prepare('INSERT INTO stats VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET count = count + 1').run(day, name);
    },
    /** Deletes guest details once they are no longer needed. */
    purge(beforeDate) {
      db.prepare('DELETE FROM bookings WHERE date < ?').run(beforeDate);
      db.prepare('DELETE FROM enquiries WHERE max(date, substr(created_at, 1, 10)) < ?').run(beforeDate);
      db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    },
  };
}
