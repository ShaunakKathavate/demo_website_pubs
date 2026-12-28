import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { validate } from '../src/schema.js';
import { addDays, pubStatus, sayTime, toInstant } from '../src/time.js';

// Saturday 26 December 2026, 8:10 pm in India
let clock = new Date('2026-12-26T14:40:00Z');
let app;
let base;
const guest = { name: 'Asha <b>Rao</b>', phone: '+91 98765 43210', email: 'asha@example.com', notes: '', date: '2027-01-02', time: '19:00', party: '4' };
const post = (path, data, headers = {}) => fetch(base + path, { method: 'POST', redirect: 'manual', headers, body: new URLSearchParams(data) });
const clear = () => app.store.db.exec('DELETE FROM bookings');
const add = (start, party, date = '2027-01-02') => app.store.db.prepare("INSERT INTO bookings (token, ref, date, start, stay, party, name, phone, email, notes) VALUES (?, 'X', ?, ?, 120, ?, 'n', 'p', 'e', '')").run(String(Math.random()), date, start, party);
const slots = async (party = 2, date = '2027-01-02') => (await fetch(`${base}/api/availability?date=${date}&party=${party}`)).json();
async function signIn() {
  const res = await post('/admin/login', { password: 'test-password-1' });
  return { Cookie: res.headers.get('set-cookie').split(';')[0] };
}

before(async () => {
  app = createApp({ baseUrl: 'http://localhost', dataDir: ':memory:', adminPassword: 'test-password-1', retentionDays: 90, now: () => clock, trustProxy: true });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://localhost:${app.server.address().port}`;
});
after(() => { app.server.closeAllConnections(); app.server.close(); });

test('every public page loads', async () => {
  for (const p of ['/', '/menu', '/events', '/book', '/private-hire', '/about', '/visit', '/privacy', '/terms', '/accessibility', '/robots.txt', '/sitemap.xml', '/site.webmanifest', '/healthz', '/css/site.css', '/js/pitcher3d.js', '/img/table.webp', '/img/bar.webp', '/img/arch.webp', '/img/logo.webp', '/img/icon.png']) {
    const res = await fetch(base + p);
    assert.equal(res.status, 200, p);
  }
  assert.equal((await fetch(`${base}/nope`)).status, 404);
  assert.equal((await fetch(`${base}/..%2fpackage.json`)).status, 404);
});

test('status follows opening hours, including after midnight', () => {
  const at = (iso) => pubStatus(app.store, new Date(iso));
  assert.equal(at('2026-12-26T14:40:00Z').headline, 'Open until 1 am');
  assert.equal(at('2026-12-26T19:10:00Z').detail, 'Last orders have been called'); // 12:40 am Sunday
  assert.equal(at('2026-12-26T19:40:00Z').headline, 'Opens at 12 pm'); // 1:10 am Sunday
  assert.equal(at('2026-12-28T06:00:00Z').headline, 'Opens tomorrow at 4 pm'); // Monday
  assert.equal(sayTime(1440), 'midnight');
});

test('time zones with daylight saving convert correctly', () => {
  assert.equal(toInstant('2026-07-01', 1140, 'Europe/London').toISOString(), '2026-07-01T18:00:00.000Z');
  assert.equal(toInstant('2026-12-01', 1140, 'Europe/London').toISOString(), '2026-12-01T19:00:00.000Z');
});

test('a guest can book, get a calendar file and cancel once', async () => {
  clear();
  const res = await post('/book', guest);
  assert.equal(res.status, 303);
  const link = res.headers.get('location');
  const text = await (await fetch(base + link)).text();
  assert.match(text, /Your table is booked/);
  assert.ok(!text.includes('<b>Rao'), 'guest text is escaped');
  assert.match(await (await fetch(`${base + link}/calendar.ics`)).text(), /DTSTART:20270102T133000Z/);
  await post(`${link}/cancel`, {});
  assert.match(await (await fetch(base + link)).text(), /This booking is cancelled/);
});

test('seats are never oversold', async () => {
  clear();
  add(19 * 60, 38);
  const free = async (time, party) => (await slots(party)).slots.find((s) => s.time === time).free;
  assert.equal(await free('19:00', 2), true);
  assert.equal(await free('19:00', 3), false);
  assert.equal(await free('17:30', 3), false, 'overlaps the start of the big booking');
  assert.equal(await free('17:00', 3), true, 'finishes as it starts');
  assert.equal(await free('21:00', 3), true, 'starts as it finishes');
  clear();
  add(17 * 60, 20); add(19 * 60, 20);
  assert.equal(await free('18:00', 8), true, 'back-to-back bookings are not counted twice');
  clear();
  const tries = await Promise.all(Array.from({ length: 8 }, (_, i) => post('/book', { ...guest, party: '8' }, { 'X-Forwarded-For': `10.0.0.${i}` })));
  assert.equal(tries.filter((r) => r.status === 303).length, 5);
});

test('booking rules are enforced', async () => {
  clear();
  const h = (i) => ({ 'X-Forwarded-For': `10.1.0.${i}` });
  assert.equal((await post('/book', { ...guest, date: '2026-12-25' }, h(1))).status, 422, 'past');
  assert.equal((await post('/book', { ...guest, date: '2026-12-28' }, h(2))).status, 422, 'closed Monday');
  assert.equal((await post('/book', { ...guest, party: '9' }, h(3))).status, 422, 'too many');
  assert.equal((await post('/book', { ...guest, time: '19:07' }, h(4))).status, 422, 'not a start time');
  assert.equal((await post('/book', { ...guest, email: 'nope' }, h(5))).status, 422, 'bad email');
  assert.equal((await slots(2, '2026-12-26')).slots[0].time, '21:30', 'one hour of notice today');
  assert.match((await slots(2, addDays('2026-12-26', 61))).reason, /next 60 days/);
});

test('forms from other sites and floods are refused', async () => {
  assert.equal((await post('/book', guest, { Origin: 'https://evil.example' })).status, 403);
  let last;
  for (let i = 0; i < 11; i++) last = await post('/private-hire', { ...guest, guests: '20', email: '' }, { 'X-Forwarded-For': '10.2.0.1' });
  assert.match(await last.text(), /Too many tries/);
});

test('the staff area needs a password and edits go live', async () => {
  assert.equal((await fetch(`${base}/admin`)).status, 401);
  assert.equal((await fetch(`${base}/admin/api/content`)).status, 401);
  assert.equal((await post('/admin/login', { password: 'wrong' })).status, 401);
  const headers = await signIn();
  const save = (name, data) => fetch(`${base}/admin/api/content/${name}`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const taps = app.store.get('taps');
  assert.equal((await save('taps', [{ ...taps[0], name: 'Fresh Barrel' }])).status, 200);
  assert.match(await (await fetch(base)).text(), /Fresh Barrel/);
  assert.equal((await save('taps', [{ ...taps[0], price: -1 }])).status, 422);
  assert.equal((await save('constructor', {})).status, 422);
  assert.equal((await save('closures', [{ date: '2027-01-02', reason: 'Wedding' }])).status, 200);
  assert.match((await slots()).reason, /closed/);
  await save('closures', []);
  await post('/admin/logout', {}, headers);
  assert.equal((await fetch(`${base}/admin`, { headers })).status, 401);
});

test('staff cannot revive a cancelled booking', async () => {
  clear();
  add(1140, 2);
  const headers = await signIn();
  const { id } = app.store.db.prepare('SELECT id FROM bookings').get();
  await post(`/admin/bookings/${id}`, { status: 'cancelled' }, headers);
  await post(`/admin/bookings/${id}`, { status: 'confirmed' }, headers);
  assert.equal(app.store.db.prepare('SELECT status FROM bookings').get().status, 'cancelled');
});

test('old guest details are deleted', () => {
  clear();
  add(1140, 2, '2026-01-01'); add(1140, 2, '2027-01-02');
  app.store.purge('2026-09-27');
  assert.equal(app.store.db.prepare('SELECT count(*) AS n FROM bookings').get().n, 1);
});

test('content checks catch mistakes', () => {
  assert.throws(() => validate('events', [{ title: 'X', time: '20:00', weekly: 'mon', date: '2027-01-01' }]), /not both/);
  assert.throws(() => validate('photos', [{ file: '../secret.png', alt: 'x' }]), /right format/);
  assert.throws(() => validate('hours', []), /each day/);
});
