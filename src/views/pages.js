import { html } from './html.js';
import { sectionIcon } from './icons.js';
import { mapLink, money, tel } from './layout.js';
import { DAYS } from '../schema.js';
import { DAY_NAMES, addDays, sayDate, sayTime, toMinutes, weekday } from '../time.js';

// Bubbles for the drawn pitcher: across, radius, and which of the five rhythms in site.css
const FIZZ = html`<g class="fizz" fill="#ffe3ad" fill-opacity=".55">${Array.from({ length: 30 }, (_, i) => html`<circle class="f${i % 5}" cx="${58 + ((i * 67) % 182)}" cy="${348 - ((i * 41) % 26)}" r="${(1.4 + ((i * 7) % 5) * 0.45).toFixed(2)}"/>`)}</g>`;
// The pitcher on the home page, half full. pitcher3d.js replaces this drawing where it can.
const PITCHER = html`<svg class="pitcher" viewBox="0 0 340 400" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="ale" x1="0" x2="1"><stop offset="0" stop-color="#8a4a14"/><stop offset=".25" stop-color="#e2932f"/><stop offset=".65" stop-color="#c8751f"/><stop offset="1" stop-color="#7a3d10"/></linearGradient>
    <linearGradient id="glass" x1="0" x2="1"><stop offset="0" stop-color="#f5ecdb" stop-opacity=".28"/><stop offset=".14" stop-color="#f5ecdb" stop-opacity=".06"/><stop offset=".85" stop-color="#f5ecdb" stop-opacity=".04"/><stop offset="1" stop-color="#f5ecdb" stop-opacity=".22"/></linearGradient>
  </defs>
  <path d="M258 108H296Q334 108 334 146V262Q334 300 296 300H252" fill="none" stroke="#c9bba2" stroke-opacity=".45" stroke-width="22"/>
  <path d="M4 30Q22 34 28 62L40 370Q42 386 58 386H232Q248 386 250 370L266 30Z" fill="url(#glass)" stroke="#c9bba2" stroke-opacity=".6" stroke-width="2.5"/>
  <g class="drink"><path d="M42 206H252L245 354H49Z" fill="url(#ale)"/>${FIZZ}
  <path d="M40 168Q90 160 146 167T254 166L252 210Q200 216 146 209T42 210Z" fill="#f5ecdb"/></g>
  <path d="M62 60L76 340" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="10" stroke-linecap="round"/>
</svg>`;

const abv = (n) => (n > 0 ? `${n.toFixed(1)}%` : 'Alcohol-free');

const tapTable = (site, taps) => html`<table class="taps">
  <caption class="hide">Beers on tap now, with strength and price</caption>
  <thead class="hide"><tr><th scope="col">Beer</th><th scope="col">Strength</th><th scope="col">Price for a pint</th></tr></thead>
  <tbody>${taps.filter((t) => t.status !== 'off').map((t) => html`<tr>
    <th scope="row"><span class="tap-name">${t.name}</span> <span class="tap-style">${t.style}</span>${t.status === 'low' && html` <span class="low">Nearly gone</span>`}<span class="tap-note">${t.note}</span></th>
    <td>${abv(t.abv)}</td><td class="price">${money(site, t.price)}</td></tr>`)}</tbody>
</table>`;

// Green dot for veg, red triangle for non-veg, orange egg for egg. The shapes differ so the marks work without colour. The words are in the line below the dish, so screen readers skip the mark.
const MARKS = {
  veg: html`<circle cx="10" cy="10" r="4.6" fill="currentColor"/>`,
  nonveg: html`<path d="M10 5 15.2 14.5H4.8Z" fill="currentColor"/>`,
  egg: html`<path d="M10 4.4c2.3 0 4.2 3.2 4.2 6.1a4.2 4.4 0 0 1-8.4 0c0-2.9 1.9-6.1 4.2-6.1Z" fill="currentColor"/>`,
};
const MARK_FOR = { vegetarian: 'veg', vegan: 'veg', egg: 'egg', 'non-vegetarian': 'nonveg' };
const mark = (diet) => html`<span class="mark" aria-hidden="true">${diet && html`<svg class="${MARK_FOR[diet]}" viewBox="0 0 20 20" focusable="false"><rect x="1.25" y="1.25" width="17.5" height="17.5" rx="1.5" fill="#fff" stroke="currentColor" stroke-width="2.5"/>${MARKS[MARK_FOR[diet]]}</svg>`}</span>`;

const dish = (site, d) => html`<li class="dish">${mark(d.diet)}<div><h3>${d.name}</h3><p>${d.description}</p>
  ${(d.diet || d.allergens.length > 0) && html`<p class="fine">${[d.diet && d.diet[0].toUpperCase() + d.diet.slice(1), d.allergens.length > 0 && `Contains ${d.allergens.join(', ')}`].filter(Boolean).join('. ')}</p>`}</div>
  <span class="price">${money(site, d.price)}</span></li>`;

const hoursTable = (hours, today) => html`<table class="hours"><caption class="hide">Opening hours</caption><tbody>${DAYS.map((d) => {
  const h = hours.find((x) => x.day === d);
  return html`<tr${d === today ? html` class="today"` : ''}><th scope="row">${DAY_NAMES[d]}</th><td>${h.closed ? 'Closed' : `${sayTime(toMinutes(h.open))} to ${sayTime(toMinutes(h.close))}`}</td></tr>`;
})}</tbody></table>`;

export function home({ site, status, taps, menu, events, hours, closures, today }) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const closed = (d) => closures.some((c) => c.date === d) || hours.find((h) => h.day === weekday(d)).closed;
  return html`<section class="hero">
  <div class="room"><img src="/img/bar.webp" width="1344" height="536" alt="Our bar at night, with bottles along the counter and glasses hanging above" fetchpriority="high"></div>
  <div class="wrap hero-in">
    <div class="hero-text">
      <h1 id="status-headline">${status.headline}</h1>
      <p class="status-note" id="status-detail">${status.detail}</p>
      <p class="lead">${site.tagline}</p>
      <div class="actions"><a class="button" href="/book">Book a table</a><a class="button quiet" href="/menu">See the menu</a></div>
    </div>
    <div class="hero-glass"><div class="pitcher-stage">${PITCHER}</div></div>
  </div>
  <div class="table" aria-hidden="true"></div>
</section>

<section class="wrap block split" aria-labelledby="taps-title">
  <div><h2 id="taps-title">Pouring now</h2><p>Priced by the pint. Ask for a taster before you commit.</p></div>
  ${tapTable(site, taps)}
</section>

<section class="block week-block" aria-labelledby="week-title">
  <div class="wrap"><h2 id="week-title">The next seven days</h2>
  <ol class="week">${week.map((d, i) => {
    const list = events.filter((e) => e.date === d);
    return html`<li class="${i === 0 ? 'now' : ''}"><h3>${i === 0 ? 'Today' : sayDate(d, { weekday: 'short' })} <span>${sayDate(d, { day: 'numeric', month: 'short' })}</span></h3>
      ${closed(d) ? html`<p class="dim">Closed</p>` : list.length ? list.map((e) => html`<p><strong>${e.title}</strong><br>${sayTime(e.start)}</p>`) : html`<p class="dim">Just the bar and the kitchen</p>`}</li>`;
  })}</ol>
  <p><a href="/events">See all events</a></p></div>
</section>

<section class="wrap block" aria-labelledby="food-title">
  <h2 id="food-title">Off the fire</h2>
  <ul class="dishes">${menu.filter((d) => d.highlight).slice(0, 6).map((d) => dish(site, d))}</ul>
  <p><a href="/menu">See the full menu</a></p>
</section>

<section class="wrap block split" aria-labelledby="visit-title">
  <div><h2 id="visit-title">Find us</h2><p>${site.address}<br>${site.city} ${site.postcode}</p><p>${site.directions}</p>
  <p><a href="${mapLink(site)}" data-count="directions">Get directions</a></p></div>
  ${hoursTable(hours, weekday(today))}
</section>`;
}

const head = (title, lead) => html`<div class="wrap page-head"><h1>${title}</h1>${lead && html`<p class="lead">${lead}</p>`}</div>`;

export function menuPage({ site, menu, taps }) {
  const sections = [...new Set(menu.map((d) => d.section))];
  const slug = (s) => `s-${s.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return html`${head('Menu', 'Tell us about allergies before you order. The kitchen handles nuts, gluten, milk and fish.')}
<div class="wrap"><nav class="jump" aria-label="Menu sections"><ul><li><a href="#on-tap">${sectionIcon('On tap')}On tap</a></li>${sections.map((s) => html`<li><a href="#${slug(s)}">${sectionIcon(s)}${s}</a></li>`)}</ul></nav></div>
<section class="wrap block split" id="on-tap"><div class="section-head">${sectionIcon('On tap')}<h2>On tap</h2></div>${tapTable(site, taps)}</section>
${sections.map((s) => html`<section class="wrap block split" id="${slug(s)}"><div class="section-head">${sectionIcon(s)}<h2>${s}</h2></div><ul class="dishes one">${menu.filter((d) => d.section === s).map((d) => dish(site, d))}</ul></section>`)}`;
}

export const eventsPage = ({ events }) => html`${head('Events', 'What is on over the next four weeks. Book a table if you want to be sure of a seat.')}
<div class="wrap block">${events.length === 0 ? html`<p>Nothing is planned yet. The bar and kitchen are open as usual.</p>` : html`<ol class="events">${events.map((e) => html`<li>
  <time datetime="${e.date}T${e.time}">${sayDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' })}<span>${sayTime(e.start)}</span></time>
  <div><h2>${e.title}</h2><p>${e.description}</p><p class="fine">${[e.kind, e.entry].filter(Boolean).join('. ')}</p></div>
  <a href="/book?date=${e.date}" aria-label="Book a table for ${e.title}, ${sayDate(e.date)}">Book a table</a></li>`)}</ol>`}</div>`;

const error = (msg) => msg && html`<p class="error" role="alert">${msg}</p>`;
const field = (label, name, value, attrs = '', hint) => html`<div class="field"><label for="${name}">${label}</label>${hint && html`<p class="fine" id="${name}-hint">${hint}</p>`}<input id="${name}" name="${name}" value="${value}"${attrs}${hint && html` aria-describedby="${name}-hint"`}></div>`;
const contactFields = (v, notesLabel) => html`
  ${field('Name', 'name', v.name, html` required autocomplete="name" maxlength="100"`)}
  <div class="pair">${field('Phone', 'phone', v.phone, html` required type="tel" autocomplete="tel" maxlength="30"`)}
  ${field('Email', 'email', v.email, html` required type="email" autocomplete="email" maxlength="200"`)}</div>
  <div class="field"><label for="notes">${notesLabel}</label><textarea id="notes" name="notes" rows="4" maxlength="1000">${v.notes}</textarea></div>
  <div class="trap" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
  <label class="check"><input type="checkbox" name="marketing" value="1"${v.marketing ? html` checked` : ''}> <span>Email me about events and new beers. You can stop at any time.</span></label>`;

export function bookPage({ site, rules, today, date, party, result, values, message }) {
  return html`${head('Book a table', `Tables are held for ${rules.stayMinutes / 60} hours. For more than ${rules.maxParty} people, use private hire.`)}
<div class="wrap block narrow">
  ${error(message)}
  <form method="get" action="/book" id="when" class="when">
    ${field('Date', 'date', date, html` type="date" required min="${today}" max="${addDays(today, rules.daysAhead)}"`)}
    <div class="field"><label for="party">People</label><select id="party" name="party">${Array.from({ length: rules.maxParty }, (_, i) => html`<option${i + 1 === party ? html` selected` : ''}>${i + 1}</option>`)}</select></div>
    <button class="button quiet" type="submit">Show times</button>
  </form>
  <form method="post" action="/book" id="booking">
    <input type="hidden" name="date" value="${date}"><input type="hidden" name="party" value="${party}">
    <fieldset class="times"><legend id="times-title">Times on ${sayDate(date)} for ${party}</legend>
      <p id="times-note" role="status">${result.reason}</p>
      <div id="times">${result.slots.map((s) => html`<label class="time"><input type="radio" name="time" value="${s.time}" required${s.free ? '' : html` disabled`}${s.free && values.time === s.time ? html` checked` : ''}><span>${s.label}${!s.free && html`<small>Full</small>`}</span></label>`)}</div>
    </fieldset>
    <h2>Your details</h2>
    ${contactFields(values, 'Anything we should know? (optional)')}
    <p class="fine">By booking you agree to the <a href="/terms">booking terms</a>. We use your details to manage your table, as set out in our <a href="/privacy">privacy notice</a>.</p>
    <button class="button" type="submit">Book this table</button>
  </form>
  <p>Prefer to talk? Call <a href="${tel(site)}" data-count="call">${site.phone}</a>.</p>
</div>`;
}

const STATUS = { confirmed: 'Your table is booked', arrived: 'You are checked in', cancelled: 'This booking is cancelled', 'no-show': 'This booking has passed' };
export const bookingPage = ({ site, b, cancellable }) => html`${head(STATUS[b.status])}
<div class="wrap block narrow">
  <dl class="facts"><div><dt>Reference</dt><dd>${b.ref}</dd></div><div><dt>When</dt><dd>${sayDate(b.date)}, ${sayTime(b.start)}</dd></div><div><dt>People</dt><dd>${b.party}</dd></div><div><dt>Name</dt><dd>${b.name}</dd></div><div><dt>Where</dt><dd>${site.address}, ${site.city}</dd></div></dl>
  ${cancellable ? html`<p>Save this page. It is the only link to change your booking online.</p>
  <div class="actions"><a class="button" href="/booking/${b.token}/calendar.ics">Add to calendar</a><a class="button quiet" href="${mapLink(site)}">Get directions</a></div>
  <details class="cancel"><summary>Cancel this booking</summary><p>This frees the table for someone else and cannot be undone.</p><form method="post" action="/booking/${b.token}/cancel"><button class="button danger" type="submit">Cancel booking</button></form></details>`
    : html`<div class="actions"><a class="button" href="/book">Book another table</a></div>`}
</div>`;

export const hirePage = ({ today, values, message, sent }) => html`${head('Private hire', 'Birthdays, team nights and send-offs. Take a long table, the yard or the whole pub.')}
<div class="wrap block split">
  <div class="prose"><h2>Pick your space</h2>
    <dl class="spaces"><div><dt>The long table</dt><dd>10 to 18 people, seated. In the main room, near the taps.</dd></div><div><dt>The yard</dt><dd>Up to 45 people. Covered, with its own bar.</dd></div><div><dt>The whole pub</dt><dd>Up to 120 people. Monday to Wednesday work best.</dd></div></dl>
    <p>Every booking can add shared plates, a tap takeover or a private quiz. We confirm the price and deposit in writing before you commit.</p></div>
  <div>${sent ? html`<div class="done" role="status"><h2>Enquiry sent</h2><p>We will reply within two working days to talk through dates and prices.</p></div>` : html`<h2>Ask about a date</h2>${error(message)}
  <form method="post" action="/private-hire">
    <div class="pair">${field('Date', 'date', values.date, html` type="date" required min="${today}"`)}${field('People', 'guests', values.guests, html` type="number" required min="1" max="500" inputmode="numeric"`)}</div>
    ${contactFields(values, 'What are you planning?')}
    <p class="fine">We use your details to answer this enquiry. See our <a href="/privacy">privacy notice</a>.</p>
    <button class="button" type="submit">Send enquiry</button>
  </form>`}</div>
</div>`;

export const aboutPage = ({ site, faqs, photos }) => html`${head(`About ${site.name}`)}
<div class="wrap block prose">${site.about.split(/\n\s*\n/).map((p) => html`<p>${p}</p>`)}</div>
${photos.length > 0 && html`<section class="wrap block" aria-label="Photos"><div class="photos">${photos.map((p) => html`<img src="/photos/${p.file}" alt="${p.alt}" loading="lazy" decoding="async">`)}</div></section>`}
<section class="wrap block split"><h2>Good to know</h2><div class="faqs">${faqs.map((q) => html`<details><summary>${q.question}</summary><p>${q.answer}</p></details>`)}</div></section>`;

export const visitPage = ({ site, hours, closures, today }) => html`${head('Visit', `${site.address}, ${site.city} ${site.postcode}`)}
<div class="wrap block split">
  <div class="prose"><h2>Getting here</h2><p>${site.directions}</p><p>Please plan a ride home if you are drinking. The bar will call you a cab.</p>
  <div class="actions"><a class="button" href="${mapLink(site)}" data-count="directions">Get directions</a><a class="button quiet" href="${tel(site)}" data-count="call">Call the bar</a>${site.whatsapp && html`<a class="button quiet" href="https://wa.me/${site.whatsapp}" data-count="whatsapp">Message on WhatsApp</a>`}</div></div>
  <div><h2>Opening hours</h2>${hoursTable(hours, weekday(today))}
  ${closures.filter((c) => c.date >= today).map((c) => html`<p>Closed ${sayDate(c.date)}${c.reason && `: ${c.reason}`}</p>`)}</div>
</div>`;

export const privacyPage = ({ site, retention }) => html`${head('Privacy notice')}
<div class="wrap block prose">
  <h2>What we collect</h2><p>When you book or send an enquiry we store your name, phone number, email address, the date, the number of people and anything you write in the notes. Please do not put medical details in the notes; call us about allergies instead.</p>
  <h2>Why we use it</h2><p>We use it to hold your table, answer you and contact you if something changes. We send news only if you tick the box, and you can stop at any time by emailing us.</p>
  <h2>How long we keep it</h2><p>We delete booking and enquiry details about ${retention} days after the visit or enquiry. This also removes your news sign-up, unless you make a new booking.</p>
  <h2>Cookies and counting</h2><p>We count page views and taps on call and directions buttons as daily totals. The totals do not identify you and use no cookies. Your browser remembers your answer to the age question. Staff sign-in uses one cookie.</p>
  <h2>Your choices</h2><p>Email <a href="mailto:${site.email}">${site.email}</a> to see, correct or delete your details, to withdraw consent or to make a complaint.</p>
</div>`;

export const termsPage = ({ site, rules }) => html`${head('Booking terms')}
<div class="wrap block prose">
  <h2>Your table</h2><p>We hold tables for ${rules.stayMinutes} minutes from the booked time. If you are running more than 15 minutes late, call us or we may give the table to someone else.</p>
  <h2>Changes and cancellations</h2><p>You can cancel online at any time before your booking starts, at no cost. To change a booking, cancel it and make a new one, or call us.</p>
  <h2>Groups and private hire</h2><p>Larger groups may need a deposit. We will tell you the amount and the refund rules in writing before you pay.</p>
  <h2>Entry and age</h2><p>We serve alcohol only to people aged ${site.legalAge} or over and ask for photo ID. We may refuse service to anyone who has had too much to drink.</p>
</div>`;

export const accessPage = ({ site }) => html`${head('Accessibility')}
<div class="wrap block prose">
  <h2>In the pub</h2><p>The front door, the ground floor and one toilet are step-free. Assistance dogs are welcome everywhere. Tell us what you need when you book.</p>
  <h2>On this site</h2><p>We aim to meet WCAG 2.2 level AA. You can use every page with a keyboard, zoom in without losing content, and turn off motion in your device settings.</p>
  <h2>Tell us about a problem</h2><p>If something does not work for you, email <a href="mailto:${site.email}">${site.email}</a> or call <a href="${tel(site)}">${site.phone}</a>. We can take bookings and read the menu to you by phone.</p>
</div>`;

export const messagePage = ({ title, text }) => html`${head(title, text)}<div class="wrap block"><div class="actions"><a class="button" href="/">Go to the home page</a><a class="button quiet" href="/menu">See the menu</a></div></div>`;
