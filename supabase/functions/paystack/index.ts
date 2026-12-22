// Card payments through Paystack, as a Supabase Edge Function. The secret key lives here and nowhere else.
// Deploy as "paystack" with "Verify JWT" OFF (Paystack cannot sign in; every route below checks its caller itself).
// Secrets: PAYSTACK_SECRET_KEY, PAYMENT_CALLBACK_URL, and PAYMENTS_LIVE=true only after testing with an sk_test_ key.
const API = 'https://api.paystack.co', REF = /^MBN-[0-9a-f]{24}$/, UUID = /^[0-9a-f-]{36}$/i;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
class Refuse extends Error { status; constructor(message, status = 400) { super(message); this.status = status; } }
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function handle(req, env, f = fetch) {
  const secret = env.PAYSTACK_SECRET_KEY || '', live = secret.startsWith('sk_live_'), ready = !!secret && (!live || env.PAYMENTS_LIVE === 'true'), mode = !ready ? 'off' : live ? 'live' : 'test';
  const reply = (body, status = 200) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  const db = async (path, { method = 'GET', body } = {}) => {
    const r = await f(`${env.SUPABASE_URL}/rest/v1/${path}`, { method, headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`database ${r.status}`);
    return r.json();
  };
  const paystack = async (path, body) => {
    if (!ready) throw new Refuse(live ? 'Live payments are switched off. Set PAYMENTS_LIVE to true after testing.' : 'Paystack is not set up yet.', 503);
    const r = await f(API + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), d = await r.json().catch(() => null);
    if (!r.ok || !d?.status) throw new Refuse('Paystack did not accept the request. Try again.', 502);
    return d.data;
  };
  const note = (id, body, author = 'Payments') => db('activity', { method: 'POST', body: { record_type: 'invoices', record_id: id, kind: 'change', body, author } });
  // An invoice counts as paid only from what Paystack itself confirms. The database then updates the invoice.
  async function confirm(reference) {
    const [p] = await db(`payments?reference=eq.${encodeURIComponent(reference)}&method=eq.Paystack`);
    if (!p || p.status === 'Received') return p || null;
    const t = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
    if (t.reference !== reference) throw new Refuse('Payment reference mismatch.', 502);
    if (t.status === 'success') {
      if (Number(t.amount) !== Number(p.amount) || t.currency !== p.currency) { await note(p.invoice_id, `Payment ${reference} does not match the amount asked for. Check it in Paystack.`); throw new Refuse('The amount paid does not match.', 409); }
      const [done] = await db(`payments?id=eq.${p.id}&status=eq.${p.status}`, { method: 'PATCH', body: { status: 'Received', paid_at: t.paid_at || new Date().toISOString() } });
      if (done) await note(p.invoice_id, `Payment ${reference} received and verified with Paystack`);
      return done || (await db(`payments?id=eq.${p.id}`))[0];
    }
    if (t.status === 'failed' && p.status === 'Pending') return (await db(`payments?id=eq.${p.id}&status=eq.Pending`, { method: 'PATCH', body: { status: 'Failed' } }))[0] || p;
    return p;
  }
  const admin = async () => {
    const auth = req.headers.get('authorization') || '';
    const r = await f(`${env.SUPABASE_URL}/rest/v1/rpc/is_admin`, { method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY, Authorization: auth, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
    if (!auth || !r?.ok || await r.json() !== true) throw new Refuse('Sign in to the Business Centre first.', 401);
  };

  try {
    if (req.method === 'OPTIONS') return reply(null, 204);
    if (req.method !== 'POST') return reply({ error: 'Not found.' }, 404);
    const raw = await req.text(), sent = req.headers.get('x-paystack-signature');
    if (sent != null) {
      const key = ready && await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['verify']);
      const sig = /^[0-9a-f]{128}$/i.test(sent) && Uint8Array.from(sent.match(/../g), (x) => parseInt(x, 16));
      if (!key || !sig || !await crypto.subtle.verify('HMAC', key, sig, new TextEncoder().encode(raw))) return reply(null, 401);
      const e = JSON.parse(raw);
      if (e.event === 'charge.success' && REF.test(e.data?.reference)) try { await confirm(e.data.reference); } catch (x) { if (x.status !== 409) throw x; }
      return reply({ ok: true });
    }
    let b; try { b = JSON.parse(raw); } catch { return reply({ error: 'The request could not be read.' }, 400); }
    if (b?.action === 'status') {
      const p = REF.test(b.reference) && await confirm(b.reference);
      return p ? reply({ status: p.status, amount: Number(p.amount), currency: p.currency, reference: p.reference }) : reply({ error: 'We can’t find that payment.' }, 404);
    }
    await admin();
    if (b?.action === 'mode') return reply({ mode });
    if (b?.action === 'check' && UUID.test(b.payment)) { const [p] = await db(`payments?id=eq.${b.payment}`); return p ? reply(await confirm(p.reference) || p) : reply({ error: 'Not found.' }, 404); }
    if (b?.action === 'link' && UUID.test(b.invoice)) {
      const [inv] = await db(`invoices?id=eq.${b.invoice}&select=*,clients(email),payments(amount,status)`);
      if (!inv) throw new Refuse('That invoice no longer exists.', 404);
      if (inv.status === 'Void') throw new Refuse('This invoice is void.');
      const balance = Number(inv.amount) - inv.payments.filter((p) => p.status === 'Received').reduce((n, p) => n + Number(p.amount), 0), n = b.amount == null ? balance : Number(b.amount);
      if (balance <= 0) throw new Refuse('This invoice is already paid.');
      if (!Number.isSafeInteger(n) || n <= 0) throw new Refuse('Enter an amount.');
      if (n > balance) throw new Refuse('That is more than the balance.');
      if (!inv.clients?.email) throw new Refuse('Add an email address to the client first. Paystack sends the receipt there.');
      const reference = `MBN-${hex(crypto.getRandomValues(new Uint8Array(12)).buffer)}`;
      const t = await paystack('/transaction/initialize', { email: inv.clients.email, amount: n, currency: inv.currency, reference, ...(env.PAYMENT_CALLBACK_URL ? { callback_url: env.PAYMENT_CALLBACK_URL } : {}), metadata: { invoice: inv.number } });
      await db('payments', { method: 'POST', body: { invoice_id: inv.id, currency: inv.currency, amount: n, method: 'Paystack', status: 'Pending', reference } });
      if (inv.status === 'Draft') await db(`invoices?id=eq.${inv.id}`, { method: 'PATCH', body: { status: 'Sent' } });
      await note(inv.id, `Created a payment link (${reference})`, 'Business Centre');
      return reply({ url: t.authorization_url, reference, mode }, 201);
    }
    return reply({ error: 'Not found.' }, 404);
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.message }, e.status);
    console.error('[paystack]', e.message); return reply({ error: 'Something went wrong. Try again.' }, 500);
  }
}
const deno = globalThis['Deno'];
if (deno) deno.serve((req) => handle(req, deno.env.toObject()));
