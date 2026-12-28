import { html, jsonLd } from './html.js';

const NAV = [['/menu', 'Menu'], ['/events', 'Events'], ['/private-hire', 'Private hire'], ['/about', 'About'], ['/visit', 'Visit']];

export const tel = (site) => `tel:${site.phone.replace(/[^\d+]/g, '')}`;
export const mapLink = (site) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([site.name, site.address, site.city, site.postcode].filter(Boolean).join(', '))}`;
export const money = (site, n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: site.currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);

export function layout({ site, path, title, description, baseUrl, body, ld, private: hidden = false, gate = true, staff = false }) {
  const full = title ? `${title} | ${site.name}` : `${site.name}, ${site.city}`;
  const link = ([href, label]) => html`<li><a href="${href}"${path === href ? html` aria-current="page"` : ''}>${label}</a></li>`;
  return `<!doctype html>\n${html`<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${full}</title>
<meta name="description" content="${description || site.description}">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#1a1712">
${hidden ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${baseUrl}${path}">
<meta property="og:title" content="${full}">
<meta property="og:description" content="${description || site.description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${baseUrl}${path}">`}
<link rel="icon" href="/img/icon.png" type="image/png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/young-serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css">
${staff && html`<link rel="stylesheet" href="/css/admin.css">`}
<script src="/js/site.js" type="module"></script>
${ld && jsonLd(ld)}
</head>
<body${staff ? html` class="staff"` : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="top wrap">
  <a class="logo" href="${staff ? '/admin' : '/'}"><img src="/img/logo.webp" width="640" height="660" alt="${site.name}"></a>
  ${staff ? '' : html`<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav">More</button>
  <nav id="nav" aria-label="Main"><ul>${NAV.map(link)}</ul></nav>
  <a class="button top-book" href="/book">Book a table</a>`}
</header>
<main id="main">${body}</main>
${staff ? '' : html`<footer class="foot">
  <div class="wrap foot-in">
    <div><p class="logo"><img src="/img/logo.webp" width="640" height="660" alt="${site.name}"></p><p>${site.address}<br>${site.city} ${site.postcode}</p></div>
    <ul>
      <li><a href="${tel(site)}">${site.phone}</a></li>
      ${site.whatsapp && html`<li><a href="https://wa.me/${site.whatsapp}">WhatsApp</a></li>`}
      <li><a href="mailto:${site.email}">${site.email}</a></li>
      ${site.instagram && html`<li><a href="${site.instagram}">Instagram</a></li>`}
    </ul>
    <ul>
      <li><a href="/privacy">Privacy</a></li><li><a href="/terms">Booking terms</a></li><li><a href="/accessibility">Accessibility</a></li>
    </ul>
    <p class="foot-note">We serve alcohol only to people aged ${site.legalAge} or over. Please drink responsibly and never drink and drive.</p>
  </div>
</footer>
<nav class="bar" aria-label="Quick actions">
  <a href="/book" class="bar-main">Book</a><a href="/menu">Menu</a><a href="${tel(site)}" data-count="call">Call</a><a href="${mapLink(site)}" data-count="directions">Directions</a>
</nav>
${gate && html`<dialog class="gate" id="gate" aria-labelledby="gate-title">
  <p class="logo"><img src="/img/logo.webp" width="640" height="660" alt=""></p>
  <h2 id="gate-title">Are you ${site.legalAge} or over?</h2>
  <p>This site is about a pub and shows alcoholic drinks.</p>
  <p class="gate-no" role="status" hidden>You need to be ${site.legalAge} or over to see this site.</p>
  <div class="actions"><button class="button" type="button" id="gate-yes">Yes, I am</button><button class="button quiet" type="button" id="gate-no">No, I am not</button></div>
</dialog>`}`}
</body>
</html>`}`;
}
