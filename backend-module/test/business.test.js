import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import express from 'express';
import { businessRouter, storeFromEnv } from '../index.js';
import { memoryStore, supabaseStore } from '../store.js';
import { paystack } from '../payments.js';
import { validate } from '../schema.js';

const SECRET = 'sk_test_example';
const UA = { 'User-Agent': 'Mozilla/5.0 test' };
async function start(t, { limits = { forms: 1000 }, secret = SECRET } = {}) {
  const store = memoryStore(), bank = new Map(), calls = [];
  const fakePaystack = async (url, init) => {
    calls.push(url);
    const ok = (data) => new Response(JSON.stringify({ status: true, data }));
    if (url.endsWith('/initialize')) { const d = JSON.parse(init.body); bank.set(d.reference, { reference: d.reference, amount: d.amount, currency: d.currency, status: 'abandoned' }); return ok({ authorization_url: 'https://checkout.paystack.com/x', reference: d.reference }); }
    const hit = bank.get(decodeURIComponent(url.split('/').pop()));
    return hit ? ok(hit) : new Response('{"status":false}', { status: 404 });
  };
  const app = express();
  app.use('/api', businessRouter({ store, limits, provider: paystack({ secret, fetch: fakePaystack }), requireAuth: (q, s, n) => (q.get('authorization') === 'Bearer good' ? (q.admin = { email: 'ops@example.com' }, n()) : s.status(401).json({ error: 'no' })) }));
  app.use(express.json());
  app.post('/api/other', (q, s) => s.json(q.body));
  const srv = app.listen(0); await new Promise((r) => srv.once('listening', r)); t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}/api`;
  const call = async (method, path, body, headers = {}) => { const r = await fetch(base + path, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', ...UA, ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const txt = await r.text(); return { code: r.status, body: txt && r.headers.get('content-type')?.includes('json') ? JSON.parse(txt) : txt, headers: r.headers }; };
  const admin = (m, p, b) => call(m, '/admin/business' + p, b, { Authorization: 'Bearer good' });
  return { store, bank, calls, call, admin };
}
const enquiry = { name: 'Ada', email: 'ADA@example.com', service: 'Conference', division: 'livestream', message: 'Two days' };
const makeInvoice = async (a, amount = 100000) => { const c = (await a.admin('POST', '/clients', { name: 'Ada', email: 'ada@example.com' })).body; return (await a.admin('POST', '/invoices', { title: 'Stream', client_id: c.id, stream: 'Livestreaming', amount })).body; };

test('every admin route refuses a visitor', async (t) => {
  const a = await start(t);
  for (const [m, p] of [['GET', '/schema'], ['GET', '/summary'], ['GET', '/reports'], ['GET', '/viewing'], ['GET', '/enquiries'], ['POST', '/clients'], ['DELETE', '/clients/00000000-0000-0000-0000-000000000000'], ['POST', '/invoices/00000000-0000-0000-0000-000000000000/payments']]) assert.equal((await a.call(m, '/admin/business' + p, m === 'GET' ? undefined : {})).code, 401, p);
});
test('an enquiry arrives, cannot set internal fields, and moves along the pipeline', async (t) => {
  const a = await start(t);
  assert.equal((await a.call('POST', '/enquiries', { ...enquiry, status: 'Completed', assigned_to: 'me', evil: 1 })).code, 201);
  const row = (await a.admin('GET', '/enquiries')).body.rows[0];
  assert.equal(row.status, 'New Enquiry'); assert.equal(row.assigned_to, undefined); assert.equal(row.evil, undefined); assert.equal(row.email, 'ada@example.com');
  await a.admin('PATCH', `/enquiries/${row.id}`, { status: 'Under Review', assigned_to: 'Tunde' });
  await a.admin('POST', `/enquiries/${row.id}/notes`, { body: 'Called back' });
  const one = (await a.admin('GET', `/enquiries/${row.id}`)).body;
  assert.equal(one.row.status, 'Under Review');
  assert.ok(one.timeline.some((x) => x.body.includes('New Enquiry to Under Review') && x.author === 'ops@example.com'));
  assert.ok(one.timeline.some((x) => x.kind === 'note' && x.body === 'Called back'));
  const c = await a.admin('POST', `/enquiries/${row.id}/convert`, {});
  assert.equal(c.body.project.client_id, c.body.client.id);
  assert.equal((await a.admin('POST', `/enquiries/${row.id}/convert`, {})).body.client.id, c.body.client.id, 'client is reused');
});
test('bad enquiries, bots and floods', async (t) => {
  const a = await start(t, { limits: { forms: 4 } });
  const bad = await a.call('POST', '/enquiries', { name: '', email: 'x' });
  assert.equal(bad.code, 400); assert.deepEqual(Object.keys(bad.body.errors).sort(), ['email', 'message', 'name', 'service']);
  assert.equal((await a.call('POST', '/enquiries', { ...enquiry, _gotcha: 'x' })).code, 201);
  assert.equal((await a.admin('GET', '/enquiries')).body.total, 0);
  assert.equal((await a.call('POST', '/enquiries', '{bad')).code, 400);
  assert.equal((await a.call('POST', '/enquiries', enquiry)).code, 201);
  assert.equal((await a.call('POST', '/enquiries', enquiry)).code, 429);
});
test('newsletter does not reveal who is signed up', async (t) => {
  const a = await start(t);
  const x = await a.call('POST', '/newsletter', { email: 'a@example.com' }), y = await a.call('POST', '/newsletter', { email: 'A@example.com' });
  assert.deepEqual([x.code, x.body], [y.code, y.body]); assert.equal((await a.admin('GET', '/subscribers')).body.total, 1);
});
test('campaigns run only when active and in date, and count real visits once', async (t) => {
  const a = await start(t);
  const base = { title: 'Launch', advertiser: 'Acme', placement: 'home-banner', starts_on: '2020-01-01', ends_on: '2099-01-01' };
  assert.equal((await a.admin('POST', '/campaigns', { ...base, status: 'Active' })).code, 400, 'needs artwork');
  assert.equal((await a.admin('POST', '/campaigns', { ...base, destination_url: 'javascript:alert(1)' })).code, 400);
  const c = (await a.admin('POST', '/campaigns', { ...base, status: 'Active', artwork_url: 'https://e.com/a.png', destination_url: 'https://e.com/' })).body;
  await a.admin('POST', '/campaigns', { ...base, ends_on: '2020-02-01', status: 'Active', artwork_url: 'https://e.com/a.png', destination_url: 'https://e.com/' });
  const pub = (await a.call('GET', '/campaigns')).body;
  assert.equal(pub.length, 1); assert.equal(pub[0].value, undefined); assert.equal(pub[0].destination_url, undefined);
  for (let i = 0; i < 3; i++) await a.call('POST', `/campaigns/${c.id}/impression`);
  await a.call('POST', `/campaigns/${c.id}/impression`, undefined, { 'User-Agent': 'Googlebot' });
  const go = await a.call('GET', `/campaigns/${c.id}/click`);
  assert.equal(go.code, 302); assert.equal(go.headers.get('location'), 'https://e.com/');
  const r = (await a.admin('GET', '/reports')).body.campaigns.find((x) => x.id === c.id);
  assert.deepEqual([r.impressions, r.clicks], [1, 1]);
});
test('portfolio needs the client to agree', async (t) => {
  const a = await start(t);
  assert.equal((await a.admin('POST', '/portfolio', { title: 'X', type: 'software', summary: 'Y', publish: true })).code, 400);
  await a.admin('POST', '/portfolio', { title: 'X', type: 'software', summary: 'Y', publish: true, credit_confirmed: true });
  assert.equal((await a.call('GET', '/portfolio')).body.length, 1);
});
test('a payment counts only after Paystack verifies it, and only once', async (t) => {
  const a = await start(t), inv = await makeInvoice(a);
  assert.equal((await a.admin('PATCH', `/invoices/${inv.id}`, { status: 'Paid' })).code, 400, 'nobody can type "Paid"');
  assert.equal((await a.admin('POST', '/payments', { invoice_id: inv.id, amount: 1, reference: 'x' })).code, 405);
  const link = (await a.admin('POST', `/invoices/${inv.id}/payment-link`, { amount: 40000 })).body;
  assert.equal(link.mode, 'test');
  const hook = (sig, ref = link.reference) => { const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: 1 } }); return a.call('POST', '/payments/webhook/paystack', raw, { 'x-paystack-signature': sig ?? createHmac('sha512', SECRET).update(raw).digest('hex') }); };
  const read = async () => (await a.admin('GET', `/invoices/${inv.id}`)).body;
  assert.equal((await hook('00')).code, 401); assert.equal((await hook('')).code, 401);
  assert.equal((await hook()).code, 200); assert.equal((await read()).received, 0, 'signed, but Paystack says abandoned');
  a.bank.get(link.reference).status = 'success';
  await Promise.all([hook(), hook(), a.call('GET', `/payments/${link.reference}/status`)]);
  let v = await read(); assert.equal(v.received, 40000); assert.equal(v.row.status, 'Part paid');
  assert.equal(v.timeline.filter((x) => x.body.includes('received and verified')).length, 1);
  assert.equal((await a.admin('PATCH', `/invoices/${inv.id}`, { amount: 5 })).code, 409);
  assert.equal((await a.admin('DELETE', `/invoices/${inv.id}`)).code, 409);
  assert.equal((await a.admin('POST', `/invoices/${inv.id}/payments`, { method: 'Bank transfer', reference: 'GTB1', amount: 70000 })).code, 400, 'over the balance');
  assert.equal((await a.admin('POST', `/invoices/${inv.id}/payments`, { method: 'Bank transfer', reference: 'GTB1' })).code, 201);
  v = await read(); assert.equal(v.row.status, 'Paid'); assert.equal(v.received, 100000);
  assert.equal((await a.admin('POST', `/invoices/${inv.id}/payment-link`, {})).code, 400);
  const sum = (await a.admin('GET', '/summary')).body; assert.deepEqual(sum.money.NGN.outstanding ?? 0, 0);
  assert.equal((await a.admin('GET', '/reports')).body.revenue.NGN.streams.Livestreaming, 100000);
});
test('a short payment is refused and flagged', async (t) => {
  const a = await start(t), inv = await makeInvoice(a), link = (await a.admin('POST', `/invoices/${inv.id}/payment-link`, {})).body;
  Object.assign(a.bank.get(link.reference), { status: 'success', amount: 100 });
  assert.equal((await a.call('GET', `/payments/${link.reference}/status`)).code, 409);
  const v = (await a.admin('GET', `/invoices/${inv.id}`)).body; assert.equal(v.received, 0); assert.ok(v.timeline.some((x) => x.body.includes('does not match')));
});
test('payments are off without a key, and live keys need a switch', async (t) => {
  const a = await start(t, { secret: '' }), inv = await makeInvoice(a);
  assert.equal((await a.admin('POST', `/invoices/${inv.id}/payment-link`, {})).code, 503);
  assert.equal(paystack({ secret: 'sk_live_x' }).mode, 'off'); assert.equal(paystack({ secret: 'sk_live_x', allowLive: true }).mode, 'live');
});
test('the rest of the API still parses its own bodies', async (t) => { const a = await start(t); assert.deepEqual((await a.call('POST', '/other', { a: 1 })).body, { a: 1 }); });
test('validation keeps types honest', () => {
  assert.ok(validate('bookings', { title: 'x', starts_at: '2026-05-02T10:00', ends_at: '2026-05-01T10:00' }).errors.ends_at);
  assert.ok(validate('projects', { title: 'x', value: -1 }).errors.value); assert.ok(validate('projects', { title: 'x', value: 1.5 }).errors.value);
  assert.ok(validate('projects', { title: { $ne: 1 } }).errors.title); assert.ok(validate('projects', { title: 'x', due_on: '2026-02-31' }).errors.due_on);
  assert.ok(validate('clients', { name: 'x'.repeat(121) }).errors.name); assert.deepEqual(validate('clients', { name: 'x' }, { name: 'y' }).value, { name: 'x' });
});
test('production refuses to run without a real database', () => assert.throws(() => storeFromEnv({ NODE_ENV: 'production' }), /SUPABASE/));
test('Supabase requests keep search text inside its filter', async () => {
  let seen; const s = supabaseStore({ url: 'https://p.supabase.co/', key: 'sb_secret_x', fetch: async (u, i) => { seen = { u, i }; return new Response('[]', { headers: { 'content-range': '*/7' } }); } });
  const r = await s.list('clients', { q: 'a),id.eq.(1', search: ['name', 'email'], eq: { status: 'Active' } });
  assert.equal(r.total, 7); const or = new URL(seen.u).searchParams.get('or');
  assert.equal((or.match(/[()]/g) || []).length, 2); assert.equal(or.split(',').length, 2); assert.equal(new URL(seen.u).searchParams.get('status'), 'eq.Active');
  assert.equal(seen.i.headers.Authorization, undefined, 'new style keys are not sent as a bearer token');
});
