# Technical audit, December 2026

Starting point: commit `4c69953`. Screenshots of that version are in `docs/baseline/`.

## Working and kept

Live HLS and YouTube playback with an off-air video, viewer name and group size, programmes, news with search and filters, article pages, Specials content, Formspree enquiries, newsletter, the admin login, the content editors, image upload, streaming analytics, social links and the shared Express API.

## Problems found

| Problem | State |
|---|---|
| Supabase project `fuiwasujyhmdrccattvz` was offline, so viewer counts were not recorded | Restored by the owner on 22 December 2026 |
| Content was saved on Render's temporary disk, so edits were likely lost on redeploy | Fixed. Content is kept in Supabase |
| The site depended on the Specials backend | Fixed. Episodes are built into the site and new ones are added in the Business Centre |
| Sample stories and programmes appeared as real | Fixed. Samples are not shown |
| CMS text was placed in pages with `innerHTML`, so a saved story could run code | Fixed. All text is set as text and links are checked |
| `hls.js@latest` and Font Awesome loaded from outside servers | Fixed. Pinned copies are served from this site |
| Old API: no login limit, open CORS, trusted upload types | No longer used. Supabase signs people in and limits upload types and size |
| "Total joined" mixed people with self-reported group sizes | Fixed. Sessions, people, watching now and group sizes are separate |
| Viewer names readable by anyone with the public key | Closed by `supabase/setup.sql`. **Still open until you run it** |
| Admin login kept in `localStorage` | Open. It is a short-lived Supabase login, and the admin loads no outside scripts |
| Off-air video is about 100 MB | Loads only when played. Compress it |
| About 120 MB of large and duplicate media in the repository | Not touched. Your call |
| The GitHub home page link returns 404 | **Needs you** |

`mbn-gateway` was inspected. It is only a sign-in handler for Decap CMS and this site does not use it.
