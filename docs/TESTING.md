# Test results, 22 December 2026

Site: `cd tools && npm install && npm i --no-save playwright && npx playwright install chromium && npm test`. Database and Business Centre: `POSTGREST=/path/to/postgrest node --test supabase/tests/`, which needs Postgres 16. Tests replace every outside service, so no real entries are sent.

**31 of 31 site tests and 21 of 21 database and Business Centre tests pass.** They cover:

- Every page at 1440, 1024, 768, 390 and 320px: no sideways scrolling and no console errors
- Every page with axe, desktop and phone: no WCAG A or AA problems and no best-practice problems
- Links, anchors and images; titles and descriptions
- Desktop menu by mouse and keyboard, phone menu, focus return
- Guided forms: accessibility and fit at three sizes, the calendar, the Back button, every service in every division, mistakes, sending to both places, one or both places failing, kept drafts, the basic form without scripts
- Live comments: posting, refused links, closed, hostile text shown as text
- Episodes: all 200 listed, filters, search, added ones first
- Spoken welcome: once per visit, never over a video, off switch
- Stories: sections, search, headings, lists, safe links, and `story.php` and its sitemap on a real PHP server
- Testimonies of Praise opens its app, and the home and Specials film plays, pauses and respects reduced motion
- Content service offline, video dialog, reduced motion, payment status page
- Database rules: what visitors, other accounts and the admin can and cannot do, payments verified and repeated safely
- Business Centre in a real browser on a local copy of the database: sign-in, setup steps, every section, enquiries, episodes, editing the built-in stories, comments, expired logins

## Lighthouse, local server (measured before the December update)

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Home before, phone | 98 | 94 | 96 | 91 |
| Home now, phone | 100 | 100 | 96 | 100 |
| Home now, desktop | 99 | 100 | 96 | 100 |
| Live, phone | 99 | 100 | 96 | 100 |
| Media & Production, phone | 98 | 100 | 96 | 100 |

The home page on a phone fell from 8.0 MB to 0.8 MB. The missing best-practice points are the live API refusing requests from `localhost`; that should not happen on the real address.

## Not tested

Real iPhones and Android phones, Safari and Firefox, real Paystack payments, the setup script on the real Supabase project, picture uploads to real storage, real Formspree delivery, and the site at its public address.
