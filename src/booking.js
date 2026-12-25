import { randomBytes, randomInt } from 'node:crypto';
import { addDays, hoursOn, isDate, nowIn, sayTime, toClock, toMinutes } from './time.js';

export class UserError extends Error {}

/** Start times for one day and party size, each marked free or full. */
export function availability(store, date, party, at) {
  const rules = store.get('booking');
  const now = nowIn(store.get('site').timezone, at);
  if (!isDate(date) || date < now.date || date > addDays(now.date, rules.daysAhead)) return { reason: `Choose a date in the next ${rules.daysAhead} days.`, slots: [] };
  if (!Number.isInteger(party) || party < 1 || party > rules.maxParty) return { reason: `Online booking is for 1 to ${rules.maxParty} people.`, slots: [] };
  const hours = hoursOn(store, date);
  if (!hours) return { reason: 'We are closed that day. Try another date.', slots: [] };

  const taken = store.db.prepare("SELECT start, stay, party FROM bookings WHERE date = ? AND status IN ('confirmed','arrived')").all(date);
  const seatsAt = (t) => taken.reduce((n, b) => n + (b.start <= t && t < b.start + b.stay ? b.party : 0), 0);
  const earliest = date === now.date ? now.minutes + rules.noticeMinutes : 0;

  const slots = [];
  for (let t = hours.open; t <= hours.close - rules.lastSeatingMinutes && t < 1440; t += rules.slotMinutes) {
    if (t < earliest) continue;
    // The room is only ever at its fullest at our start time or when another booking starts during our stay.
    const checks = [t, ...taken.filter((b) => b.start > t && b.start < t + rules.stayMinutes).map((b) => b.start)];
    const peak = Math.max(...checks.map(seatsAt));
    slots.push({ time: toClock(t), label: sayTime(t), free: peak + party <= rules.seats });
  }
  if (!slots.length) return { reason: 'Online booking has closed for that day. Call us or walk in.', slots };
  if (!slots.some((s) => s.free)) return { reason: 'Every table is booked that day. Try another date, or walk in.', slots };
  return { reason: '', slots };
}

export function readContact(input) {
  const text = (k, max) => String(input[k] ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, max);
  const c = { name: text('name', 100), phone: text('phone', 30), email: text('email', 200), notes: text('notes', 1000), marketing: input.marketing ? 1 : 0 };
  if (!c.name) throw new UserError('Enter your name.');
  if (!/^\+?[\d\s()-]{7,}$/.test(c.phone)) throw new UserError('Enter a phone number we can reach you on.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) throw new UserError('Enter an email address such as name@example.com.');
  return c;
}

// The check and the insert run without a pause between them, so two guests cannot take the same seats.
// Run one copy of the server per database to keep that true.
export function createBooking(store, input, at) {
  const c = readContact(input);
  const party = Number(input.party);
  const { slots, reason } = availability(store, input.date, party, at);
  const slot = slots.find((s) => s.time === input.time);
  if (!slot) throw new UserError(reason || 'Choose a time.');
  if (!slot.free) throw new UserError(`${slot.label} has just filled up. Choose another time.`);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ref = Array.from({ length: 6 }, () => letters[randomInt(letters.length)]).join('');
  const token = randomBytes(18).toString('base64url');
  store.db.prepare(`INSERT INTO bookings (token, ref, date, start, stay, party, name, phone, email, notes, marketing)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(token, ref, input.date, toMinutes(slot.time), store.get('booking').stayMinutes, party, c.name, c.phone, c.email, c.notes, c.marketing);
  return findBooking(store, token);
}

export const findBooking = (store, token) => store.db.prepare('SELECT * FROM bookings WHERE token = ?').get(token);

export function canCancel(store, b, at) {
  const now = nowIn(store.get('site').timezone, at);
  return b.status === 'confirmed' && (b.date > now.date || (b.date === now.date && b.start > now.minutes));
}

export function cancelBooking(store, token, at) {
  const b = findBooking(store, token);
  if (!b || !canCancel(store, b, at)) return null;
  store.db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(b.id);
  return findBooking(store, token);
}
