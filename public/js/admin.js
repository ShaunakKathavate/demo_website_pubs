// Builds an editing form for each kind of content from the server's schema.
const pick = document.getElementById('pick');
const editor = document.getElementById('editor');
const saved = document.getElementById('saved');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let schema;
let content;
let dirty = false;
let ids = 0;

function control(field, value) {
  const id = `c${++ids}`;
  let input;
  if (field.type === 'textarea') input = el('textarea', { rows: 4, value: value ?? '' });
  else if (field.type === 'select') {
    input = el('select', { disabled: Boolean(field.readonly) }, ...field.options.map((o) => el('option', { value: o, textContent: o || 'None' })));
    input.value = value ?? field.options[0];
  } else if (field.type === 'bool') input = el('input', { type: 'checkbox', checked: Boolean(value) });
  else {
    const type = { number: 'number', date: 'date', time: 'time' }[field.type] ?? 'text';
    input = el('input', { type, value: Array.isArray(value) ? value.join(', ') : value ?? '' });
    if (type === 'number') { input.step = field.step ?? (field.int ? 1 : 'any'); if (field.min != null) input.min = field.min; if (field.max != null) input.max = field.max; }
  }
  input.id = id;
  if (field.required) input.required = true;
  input.dataset.key = field.key;
  const label = el('label', { htmlFor: id, textContent: field.label });
  return el('div', { className: field.type === 'bool' ? 'field tick' : 'field' }, ...(field.type === 'bool' ? [input, label] : [label, input]));
}

const readRow = (node, type) => Object.fromEntries(type.fields.map((f) => {
  const input = node.querySelector(`[data-key="${f.key}"]`);
  if (f.type === 'bool') return [f.key, input.checked];
  if (f.type === 'tags') return [f.key, input.value.split(',').map((x) => x.trim()).filter(Boolean)];
  return [f.key, input.value];
}));

function row(type, data) {
  const node = el('fieldset', { className: 'edit-row' }, el('legend', { textContent: data?.name || data?.title || data?.question || data?.day || `New ${type.item ?? 'details'}` }), ...type.fields.map((f) => control(f, data?.[f.key])));
  if (type.list && !type.fixed) {
    const button = (text, act) => el('button', { type: 'button', className: 'small', textContent: text, onclick: () => { act(); dirty = true; } });
    node.append(el('div', { className: 'edit-actions' },
      button('Move up', () => node.previousElementSibling?.before(node)),
      button('Move down', () => node.nextElementSibling?.after(node)),
      button('Remove', () => node.remove())));
  }
  return node;
}

function draw() {
  const name = pick.value;
  const type = schema[name];
  const rows = el('div', {}, ...(type.list ? content[name] : [content[name]]).map((d) => row(type, d)));
  const save = el('button', { type: 'submit', className: 'button', textContent: 'Save changes' });
  const form = el('form', {}, rows, el('div', { className: 'actions sticky' }, save));
  if (type.list && !type.fixed) {
    save.after(el('button', { type: 'button', className: 'button quiet', textContent: `Add ${/^[aeiou]/.test(type.item) ? 'an' : 'a'} ${type.item}`, onclick: () => { const r = row(type); rows.append(r); r.querySelector('input, select, textarea').focus(); dirty = true; } }));
  }
  form.addEventListener('input', () => { dirty = true; saved.textContent = ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    save.disabled = true;
    const list = [...rows.children].map((r) => readRow(r, type));
    try {
      const res = await fetch(`/admin/api/content/${name}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(type.list ? list : list[0]) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      content[name] = out.data;
      dirty = false;
      draw();
      saved.className = '';
      saved.textContent = 'Changes saved. They are live now.';
    } catch (err) {
      saved.className = 'error';
      saved.textContent = err instanceof TypeError ? 'Changes were not saved. Check your connection and try again.' : err.message;
    }
    save.disabled = false;
  });
  editor.replaceChildren(form);
}

let current = pick.value;
pick.addEventListener('change', () => {
  if (dirty && !confirm('Leave without saving your changes?')) { pick.value = current; return; }
  current = pick.value; dirty = false; saved.textContent = ''; draw();
});
window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

try {
  const res = await fetch('/admin/api/content');
  if (!res.ok) throw new Error();
  ({ schema, content } = await res.json());
  draw();
} catch { editor.textContent = 'The editor could not load. Refresh the page to try again.'; }
