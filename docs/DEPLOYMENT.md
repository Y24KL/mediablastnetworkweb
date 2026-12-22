# Deployment

The public address is `https://mediablastnetwork.com`, on cPanel (Namecheap). The API runs separately on Render.

**cPanel.** `cd tools && npm run package` makes `dist/mediablast-site.zip`. Download a backup of the domain's folder, move the old site files into a folder outside it, then upload and extract the ZIP there. Leave `.htaccess`, `.well-known` and `cgi-bin` where they are. Nothing on cPanel updates by itself: repeat this after each change.

**Render.** The copy at `mediablastnetworkweb.onrender.com` publishes `main` automatically, so **merging to `main` makes that copy public**. Its pages name mediablastnetwork.com as the main address.

The domain needs a valid certificate (cPanel, SSL/TLS Status, AutoSSL), and its address must be in the API's `CORS_ORIGIN`, or stories and programmes will not load.

## Before publishing

- [ ] Confirm rights to the Loveworld footage used on several pages, and to the pictures of named people
- [ ] Confirm the credits on Our Work
- [ ] Approve the vision, mission and values wording, sponsorship packages and livestream options. They are drafts
- [ ] Have the privacy, terms, cookies and advertising pages checked by a lawyer
- [ ] Check the Formspree plan allows enough messages. All forms use it until the business service is on

## Works as soon as it is published

All public pages, live TV, video, news, Specials, enquiry forms, newsletter through Formspree, and the content editors in the admin.

## Needs more work first

| Feature | Needs |
|---|---|
| Keeping content edits | A persistent disk or database for the API |
| Viewer counts | Supabase is back online. Open Live TV once after publishing and check the count in the admin |
| Enquiry pipeline, clients, bookings, sponsorship, campaigns, invoices, reports | `backend-module/README.md`, steps 1 to 7 |
| Card payments | The same, plus Paystack keys and `docs/PAYMENTS.md` |
| Media kit with audience figures | Real, verified numbers |

## After publishing

Send one real message through a form, open Live TV, sign in to the admin, and check a shared link's preview. To undo, put the backup back on cPanel, or revert the merge on `main` for Render.
