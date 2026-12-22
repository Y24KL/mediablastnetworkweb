// One description of every business record. The Business Centre builds its lists and
// forms from it and checks answers against it. The database enforces its own rules as well.
export const PIPELINE = ['New Enquiry', 'Under Review', 'Quotation Sent', 'Negotiation', 'Approved', 'In Progress', 'Completed'];
export const PLACEMENTS = ['home-banner', 'news-banner', 'programmes-banner', 'live-below'];
export const REVENUE_STREAMS = ['Media production', 'Livestreaming', 'Sponsorship', 'Sponsored content', 'Website advertising', 'Technology project', 'Technology subscription', 'Digital event', 'Membership', 'Newsletter or licensing'];
const DIVISIONS = ['production', 'livestream', 'technology', 'advertising', 'partnership', 'general'];
const CURRENCIES = ['NGN', 'USD', 'GBP', 'EUR'];

const text = (label, max = 160, more = {}) => ({ type: 'text', label, max, ...more });
const long = (label, max = 4000, more = {}) => ({ type: 'long', label, max, ...more });
const pick = (label, options, more = {}) => ({ type: 'enum', label, options, ...more });
const date = (label, more = {}) => ({ type: 'date', label, ...more });
const link = (label, more = {}) => ({ type: 'url', label, max: 2000, ...more });
const money = (label, more = {}) => ({ type: 'money', label, ...more });
const ref = (label, to, more = {}) => ({ type: 'ref', label, to, ...more });
const need = { required: true };
const client = ref('Client', 'clients');
const currency = pick('Currency', CURRENCIES, { default: 'NGN', required: true });

export const ENTITIES = {
  enquiries: {
    one: 'enquiry', title: 'name', columns: ['name', 'service', 'budget', 'assigned_to', 'status', 'created_at'], search: ['name', 'email', 'organisation', 'service', 'message'],
    fields: {
      status: pick('Stage', PIPELINE, { default: 'New Enquiry', required: true }),
      assigned_to: text('Assigned to', 120), next_step_on: date('Next step due'),
      name: text('Name', 120, need), email: { type: 'email', label: 'Email', max: 200, required: true }, phone: text('Phone', 40), organisation: text('Organisation'),
      division: pick('Division', DIVISIONS, { default: 'general', required: true }), service: text('Service type', 160, need), date: date('Date they need'), location: text('Location'), budget: text('Budget', 80),
      message: long('What they asked for', 4000, need), source: text('Page they wrote from', 200), client_id: client,
    },
  },
  clients: {
    one: 'client', title: 'name', columns: ['name', 'organisation', 'email', 'phone', 'status'], search: ['name', 'organisation', 'email'],
    related: ['projects', 'quotes', 'invoices', 'bookings', 'sponsorships', 'subscriptions', 'enquiries'],
    fields: { name: text('Contact name', 120, need), organisation: text('Organisation'), email: { type: 'email', label: 'Email', max: 200 }, phone: text('Phone', 40), address: text('Address', 300), status: pick('Status', ['Active', 'Past', 'Prospect'], { default: 'Active', required: true }) },
  },
  projects: {
    one: 'project', title: 'title', columns: ['title', 'client_id', 'division', 'assigned_to', 'due_on', 'status'], search: ['title', 'description'], range: ['starts_on', 'due_on'],
    fields: { title: text('Project', 160, need), client_id: client, division: pick('Division', DIVISIONS, { default: 'production', required: true }), status: pick('Status', ['Planned', 'In Progress', 'In Review', 'Completed', 'On Hold', 'Cancelled'], { default: 'Planned', required: true }), assigned_to: text('Project lead', 120), starts_on: date('Starts'), due_on: date('Due'), currency, value: money('Agreed value'), description: long('Description') },
  },
  bookings: {
    one: 'booking', title: 'title', columns: ['title', 'client_id', 'service', 'starts_at', 'location', 'status'], search: ['title', 'location', 'service'], range: ['starts_at', 'ends_at'], order: 'starts_at',
    fields: { title: text('Booking', 160, need), client_id: client, service: text('Service'), starts_at: { type: 'datetime', label: 'Starts', required: true }, ends_at: { type: 'datetime', label: 'Ends' }, location: text('Location'), assigned_to: text('Crew lead', 120), status: pick('Status', ['Tentative', 'Confirmed', 'Completed', 'Cancelled'], { default: 'Tentative', required: true }), requirements: long('Crew, equipment and access') },
  },
  sponsorships: {
    one: 'sponsorship', title: 'sponsor', columns: ['sponsor', 'programme', 'package', 'starts_on', 'ends_on', 'status'], search: ['sponsor', 'programme'], range: ['starts_on', 'ends_on'],
    fields: { sponsor: text('Sponsor', 160, need), client_id: client, programme: text('Programme or broadcast', 160, need), package: pick('Package', ['Programme', 'Episode', 'Segment', 'Livestream', 'Broadcast partner', 'Event media partner'], { default: 'Programme', required: true }), status: pick('Status', ['Proposed', 'Agreed', 'Active', 'Ended', 'Cancelled'], { default: 'Proposed', required: true }), starts_on: date('Starts'), ends_on: date('Ends'), renewal_on: date('Renewal reminder'), currency, value: money('Value'), logo_url: link('Logo', { upload: true }), agreement_url: link('Signed agreement link'), deliverables: long('Deliverables') },
  },
  campaigns: {
    one: 'campaign', title: 'title', columns: ['title', 'advertiser', 'placement', 'starts_on', 'ends_on', 'status'], search: ['title', 'advertiser'], range: ['starts_on', 'ends_on'],
    fields: { title: text('Campaign title', 160, need), advertiser: text('Advertiser', 160, need), client_id: client, placement: pick('Placement', PLACEMENTS, need), status: pick('Status', ['Draft', 'Active', 'Paused', 'Ended'], { default: 'Draft', required: true }), starts_on: date('First day', need), ends_on: date('Last day', need), artwork_url: link('Artwork', { upload: true }), destination_url: link('Destination link'), currency, value: money('Value') },
  },
  portfolio: {
    one: 'project story', title: 'title', columns: ['title', 'type', 'publish', 'updated_at'], search: ['title', 'summary'],
    fields: { title: text('Title', 160, need), type: pick('Type', ['production', 'software'], { default: 'software', required: true }), summary: long('Summary', 600, need), role: text('What we did', 200), tech: text('Built with', 200), image_url: link('Main image', { upload: true }), url: link('Live link'), youtube: text('YouTube video ID', 11), credit_confirmed: { type: 'bool', label: 'The client has agreed to be shown' }, publish: { type: 'bool', label: 'Show on the website' } },
  },
  quotes: {
    one: 'quote', title: 'title', columns: ['title', 'client_id', 'amount', 'valid_until', 'status'], search: ['title'],
    fields: { title: text('Quote for', 160, need), client_id: ref('Client', 'clients', need), enquiry_id: ref('From enquiry', 'enquiries'), status: pick('Status', ['Draft', 'Sent', 'Accepted', 'Declined', 'Expired'], { default: 'Draft', required: true }), currency, amount: money('Total', need), deposit: money('Deposit asked for'), valid_until: date('Valid until'), scope: long('What is included') },
  },
  invoices: {
    one: 'invoice', title: 'title', columns: ['number', 'title', 'client_id', 'amount', 'due_on', 'status'], search: ['title', 'number'],
    fields: { title: text('Invoice for', 160, need), client_id: ref('Client', 'clients', need), project_id: ref('Project', 'projects'), kind: pick('Type', ['Full payment', 'Deposit', 'Balance', 'Recurring'], { default: 'Full payment', required: true }), stream: pick('Revenue stream', REVENUE_STREAMS, need), status: pick('Status', ['Draft', 'Sent', 'Part paid', 'Paid', 'Void'], { default: 'Draft', required: true, settable: ['Draft', 'Sent', 'Void'] }), currency, amount: money('Amount', need), due_on: date('Due'), number: text('Invoice number', 40, { auto: true }), notes: long('Notes on the invoice', 1000) },
  },
  payments: {
    one: 'payment', title: 'reference', columns: ['reference', 'invoice_id', 'amount', 'method', 'status', 'paid_at'], search: ['reference'], locked: true,
    fields: { invoice_id: ref('Invoice', 'invoices', need), currency, amount: money('Amount', need), method: pick('Method', ['Paystack', 'Bank transfer', 'Cash', 'Other']), status: pick('Status', ['Pending', 'Received', 'Failed']), reference: text('Reference', 80, need), paid_at: { type: 'datetime', label: 'Paid' } },
  },
  subscriptions: {
    one: 'subscription', title: 'plan', columns: ['plan', 'client_id', 'amount', 'interval', 'next_billing_on', 'status'], search: ['plan'],
    fields: { plan: text('Plan', 160, need), client_id: ref('Client', 'clients', need), kind: pick('Type', ['Hosting', 'Maintenance', 'Automation retainer', 'Software licence', 'Membership'], { default: 'Maintenance', required: true }), status: pick('Status', ['Active', 'Paused', 'Cancelled'], { default: 'Active', required: true }), currency, amount: money('Amount', need), interval: pick('Billed', ['Monthly', 'Quarterly', 'Yearly'], { default: 'Monthly', required: true }), next_billing_on: date('Next invoice due'), includes: long('What is included') },
  },
  subscribers: {
    one: 'subscriber', title: 'email', columns: ['email', 'status', 'source', 'created_at'], search: ['email'],
    fields: { email: { type: 'email', label: 'Email', max: 200, required: true }, status: pick('Status', ['Subscribed', 'Unsubscribed'], { default: 'Subscribed', required: true }), source: text('Signed up from', 200) },
  },
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (s) => DAY.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

function clean(f, raw) {
  if (raw === undefined || raw === null || raw === '') return { v: f.type === 'bool' ? false : null };
  if (f.type === 'bool') return { v: raw === true || raw === 'true' || raw === 'on' };
  if (f.type === 'money') { const n = Number(raw); return Number.isSafeInteger(n) && n >= 0 ? { v: n } : { e: 'Enter an amount of zero or more.' }; }
  if (typeof raw !== 'string' && typeof raw !== 'number') return { e: 'Check this answer.' };
  // Control characters never belong in a record; long text keeps its line breaks.
  const s = String(raw).replace(f.type === 'long' ? /[\u0000-\u0008\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ').trim();
  if (!s) return { v: null };
  if (f.max && s.length > f.max) return { e: `Keep this under ${f.max} characters.` };
  switch (f.type) {
    case 'email': return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(s) ? { v: s.toLowerCase() } : { e: 'Enter an email address, like you@example.com.' };
    case 'url': try { const u = new URL(s); return ['http:', 'https:'].includes(u.protocol) ? { v: u.href } : { e: 'Use a link that starts with https://.' }; } catch { return { e: 'Use a full link that starts with https://.' }; }
    case 'date': return realDay(s) ? { v: s } : { e: 'Enter a date.' };
    case 'datetime': { const d = new Date(s); return Number.isNaN(+d) ? { e: 'Enter a date and time.' } : { v: d.toISOString() }; }
    case 'enum': return f.options.includes(s) ? { v: s } : { e: 'Choose one from the list.' };
    case 'ref': return /^[0-9a-f-]{36}$/i.test(s) ? { v: s } : { e: 'Choose one from the list.' };
    default: return { v: s };
  }
}

/** Returns { value, errors }. Unknown fields are dropped, never stored. */
export function validate(name, input, current = null) {
  const def = ENTITIES[name], value = {}, errors = {}, body = input && typeof input === 'object' ? input : {};
  for (const [k, f] of Object.entries(def.fields)) {
    if (f.auto) continue;
    if (!(k in body)) { if (!current) { if (f.default) value[k] = f.default; else if (f.required) errors[k] = 'This is needed.'; } continue; }
    const { v, e } = clean(f, body[k]);
    if (e) errors[k] = e;
    else if (v === null && f.required) { if (f.default && !current) value[k] = f.default; else errors[k] = 'This is needed.'; }
    else if (f.settable && v !== current?.[k] && !f.settable.includes(v)) errors[k] = 'This is set automatically when a payment is received.';
    else value[k] = v;
  }
  const all = { ...current, ...value };
  if (def.range) { const [a, b] = def.range; if (all[a] && all[b] && all[b] < all[a]) errors[b] = 'This is before the start.'; }
  if (name === 'campaigns' && all.status === 'Active') {
    if (!all.artwork_url) errors.artwork_url = 'Add the artwork before making this active.';
    if (!all.destination_url) errors.destination_url = 'Add the link before making this active.';
  }
  if (name === 'portfolio' && all.publish && !all.credit_confirmed) errors.publish = 'Confirm that the client agreed before publishing.';
  if (name === 'portfolio' && all.youtube && !/^[\w-]{11}$/.test(all.youtube)) errors.youtube = 'Use the 11 characters after "v=" in the video link.';
  if (name === 'quotes' && all.deposit != null && all.deposit > all.amount) errors.deposit = 'The deposit is more than the total.';
  return { value, errors };
}
