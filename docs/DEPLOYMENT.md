# Deployment

The public address is `https://mediablastnetwork.com`, on cPanel (Namecheap). The database is Supabase project `fuiwasujyhmdrccattvz`.

**cPanel.** `cd tools && npm run package` makes `dist/mediablast-site.zip`. Download a backup of the domain's folder, then upload the ZIP there and extract it over the old files. Leave `.htaccess`, `.well-known` and `cgi-bin` where they are. Nothing on cPanel updates by itself: repeat this after each change.

**Render.** The copy at `mediablastnetworkweb.onrender.com` publishes `main` automatically, so **merging to `main` makes that copy public**.

**Database, once.** Open `/admin/login.html` on the site and follow the steps shown there: make a login in Supabase, copy the setup script, run it in the SQL editor. The steps disappear when it has worked. Run the script again after an update to `supabase/setup.sql`; it never deletes records.

**Google, once.** In [Search Console](https://search.google.com/search-console) add `mediablastnetwork.com`, then under Sitemaps submit `sitemap.xml` and `stories-sitemap.php`. After publishing an important story, paste its address into URL inspection and press Request indexing.

**Old copies in browsers.** The build adds a version to every script and style address (`tools/version.mjs`), so always run `node tools/build.mjs` before packaging. If a page looks half updated, the ZIP was not fully extracted.

The domain needs a valid certificate (cPanel, SSL/TLS Status, AutoSSL).

## Before publishing

- [ ] Confirm rights to the Loveworld footage used on several pages, and to the pictures of named people
- [ ] Confirm the credits on Our Work
- [ ] Approve the vision, mission and values wording, sponsorship packages and livestream options. They are drafts
- [ ] Have the privacy, terms, cookies and advertising pages checked by a lawyer
- [ ] Check the Formspree plan allows enough messages. Every form is emailed through it as well as saved

## Works as soon as it is published

All public pages, live TV, every episode, guided enquiry forms and newsletter by email, and the spoken welcome.

## Needs one more step

| Feature | Needs |
|---|---|
| Business Centre, live comments, viewer counts, editing content, saved enquiries | The database step above |
| Card payments | Paystack keys and `docs/PAYMENTS.md` |
| Media kit with audience figures | Real, verified numbers |

The old Specials site and API are no longer used by this site. Turn them off only after the Business Centre works.

## After publishing

Send one real message through a form, open Live TV, sign in to the admin, and check a shared link's preview. To undo, put the backup back on cPanel, or revert the merge on `main` for Render.
