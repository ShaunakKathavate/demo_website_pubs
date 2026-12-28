// Describes every piece of editable content. The admin editor builds its forms
// from this, and the server checks every save against it.
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const f = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra });
const req = { required: true };

export const SCHEMA = {
  taps: {
    label: 'Tap list', list: true, item: 'beer',
    fields: [
      f('name', 'Name', 'text', req), f('style', 'Style'), f('abv', 'ABV %', 'number', { min: 0, max: 70, step: 0.1 }),
      f('price', 'Price', 'number', { min: 0 }), f('note', 'Tasting note'),
      f('status', 'Status', 'select', { options: ['pouring', 'low', 'off'] }),
    ],
  },
  menu: {
    label: 'Food and drinks', list: true, item: 'dish',
    fields: [
      f('section', 'Section', 'text', req), f('name', 'Name', 'text', req), f('description', 'Description'),
      f('price', 'Price', 'number', { min: 0 }),
      f('diet', 'Diet', 'select', { options: ['', 'vegetarian', 'vegan', 'egg', 'non-vegetarian'] }),
      f('allergens', 'Allergens (separate with commas)', 'tags'), f('highlight', 'Show on home page', 'bool'),
    ],
  },
  events: {
    label: 'Events', list: true, item: 'event',
    fields: [
      f('title', 'Title', 'text', req), f('kind', 'Type'),
      f('weekly', 'Repeats every', 'select', { options: ['', ...DAYS] }),
      f('date', 'Date (if it does not repeat)', 'date'), f('time', 'Start time', 'time', req),
      f('description', 'Description', 'textarea'), f('entry', 'Entry'),
    ],
  },
  hours: {
    label: 'Opening hours', list: true, fixed: true, item: 'day',
    fields: [
      f('day', 'Day', 'select', { options: DAYS, readonly: true }), f('closed', 'Closed all day', 'bool'),
      f('open', 'Opens', 'time', req), f('close', 'Closes', 'time', req),
    ],
  },
  closures: {
    label: 'Special closures', list: true, item: 'closure',
    fields: [f('date', 'Date', 'date', req), f('reason', 'Reason')],
  },
  faqs: {
    label: 'Questions and answers', list: true, item: 'question',
    fields: [f('question', 'Question', 'text', req), f('answer', 'Answer', 'textarea', req)],
  },
  photos: {
    label: 'Photos', list: true, item: 'photo',
    fields: [
      f('file', 'File name in public/photos', 'text', { required: true, pattern: '^[A-Za-z0-9_-]+\\.(jpg|jpeg|png|webp|avif)$' }),
      f('alt', 'Description for screen readers', 'text', req),
    ],
  },
  booking: {
    label: 'Booking rules',
    fields: [
      f('seats', 'Seats you can book online', 'number', { min: 1, max: 5000, int: true }),
      f('maxParty', 'Largest group online', 'number', { min: 1, max: 100, int: true }),
      f('slotMinutes', 'Minutes between start times', 'number', { min: 15, max: 240, int: true }),
      f('stayMinutes', 'Minutes a table is held', 'number', { min: 15, max: 600, int: true }),
      f('lastSeatingMinutes', 'Last booking, minutes before closing', 'number', { min: 0, max: 600, int: true }),
      f('noticeMinutes', 'Minimum notice in minutes', 'number', { min: 0, max: 10080, int: true }),
      f('daysAhead', 'Days ahead guests can book', 'number', { min: 1, max: 365, int: true }),
    ],
  },
  site: {
    label: 'Pub details',
    fields: [
      f('name', 'Pub name', 'text', req), f('tagline', 'Home page line'), f('description', 'Description for search results', 'textarea'),
      f('about', 'About the pub', 'textarea'), f('address', 'Street address'), f('city', 'City'), f('postcode', 'Postcode'),
      f('country', 'Country code', 'text', { pattern: '^[A-Z]{2}$' }), f('phone', 'Phone'),
      f('whatsapp', 'WhatsApp number, digits only', 'text', { pattern: '^\\d*$' }), f('email', 'Email'),
      f('directions', 'Getting here', 'textarea'),
      f('instagram', 'Instagram link', 'text', { pattern: '^(https://.*)?$' }),
      f('timezone', 'Time zone', 'timezone', req), f('currency', 'Currency code', 'text', { pattern: '^[A-Z]{3}$', required: true }),
      f('legalAge', 'Legal drinking age', 'number', { min: 16, max: 30, int: true }),
      f('lastOrdersMinutes', 'Last orders, minutes before closing', 'number', { min: 0, max: 180, int: true }),
    ],
  },
};

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

function cleanField(field, value, where) {
  const fail = (why) => { throw new Error(`${where}${field.label}: ${why}`); };
  if (field.type === 'bool') return value === true;
  if (field.type === 'tags') {
    if (!Array.isArray(value)) fail('must be a list');
    return value.map((v) => String(v).trim().slice(0, 60)).filter(Boolean).slice(0, 30);
  }
  if (field.type === 'number') {
    const n = value === '' || value == null ? NaN : Number(value);
    if (!Number.isFinite(n)) fail('enter a number');
    if (field.int && !Number.isInteger(n)) fail('enter a whole number');
    if (field.min != null && n < field.min) fail(`must be ${field.min} or more`);
    if (field.max != null && n > field.max) fail(`must be ${field.max} or less`);
    return n;
  }
  const text = String(value ?? '').trim();
  if (text.length > 5000) fail('is too long');
  if (field.required && !text) fail('is required');
  if (!text) {
    if (field.type === 'select' && !field.options.includes('')) fail('choose an option');
    return '';
  }
  if (field.type === 'select' && !field.options.includes(text)) fail('choose an option from the list');
  if (field.type === 'date' && !isDate(text)) fail('enter a valid date');
  if (field.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) fail('enter a time such as 18:30');
  if (field.type === 'timezone') {
    try { new Intl.DateTimeFormat('en', { timeZone: text }); } catch { fail('enter a time zone such as Asia/Kolkata'); }
  }
  if (field.pattern && !new RegExp(field.pattern).test(text)) fail('is not in the right format');
  return text;
}

/** Returns a clean copy of the content, or throws an Error with a message staff can act on. */
export function validate(name, data) {
  const type = Object.hasOwn(SCHEMA, name) && SCHEMA[name];
  if (!type) throw new Error('Unknown content type');
  const row = (obj, where) => Object.fromEntries(type.fields.map((x) => [x.key, cleanField(x, obj?.[x.key], where)]));
  if (!type.list) return row(data, '');
  if (!Array.isArray(data)) throw new Error('Expected a list');
  if (data.length > 500) throw new Error('That list is too long');
  const rows = data.map((r, i) => row(r, `Row ${i + 1}, `));
  if (name === 'hours' && DAYS.some((d, i) => rows[i]?.day !== d || rows.length !== 7)) throw new Error('Opening hours need one row for each day');
  if (name === 'events') {
    rows.forEach((e, i) => { if (!e.weekly === !e.date) throw new Error(`Row ${i + 1}: choose a repeat day or a date, not both`); });
  }
  return rows;
}
