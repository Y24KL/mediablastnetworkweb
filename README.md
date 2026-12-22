# Mediablast Network website

The public site and Business Centre for Mediablast Network. It is plain HTML, CSS and JavaScript, so any web host can serve it. Content, enquiries, comments and business records live in Supabase.

## Work on it

```bash
cd tools && npm install
npm run serve
npm run build
npm test
```

`serve` opens the site on http://localhost:8080. Edit pages in `src/`, then build. **Do not edit the HTML files at the top level**; the build writes them. Commit both.

| Where | What |
|---|---|
| `src/pages`, `src/partials` | Page sources |
| `src/stories` | News stories built into the site as pages of their own. An edit made in the Business Centre replaces them |
| `story.php`, `stories-sitemap.php` | Stories from the Business Centre, written out by the server for search engines. PHP runs on cPanel only |
| `assets/css/site.css`, `assets/js/` | Public styles and scripts |
| `admin/`, `js/admin/`, `assets/css/admin.css` | Business Centre |
| `js/config.js` | Public settings. Never put a secret here |
| `data/` | Episodes, programmes, projects and links built into the pages |
| `supabase/setup.sql` | The whole database: tables, rules and functions. Safe to run again |
| `supabase/functions/paystack/` | Card payments. Not switched on yet |
| `tools/` | Build, local server and tests |

If the database cannot be reached, the pages show what is built in and forms are still emailed through Formspree.

## Documents

- [Audit](docs/AUDIT.md)
- [Design system](docs/DESIGN.md) and [design resources](docs/DESIGN-RESOURCES.md)
- [Payments](docs/PAYMENTS.md)
- [Test results](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
