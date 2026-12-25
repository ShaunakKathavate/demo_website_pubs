// Dates are 'YYYY-MM-DD' and times are minutes after midnight, both in the pub's time zone.
// A closing time after midnight is stored as more than 1440 minutes.
import { DAYS } from './schema.js';

export const DAY_NAMES = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

export function nowIn(timeZone, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekday = (date) => DAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
export const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
export const toClock = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function sayTime(m) {
  const x = m % 1440;
  if (x === 0) return 'midnight';
  const h = Math.floor(x / 60);
  const min = x % 60;
  return `${h % 12 || 12}${min ? `:${String(min).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

export const sayDate = (date, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(new Date(`${date}T00:00:00Z`));

export function sayLength(m) {
  const h = Math.floor(m / 60);
  return [h && `${h} hr`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ');
}

/** Turns a pub-local date and minutes into a real moment, allowing for daylight saving. */
export function toInstant(date, minutes, timeZone) {
  const wanted = Date.parse(`${date}T00:00:00Z`) + minutes * 60000;
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const n = nowIn(timeZone, new Date(guess));
    guess += wanted - (Date.parse(`${n.date}T00:00:00Z`) + n.minutes * 60000);
  }
  return new Date(guess);
}

export function hoursOn(store, date) {
  if (store.get('closures').some((c) => c.date === date)) return null;
  const row = store.get('hours').find((h) => h.day === weekday(date));
  if (!row || row.closed) return null;
  const open = toMinutes(row.open);
  let close = toMinutes(row.close);
  if (close <= open) close += 1440;
  return { open, close };
}

/** What the home page glass and headline show right now. */
export function pubStatus(store, at) {
  const site = store.get('site');
  const { date, minutes } = nowIn(site.timezone, at);
  for (const back of [1, 0]) {
    const h = hoursOn(store, addDays(date, -back));
    const m = minutes + back * 1440;
    if (h && m >= h.open && m < h.close) {
      const last = h.close - site.lastOrdersMinutes;
      const left = last - m;
      return {
        open: true,
        headline: `Open until ${sayTime(h.close)}`,
        detail: left > 0 ? `${sayLength(left)} until last orders` : 'Last orders have been called',
        level: Math.max(0, Math.min(1, left / Math.max(1, last - h.open))),
      };
    }
  }
  for (let i = 0; i <= 14; i++) {
    const d = addDays(date, i);
    const h = hoursOn(store, d);
    if (!h || (i === 0 && minutes >= h.open)) continue;
    const when = i === 0 ? '' : i === 1 ? 'tomorrow ' : i < 7 ? `${DAY_NAMES[weekday(d)]} ` : `${sayDate(d, { day: 'numeric', month: 'long' })} `;
    return { open: false, headline: `Opens ${when}at ${sayTime(h.open)}`, detail: 'The glass fills when we open', level: 0 };
  }
  return { open: false, headline: 'Closed for now', detail: 'Check back soon for opening times', level: 0 };
}

/** Events between two dates, with weekly events filled in and closed days left out. */
export function eventsFrom(store, start, days) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    if (!hoursOn(store, date)) continue;
    for (const e of store.get('events')) {
      if (e.date === date || (e.weekly && e.weekly === weekday(date))) out.push({ ...e, date, start: toMinutes(e.time) });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
}
