import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const sha = (v) => createHash('sha256').update(v).digest();
const LIFETIME = 12 * 60 * 60 * 1000;

export function auth(store, { password, secure }) {
  const hash = (t) => sha(t).toString('hex');
  // __Host- cookies only work over HTTPS, so local development uses a plain name.
  const cookie = secure ? '__Host-staff' : 'staff';
  const read = (req) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
  const write = (value, age) => `${cookie}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  return {
    check: (attempt) => timingSafeEqual(sha(String(attempt ?? '')), sha(password)),
    start() {
      const token = randomBytes(32).toString('base64url');
      store.db.prepare('INSERT INTO sessions VALUES (?, ?)').run(hash(token), Date.now() + LIFETIME);
      return write(token, LIFETIME / 1000);
    },
    signedIn(req) {
      const token = read(req);
      return Boolean(token && store.db.prepare('SELECT 1 FROM sessions WHERE hash = ? AND expires > ?').get(hash(token), Date.now()));
    },
    end(req) {
      const token = read(req);
      if (token) store.db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash(token));
      return write('', 0);
    },
  };
}
