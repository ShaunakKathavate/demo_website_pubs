import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.webmanifest': 'application/manifest+json',
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function securityHeaders(res, secure) {
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

export function send(req, res, status, type, body, headers = {}) {
  let data = Buffer.from(body);
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', type);
  if (/text|json|svg|xml/.test(type)) {
    res.setHeader('Vary', 'Accept-Encoding');
    if (data.length > 1000 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      data = gzipSync(data);
      res.setHeader('Content-Encoding', 'gzip');
    }
  }
  res.setHeader('Content-Length', data.length);
  res.writeHead(status);
  res.end(req.method === 'HEAD' ? undefined : data);
}

export const json = (req, res, status, data) => send(req, res, status, 'application/json', JSON.stringify(data));

export function redirect(res, to, headers = {}) {
  res.writeHead(303, { Location: to, 'Cache-Control': 'no-store', ...headers });
  res.end();
}

export async function readBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'That is too much data.');
    chunks.push(c);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if ((req.headers['content-type'] ?? '').startsWith('application/json')) {
    try { return JSON.parse(text); } catch { throw new HttpError(400, 'That request could not be read.'); }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

/** Blocks forms posted from other websites. */
export function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  if (!req.headers.origin) return true;
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

export function rateLimiter(now = Date.now) {
  const hits = new Map();
  return (key, max, windowMs) => {
    const t = now();
    if (hits.size > 10000) for (const [k, v] of hits) if (v.until < t) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.until < t) { hits.set(key, { n: 1, until: t + windowMs }); return true; }
    return ++h.n <= max;
  };
}

export async function serveStatic(req, res, path) {
  let clean;
  try { clean = normalize(decodeURIComponent(path)); } catch { return false; }
  const file = join(PUBLIC, clean);
  const type = TYPES[extname(file)];
  if (!type || clean.includes('\0') || !file.startsWith(PUBLIC + sep)) return false;
  try { if (!(await stat(file)).isFile()) return false; } catch { return false; }
  const data = await readFile(file);
  const etag = `"${createHash('sha1').update(data).digest('base64url')}"`;
  const headers = { ETag: etag, 'Cache-Control': path.startsWith('/fonts/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return true; }
  send(req, res, 200, type, data, headers);
  return true;
}
