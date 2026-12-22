# Technical audit, December 2026

Starting point: commit `4c69953`. Screenshots of that version are in `docs/baseline/`.

## Working and kept

Live HLS and YouTube playback with an off-air video, viewer name and group size, programmes, news with search and filters, article pages, Specials content, Formspree enquiries, newsletter, the admin login, the content editors, image upload, streaming analytics, social links and the shared Express API.

## Problems found

| Problem | State |
|---|---|
| Supabase project `fuiwasujyhmdrccattvz` was offline, so viewer counts were not recorded | Restored by the owner on 22 December 2026. Reading works and the old records are intact (2 sessions, 12 viewer entries). Counting a new viewer has not been tried since |
| Content is saved on Render's temporary disk. Live content currently equals the sample data, so edits are likely lost on redeploy | **Needs you.** Add a persistent disk or a database |
| Sample stories and programmes appeared as real | Fixed. The site hides them and the admin labels them |
| CMS text was placed in pages with `innerHTML`, so a saved story could run code | Fixed. All text is set as text and links are checked |
| `hls.js@latest` and Font Awesome loaded from outside servers | Fixed. Pinned copies are served from this site |
| No limit on login attempts and no security headers on the API | Ready in `backend-module/integration.patch` |
| Uploads trusted the visitor's file type and extension | Ready in the same patch |
| CORS open if its setting is missing | Ready in the same patch |
| "Total joined" mixed people with self-reported group sizes | Fixed. Sessions, people, watching now and group sizes are separate |
| Viewer names readable by anyone with the public key | Still open on the live project, confirmed 22 December 2026. `migrations/002_stream_viewing.sql` closes it. Run it after the business service is on, because the admin's live numbers use the same access until then |
| Admin token kept in `localStorage` | Open. Moving to cookies changes the API used by both sites |
| Six Specials samples share one video | Hidden as samples |
| Off-air video is about 100 MB | Loads only when played. Compress it |
| About 120 MB of large and duplicate media in the repository | Not touched. Your call |
| The GitHub home page link returns 404 | **Needs you** |

`mbn-gateway` was inspected. It is only a sign-in handler for Decap CMS and this site does not use it.
