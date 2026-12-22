# Mediablast Network website

The public site and Business Centre for Mediablast Network. It is plain HTML, CSS and JavaScript, hosted as static files on Render. Content comes from the shared MediaBlast API.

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
| `assets/css/site.css`, `assets/js/` | Public styles and scripts |
| `admin/`, `js/admin/`, `assets/css/admin.css` | Business Centre |
| `js/config.js` | Public settings. Never put a secret here |
| `backend-module/` | Business service for the API. Not deployed yet |
| `tools/` | Build, local server and tests |

The API accepts requests only from the live address, so content shown locally falls back to what is built in.

## Documents

- [Audit](docs/AUDIT.md)
- [Design system](docs/DESIGN.md) and [design resources](docs/DESIGN-RESOURCES.md)
- [Business service and how to switch it on](backend-module/README.md)
- [Payments](docs/PAYMENTS.md)
- [Test results](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
