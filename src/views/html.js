// A small template helper. Everything put into a template is escaped unless it
// is itself a template, so guest input can never become markup.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (v) => (v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(show).join('') : v instanceof Safe ? v.s : esc(v));
export const html = (parts, ...values) => new Safe(parts.reduce((out, p, i) => out + show(values[i - 1]) + p));
export const raw = (s) => new Safe(s);
export const jsonLd = (data) => raw(`<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`);
