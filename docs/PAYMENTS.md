# Payments: Paystack or Flutterwave

**Recommendation: start with Paystack.** The invoice flow needs one hosted checkout, a server check and a signed webhook. Paystack signs webhooks with HMAC-SHA512 of the body. Flutterwave's older v3 webhook sends back a shared secret instead, and guides to its newer v4 signature disagree with each other. Paystack is the simpler one to verify correctly.

| | Paystack | Flutterwave |
|---|---|---|
| Webhook proof | HMAC-SHA512 of the body | v3: shared secret in `verif-hash`. v4: `flutterwave-signature` |
| Reported local card fee | 1.5% + ₦100, capped at ₦2,000, ₦100 waived under ₦2,500 | About 1.4%. Sources disagree about a cap |
| Best reason to choose it | Simple, strong verification | Many African currencies and payout routes |

The fees come from third-party articles read in December 2026, some of them written by agencies that sell integration. Confirm them on each provider's own pricing page before quoting anyone.

Adding Flutterwave later means writing one more function beside `supabase/functions/paystack/`. Invoices, balances and screens stay the same.

## What works

Quotes, deposits, part payments, balances, invoice status, card payment links, payment history, manual bank transfers, the customer's payment status page (`payment.html`) and signed webhooks.

## Switching it on

1. Run `supabase/setup.sql` first.
2. In Supabase, Edge Functions, create a function named `paystack` from `supabase/functions/paystack/index.ts`, with **Verify JWT off**. Paystack cannot sign in, so the function checks each caller itself.
3. Add its secrets: `PAYSTACK_SECRET_KEY` (start with an `sk_test_` key) and `PAYMENT_CALLBACK_URL` (`https://mediablastnetwork.com/payment.html`).
4. In Paystack, set the webhook to `https://fuiwasujyhmdrccattvz.supabase.co/functions/v1/paystack`.
5. After a full test, use the live key and add `PAYMENTS_LIVE` = `true`. A live key does nothing without it.

## Still needed before taking money

1. A Paystack account in the company's name, with the business documents approved.
2. A full run in test mode with real test keys. Only a stand-in has been used so far.
3. A refund policy in the terms, checked by a lawyer.
4. Automatic card renewals. Subscriptions are recorded, but each renewal is invoiced by hand.
