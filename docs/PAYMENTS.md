# Payments: Paystack or Flutterwave

**Recommendation: start with Paystack.** The invoice flow needs one hosted checkout, a server check and a signed webhook. Paystack signs webhooks with HMAC-SHA512 of the body. Flutterwave's older v3 webhook sends back a shared secret instead, and guides to its newer v4 signature disagree with each other. Paystack is the simpler one to verify correctly.

| | Paystack | Flutterwave |
|---|---|---|
| Webhook proof | HMAC-SHA512 of the body | v3: shared secret in `verif-hash`. v4: `flutterwave-signature` |
| Reported local card fee | 1.5% + ₦100, capped at ₦2,000, ₦100 waived under ₦2,500 | About 1.4%. Sources disagree about a cap |
| Best reason to choose it | Simple, strong verification | Many African currencies and payout routes |

The fees come from third-party articles read in December 2026, some of them written by agencies that sell integration. Confirm them on each provider's own pricing page before quoting anyone.

Adding Flutterwave later means writing one more provider beside `paystack()` in `backend-module/payments.js` with the same three functions. Invoices, balances and screens stay the same.

## What works

Quotes, deposits, part payments, balances, invoice status, card payment links, payment history, manual bank transfers, the customer's payment status page (`payment.html`) and signed webhooks.

## Still needed before taking money

1. A Paystack account in the company's name, with the business documents approved.
2. A full run in test mode with real test keys. Only a stand-in has been used so far.
3. A refund policy in the terms, checked by a lawyer.
4. Automatic card renewals. Subscriptions are recorded, but each renewal is invoiced by hand.
