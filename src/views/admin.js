import { html } from './html.js';
import { SCHEMA } from '../schema.js';
import { addDays, sayDate, sayTime } from '../time.js';

export const loginPage = ({ message }) => html`<div class="wrap block narrow"><h1>Staff sign in</h1>${message && html`<p class="error" role="alert">${message}</p>`}
<form method="post" action="/admin/login"><div class="field"><label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password"></div><button class="button" type="submit">Sign in</button></form></div>`;

const nav = (here) => html`<nav class="tabs" aria-label="Staff"><ul>${[['/admin', 'Bookings'], ['/admin/enquiries', 'Enquiries'], ['/admin/content', 'Edit the site'], ['/admin/stats', 'Numbers']].map(([h, l]) => html`<li><a href="${h}"${h === here ? html` aria-current="page"` : ''}>${l}</a></li>`)}</ul>
<a href="/">View site</a><form method="post" action="/admin/logout"><button type="submit" class="plain">Sign out</button></form></nav>`;

const NEXT = { confirmed: [['arrived', 'Arrived'], ['no-show', 'No-show'], ['cancelled', 'Cancel']], arrived: [['confirmed', 'Undo']], 'no-show': [['confirmed', 'Undo']], cancelled: [] };
const NAMES = { confirmed: 'Booked', arrived: 'Arrived', 'no-show': 'No-show', cancelled: 'Cancelled' };

export function bookingsPage({ date, bookings }) {
  const live = bookings.filter((b) => b.status === 'confirmed' || b.status === 'arrived');
  return html`<div class="wrap">${nav('/admin')}<div class="row"><h1>${sayDate(date)}</h1>
  <form method="get" class="inline"><a href="/admin?date=${addDays(date, -1)}">Day before</a><label class="hide" for="d">Date</label><input id="d" type="date" name="date" value="${date}" required><button class="button quiet" type="submit">Go</button><a href="/admin?date=${addDays(date, 1)}">Day after</a></form></div>
  <p>${live.length} ${live.length === 1 ? 'booking' : 'bookings'}, ${live.reduce((n, b) => n + b.party, 0)} people. <a href="/book?date=${date}">Add a booking</a></p>
  ${bookings.length === 0 ? html`<p>No bookings for this day yet.</p>` : html`<div class="scroll"><table class="grid"><thead><tr><th>Time</th><th>People</th><th>Guest</th><th>Notes</th><th>Status</th><th>Change</th></tr></thead><tbody>
  ${bookings.map((b) => html`<tr class="${b.status === 'cancelled' ? 'off' : ''}"><td>${sayTime(b.start)}</td><td>${b.party}</td><td>${b.name}<br><a href="tel:${b.phone.replace(/[^\d+]/g, '')}">${b.phone}</a><br><span class="fine">${b.ref}</span></td><td>${b.notes}</td><td>${NAMES[b.status]}</td>
  <td><form method="post" action="/admin/bookings/${b.id}" class="inline"><input type="hidden" name="date" value="${date}">${NEXT[b.status].map(([s, l]) => html`<button class="small" name="status" value="${s}">${l}</button>`)}</form></td></tr>`)}</tbody></table></div>`}</div>`;
}

export const enquiriesPage = ({ enquiries }) => html`<div class="wrap">${nav('/admin/enquiries')}<h1>Enquiries</h1>
${enquiries.length === 0 ? html`<p>No enquiries yet. They arrive here from the private hire page.</p>` : enquiries.map((e) => html`<article class="enquiry ${e.done ? 'off' : ''}"><h2>${e.name}, ${e.guests} people</h2><p>${sayDate(e.date)}</p><p class="message">${e.message}</p>
<p><a href="mailto:${e.email}">${e.email}</a>, <a href="tel:${e.phone.replace(/[^\d+]/g, '')}">${e.phone}</a></p><form method="post" action="/admin/enquiries/${e.id}"><button class="small" name="done" value="${e.done ? 0 : 1}">${e.done ? 'Reopen' : 'Mark as answered'}</button></form></article>`)}</div>`;

export const contentPage = () => html`<div class="wrap">${nav('/admin/content')}<h1>Edit the site</h1>
<div class="field narrow"><label for="pick">What do you want to change?</label><select id="pick">${Object.entries(SCHEMA).map(([k, s]) => html`<option value="${k}">${s.label}</option>`)}</select></div>
<div id="editor"><p>Turn on JavaScript to edit the site.</p></div><p id="saved" role="status"></p></div><script type="module" src="/js/admin.js"></script>`;

export const statsPage = ({ rows, days }) => html`<div class="wrap">${nav('/admin/stats')}<h1>Last ${days} days</h1>
${rows.length === 0 ? html`<p>Nothing counted yet. Page views and button taps show here as daily totals.</p>` : html`<div class="scroll"><table class="grid"><thead><tr><th>What</th><th>Count</th></tr></thead><tbody>${rows.map((r) => html`<tr><td>${r.name}</td><td>${r.count}</td></tr>`)}</tbody></table></div>`}</div>`;
