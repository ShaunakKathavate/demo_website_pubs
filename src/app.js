import { createServer } from 'node:http';
import { auth } from './auth.js';
import { UserError, availability, canCancel, cancelBooking, createBooking, findBooking, readContact } from './booking.js';
import { HttpError, json, rateLimiter, readBody, redirect, sameOrigin, securityHeaders, send, serveStatic } from './http.js';
import { SCHEMA } from './schema.js';
import { openStore } from './store.js';
import { addDays, eventsFrom, isDate, nowIn, pubStatus, sayDate, toClock, toInstant } from './time.js';
import * as staff from './views/admin.js';
import { layout } from './views/layout.js';
import * as pages from './views/pages.js';

const PAGES = ['/', '/menu', '/events', '/book', '/private-hire', '/about', '/visit', '/privacy', '/terms', '/accessibility'];
const COUNTED = new Set(['call', 'directions', 'whatsapp']);

export function createApp(config) {
  const store = openStore(config.dataDir);
  const { baseUrl } = config;
  const secure = baseUrl.startsWith('https://');
  const now = config.now ?? (() => new Date());
  const login = auth(store, { password: config.adminPassword, secure });
  const allow = rateLimiter();

  const site = () => store.get('site');
  const today = () => nowIn(site().timezone, now()).date;
  const clientIp = (req) => (config.trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const purge = () => store.purge(addDays(today(), -config.retentionDays));
  purge();
  const timer = setInterval(purge, 12 * 60 * 60 * 1000);
  timer.unref();

  function notify(event, data) {
    if (!config.webhookUrl) return;
    fetch(config.webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, ...data }), signal: AbortSignal.timeout(10000) })
      .then((r) => { if (!r.ok) console.error(`Notification failed with status ${r.status}`); })
      .catch((e) => console.error(`Notification failed: ${e.message}`));
  }
  const bookingInfo = (b) => ({ ref: b.ref, date: b.date, time: toClock(b.start), party: b.party, name: b.name, phone: b.phone, email: b.email, notes: b.notes, marketing: Boolean(b.marketing), link: `${baseUrl}/booking/${b.token}` });

  const page = (req, res, options, status = 200) => send(req, res, status, 'text/html; charset=utf-8', layout({ site: site(), baseUrl, ...options }));

  function pubData() {
    const s = site();
    const days = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
    return {
      '@context': 'https://schema.org', '@type': 'BarOrPub', '@id': `${baseUrl}/#pub`, name: s.name, description: s.description, url: baseUrl, telephone: s.phone, email: s.email,
      address: { '@type': 'PostalAddress', streetAddress: s.address, addressLocality: s.city, postalCode: s.postcode, addressCountry: s.country },
      acceptsReservations: `${baseUrl}/book`, hasMenu: `${baseUrl}/menu`, currenciesAccepted: s.currency,
      openingHoursSpecification: store.get('hours').filter((h) => !h.closed).map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: days[h.day], opens: h.open, closes: h.close })),
    };
  }
  function menuData() {
    const s = site();
    const menu = store.get('menu');
    return { '@context': 'https://schema.org', '@type': 'Menu', name: `${s.name} menu`, hasMenuSection: [...new Set(menu.map((d) => d.section))].map((name) => ({
      '@type': 'MenuSection', name, hasMenuItem: menu.filter((d) => d.section === name).map((d) => ({
        '@type': 'MenuItem', name: d.name, description: d.description, offers: { '@type': 'Offer', price: d.price, priceCurrency: s.currency },
        ...(['vegetarian', 'vegan'].includes(d.diet) && { suitableForDiet: `https://schema.org/${d.diet === 'vegan' ? 'VeganDiet' : 'VegetarianDiet'}` }),
      })),
    })) };
  }
  const eventData = (events) => events.map((e) => ({ '@context': 'https://schema.org', '@type': 'Event', name: e.title, description: e.description, startDate: toInstant(e.date, e.start, site().timezone).toISOString(), eventStatus: 'https://schema.org/EventScheduled', location: { '@type': 'BarOrPub', name: site().name, address: pubData().address } }));

  function showBook(req, res, input, message, status = 200) {
    const rules = store.get('booking');
    const day = today();
    const date = isDate(input.date) ? input.date : day;
    const asked = Number(input.party);
    const party = Number.isInteger(asked) && asked >= 1 && asked <= rules.maxParty ? asked : Math.min(2, rules.maxParty);
    page(req, res, { path: '/book', title: 'Book a table', description: `Book a table at ${site().name}. See live times and get an instant confirmation.`, body: pages.bookPage({ site: site(), rules, today: day, date, party, result: availability(store, date, party, now()), values: input, message }) }, status);
  }
  const showHire = (req, res, options, status = 200) => page(req, res, { path: '/private-hire', title: 'Private hire', description: `Hire a table, the yard or the whole pub at ${site().name}.`, body: pages.hirePage({ today: today(), values: {}, ...options }) }, status);

  const get = {
    '/': (req, res) => page(req, res, { path: '/', ld: pubData(), body: pages.home({ site: site(), status: pubStatus(store, now()), taps: store.get('taps'), menu: store.get('menu'), hours: store.get('hours'), closures: store.get('closures'), events: eventsFrom(store, today(), 7), today: today() }) }),
    '/menu': (req, res) => page(req, res, { path: '/menu', title: 'Menu', description: `Beers on tap, food and drinks at ${site().name}, with prices and allergens.`, ld: menuData(), body: pages.menuPage({ site: site(), menu: store.get('menu'), taps: store.get('taps') }) }),
    '/events': (req, res) => { const events = eventsFrom(store, today(), 28); page(req, res, { path: '/events', title: 'Events', description: `Quiz nights, live music and more at ${site().name}.`, ld: eventData(events), body: pages.eventsPage({ events }) }); },
    '/book': (req, res, url) => showBook(req, res, { date: url.searchParams.get('date'), party: url.searchParams.get('party') }),
    '/private-hire': (req, res, url) => showHire(req, res, { sent: url.searchParams.has('sent') }),
    '/about': (req, res) => page(req, res, { path: '/about', title: 'About', body: pages.aboutPage({ site: site(), faqs: store.get('faqs'), photos: store.get('photos') }) }),
    '/visit': (req, res) => page(req, res, { path: '/visit', title: 'Visit', description: `Opening hours, address and directions for ${site().name}.`, body: pages.visitPage({ site: site(), hours: store.get('hours'), closures: store.get('closures'), today: today() }) }),
    '/privacy': (req, res) => page(req, res, { path: '/privacy', title: 'Privacy notice', gate: false, body: pages.privacyPage({ site: site(), retention: config.retentionDays }) }),
    '/terms': (req, res) => page(req, res, { path: '/terms', title: 'Booking terms', gate: false, body: pages.termsPage({ site: site(), rules: store.get('booking') }) }),
    '/accessibility': (req, res) => page(req, res, { path: '/accessibility', title: 'Accessibility', gate: false, body: pages.accessPage({ site: site() }) }),
    '/api/status': (req, res) => json(req, res, 200, pubStatus(store, now())),
    '/api/availability': (req, res, url) => json(req, res, 200, { ...availability(store, url.searchParams.get('date'), Number(url.searchParams.get('party')), now()), title: isDate(url.searchParams.get('date')) ? sayDate(url.searchParams.get('date')) : '' }),
    '/healthz': (req, res) => { store.db.prepare('SELECT 1').get(); send(req, res, 200, 'text/plain', 'ok'); },
    '/robots.txt': (req, res) => send(req, res, 200, 'text/plain', `User-agent: *\nDisallow: /admin\nDisallow: /booking/\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`),
    '/sitemap.xml': (req, res) => send(req, res, 200, 'application/xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${PAGES.map((p) => `<url><loc>${baseUrl}${p}</loc></url>`).join('')}</urlset>`),
    '/site.webmanifest': (req, res) => send(req, res, 200, 'application/manifest+json', JSON.stringify({ name: site().name, short_name: site().name, start_url: '/', display: 'standalone', background_color: '#1a1712', theme_color: '#1a1712', icons: [{ src: '/img/icon.png', sizes: '512x512', type: 'image/png' }] })),
  };

  function calendar(req, res, b) {
    const s = site();
    const stamp = (d) => d.toISOString().replace(/[-:]|\.\d+/g, '');
    const esc = (v) => String(v).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pub website//Booking//EN', 'BEGIN:VEVENT', `UID:${b.ref}-${b.id}@${new URL(baseUrl).hostname}`, `DTSTAMP:${stamp(now())}`,
      `DTSTART:${stamp(toInstant(b.date, b.start, s.timezone))}`, `DTEND:${stamp(toInstant(b.date, b.start + b.stay, s.timezone))}`, `SUMMARY:${esc(`Table for ${b.party} at ${s.name}`)}`, `LOCATION:${esc(`${s.address}, ${s.city}`)}`, `DESCRIPTION:${esc(`Reference ${b.ref}. ${s.phone}`)}`, 'END:VEVENT', 'END:VCALENDAR'];
    send(req, res, 200, 'text/calendar; charset=utf-8', `${lines.join('\r\n')}\r\n`, { 'Content-Disposition': 'attachment; filename="booking.ics"' });
  }

  async function handlePost(req, res, path) {
    const ip = clientIp(req);
    if (path === '/api/count') {
      const { name } = await readBody(req, 1024) ?? {};
      if (COUNTED.has(name) && allow(`count:${ip}`, 60, 60000)) store.count(today(), `Tapped ${name}`);
      return json(req, res, 200, {});
    }
    if (path === '/book' || path === '/private-hire') {
      const input = await readBody(req);
      if (input.website) return redirect(res, '/'); // Only bots fill in the hidden field.
      const isBook = path === '/book';
      try {
        if (!allow(`form:${ip}`, 10, 10 * 60000) && !login.signedIn(req)) throw new UserError('Too many tries. Wait ten minutes, or call us.');
        if (isBook) {
          const b = createBooking(store, input, now());
          store.count(today(), 'Bookings made');
          notify('booking.created', bookingInfo(b));
          return redirect(res, `/booking/${b.token}`);
        }
        const c = readContact(input);
        const guests = Number(input.guests);
        if (!isDate(input.date) || input.date < today()) throw new UserError('Choose a date from today onwards.');
        if (!Number.isInteger(guests) || guests < 1 || guests > 500) throw new UserError('Enter how many people are coming.');
        store.db.prepare('INSERT INTO enquiries (name, phone, email, date, guests, message, marketing) VALUES (?, ?, ?, ?, ?, ?, ?)').run(c.name, c.phone, c.email, input.date, guests, c.notes, c.marketing);
        store.count(today(), 'Enquiries sent');
        notify('enquiry.created', { ...c, marketing: Boolean(c.marketing), date: input.date, guests });
        return redirect(res, '/private-hire?sent=1');
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return isBook ? showBook(req, res, input, e.message, 422) : showHire(req, res, { values: input, message: e.message }, 422);
      }
    }
    const cancel = path.match(/^\/booking\/([\w-]{24})\/cancel$/);
    if (cancel) {
      if (!findBooking(store, cancel[1])) throw new HttpError(404, 'We could not find that booking.');
      const b = cancelBooking(store, cancel[1], now());
      if (b) notify('booking.cancelled', bookingInfo(b));
      return redirect(res, `/booking/${cancel[1]}`);
    }
    throw new HttpError(404, 'We could not find that page.');
  }

  async function handleAdmin(req, res, url) {
    const path = url.pathname;
    const show = (body, title = 'Staff', status = 200) => page(req, res, { path, title, body, private: true, staff: true }, status);
    if (path === '/admin/login' && req.method === 'POST') {
      const { password } = await readBody(req, 4096);
      if (!allow(`login:${clientIp(req)}`, 8, 15 * 60000)) return show(staff.loginPage({ message: 'Too many tries. Wait 15 minutes.' }), 'Sign in', 429);
      if (!login.check(password)) return show(staff.loginPage({ message: 'That password is not right.' }), 'Sign in', 401);
      return redirect(res, '/admin', { 'Set-Cookie': login.start() });
    }
    if (!login.signedIn(req)) {
      if (path.startsWith('/admin/api/')) return json(req, res, 401, { error: 'You have been signed out. Sign in again in another tab, then save.' });
      return show(staff.loginPage({}), 'Sign in', 401);
    }
    if (req.method === 'PUT' && path.startsWith('/admin/api/content/')) {
      const data = await readBody(req, 512 * 1024);
      try { return json(req, res, 200, { data: store.set(path.slice(19), data) }); } catch (e) { return json(req, res, 422, { error: e.message }); }
    }
    if (req.method === 'POST') {
      if (path === '/admin/logout') return redirect(res, '/', { 'Set-Cookie': login.end(req) });
      const input = await readBody(req);
      const booking = path.match(/^\/admin\/bookings\/(\d+)$/);
      if (booking) {
        const id = Number(booking[1]);
        const before = store.db.prepare('SELECT status FROM bookings WHERE id = ?').get(id);
        // A cancelled booking stays cancelled, because its seats may already be taken.
        if (before && before.status !== 'cancelled' && ['confirmed', 'arrived', 'cancelled', 'no-show'].includes(input.status)) {
          store.db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(input.status, id);
          if (input.status === 'cancelled') notify('booking.cancelled', bookingInfo(store.db.prepare('SELECT * FROM bookings WHERE id = ?').get(id)));
        }
        return redirect(res, `/admin?date=${isDate(input.date) ? input.date : today()}`);
      }
      const enquiry = path.match(/^\/admin\/enquiries\/(\d+)$/);
      if (enquiry) {
        store.db.prepare('UPDATE enquiries SET done = ? WHERE id = ?').run(input.done === '1' ? 1 : 0, Number(enquiry[1]));
        return redirect(res, '/admin/enquiries');
      }
    }
    if (path === '/admin') {
      const date = isDate(url.searchParams.get('date')) ? url.searchParams.get('date') : today();
      return show(staff.bookingsPage({ date, bookings: store.db.prepare('SELECT * FROM bookings WHERE date = ? ORDER BY start, id').all(date) }), 'Bookings');
    }
    if (path === '/admin/enquiries') return show(staff.enquiriesPage({ enquiries: store.db.prepare('SELECT * FROM enquiries ORDER BY done, id DESC LIMIT 200').all() }), 'Enquiries');
    if (path === '/admin/content') return show(staff.contentPage(), 'Edit the site');
    if (path === '/admin/api/content') return json(req, res, 200, { schema: SCHEMA, content: store.all() });
    if (path === '/admin/stats') return show(staff.statsPage({ days: 30, rows: store.db.prepare('SELECT name, SUM(count) AS count FROM stats WHERE day > ? GROUP BY name ORDER BY count DESC').all(addDays(today(), -30)) }), 'Numbers');
    throw new HttpError(404, 'We could not find that page.');
  }

  async function handle(req, res) {
    securityHeaders(res, secure);
    const url = new URL(req.url, 'http://local');
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : '/';
    url.pathname = path;
    if (!['GET', 'HEAD', 'POST', 'PUT'].includes(req.method)) throw new HttpError(405, 'That action is not supported.');
    const reading = req.method === 'GET' || req.method === 'HEAD';
    if (!reading && !sameOrigin(req)) throw new HttpError(403, 'That form came from another site.');
    if (path === '/admin' || path.startsWith('/admin/')) return handleAdmin(req, res, url);
    if (!reading) return handlePost(req, res, path);
    if (Object.hasOwn(get, path)) {
      if (PAGES.includes(path) && req.method === 'GET') store.count(today(), `Viewed ${path}`);
      return get[path](req, res, url);
    }
    const own = path.match(/^\/booking\/([\w-]{24})(\/calendar\.ics)?$/);
    const b = own && findBooking(store, own[1]);
    if (b) {
      // Keeps the private link out of the address sent to other sites.
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (own[2]) return calendar(req, res, b);
      return page(req, res, { path, title: 'Your booking', private: true, gate: false, body: pages.bookingPage({ site: site(), b, cancellable: canCancel(store, b, now()) }) });
    }
    if (await serveStatic(req, res, path)) return;
    throw new HttpError(404, 'We could not find that page.');
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((e) => {
      const known = e instanceof HttpError;
      if (!known) console.error(e);
      if (res.headersSent) return res.destroy();
      const status = known ? e.status : 500;
      const text = known ? e.message : 'Something went wrong on our side. Try again in a minute, or call us.';
      if (req.url.includes('/api/')) return json(req, res, status, { error: text });
      page(req, res, { path: '/', title: status === 404 ? 'Page not found' : 'Something went wrong', private: true, gate: false, body: pages.messagePage({ title: status === 404 ? 'Page not found' : 'Something went wrong', text }) }, status);
    });
  });
  server.on('close', () => { clearInterval(timer); store.db.close(); });
  return { server, store };
}
