// Shows what the server verified. The address bar is never treated as proof of payment.
import { $, el } from './dom.js?v=703d8a32';
const ref = new URLSearchParams(location.search).get('reference') || '', cfg = window.MB_CONFIG || {}, again = $('#pay-again');
const say = (title, text, retry) => { $('#pay-title').textContent = title; $('#pay-text').textContent = text; again.hidden = !retry; };

async function check() {
  if (!/^MBN-[0-9a-f]{24}$/.test(ref)) return say('We can’t find that payment', 'Open the link in your payment email, or call us with your invoice number.');
  try {
    const res = await fetch(`${cfg.SUPABASE_URL}/functions/v1/paystack`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY }, body: JSON.stringify({ action: 'status', reference: ref }), signal: AbortSignal.timeout(30_000) });
    const body = await res.json().catch(() => null);
    // A 404 without our own message means the payment service has not been installed.
    if (res.status === 404 && !body?.error) return say('Online payments aren’t open yet', 'Call us and we’ll tell you how to pay your invoice.');
    if (res.status === 404) return say('We can’t find that payment', 'Open the link in your payment email, or call us with your invoice number.');
    if (!res.ok) throw new Error(String(res.status));
    const p = body;
    const amount = new Intl.NumberFormat('en-NG', { style: 'currency', currency: p.currency }).format(p.amount / 100);
    $('#pay-facts').replaceChildren(...[['Amount', amount], ['Reference', p.reference]].map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }))));
    $('#pay-facts').hidden = false;
    if (p.status === 'Received') say('Payment received', 'Thank you. Your invoice has been updated.');
    else if (p.status === 'Pending') say('Still waiting for confirmation', 'Bank transfers can take a few minutes. You don’t need to pay again.', true);
    else say('This payment didn’t go through', 'Your invoice is still open. Use the link in your payment email to try again, or call us.');
  } catch { say('We can’t check right now', 'The connection failed. If you were charged, your payment is safe. Try again in a moment.', true); }
}
again.addEventListener('click', () => { say('Checking your payment', 'One moment.'); check(); });
check();
