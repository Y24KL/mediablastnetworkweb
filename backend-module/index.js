import express from 'express';
import { ENTITIES, PIPELINE, REVENUE_STREAMS, validate } from './schema.js';
import { memoryStore, supabaseStore, all } from './store.js';
import { paystack, cashier, PaymentError } from './payments.js';

const DAY_MS = 864e5;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python/i;
// Campaign days follow Lagos time (UTC+1, no daylight saving).
const today = () => new Date(Date.now() + 36e5).toISOString().slice(0, 10);

/** Counts hits per key in memory. One server instance is assumed; use Redis if there are more. */
export function limiter({ max, windowMs }) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    if (hits.size > 20_000) for (const [k, h] of hits) if (h.until < now) hits.delete(k);
    if (hits.size > 50_000) hits.clear();
    let h = hits.get(key);
    if (!h || h.until < now) hits.set(key, h = { n: 0, until: now + windowMs });
    return ++h.n <= max;
  };
}
export const rateLimit = (opt) => { const ok = limiter(opt); return (req, res, next) => (ok(req.ip) ? next() : res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' })); };

export function storeFromEnv(env = process.env) {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) return supabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY });
  if (env.NODE_ENV === 'production') throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Business records are not kept on Render’s temporary disk.');
  return memoryStore({ file: env.BUSINESS_DEV_FILE });
}

/**
 * Mount before `app.use(express.json())`: the payment webhook needs the raw body.
 * requireAuth is the API's own middleware and must set req.admin.
 */
export function businessRouter({ requireAuth, store = storeFromEnv(), provider, callbackUrl = process.env.PAYMENT_CALLBACK_URL, limits = {} }) {
  if (typeof requireAuth !== 'function') throw new Error('requireAuth is needed');
  provider ||= paystack({ secret: process.env.PAYSTACK_SECRET_KEY, allowLive: process.env.PAYMENTS_LIVE === 'true' });
  const r = express.Router(), json = express.json({ limit: '64kb' });
  const log = (record_type, record_id, kind, body, author) => store.insert('activity', { record_type, record_id, kind, body: String(body).slice(0, 4000), author: author || 'Website' });
  const pay = cashier({ store, provider, callbackUrl, log });
  const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
  const uuid = (req, res, next) => (/^[0-9a-f-]{36}$/i.test(req.params.id) ? next() : res.status(404).json({ error: 'Not found.' }));

  /* ---------- Public ---------- */
  const formLimit = rateLimit({ max: limits.forms ?? 8, windowMs: 15 * 60e3 });
  r.post('/enquiries', formLimit, json, wrap(async (req, res) => {
    if (req.body?._gotcha) return res.status(201).json({ ok: true });
    // The visitor sets what they asked for, never the internal fields.
    const { status, assigned_to, next_step_on, client_id, ...body } = req.body || {};
    const { value, errors } = validate('enquiries', body);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Check the marked answers.', errors });
    const row = await store.insert('enquiries', value);
    await log('enquiries', row.id, 'change', 'Enquiry received from the website');
    res.status(201).json({ ok: true });
  }));

  r.post('/newsletter', formLimit, json, wrap(async (req, res) => {
    const { value, errors } = validate('subscribers', { email: req.body?.email, source: 'Website' });
    if (errors.email) return res.status(400).json({ error: errors.email });
    // Same answer either way, so the form cannot be used to test who is on the list.
    try { await store.insert('subscribers', value); } catch (e) { if (e.code !== 'duplicate') throw e; }
    res.status(201).json({ ok: true });
  }));

  const running = async () => { const d = today(); return (await all(store, 'campaigns', { eq: { status: 'Active' } })).filter((c) => c.starts_on <= d && c.ends_on >= d && c.artwork_url && c.destination_url); };
  r.get('/campaigns', wrap(async (req, res) => {
    res.set('Cache-Control', 'public, max-age=60');
    res.json((await running()).map(({ id, title, advertiser, artwork_url, placement }) => ({ id, title, advertiser, artwork_url, placement })));
  }));
  // One view and one click per visitor per campaign in half an hour. Addresses are never stored.
  const once = limiter({ max: 1, windowMs: 30 * 60e3 });
  const count = async (req, id, kind) => { if (!BOT.test(req.get('user-agent') || 'bot') && once(`${kind}:${id}:${req.ip}`)) await store.bump(id, kind); };
  r.post('/campaigns/:id/impression', uuid, wrap(async (req, res) => {
    if ((await running()).some((c) => c.id === req.params.id)) await count(req, req.params.id, 'impressions');
    res.status(204).end();
  }));
  r.get('/campaigns/:id/click', uuid, wrap(async (req, res) => {
    const c = (await running()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'This campaign has ended.' });
    await count(req, c.id, 'clicks').catch(() => {});
    res.set('Cache-Control', 'no-store').redirect(302, c.destination_url);
  }));

  r.get('/portfolio', wrap(async (req, res) => {
    const rows = await all(store, 'portfolio', { eq: { publish: true } });
    res.set('Cache-Control', 'public, max-age=300').json(rows.filter((p) => p.credit_confirmed).map(({ id, title, type, summary, role, tech, image_url, url, youtube }) => ({ id, title, type, summary, role, tech, image_url, url, youtube })));
  }));

  r.post('/payments/webhook/paystack', express.raw({ type: () => true, limit: '256kb' }), wrap(async (req, res) => {
    if (!provider.signed(req.body, req.get('x-paystack-signature'))) return res.status(401).end();
    let event; try { event = JSON.parse(req.body); } catch { return res.status(400).end(); }
    // The signed event only says where to look. The amount comes from the verify call.
    if (event.event === 'charge.success' && typeof event.data?.reference === 'string') {
      try { await pay.confirm(event.data.reference); } catch (e) { if (e.status !== 409) throw e; }
    }
    res.status(200).end();
  }));
  r.get('/payments/:reference/status', rateLimit({ max: 30, windowMs: 10 * 60e3 }), wrap(async (req, res) => {
    if (!/^MBN-[0-9a-f]{24}$/.test(req.params.reference)) return res.status(404).json({ error: 'We can’t find that payment.' });
    const p = await pay.confirm(req.params.reference);
    if (!p) return res.status(404).json({ error: 'We can’t find that payment.' });
    res.set('Cache-Control', 'no-store').json({ status: p.status, amount: Number(p.amount), currency: p.currency, reference: p.reference });
  }));

  /* ---------- Admin: everything below needs a valid login ---------- */
  const admin = express.Router();
  admin.use(requireAuth, json);
  const who = (req) => req.admin?.email || 'Admin';
  const entity = (req, res, next) => (Object.hasOwn(ENTITIES, req.params.entity) ? (req.def = ENTITIES[req.params.entity], next()) : res.status(404).json({ error: 'Not found.' }));
  const editable = (req, res, next) => (req.def.locked ? res.status(405).json({ error: 'Payments are recorded from their invoice.' }) : next());

  admin.get('/schema', (req, res) => res.json({ entities: ENTITIES, pipeline: PIPELINE, streams: REVENUE_STREAMS, payments: provider.mode, storage: store.kind }));

  admin.get('/summary', wrap(async (req, res) => {
    const d = today(), soon = new Date(Date.now() + 45 * DAY_MS).toISOString().slice(0, 10), now = new Date().toISOString();
    const [enquiries, invoices, payments, sponsors, campaigns, bookings, subs, projects] = await Promise.all(['enquiries', 'invoices', 'payments', 'sponsorships', 'campaigns', 'bookings', 'subscriptions', 'projects'].map((t) => all(store, t)));
    const got = payments.filter((p) => p.status === 'Received'), sum = {};
    const add = (cur, key, n) => { (sum[cur] ||= { received: 0, outstanding: 0 })[key] += n; };
    got.filter((p) => (p.paid_at || '').startsWith(d.slice(0, 7))).forEach((p) => add(p.currency, 'received', Number(p.amount)));
    invoices.filter((i) => ['Sent', 'Part paid'].includes(i.status)).forEach((i) => add(i.currency, 'outstanding', Number(i.amount) - got.filter((p) => p.invoice_id === i.id).reduce((n, p) => n + Number(p.amount), 0)));
    const due = [
      ...enquiries.filter((e) => e.next_step_on && e.next_step_on <= d && e.status !== 'Completed').map((e) => ({ type: 'enquiries', id: e.id, title: `Reply to ${e.name}`, on: e.next_step_on })),
      ...invoices.filter((i) => ['Sent', 'Part paid'].includes(i.status) && i.due_on && i.due_on < d).map((i) => ({ type: 'invoices', id: i.id, title: `${i.number} is overdue`, on: i.due_on })),
      ...sponsors.filter((s) => s.renewal_on && s.renewal_on <= soon && ['Agreed', 'Active'].includes(s.status)).map((s) => ({ type: 'sponsorships', id: s.id, title: `Renew ${s.sponsor}`, on: s.renewal_on })),
      ...subs.filter((s) => s.status === 'Active' && s.next_billing_on && s.next_billing_on <= d).map((s) => ({ type: 'subscriptions', id: s.id, title: `Invoice ${s.plan}`, on: s.next_billing_on })),
      ...projects.filter((p) => p.due_on && p.due_on < d && !['Completed', 'Cancelled'].includes(p.status)).map((p) => ({ type: 'projects', id: p.id, title: `${p.title} is past its date`, on: p.due_on })),
    ].sort((a, b) => a.on.localeCompare(b.on));
    res.json({
      pipeline: PIPELINE.map((stage) => ({ stage, count: enquiries.filter((e) => e.status === stage).length })), money: sum, due,
      bookings: bookings.filter((b) => b.starts_at >= now && b.status !== 'Cancelled').sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 5).map(({ id, title, starts_at, location, status }) => ({ id, title, starts_at, location, status })),
      active: { campaigns: campaigns.filter((c) => c.status === 'Active' && c.starts_on <= d && c.ends_on >= d).length, sponsorships: sponsors.filter((s) => s.status === 'Active').length, subscriptions: subs.filter((s) => s.status === 'Active').length },
    });
  }));

  admin.get('/reports', wrap(async (req, res) => {
    const [enquiries, invoices, payments, campaigns, stats] = await Promise.all([all(store, 'enquiries'), all(store, 'invoices'), all(store, 'payments', { eq: { status: 'Received' } }), all(store, 'campaigns'), all(store, 'campaign_stats', { order: 'day' })]);
    const inv = new Map(invoices.map((i) => [i.id, i])), revenue = {};
    for (const p of payments) { const m = (p.paid_at || p.created_at).slice(0, 7), s = inv.get(p.invoice_id)?.stream || 'Other', c = ((revenue[p.currency] ||= { months: {}, streams: {} })); c.months[m] = (c.months[m] || 0) + Number(p.amount); c.streams[s] = (c.streams[s] || 0) + Number(p.amount); }
    const tally = (k) => Object.entries(enquiries.reduce((o, e) => ({ ...o, [e[k]]: (o[e[k]] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
    res.json({ revenue, enquiries: { total: enquiries.length, byDivision: tally('division'), byService: tally('service') }, campaigns: campaigns.map((c) => { const s = stats.filter((x) => x.campaign_id === c.id), n = (k) => s.reduce((t, x) => t + Number(x[k]), 0); return { id: c.id, title: c.title, advertiser: c.advertiser, impressions: n('impressions'), clicks: n('clicks') }; }) });
  }));

  // Viewer names are personal data, so they are read here with the server key and not from the browser.
  admin.get('/viewing', wrap(async (req, res) => {
    const { rows: sessions } = await store.list('stream_sessions', { order: 'started_at', limit: 11 });
    const viewers = sessions[0] ? await all(store, 'stream_viewers', { eq: { session_id: sessions[0].id }, order: 'joined_at' }) : [];
    res.json({ sessions, viewers });
  }));

  admin.post('/invoices/:id/payment-link', uuid, wrap(async (req, res) => res.status(201).json(await pay.link(req.params.id, req.body?.amount, who(req)))));
  admin.post('/invoices/:id/payments', uuid, wrap(async (req, res) => res.status(201).json(await pay.record(req.params.id, req.body || {}, who(req)))));
  admin.post('/payments/:id/check', uuid, wrap(async (req, res) => {
    const p = await store.get('payments', req.params.id);
    if (!p) return res.status(404).json({ error: 'Not found.' });
    res.json(await pay.confirm(p.reference) || p);
  }));
  admin.post('/enquiries/:id/convert', uuid, wrap(async (req, res) => {
    const e = await store.get('enquiries', req.params.id);
    if (!e) return res.status(404).json({ error: 'Not found.' });
    let client = e.client_id && await store.get('clients', e.client_id);
    client ||= (await store.list('clients', { eq: { email: e.email }, limit: 1 })).rows[0];
    client ||= await store.insert('clients', { name: e.name, organisation: e.organisation ?? null, email: e.email, phone: e.phone ?? null, status: 'Active' });
    const project = await store.insert('projects', { title: `${e.service} for ${e.organisation || e.name}`.slice(0, 160), client_id: client.id, division: e.division, status: 'Planned', due_on: e.date ?? null, currency: 'NGN', assigned_to: e.assigned_to ?? null, description: e.message });
    await store.update('enquiries', e.id, { client_id: client.id });
    await log('enquiries', e.id, 'change', `Opened a project: ${project.title}`, who(req));
    await log('projects', project.id, 'change', `Opened from an enquiry by ${e.name}`, who(req));
    res.status(201).json({ client, project });
  }));

  admin.get('/:entity', entity, wrap(async (req, res) => {
    const { q, limit, offset } = req.query, eq = {};
    for (const [k, f] of Object.entries(req.def.fields)) if (typeof req.query[k] === 'string' && ['enum', 'ref'].includes(f.type)) { if (f.type === 'ref' ? !/^[0-9a-f-]{36}$/i.test(req.query[k]) : !f.options.includes(req.query[k])) return res.status(400).json({ error: 'Unknown filter.' }); eq[k] = req.query[k]; }
    res.json(await store.list(req.params.entity, { eq, q: typeof q === 'string' ? q.slice(0, 100) : '', search: req.def.search, order: req.def.order || 'created_at', limit: Math.min(Math.max(Number(limit) || 50, 1), 500), offset: Math.max(Number(offset) || 0, 0) }));
  }));
  admin.post('/:entity', entity, editable, wrap(async (req, res) => {
    const { value, errors } = validate(req.params.entity, req.body);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Check the marked answers.', errors });
    const row = await store.insert(req.params.entity, value);
    await log(req.params.entity, row.id, 'change', 'Created', who(req));
    res.status(201).json(row);
  }));
  admin.get('/:entity/:id', entity, uuid, wrap(async (req, res) => {
    const row = await store.get(req.params.entity, req.params.id);
    if (!row) return res.status(404).json({ error: 'That record no longer exists.' });
    const timeline = await all(store, 'activity', { eq: { record_type: req.params.entity, record_id: row.id } });
    const extra = req.params.entity === 'invoices' ? { received: await pay.received(row.id), payments: await all(store, 'payments', { eq: { invoice_id: row.id } }) } : {};
    res.json({ row, timeline, ...extra });
  }));
  admin.patch('/:entity/:id', entity, uuid, editable, wrap(async (req, res) => {
    const old = await store.get(req.params.entity, req.params.id);
    if (!old) return res.status(404).json({ error: 'That record no longer exists.' });
    const { value, errors } = validate(req.params.entity, req.body, old);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Check the marked answers.', errors });
    const same = (f, a, b) => (f.type === 'datetime' && a && b ? +new Date(a) === +new Date(b) : f.type === 'money' && a != null && b != null ? Number(a) === Number(b) : (a ?? null) === (b ?? null));
    const changed = Object.keys(value).filter((k) => !same(req.def.fields[k], old[k], value[k]));
    if (!changed.length) return res.json(old);
    // Once money has arrived, the sum it was paid against must stay put.
    if (req.params.entity === 'invoices' && changed.some((k) => ['amount', 'currency', 'client_id'].includes(k)) && await pay.received(old.id) > 0) return res.status(409).json({ error: 'Payments have been received, so the amount, currency and client can’t change. Raise a second invoice for the difference.' });
    const row = await store.update(req.params.entity, old.id, Object.fromEntries(changed.map((k) => [k, value[k]])));
    await log(req.params.entity, old.id, 'change', changed.map((k) => { const f = req.def.fields[k]; return f.type === 'enum' ? `${f.label}: ${old[k] || 'none'} to ${value[k]}` : `${f.label} updated`; }).join('. '), who(req));
    res.json(row);
  }));
  admin.delete('/:entity/:id', entity, uuid, editable, wrap(async (req, res) => {
    if (req.params.entity === 'invoices' && (await store.list('payments', { eq: { invoice_id: req.params.id }, limit: 1 })).total) return res.status(409).json({ error: 'This invoice has payments, so it stays on record. Mark it void instead.' });
    if (!await store.remove(req.params.entity, req.params.id)) return res.status(404).json({ error: 'That record no longer exists.' });
    await log(req.params.entity, req.params.id, 'change', 'Deleted', who(req));
    res.status(204).end();
  }));
  admin.post('/:entity/:id/notes', entity, uuid, wrap(async (req, res) => {
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: 'Write a note first.' });
    if (!await store.get(req.params.entity, req.params.id)) return res.status(404).json({ error: 'That record no longer exists.' });
    res.status(201).json(await log(req.params.entity, req.params.id, 'note', body, who(req)));
  }));
  r.use('/admin/business', admin);

  r.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.message });
    if (err.code === 'duplicate') return res.status(409).json({ error: 'That one is already on record.' });
    if (err.code === 'in_use') return res.status(409).json({ error: 'Other records use this one, so it can’t be deleted.' });
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(err.status).json({ error: 'The request could not be read.' });
    console.error('[business]', req.method, req.path, err.message); // no request bodies in the logs
    res.status(500).json({ error: 'Something went wrong on the server. Try again.' });
  });
  return r;
}
