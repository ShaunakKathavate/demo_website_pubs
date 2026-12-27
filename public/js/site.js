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

// Lamplight follows the cursor over rows and buttons. The glow itself is in site.css.
const LIT = '.button, .small, .taps tr, .hours tr, .grid tbody tr, .dish, .week li, .events li, .spaces div, .facts div, .faqs details, .time, .enquiry';
if (matchMedia('(hover: hover)').matches) {
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    for (let el = e.target.closest?.(LIT); el; el = el.parentElement?.closest(LIT)) {
      const box = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${Math.round(e.clientX - box.left)}px`);
      el.style.setProperty('--my', `${Math.round(e.clientY - box.top)}px`);
    }
  }, { passive: true });
}

// The pitcher on the home page pours as guests arrive
const pitcher = document.querySelector('.pitcher');
if (pitcher) {
  // The 3D pitcher gets ready during the age question and pours once that is answered.
  // If it is slow or not available, the drawing fills instead, so every guest sees a pour.
  const answered = new Promise((done) => { if (gate?.open) $('gate-yes').addEventListener('click', done, { once: true }); else done(); });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) pitcher.classList.add('waiting');
  let drawn = false;
  const fillDrawing = () => { drawn = true; pitcher.classList.replace('waiting', 'filling'); };
  let patience;
  answered.then(() => { patience = setTimeout(fillDrawing, 1200); });
  import('/js/pitcher3d.js').then((m) => m.startPitcher(pitcher)).then(async (pour) => {
    if (!pour) throw new Error('No 3D here');
    await answered;
    clearTimeout(patience);
    if (drawn) await Promise.allSettled(pitcher.getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished));
    pour(drawn);
  }).catch(() => answered.then(() => { clearTimeout(patience); if (!drawn) fillDrawing(); }));
  const refresh = async () => {
    if (document.hidden) return;
    try {
      const s = await (await fetch('/api/status')).json();
      if (!s.headline) return;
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
