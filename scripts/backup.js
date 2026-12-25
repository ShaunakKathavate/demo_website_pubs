// Writes a safe copy of the database, even while the site is running.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.DATA_DIR || './data';
const source = join(dir, 'pub.db');
if (!existsSync(source)) {
  console.error(`No database at ${source}. Start the site once first.`);
  process.exit(1);
}
const folder = join(dir, 'backups');
mkdirSync(folder, { recursive: true });
const target = join(folder, `pub-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
const db = new DatabaseSync(source);
db.prepare('VACUUM INTO ?').run(target);
db.close();
console.log(`Backup saved to ${target}`);
