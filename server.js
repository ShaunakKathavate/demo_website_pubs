import { randomBytes } from 'node:crypto';
import { createApp } from './src/app.js';

const env = process.env;
const live = env.NODE_ENV === 'production';
let adminPassword = env.ADMIN_PASSWORD;

if (live && (!adminPassword || adminPassword.length < 12)) {
  console.error('Set ADMIN_PASSWORD to 12 characters or more before running in production.');
  process.exit(1);
}
if (live && !env.BASE_URL?.startsWith('https://')) console.warn('Set BASE_URL to the public https:// address so staff sign-in and links are secure.');
if (!adminPassword) {
  adminPassword = randomBytes(9).toString('base64url');
  console.log(`No ADMIN_PASSWORD set. For this run, the staff password is: ${adminPassword}`);
}

const port = Number(env.PORT) || 3000;
const { server } = createApp({
  baseUrl: (env.BASE_URL || `http://localhost:${port}`).replace(/\/+$/, ''),
  dataDir: env.DATA_DIR || './data',
  adminPassword,
  trustProxy: env.TRUST_PROXY === '1',
  webhookUrl: env.NOTIFY_WEBHOOK_URL,
  retentionDays: Number(env.RETENTION_DAYS) || 90,
});
server.listen(port, () => console.log(`Site: http://localhost:${port}\nStaff: http://localhost:${port}/admin`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
}
