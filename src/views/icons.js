import { html } from './html.js';

// One line drawing for each menu section, matched by the section's name. "tint" parts are filled with a soft wash of the same colour.
const ART = {
  'on tap': html`<path class="tint" d="M13.8 5.6C13.8 3.3 15.3 2 17.5 2s3.7 1.3 3.7 3.6L19.9 18.5h-4.8Z"/><path d="M14.8 18.5h5.4v5.6l-5.4 1.2Z"/><path d="M8.5 26.8 36.5 20.3l1.5 6.5-13.5 3.2c-3.8 2.2-5.7 6.5-6.5 15.5h-5.5c.4-6.2 1.3-10 3-13.4L10 33.3Z"/><path d="M37.5 17.8 40 28.3M39.3 21.3l5.2-1.2 1 4.4-5.2 1.2"/><path d="M29.5 25.3l3.2 6.5"/><circle class="tint" cx="33.6" cy="33.7" r="2"/>`,
  'bar snacks': html`<path class="tint" d="M5 25h38c0 9-6.5 15-14 15H19C11.5 40 5 34 5 25Z"/><path d="M17 44h14"/><path d="M-7.5 0a4.2 4.2 0 0 1 6.6-3.4 1.8 1.8 0 0 0 1.8 0 4.2 4.2 0 1 1 0 6.8 1.8 1.8 0 0 0-1.8 0A4.2 4.2 0 0 1-7.5 0Z" transform="translate(16 15.5) rotate(-50)"/><path d="M-7.5 0a4.2 4.2 0 0 1 6.6-3.4 1.8 1.8 0 0 0 1.8 0 4.2 4.2 0 1 1 0 6.8 1.8 1.8 0 0 0-1.8 0A4.2 4.2 0 0 1-7.5 0Z" transform="translate(31 14) rotate(35)"/>`,
  'wood fire': html`<path d="M24 3c1 7 10.5 11 10.5 20.5a10.5 10.5 0 0 1-21 0c0-4 2-6.7 4-8.7.3 2.6 1.3 4.2 3 5.2C19.8 13.5 21 8 24 3Z"/><path class="tint" d="M24 20c2.7 3.3 4.5 5.2 4.5 8a4.5 4.5 0 0 1-9 0c0-2.8 1.8-4.7 4.5-8Z"/><path d="M8 37.5 40 45M40 37.5 8 45"/>`,
  plates: html`<circle cx="24" cy="24" r="11.5"/><circle class="tint" cx="24" cy="24" r="6.8"/><path d="M3.5 8v7.5c0 2.3 1.2 3.7 3 3.7s3-1.4 3-3.7V8M6.5 8v32"/><path d="M41 40V8c2.6 2 3.7 6.5 3.7 11.5 0 3.2-1.2 5-3.7 5"/>`,
  pudding: html`<circle cx="24" cy="10.5" r="3.5"/><path d="M24 7c.4-2.4 1.8-3.9 4.4-4.3"/><path d="M11 36c0-13 5-22 13-22s13 9 13 22"/><path class="tint" d="M13.3 24.5C15.2 18 18.8 14 24 14s8.8 4 10.7 10.5c-1.3 3.3-4 3.3-5 .3-1 5.2-5 5.2-6 .7-1.2 3.3-3.9 3.3-4.9-.3-1 2.8-4.2 2.8-5.5-.7Z"/><path d="M6 36h36c-1 4.2-4 6.5-8 6.5H14c-4 0-7-2.3-8-6.5Z"/>`,
  'not beer': html`<path d="M7 11h34L24 29Z"/><path class="tint" d="M12.7 17h22.6L24 29Z"/><path d="M24 29v14M15 43.5h18"/><path d="M22 20.5 31.5 3.5"/>`,
};

// A section the staff add under a new name gets the plate
export const sectionIcon = (name) => html`<svg class="icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${ART[name.trim().toLowerCase()] ?? ART.plates}</svg>`;
