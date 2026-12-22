import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createHmac } from 'node:crypto'; import { startDb, jwt } from './db.mjs'; import { handle } from '../functions/paystack/index.ts';
let d, env; const bank = new Map(); const SECRET = 'sk_test_example';
before(async () => { d = await startDb(); env = { SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: jwt('service_role'), SUPABASE_ANON_KEY: 'x', PAYSTACK_SECRET_KEY: SECRET, PAYMENT_CALLBACK_URL: 'https://site/payment.html' }; }); after(() => d.stop());
// Paystack is a stand-in. The database is real.
const net = async (url, init) => {
  if (url.startsWith('http://sb/rest/v1')) return fetch(url.replace('http://sb/rest/v1', d.url), { ...init, headers: init.headers });
  const ok = (data) => new Response(JSON.stringify({ status: true, data }));
  if (url.endsWith('/initialize')) { const b = JSON.parse(init.body); bank.set(b.reference, { reference: b.reference, amount: b.amount, currency: b.currency, status: 'abandoned' }); return ok({ authorization_url: 'https://checkout.paystack.com/x' }); }
  const hit = bank.get(url.split('/').pop()); return hit ? ok(hit) : new Response('{"status":false}', { status: 404 });
};
const call = async (body, headers = {}, e = env) => { const r = await handle(new Request('http://fn', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), e, net), t = await r.text(); return { code: r.status, body: t ? JSON.parse(t) : null }; };
const as = (t) => ({ authorization: `Bearer ${t}` });
const invoice = async (amount = 100000) => { const c = (await d.call(d.owner, 'clients', { method: 'POST', body: { name: 'A', email: 'a@example.com' } })).body[0]; return (await d.call(d.owner, 'invoices', { method: 'POST', body: { title: 'S', client_id: c.id, kind: 'Deposit', stream: 'Livestreaming', amount } })).body[0]; };
const state = async (i) => (await d.call(d.owner, `invoices?id=eq.${i.id}`)).body[0].status;

test('only admins make links, and the key decides the mode', async () => {
  const i = await invoice(); for (const h of [{}, as('junk'), as(d.stranger)]) assert.equal((await call({ action: 'link', invoice: i.id }, h)).code, 401);
  assert.equal((await call({ action: 'mode' }, as(d.owner))).body.mode, 'test'); assert.equal((await call({ action: 'mode' }, as(d.owner), { ...env, PAYSTACK_SECRET_KEY: 'sk_live_x' })).body.mode, 'off'); assert.equal((await call({ action: 'link', invoice: i.id }, as(d.owner), { ...env, PAYSTACK_SECRET_KEY: '' })).code, 503);
});
test('paid only when Paystack confirms, once, for the right amount', async () => {
  const i = await invoice(), l = await call({ action: 'link', invoice: i.id }, as(d.owner)); assert.equal(l.code, 201); const ref = l.body.reference; assert.equal(await state(i), 'Sent');
  assert.equal((await call({ action: 'status', reference: ref })).body.status, 'Pending');
  const hook = JSON.stringify({ event: 'charge.success', data: { reference: ref } }), sign = (s) => ({ 'x-paystack-signature': createHmac('sha512', s).update(hook).digest('hex') });
  assert.equal((await call(hook, sign('wrong'))).code, 401); assert.equal((await call(hook, { 'x-paystack-signature': '' })).code, 401);
  await call(hook, sign(SECRET)); assert.equal(await state(i), 'Sent', 'a webhook alone proves nothing');
  Object.assign(bank.get(ref), { status: 'success', amount: 5 }); assert.equal((await call({ action: 'status', reference: ref })).code, 409); assert.equal(await state(i), 'Sent');
  bank.get(ref).amount = 100000; await Promise.all([call(hook, sign(SECRET)), call(hook, sign(SECRET)), call({ action: 'status', reference: ref })]); assert.equal(await state(i), 'Paid');
  assert.equal((await d.call(d.owner, `activity?record_id=eq.${i.id}&body=like.*received%20and*`)).body.length, 1); assert.match((await call({ action: 'link', invoice: i.id }, as(d.owner))).body.error, /already paid/);
});
test('part payments and bad requests', async () => {
  const i = await invoice(), link = (b) => call({ action: 'link', invoice: i.id, ...b }, as(d.owner)); for (const n of [0, -1, 1.5, 'x', 100001]) assert.equal((await link({ amount: n })).code, 400);
  const r = (await link({ amount: 40000 })).body.reference; bank.get(r).status = 'success'; await call({ action: 'status', reference: r }); assert.equal(await state(i), 'Part paid');
  assert.equal((await call({ action: 'status', reference: 'MBN-' + '0'.repeat(24) })).code, 404); assert.equal((await call({ action: 'status', reference: 'x' })).code, 404); assert.equal((await call('{bad')).code, 400);
});
