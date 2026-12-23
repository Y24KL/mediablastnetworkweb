// Business records: reads, writes, summaries and the timeline. business.js asks for "/clients/ID" and so on.
import { call, rpc, session } from './api.js?v=fc440aa1';
import { ENTITIES, PIPELINE, validate } from './schema.js?v=fc440aa1';
const DAY_MS = 864e5, UUID = /^[0-9a-f-]{36}$/i, WANT = { Prefer: 'return=representation' };
const today = () => new Date(Date.now() + 36e5).toISOString().slice(0, 10); // Lagos, UTC+1 all year
const fail = (text, errors) => Object.assign(new Error(text), { errors });
const GONE = 'That record no longer exists.';

const eqs = (o) => Object.entries(o).map(([k, v]) => `${k}=eq.${encodeURIComponent(v)}`);
async function rows(table, { eq = {}, q, search = [], order = 'created_at', limit = 50, offset = 0 } = {}) {
  const p = ['select=*', ...eqs(eq), `order=${order}.desc.nullslast${table === 'campaign_stats' ? '' : ',id.desc'}`, `limit=${limit}`, `offset=${offset}`];
  const s = q?.replace(/[,()*%\\":]/g, ' ').trim(); // characters with meaning in a filter
  if (s && search.length) p.push('or=' + encodeURIComponent(`(${search.map((c) => `${c}.ilike.*${s}*`).join(',')})`));
  const { data, total } = await call(`/rest/v1/${table}?${p.join('&')}`, { headers: { Prefer: 'count=exact' } });
  return { rows: data || [], total };
}
async function all(table, opt = {}) { const out = []; for (let offset = 0; ; offset += 500) { const r = await rows(table, { ...opt, limit: 500, offset }); out.push(...r.rows); if (r.rows.length < 500) return out; } }
const one = async (table, id) => (UUID.test(id) && (await rows(table, { eq: { id }, limit: 1 })).rows[0]) || null;
const insert = async (table, body) => (await call(`/rest/v1/${table}`, { method: 'POST', body, headers: WANT })).data[0];
const update = async (table, id, body) => (await call(`/rest/v1/${table}?id=eq.${id}`, { method: 'PATCH', body, headers: WANT })).data[0];
const log = (record_type, record_id, kind, body) => insert('activity', { record_type, record_id, kind, body: String(body).slice(0, 4000), author: session()?.email || 'Admin' });

/** Card payments run in a separate Supabase function, because they need a secret key. */
async function paystack(body, timeout) {
  try { return (await call('/functions/v1/paystack', { method: 'POST', body, timeout })).data; } catch (e) { throw e.status === 404 && /refused/.test(e.message) ? new Error('Card payments are not set up yet.') : e; }
}
let mode; export const paymentsMode = () => (mode ||= paystack({ action: 'mode' }, 8000).then((r) => r.mode, () => 'off'));

const received = (list) => list.filter((p) => p.status === 'Received').reduce((n, p) => n + Number(p.amount), 0);
const same = (f, a, b) => (f.type === 'datetime' && a && b ? +new Date(a) === +new Date(b) : f.type === 'money' && a != null && b != null ? Number(a) === Number(b) : (a ?? null) === (b ?? null));

async function summary() {
  const d = today(), soon = new Date(Date.now() + 45 * DAY_MS).toISOString().slice(0, 10), now = Date.now();
  const [enquiries, invoices, payments, sponsors, bookings, subs, projects] = await Promise.all(['enquiries', 'invoices', 'payments', 'sponsorships', 'bookings', 'subscriptions', 'projects'].map((t) => all(t)));
  const money = {}, add = (cur, key, n) => { (money[cur] ||= { received: 0, outstanding: 0 })[key] += n; };
  payments.filter((p) => p.status === 'Received' && (p.paid_at || '').startsWith(d.slice(0, 7))).forEach((p) => add(p.currency, 'received', Number(p.amount)));
  const owed = invoices.filter((i) => ['Sent', 'Part paid'].includes(i.status));
  owed.forEach((i) => add(i.currency, 'outstanding', Number(i.amount) - received(payments.filter((p) => p.invoice_id === i.id))));
  const due = [
    ...enquiries.filter((e) => e.next_step_on && e.next_step_on <= d && e.status !== 'Completed').map((e) => ({ type: 'enquiries', id: e.id, title: `Reply to ${e.name}`, on: e.next_step_on })),
    ...owed.filter((i) => i.due_on && i.due_on < d).map((i) => ({ type: 'invoices', id: i.id, title: `${i.number} is overdue`, on: i.due_on })),
    ...sponsors.filter((s) => s.renewal_on && s.renewal_on <= soon && ['Agreed', 'Active'].includes(s.status)).map((s) => ({ type: 'sponsorships', id: s.id, title: `Renew ${s.sponsor}`, on: s.renewal_on })),
    ...subs.filter((s) => s.status === 'Active' && s.next_billing_on && s.next_billing_on <= d).map((s) => ({ type: 'subscriptions', id: s.id, title: `Invoice ${s.plan}`, on: s.next_billing_on })),
    ...projects.filter((p) => p.due_on && p.due_on < d && !['Completed', 'Cancelled'].includes(p.status)).map((p) => ({ type: 'projects', id: p.id, title: `${p.title} is past its date`, on: p.due_on })),
  ].sort((a, b) => a.on.localeCompare(b.on));
  return { pipeline: PIPELINE.map((stage) => ({ stage, count: enquiries.filter((e) => e.status === stage).length })), money, due, bookings: bookings.filter((b) => +new Date(b.starts_at) >= now && b.status !== 'Cancelled').sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)).slice(0, 5) };
}
async function reports() {
  const [enquiries, invoices, payments, campaigns, stats] = await Promise.all([all('enquiries'), all('invoices'), all('payments', { eq: { status: 'Received' } }), all('campaigns'), all('campaign_stats', { order: 'day' })]);
  const inv = new Map(invoices.map((i) => [i.id, i])), revenue = {};
  for (const p of payments) { const m = (p.paid_at || p.created_at).slice(0, 7), s = inv.get(p.invoice_id)?.stream || 'Other', c = (revenue[p.currency] ||= { months: {}, streams: {} }); c.months[m] = (c.months[m] || 0) + Number(p.amount); c.streams[s] = (c.streams[s] || 0) + Number(p.amount); }
  const tally = (k) => Object.entries(enquiries.reduce((o, e) => ({ ...o, [e[k]]: (o[e[k]] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  return { revenue, enquiries: { total: enquiries.length, byDivision: tally('division'), byService: tally('service') }, campaigns: campaigns.map((c) => { const s = stats.filter((x) => x.campaign_id === c.id), n = (k) => s.reduce((t, x) => t + Number(x[k]), 0); return { id: c.id, title: c.title, advertiser: c.advertiser, impressions: n('impressions'), clicks: n('clicks') }; }) };
}
async function viewing() {
  const { rows: sessions } = await rows('stream_sessions', { order: 'started_at', limit: 11 });
  return { sessions, viewers: sessions[0] ? await all('stream_viewers', { eq: { session_id: sessions[0].id }, order: 'joined_at' }) : [] };
}
async function convert(id) {
  const e = await one('enquiries', id); if (!e) throw fail(GONE);
  let client = e.client_id && await one('clients', e.client_id);
  client ||= (await rows('clients', { eq: { email: e.email }, limit: 1 })).rows[0];
  client ||= await insert('clients', { name: e.name, organisation: e.organisation, email: e.email, phone: e.phone, status: 'Active' });
  const project = await insert('projects', { title: `${e.service} for ${e.organisation || e.name}`.slice(0, 160), client_id: client.id, division: e.division, status: 'Planned', due_on: e.date, currency: 'NGN', assigned_to: e.assigned_to, description: e.message });
  await update('enquiries', id, { client_id: client.id });
  await log('enquiries', id, 'change', `Opened a project: ${project.title}`); await log('projects', project.id, 'change', `Opened from an enquiry by ${e.name}`);
  return { client, project };
}
async function save(entity, id, body) {
  const def = ENTITIES[entity], old = id && await one(entity, id);
  if (id && !old) throw fail(GONE);
  const { value, errors } = validate(entity, body, old);
  if (Object.keys(errors).length) throw fail('Check the marked answers.', errors);
  if (!old) { const row = await insert(entity, value); await log(entity, row.id, 'change', 'Created'); return row; }
  const changed = Object.keys(value).filter((k) => !same(def.fields[k], old[k], value[k]));
  if (!changed.length) return old;
  const row = await update(entity, id, Object.fromEntries(changed.map((k) => [k, value[k]]))); if (!row) throw fail(GONE);
  await log(entity, id, 'change', changed.map((k) => { const f = def.fields[k]; return f.type === 'enum' ? `${f.label}: ${old[k] || 'none'} to ${value[k]}` : `${f.label} updated`; }).join('. '));
  return row;
}

export async function biz(path, { method = 'GET', body } = {}) {
  const [route, query] = path.split('?'), [, entity, id, action] = route.split('/'), q = Object.fromEntries(new URLSearchParams(query));
  if (entity === 'summary') return summary();
  if (entity === 'reports') return reports();
  if (entity === 'viewing') return viewing();
  const def = ENTITIES[entity]; if (!def || (id && !UUID.test(id))) throw fail('Not found.');
  if (action === 'convert') return convert(id);
  if (action === 'payment-link') return paystack({ action: 'link', invoice: id, amount: body.amount });
  if (action === 'check') return paystack({ action: 'check', payment: id });
  if (action === 'payments') return rpc('record_payment', { p_invoice: id, p_amount: body.amount, p_method: body.method, p_reference: body.reference, p_paid_on: body.paid_at || null });
  if (action === 'notes') { const t = String(body?.body || '').trim(); if (!t) throw fail('Write a note first.'); return log(entity, id, 'note', t); }
  if (method !== 'GET' && def.locked) throw fail('Payments are recorded from their invoice.');
  if (method === 'POST' || method === 'PATCH') return save(entity, id, body);
  if (method === 'DELETE') {
    if (entity === 'invoices' && (await rows('payments', { eq: { invoice_id: id }, limit: 1 })).total) throw fail('This invoice has payments, so it stays on record. Mark it void instead.');
    if (!(await call(`/rest/v1/${entity}?id=eq.${id}`, { method: 'DELETE', headers: WANT })).data?.length) throw fail(GONE);
    await log(entity, id, 'change', 'Deleted'); return null;
  }
  if (id) {
    const row = await one(entity, id); if (!row) throw fail(GONE);
    const [timeline, payments] = await Promise.all([all('activity', { eq: { record_type: entity, record_id: id } }), entity === 'invoices' ? all('payments', { eq: { invoice_id: id } }) : null]);
    return { row, timeline, ...(payments ? { payments, received: received(payments) } : {}) };
  }
  const eq = Object.fromEntries(Object.entries(def.fields).filter(([k, f]) => q[k] && ['enum', 'ref'].includes(f.type)).map(([k]) => [k, q[k]]));
  return rows(entity, { eq, q: (q.q || '').slice(0, 100), search: def.search, order: def.order, limit: Number(q.limit) || 50, offset: Number(q.offset) || 0 });
}
