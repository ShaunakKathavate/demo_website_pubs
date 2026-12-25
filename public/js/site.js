// The site works without this file. It adds live updates and small comforts.
const $ = (id) => document.getElementById(id);

const toggle = document.querySelector('.nav-toggle');
toggle?.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});

// Age question, asked once per browser
const gate = $('gate');
if (gate) {
  let seen = false;
  try { seen = localStorage.getItem('of-age') === '1'; } catch { /* storage is off */ }
  if (!seen) gate.showModal();
  // Some browsers let Escape close the box, so it reopens until the question is answered.
  gate.addEventListener('close', () => { if (!seen) gate.showModal(); });
  $('gate-yes').addEventListener('click', () => {
    seen = true;
    try { localStorage.setItem('of-age', '1'); } catch { /* storage is off */ }
    gate.close();
  });
  $('gate-no').addEventListener('click', () => { gate.querySelector('.gate-no').hidden = false; });
}

// The glass drains through the evening
const beer = $('beer');
if (beer) {
  let glass = null;
  // The 3D glass replaces the drawing where the browser can manage it. It waits for the age question, so guests see it fill.
  const begin = () => import('/js/pint3d.js').then((m) => { glass = m.startPint(beer.ownerSVGElement); glass?.pour(); }).catch(() => { /* keep the drawing */ });
  if (gate?.open) $('gate-yes').addEventListener('click', begin, { once: true });
  else begin();
  const refresh = async () => {
    if (document.hidden) return;
    try {
      const s = await (await fetch('/api/status')).json();
      if (typeof s.level !== 'number') return;
      beer.ownerSVGElement.dataset.level = s.level;
      glass?.setLevel(s.level);
      beer.setAttribute('transform', `translate(0 ${Math.round((1 - s.level) * 352)})`);
      $('status-headline').textContent = s.headline;
      $('status-detail').textContent = s.detail;
    } catch { /* offline: keep what is shown */ }
  };
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
}

// Booking times refresh as soon as the date or party size changes
const when = $('when');
if (when) {
  const form = $('booking');
  let latest = 0;
  const load = async () => {
    const date = when.elements.date.value;
    const party = when.elements.party.value;
    if (!date) return;
    const mine = ++latest;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const res = await fetch(`/api/availability?${new URLSearchParams({ date, party })}`);
      const data = await res.json();
      if (mine !== latest) return;
      if (!res.ok) throw new Error();
      const chosen = form.elements.time?.value;
      form.elements.date.value = date;
      form.elements.party.value = party;
      $('times-title').textContent = `Times on ${data.title} for ${party}`;
      $('times-note').textContent = data.reason;
      $('times').replaceChildren(...data.slots.map((s) => {
        const label = document.createElement('label');
        label.className = 'time';
        const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'time', value: s.time, required: true, disabled: !s.free, checked: s.free && s.time === chosen });
        const text = document.createElement('span');
        text.textContent = s.label;
        if (!s.free) text.append(Object.assign(document.createElement('small'), { textContent: 'Full' }));
        label.append(input, text);
        return label;
      }));
      button.disabled = !data.slots.some((s) => s.free);
    } catch {
      if (mine === latest) { $('times').replaceChildren(); $('times-note').textContent = 'Times could not load. Check your connection and choose Show times.'; }
    }
  };
  when.addEventListener('change', load);
  when.addEventListener('submit', (e) => { e.preventDefault(); load(); });
  form.addEventListener('submit', () => { setTimeout(() => { form.querySelector('button').disabled = true; }); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) load(); });
}

document.addEventListener('click', (e) => {
  const link = e.target.closest?.('[data-count]');
  if (link) fetch('/api/count', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: link.dataset.count }), keepalive: true }).catch(() => {});
});
