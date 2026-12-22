# Business service

Adds enquiries, clients, projects, bookings, sponsorship, campaigns, portfolio, quotes, invoices, payments, subscriptions and newsletter subscribers to the existing MediaBlast API (`mediablastspecialsweb/backend`). It uses the API's own login. Nothing here has been deployed.

## Status

| Part | Tested how |
|---|---|
| Routes, permissions, validation, payment rules | `npm test`, 13 tests, in-memory store |
| SQL migrations | Run twice on a local Postgres 16, including on tables like the live project's, whose rows were kept. Anonymous access to every business table is refused |
| Business Centre screens | Driven in a browser against a local copy of the API with this module mounted |
| Supabase connection | Against a stand-in only. The live project has all 14 business tables, closed to the public key (checked 22 December 2026), but the service has not been run against them |
| Paystack | Against a stand-in only. No test key was available |

## Switch it on

1. **Database (done 22 December 2026).** In the Supabase project `fuiwasujyhmdrccattvz`, run `migrations/001_business.sql` in the SQL editor. Leave `002_stream_viewing.sql` for step 7.
2. **API code.** In `mediablastspecialsweb`, copy `index.js`, `schema.js`, `store.js` and `payments.js` into `backend/business/`, then run `git apply integration.patch` from the repository root.
3. **Server settings** on Render:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `BUSINESS_MODULE` | `true` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | From Supabase. The service key belongs on the server only |
| `CORS_ORIGIN` | `https://mediablastnetwork.com,https://www.mediablastnetwork.com,https://mediablastnetworkweb.onrender.com,https://mediablastspecials.onrender.com` |
| `PAYSTACK_SECRET_KEY` | Start with an `sk_test_` key |
| `PAYMENT_CALLBACK_URL` | `https://mediablastnetwork.com/payment.html` |
| `PAYMENTS_LIVE` | Leave unset. A live key is refused until this is `true` |

4. **Webhook.** In Paystack, set the test webhook to `https://<api>/api/payments/webhook/paystack`.
5. **Website.** Set `BUSINESS_API: true` in `js/config.js`.
6. **Test.** Send an enquiry, turn it into a client, raise an invoice, pay it with a Paystack test card, and check that it becomes Paid.
7. **Protect viewer names.** Run `002_stream_viewing.sql`. It keeps existing records and stops the public key reading them. Doing this before step 5 would blank the admin's live numbers.

The patch also makes the existing API safer: security headers, a limit of 10 login attempts per 15 minutes, a required CORS list in production, and uploads checked by content. These apply even if `BUSINESS_MODULE` is off.

## Rules the code enforces

- Money is stored in kobo or cents.
- A card payment counts only after the server asks Paystack and the reference, amount and currency all match. The browser's return address is never proof.
- Webhooks must carry a valid HMAC-SHA512 signature. Repeats do not count twice.
- Card payment records cannot be edited or deleted. Staff can record transfers and cash separately.
- Campaign views and clicks are counted once per connection in 30 minutes, and known bots are ignored.

Rate limits are held in memory, so they assume one server instance.
