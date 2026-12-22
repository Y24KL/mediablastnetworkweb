# Test results, 22 December 2026

Run them with `cd tools && npm install && npm i --no-save playwright && npx playwright install chromium && npm test`. Tests replace every outside service, so no real entries are sent.

**16 of 16 site tests pass, and 13 of 13 for the business service.** They cover:

- All 21 pages at 1440, 1024, 768, 390 and 320px: no sideways scrolling and no console errors
- All 21 pages with axe, desktop and phone: no WCAG A or AA problems and no best-practice problems
- Links, anchors and images; titles and descriptions
- Desktop menu by mouse and keyboard, phone menu, focus return
- Forms: mistakes, failure, success, and the business service path
- News search, hostile content shown as text, content service offline
- Video dialog, reduced motion, payment status page, admin sign-in guard

Also checked by hand-written scripts: the Business Centre against a local API (enquiry to client to invoice to part payment, campaigns, reports, deleting, leaving unsaved work), and the real broadcast playing at 1920px wide.

## Lighthouse, local server

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Home before, phone | 98 | 94 | 96 | 91 |
| Home now, phone | 100 | 100 | 96 | 100 |
| Home now, desktop | 99 | 100 | 96 | 100 |
| Live, phone | 99 | 100 | 96 | 100 |
| Media & Production, phone | 98 | 100 | 96 | 100 |

The home page on a phone fell from 8.0 MB to 0.8 MB. The missing best-practice points are the live API refusing requests from `localhost`; that should not happen on the real address.

## Not tested

Real iPhones and Android phones, Safari and Firefox, real Paystack payments, saving to the real Supabase project (only reading was checked), real Formspree delivery, and the site at its public address.
