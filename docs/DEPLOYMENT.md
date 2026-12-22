# Deployment

Render publishes `main` automatically. This work is on `claude/modest-newton-prd42o`, so **merging it to `main` makes it public**.

## Before merging

- [ ] Confirm rights to the Loveworld footage used on several pages, and to the pictures of named people
- [ ] Confirm the credits on Our Work
- [ ] Approve the vision, mission and values wording, sponsorship packages and livestream options. They are drafts
- [ ] Have the privacy, terms, cookies and advertising pages checked by a lawyer
- [ ] Check the Formspree plan allows enough messages. All forms use it until the business service is on

## Works as soon as it is merged

All public pages, live TV, video, news, Specials, enquiry forms, newsletter through Formspree, and the content editors in the admin.

## Needs more work first

| Feature | Needs |
|---|---|
| Keeping content edits | A persistent disk or database for the API |
| Viewer counts | Supabase is back online. Open Live TV once after merging and check the count in the admin |
| Enquiry pipeline, clients, bookings, sponsorship, campaigns, invoices, reports | `backend-module/README.md`, steps 1 to 7 |
| Card payments | The same, plus Paystack keys and `docs/PAYMENTS.md` |
| Media kit with audience figures | Real, verified numbers |

## After merging

Send one real message through a form, open Live TV, sign in to the admin, and check a shared link's preview. To undo, revert the merge on `main`.
