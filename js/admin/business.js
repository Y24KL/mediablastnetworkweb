// Enquiries, clients, projects, money and advertising. Lists and forms are
// built from the schema the server sends, so the two cannot drift apart.
import { $, el, biz, status, sayer, imageField, ask, dirty, track, when, naira } from './api.js';
import { safeUrl } from '../../assets/js/dom.js';
let S = null, names = new Map(), id = 0;
export const load = async () => (S ||= await biz('/schema'));
export const paymentsMode = () => S?.payments;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const an = (s) => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s;
const wait = () => el('p', { class: 'none', text: 'Loading.' });
const oops = (e) => el('p', { class: 'none is-bad', text: e.message });
const slugs = { sponsorships: 'sponsorship', campaigns: 'ad-campaigns', portfolio: 'tech-portfolio', quotes: 'payments', invoices: 'payments', payments: 'payments', subscribers: 'newsletter' };
export const href = (entity, rid = '') => `#${slugs[entity] || entity}/${entity}${rid ? '/' + rid : ''}`;

async function options(entity, force) {
  if (force) names.delete(entity);
  if (!names.has(entity)) names.set(entity, biz(`/${entity}?limit=500`).then((r) => r.rows));
  return names.get(entity);
}
const label = (entity, r) => { const t = r[S.entities[entity].title]; return entity === 'invoices' ? `${r.number}, ${t}` : r.organisation ? `${t}, ${r.organisation}` : t; };
function show(f, v, row) {
  if (v == null || v === '') return '';
  if (f?.type === 'money') return naira(v, row.currency);
  if (f?.type === 'date') return when(v);
  if (f?.type === 'bool') return v ? 'Yes' : 'No';
  if (f?.type === 'datetime' || !f) return when(v, f?.type === 'datetime');
  return String(v);
}
const tone = (s) => ({ Paid: 'good', Received: 'good', Active: 'good', Completed: 'good', Confirmed: 'good', Accepted: 'good', Approved: 'good', Failed: 'bad', Void: 'bad', Cancelled: 'bad', Declined: 'bad', 'New Enquiry': 'new', Pending: 'new' }[s] || '');

function control(k, f, row, say) {
  const fid = `b${++id}`, errId = `${fid}-e`, v = row?.[k];
  if (f.type === 'bool') return el('div', { class: 'field check' }, el('input', { id: fid, name: k, type: 'checkbox', checked: !!v, 'aria-describedby': errId }), el('label', { for: fid, text: f.label }), el('p', { class: 'err', id: errId }));
  const base = { id: fid, name: k, 'aria-describedby': errId, required: f.required };
  let input;
  if (f.type === 'enum') { const opts = f.settable ? [...new Set([...f.settable, v].filter(Boolean))] : f.options; input = el('select', base, !f.default && el('option', { value: '', text: 'Choose one' }), opts.map((o) => el('option', { value: o, text: o }))); input.value = v ?? f.default ?? ''; } else if (f.type === 'ref') {
    input = el('select', base, el('option', { value: '', text: 'None' }));
    options(f.to).then((list) => { input.append(...list.map((r) => el('option', { value: r.id, text: label(f.to, r) }))); input.value = input.dataset.want ?? v ?? ''; }, () => {});
  } else if (f.type === 'long') { input = el('textarea', { ...base, rows: 4, maxlength: f.max }); input.value = v ?? ''; } else {
    const type = { email: 'email', date: 'date', datetime: 'datetime-local', money: 'number' }[f.type] || 'text';
    input = el('input', { ...base, type, maxlength: f.max, ...(f.type === 'money' ? { min: 0, step: '0.01', inputmode: 'decimal' } : {}) });
    input.value = v == null ? '' : f.type === 'money' ? Number(v) / 100 : f.type === 'datetime' ? new Date(+new Date(v) - new Date(v).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : v;
  }
  return el('div', { class: 'field' + (f.type === 'long' ? ' wide' : '') }, el('label', { for: fid }, f.label, !f.required && el('span', { class: 'opt', text: ' (optional)' })), f.upload ? imageField(input, say) : input, el('p', { class: 'err', id: errId }));
}
const readForm = (form, fields) => Object.fromEntries(Object.entries(fields).filter(([, f]) => !f.auto).map(([k, f]) => { const i = form.elements[k]; if (f.type === 'bool') return [k, i.checked]; if (i.value === '') return [k, null]; return [k, f.type === 'money' ? Math.round(Number(i.value) * 100) : f.type === 'datetime' ? new Date(i.value).toISOString() : i.value]; }));

function recordForm(entity, row, preset, done) {
  const def = S.entities[entity], st = status(), say = sayer(st), btn = el('button', { class: 'btn', type: 'submit', text: row ? 'Save changes' : `Add ${def.one}` });
  const start = row || preset;
  const form = el('form', { class: 'edit grid', novalidate: true }, Object.entries(def.fields).filter(([, f]) => !f.auto).map(([k, f]) => control(k, f, start, say)), el('div', { class: 'edit-foot wide' }, btn, st));
  track(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); btn.disabled = true;
    form.querySelectorAll('.err').forEach((x) => { x.textContent = ''; }); form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    try {
      const saved = await biz(`/${entity}${row ? '/' + row.id : ''}`, { method: row ? 'PATCH' : 'POST', body: readForm(form, def.fields) });
      dirty.delete(form); names.delete(entity); say('Saved.'); await done(saved);
    } catch (err) {
      say(err.message, true);
      let first; for (const [k, t] of Object.entries(err.errors || {})) { const i = form.elements[k]; if (!i) continue; i.setAttribute('aria-invalid', 'true'); document.getElementById(i.getAttribute('aria-describedby')).textContent = t; first ||= i; }
      first?.focus();
    }
    btn.disabled = false;
  });
  return form;
}

function table(entity, rows, columns) {
  const def = S.entities[entity];
  const head = (c) => def.fields[c]?.label || { created_at: 'Received', updated_at: 'Changed' }[c] || c;
  const refs = columns.filter((c) => def.fields[c]?.type === 'ref');
  const body = el('tbody', {}, rows.map((r) => el('tr', {}, columns.map((c, i) => {
    const f = def.fields[c], text = f?.type === 'ref' ? '' : show(f, r[c], r);
    const cell = el('td', { 'data-label': head(c), class: f?.type === 'money' ? 'num' : null, ...(f?.type === 'ref' && r[c] ? { 'data-ref': r[c], 'data-to': f.to } : {}) });
    if (i === 0) cell.append(el('a', { href: entity === 'payments' ? href('invoices', r.invoice_id) : href(entity, r.id), text: text || 'Open' }));
    else if (c === 'status') cell.append(el('span', { class: `tag ${tone(text)}`, text }));
    else cell.textContent = text;
    return cell;
  }))));
  if (refs.length) Promise.all([...new Set(refs.map((c) => def.fields[c].to))].map(async (to) => { const list = await options(to); body.querySelectorAll(`[data-to="${to}"]`).forEach((td) => { const hit = list.find((x) => x.id === td.dataset.ref); td.textContent = hit ? label(to, hit) : ''; }); })).catch(() => {});
  return el('div', { class: 'scroll' }, el('table', { class: 'records' }, el('thead', {}, el('tr', {}, columns.map((c) => el('th', { scope: 'col', class: def.fields[c]?.type === 'money' ? 'num' : null, text: head(c) })))), body));
}
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
async function exportCsv(entity) {
  const def = S.entities[entity], keys = ['id', 'created_at', ...Object.keys(def.fields)], rows = [];
  for (let offset = 0; ; offset += 500) { const r = await biz(`/${entity}?limit=500&offset=${offset}`); rows.push(...r.rows); if (r.rows.length < 500) break; }
  const text = [keys, ...rows.map((r) => keys.map((k) => (def.fields[k]?.type === 'money' && r[k] != null ? (r[k] / 100).toFixed(2) : r[k])))].map((l) => l.map(csvCell).join(',')).join('\r\n');
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })), download: `${entity}-${new Date().toISOString().slice(0, 10)}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function list(root, entity) {
  root.replaceChildren(wait());
  try { await load(); } catch (e) { return root.replaceChildren(oops(e)); }
  const def = S.entities[entity], box = el('div', {}, wait()), st = status(), say = sayer(st), PAGE = 50;
  let offset = 0, board = entity === 'enquiries' && localStorage.getItem('mb_board') !== 'off', run = 0;
  const q = el('input', { type: 'search', 'aria-label': `Search ${entity}`, placeholder: 'Search', oninput: () => { clearTimeout(q.t); q.t = setTimeout(() => { offset = 0; draw(); }, 250); } });
  const st8 = def.fields.status && el('select', { 'aria-label': `Filter by ${def.fields.status.label.toLowerCase()}`, onchange: () => { offset = 0; draw(); } }, el('option', { value: '', text: `Any ${def.fields.status.label.toLowerCase()}` }), def.fields.status.options.map((o) => el('option', { value: o, text: o })));
  const flip = entity === 'enquiries' && el('button', { class: 'mini', type: 'button', text: board ? 'Show as list' : 'Show as board', onclick: () => { board = !board; localStorage.setItem('mb_board', board ? 'on' : 'off'); flip.textContent = board ? 'Show as list' : 'Show as board'; st8.hidden = board; draw(); } });
  if (st8) st8.hidden = board;
  root.replaceChildren(el('div', { class: 'tools' }, q, st8, flip, el('button', { class: 'mini', type: 'button', text: 'Download CSV', onclick: () => exportCsv(entity).catch((e) => say(e.message, true)) }), !def.locked && el('a', { class: 'btn', href: href(entity, 'new'), text: `Add ${def.one}` })), st, box);

  async function draw() {
    const mine = ++run;
    try {
      if (board) {
        const { rows } = await biz(`/enquiries?limit=500&q=${encodeURIComponent(q.value)}`); if (mine !== run) return;
        return box.replaceChildren(el('div', { class: 'board', tabindex: 0, role: 'group', 'aria-label': 'Enquiries by stage' }, S.pipeline.map((stage) => { const mineOnly = rows.filter((r) => r.status === stage); return el('section', { class: 'lane' }, el('h3', {}, stage, el('span', { text: mineOnly.length })), mineOnly.map((r) => el('article', { class: 'chit' }, el('a', { href: href('enquiries', r.id), text: r.organisation || r.name }), el('p', { text: r.service }), r.budget && el('p', { class: 'hint', text: r.budget }), r.assigned_to && el('p', { class: 'hint', text: r.assigned_to }), el('select', { 'aria-label': `Stage for ${r.name}`, onchange: async (e) => { const to = e.target.value; e.target.disabled = true; try { await biz(`/enquiries/${r.id}`, { method: 'PATCH', body: { status: to } }); say(`${r.name} moved to ${to}.`); await draw(); } catch (err) { e.target.disabled = false; e.target.value = stage; say(err.message, true); } } }, S.pipeline.map((s) => el('option', { value: s, text: s, selected: s === stage })))))); })));
      }
      const { rows, total } = await biz(`/${entity}?limit=${PAGE}&offset=${offset}&q=${encodeURIComponent(q.value)}${st8?.value ? `&status=${encodeURIComponent(st8.value)}` : ''}`);
      if (mine !== run) return;
      if (!rows.length) return box.replaceChildren(el('p', { class: 'none', text: q.value || st8?.value ? 'Nothing matches.' : entity === 'payments' ? 'No payments yet. Create a payment link or record a transfer from an invoice.' : `Nothing here yet. Add ${an(def.one)} to start.` }));
      box.replaceChildren(table(entity, rows, def.columns), ...(total > PAGE ? [el('div', { class: 'pager' }, el('button', { class: 'mini', type: 'button', disabled: !offset, text: 'Newer', onclick: () => { offset -= PAGE; draw(); } }), el('span', { text: `${offset + 1} to ${offset + rows.length} of ${total}` }), el('button', { class: 'mini', type: 'button', disabled: offset + rows.length >= total, text: 'Older', onclick: () => { offset += PAGE; draw(); } }))] : []));
    } catch (e) { if (mine === run) box.replaceChildren(oops(e)); }
  }
  await draw();
}

function money(root, data) {
  const { row, received, payments } = data, balance = Math.max(0, row.amount - received), out = el('div', {}), st = status(), say = sayer(st);
  const link = async () => {
    const amount = Math.round(Number(amt.value) * 100);
    go.disabled = true;
    try { const r = await biz(`/invoices/${row.id}/payment-link`, { method: 'POST', body: { amount } }); const box = el('input', { readonly: true, value: r.url, 'aria-label': 'Payment link' }); out.replaceChildren(el('p', { text: r.mode === 'test' ? 'Test link. No real money moves.' : 'Send this link to the client.' }), el('div', { class: 'with-btn' }, box, el('button', { class: 'mini', type: 'button', text: 'Copy', onclick: async () => { try { await navigator.clipboard.writeText(r.url); say('Copied.'); } catch { box.select(); } } }))); } catch (e) { say(e.message, true); }
    go.disabled = false;
  };
  const amt = el('input', { id: 'pay-amt', type: 'number', min: 0.01, step: '0.01', value: balance / 100 }), go = el('button', { class: 'mini', type: 'button', text: 'Create payment link', onclick: link });
  const how = el('select', { id: 'pay-how' }, ['Bank transfer', 'Cash', 'Other'].map((x) => el('option', { text: x }))), refi = el('input', { id: 'pay-ref', maxlength: 80 }), onDay = el('input', { id: 'pay-on', type: 'date', value: new Date().toISOString().slice(0, 10) });
  const rec = el('button', { class: 'mini', type: 'button', text: 'Record payment', onclick: async () => { rec.disabled = true; try { await biz(`/invoices/${row.id}/payments`, { method: 'POST', body: { amount: Math.round(Number(amt.value) * 100), method: how.value, reference: refi.value, paid_at: onDay.value } }); await root.reload(); } catch (e) { say(e.message, true); rec.disabled = false; } } });
  const f = (l, i) => el('div', { class: 'field' }, el('label', { for: i.id, text: l }), i);
  return el('section', { class: 'panel' }, el('h2', { text: 'Payments' }),
    el('dl', { class: 'figures' }, [['Amount', row.amount], ['Received', received], ['Balance', balance]].map(([t, v]) => el('div', {}, el('dt', { text: t }), el('dd', {}, el('b', { text: naira(v, row.currency) }))))),
    payments.length ? table('payments', payments, ['reference', 'amount', 'method', 'status', 'paid_at']) : null,
    ...payments.filter((p) => p.status === 'Pending').map((p) => el('button', { class: 'mini', type: 'button', text: `Check ${p.reference.slice(0, 12)} with Paystack`, onclick: async (e) => { e.target.disabled = true; try { const r = await biz(`/payments/${p.id}/check`, { method: 'POST', body: {} }); if (r.status !== 'Pending') return root.reload(); say('Paystack has not received this payment yet.'); } catch (x) { say(x.message, true); } e.target.disabled = false; } })),
    balance > 0 && row.status !== 'Void' ? el('div', { class: 'pay' }, f('Amount to collect', amt), S.payments === 'off' ? el('p', { class: 'hint', text: 'Card links are off until a Paystack key is added to the server. You can still record transfers and cash.' }) : go, out, el('div', { class: 'edit grid' }, f('Paid by', how), f('Bank or receipt reference', refi), f('Date received', onDay)), rec) : null, st);
}
const clean = (n) => { [...n.childNodes].forEach((c) => c.nodeType === 3 && c.remove()); return n; };

export async function record(root, entity, rid, preset) {
  root.replaceChildren(wait());
  try { await load(); } catch (e) { return root.replaceChildren(oops(e)); }
  const def = S.entities[entity], back = el('a', { class: 'back', href: href(entity), text: `All ${{ portfolio: 'project stories', sponsorships: 'sponsorship' }[entity] || entity}` });
  if (rid === 'new') return root.replaceChildren(back, el('section', { class: 'panel' }, el('h2', { text: `Add ${an(def.one)}` }), recordForm(entity, null, preset, (r) => { location.hash = href(entity, r.id); })));
  let data; try { data = await biz(`/${entity}/${rid}`); } catch (e) { return root.replaceChildren(back, oops(e)); }
  root.reload = () => record(root, entity, rid);
  const { row, timeline } = data, st = status(), say = sayer(st);
  const note = el('textarea', { id: 'note', rows: 3, maxlength: 4000 });
  const addNote = el('form', { class: 'edit', onsubmit: async (e) => { e.preventDefault(); try { await biz(`/${entity}/${rid}/notes`, { method: 'POST', body: { body: note.value } }); await root.reload(); } catch (x) { say(x.message, true); } } }, el('div', { class: 'field' }, el('label', { for: 'note', text: 'Add a note' }), note), el('div', { class: 'edit-foot' }, el('button', { class: 'mini', text: 'Save note' }), st));
  const act = (text, fn) => el('button', { class: 'mini', type: 'button', text, onclick: async (e) => { e.target.disabled = true; try { await fn(); } catch (x) { say(x.message, true); e.target.disabled = false; } } });
  const go = (en, p) => { sessionStorage.setItem('mb_preset', JSON.stringify(p)); location.hash = href(en, 'new'); };
  const actions = {
    enquiries: () => [el('a', { class: 'mini', href: `mailto:${encodeURIComponent(row.email)}?subject=${encodeURIComponent('Your Mediablast enquiry')}`, text: 'Reply by email' }), act('Open client and project', async () => { const r = await biz(`/enquiries/${rid}/convert`, { method: 'POST', body: {} }); names.clear(); location.hash = href('projects', r.project.id); }), row.client_id && act('Write a quote', () => go('quotes', { client_id: row.client_id, enquiry_id: row.id, title: row.service }))],
    quotes: () => [row.deposit > 0 && act('Invoice the deposit', () => go('invoices', { client_id: row.client_id, title: `${row.title} (deposit)`, kind: 'Deposit', currency: row.currency, amount: row.deposit })), act('Invoice the balance', () => go('invoices', { client_id: row.client_id, title: row.title, kind: row.deposit > 0 ? 'Balance' : 'Full payment', currency: row.currency, amount: row.amount - (row.deposit || 0) }))],
    subscriptions: () => [act('Raise this period’s invoice', () => go('invoices', { client_id: row.client_id, title: row.plan, kind: 'Recurring', stream: row.kind === 'Membership' ? 'Membership' : 'Technology subscription', currency: row.currency, amount: row.amount }))],
    projects: () => [row.client_id && act('Raise an invoice', () => go('invoices', { client_id: row.client_id, project_id: row.id, title: row.title, currency: row.currency, amount: row.value }))],
    sponsorships: () => [safeUrl(row.agreement_url) && el('a', { class: 'mini', href: safeUrl(row.agreement_url), target: '_blank', rel: 'noopener', text: 'Open agreement' })],
  }[entity]?.() || [];
  const pic = safeUrl(row.artwork_url || row.logo_url || row.image_url);
  root.replaceChildren(back, el('div', { class: 'rec-head' }, el('h2', { text: label(entity, row) }), row.status && el('span', { class: `tag ${tone(row.status)}`, text: row.status })), el('div', { class: 'acts' }, actions), st,
    el('div', { class: 'rec' }, el('div', {}, el('section', { class: 'panel' }, el('h2', { text: 'Details' }), pic && el('img', { class: 'art', src: pic, alt: '' }), recordForm(entity, row, null, () => root.reload())), ...(data.payments ? [clean(money(root, data))] : [])),
      el('aside', { class: 'panel' }, el('h2', { text: 'Timeline' }), addNote, el('ol', { class: 'time' }, timeline.map((t) => el('li', { class: t.kind }, el('p', { text: t.body }), el('p', { class: 'hint', text: `${t.author}, ${when(t.created_at, true)}` }))))) ));
  clean(root);
  if (def.related) {
    const rel = el('section', { class: 'panel' }, el('h2', { text: 'Everything for this client' })); root.append(rel);
    const sets = await Promise.all(def.related.map((r) => biz(`/${r}?client_id=${rid}`).catch(() => ({ rows: [] }))));
    sets.forEach(({ rows }, i) => { const r = def.related[i]; if (rows.length) rel.append(el('h3', { text: cap(r) }), table(r, rows, S.entities[r].columns.filter((c) => c !== 'client_id').slice(0, 5))); });
    if (rel.children.length === 1) rel.append(el('p', { class: 'none', text: 'No projects, bookings or invoices yet.' }));
  }
  root.append(el('button', { class: 'mini danger', type: 'button', text: `Delete ${def.one}`, onclick: async () => { if (!await ask(`Delete this ${def.one}?`, `“${label(entity, row)}” will be removed. This can’t be undone.`, `Delete ${def.one}`)) return; try { await biz(`/${entity}/${rid}`, { method: 'DELETE' }); names.delete(entity); dirty.clear(); location.hash = href(entity); } catch (e) { say(e.message, true); st.scrollIntoView({ block: 'center' }); } } }));
}

const bars = (rows, fmt = String) => { const top = Math.max(...rows.map((r) => r[1]), 1); return el('ul', { class: 'bars' }, rows.map(([k, v]) => { const i = el('i'); i.style.width = `${(v / top) * 100}%`; return el('li', {}, el('span', { text: k }), el('span', { class: 'track', 'aria-hidden': 'true' }, i), el('b', { text: fmt(v) })); })); };
export async function overview(root) {
  root.replaceChildren(wait());
  try {
    const s = await biz('/summary');
    const cash = Object.entries(s.money).flatMap(([c, m]) => [[`Received this month`, naira(m.received, c)], ['Still owed', naira(m.outstanding, c)]]);
    root.replaceChildren(
      el('section', { class: 'panel' }, el('h2', { text: 'Enquiries by stage' }), bars(s.pipeline.map((p) => [p.stage, p.count])), el('a', { class: 'link', href: '#enquiries', text: 'Open enquiries' })),
      el('section', { class: 'panel' }, el('h2', { text: 'Needs attention' }), s.due.length ? el('ul', { class: 'lines' }, s.due.slice(0, 12).map((d) => el('li', {}, el('a', { href: href(d.type, d.id), text: d.title }), ` ${when(d.on)}`))) : el('p', { class: 'none', text: 'Nothing is due or overdue.' })),
      el('section', { class: 'panel' }, el('h2', { text: 'Money' }), cash.length ? el('dl', { class: 'figures' }, cash.map(([t, v]) => el('div', {}, el('dt', { text: t }), el('dd', {}, el('b', { text: v }))))) : el('p', { class: 'none', text: 'No invoices or payments yet.' })),
      el('section', { class: 'panel' }, el('h2', { text: 'Next bookings' }), s.bookings.length ? el('ul', { class: 'lines' }, s.bookings.map((b) => el('li', {}, el('a', { href: href('bookings', b.id), text: b.title }), ` ${when(b.starts_at, true)}`))) : el('p', { class: 'none', text: 'No upcoming bookings.' })));
  } catch (e) { root.replaceChildren(oops(e)); }
}
export async function reports(root) {
  root.replaceChildren(wait());
  try {
    const r = await biz('/reports'), money = Object.entries(r.revenue);
    root.replaceChildren(
      ...(money.length ? money.map(([c, m]) => el('section', { class: 'panel' }, el('h2', { text: `Money received, ${c}` }), el('h3', { text: 'By month' }), bars(Object.entries(m.months).sort().slice(-12).map(([k, v]) => [new Date(k + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), v]), (v) => naira(v, c)), el('h3', { text: 'By revenue stream' }), bars(Object.entries(m.streams).sort((a, b) => b[1] - a[1]), (v) => naira(v, c)))) : [el('section', { class: 'panel' }, el('h2', { text: 'Money received' }), el('p', { class: 'none', text: 'No payments yet. Only payments received are counted, never invoices sent.' }))]),
      el('section', { class: 'panel' }, el('h2', { text: `Enquiries (${r.enquiries.total})` }), r.enquiries.total ? bars(r.enquiries.byService) : el('p', { class: 'none', text: 'No enquiries yet.' })),
      el('section', { class: 'panel' }, el('h2', { text: 'Campaigns' }), el('p', { class: 'hint', text: 'A view is counted when half the advert has been on screen for a second. Repeat views and clicks from the same connection within 30 minutes are left out.' }), r.campaigns.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['Campaign', 'Advertiser', 'Views', 'Clicks', 'Click rate'].map((h, i) => el('th', { scope: 'col', class: i > 1 ? 'num' : null, text: h })))), el('tbody', {}, r.campaigns.map((c) => el('tr', {}, el('td', {}, el('a', { href: href('campaigns', c.id), text: c.title })), el('td', { text: c.advertiser }), el('td', { class: 'num', text: c.impressions.toLocaleString() }), el('td', { class: 'num', text: c.clicks.toLocaleString() }), el('td', { class: 'num', text: c.impressions ? `${((c.clicks / c.impressions) * 100).toFixed(1)}%` : 'None yet' })))))) : el('p', { class: 'none', text: 'No campaigns yet.' })));
  } catch (e) { root.replaceChildren(oops(e)); }
}
