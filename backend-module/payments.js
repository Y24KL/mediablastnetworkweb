import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { all } from './store.js';

const API = 'https://api.paystack.co';
export class PaymentError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

export function paystack({ secret, allowLive = false, fetch: f = fetch }) {
  const live = secret?.startsWith('sk_live_');
  const ready = !!secret && (!live || allowLive);
  async function call(path, init = {}) {
    if (!ready) throw new PaymentError(live ? 'Live payments are switched off. Set PAYMENTS_LIVE=true after testing.' : 'Paystack is not set up on the server.', 503);
    const res = await f(API + path, { ...init, headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20_000) });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.status) throw new PaymentError('Paystack did not accept the request. Try again.', 502);
    return body.data;
  }
  return {
    mode: !ready ? 'off' : live ? 'live' : 'test',
    initialize: (d) => call('/transaction/initialize', { method: 'POST', body: JSON.stringify(d) }),
    verify: (reference) => call(`/transaction/verify/${encodeURIComponent(reference)}`),
    signed(raw, signature) {
      if (!ready || !Buffer.isBuffer(raw) || typeof signature !== 'string') return false;
      const want = createHmac('sha512', secret).update(raw).digest(), got = Buffer.from(signature, 'hex');
      return want.length === got.length && timingSafeEqual(want, got);
    },
  };
}

/** Payment rules. An invoice is only marked paid from money the server has verified or an admin has recorded. */
export function cashier({ store, provider, callbackUrl, log }) {
  const received = async (invoiceId) => (await all(store, 'payments', { eq: { invoice_id: invoiceId, status: 'Received' } })).reduce((n, p) => n + Number(p.amount), 0);
  async function settle(invoiceId) {
    const inv = await store.get('invoices', invoiceId);
    if (!inv || inv.status === 'Void') return inv;
    const paid = await received(invoiceId);
    const status = paid >= Number(inv.amount) && paid > 0 ? 'Paid' : paid > 0 ? 'Part paid' : inv.status;
    return status === inv.status ? inv : store.update('invoices', invoiceId, { status });
  }
  async function open(invoiceId) {
    const inv = await store.get('invoices', invoiceId);
    if (!inv) throw new PaymentError('That invoice no longer exists.', 404);
    if (inv.status === 'Void') throw new PaymentError('This invoice is void.');
    const balance = Number(inv.amount) - await received(invoiceId);
    if (balance <= 0) throw new PaymentError('This invoice is already paid.');
    return { inv, balance };
  }
  const within = (amount, balance) => { const n = amount == null ? balance : Number(amount); if (!Number.isSafeInteger(n) || n <= 0) throw new PaymentError('Enter an amount.'); if (n > balance) throw new PaymentError('That is more than the balance.'); return n; };

  return {
    received, settle,
    async link(invoiceId, amount, who) {
      const { inv, balance } = await open(invoiceId), n = within(amount, balance);
      const client = await store.get('clients', inv.client_id);
      if (!client?.email) throw new PaymentError('Add an email address to the client first. Paystack sends the receipt there.');
      const reference = `MBN-${randomBytes(12).toString('hex')}`;
      const t = await provider.initialize({ email: client.email, amount: n, currency: inv.currency, reference, ...(callbackUrl ? { callback_url: callbackUrl } : {}), metadata: { invoice: inv.number } });
      await store.insert('payments', { invoice_id: inv.id, currency: inv.currency, amount: n, method: 'Paystack', status: 'Pending', reference });
      if (inv.status === 'Draft') await store.update('invoices', inv.id, { status: 'Sent' });
      await log('invoices', inv.id, 'change', `Created a payment link (${reference})`, who);
      return { url: t.authorization_url, reference, mode: provider.mode };
    },
    async record(invoiceId, { amount, method, reference, paid_at }, who) {
      const { inv, balance } = await open(invoiceId), n = within(amount, balance);
      if (!['Bank transfer', 'Cash', 'Other'].includes(method)) throw new PaymentError('Choose how it was paid.');
      const refText = String(reference || '').trim().slice(0, 80);
      if (!refText) throw new PaymentError('Enter the bank or receipt reference.');
      const when = paid_at ? new Date(paid_at) : new Date();
      if (Number.isNaN(+when)) throw new PaymentError('Check the payment date.');
      const p = await store.insert('payments', { invoice_id: inv.id, currency: inv.currency, amount: n, method, status: 'Received', reference: refText, paid_at: when.toISOString() });
      await settle(inv.id); await log('invoices', inv.id, 'change', `Recorded a payment by ${method.toLowerCase()} (${refText})`, who);
      return p;
    },
    /** Ask Paystack what happened. Safe to call any number of times. */
    async confirm(reference) {
      const p = (await store.list('payments', { eq: { reference }, limit: 1 })).rows[0];
      if (!p || p.method !== 'Paystack') return null;
      if (p.status === 'Received') { await settle(p.invoice_id); return p; }
      const t = await provider.verify(reference);
      if (t.reference !== reference) throw new PaymentError('Payment reference mismatch.', 502);
      if (t.status === 'success') {
        if (Number(t.amount) !== Number(p.amount) || t.currency !== p.currency) {
          await log('invoices', p.invoice_id, 'change', `Payment ${reference} does not match the amount asked for. Check it in Paystack.`, 'Payments');
          throw new PaymentError('The amount paid does not match.', 409);
        }
        const done = await store.update('payments', p.id, { status: 'Received', paid_at: t.paid_at || new Date().toISOString() }, { status: p.status });
        await settle(p.invoice_id);
        if (done) await log('invoices', p.invoice_id, 'change', `Payment ${reference} received and verified with Paystack`, 'Payments');
        return done || store.get('payments', p.id);
      }
      if (t.status === 'failed' && p.status === 'Pending') return store.update('payments', p.id, { status: 'Failed' }, { status: 'Pending' });
      return p;
    },
  };
}
