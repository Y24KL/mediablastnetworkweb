import { $, el, cfg, token, logout, api, dirty, ask } from './api.js';
import { $$ } from '../../assets/js/dom.js';
import { startContent } from './content.js';
import { startViewing } from './viewing.js';
import * as B from './business.js';

// What each business module does. Shown until the business service is switched on.
const BUSINESS = {
  enquiries: ['enquiries', 'Every website enquiry arrives here and moves from New Enquiry to Completed, with an owner, notes and a timeline.'],
  clients: ['clients', 'One record per client, with their projects, bookings, quotes and invoices together.'],
  projects: ['projects', 'Production and software work, with dates, value and a project lead.'],
  bookings: ['bookings', 'Shoots, livestreams and consultations by date, with crew and location.'],
  sponsorship: ['sponsorships', 'Agreements, programmes, dates, logos, deliverables and renewal reminders.'],
  'ad-campaigns': ['campaigns', 'Website adverts with artwork, placement and dates. Views and clicks are counted.'],
  'tech-portfolio': ['portfolio', 'Project stories for the Our Work page. Each one needs the client’s agreement before it can be shown.'],
  payments: ['invoices', 'Quotes, deposits, balances and invoices, with Paystack links and recorded transfers.', [['invoices', 'Invoices'], ['quotes', 'Quotes'], ['payments', 'Payments received']]],
  subscriptions: ['subscriptions', 'Hosting, maintenance, retainers, licences and memberships, with the next invoice date.'],
  newsletter: ['subscribers', 'Everyone who signed up on the website.'],
};
const notReady = (text) => el('section', { class: 'panel setup' }, el('h2', { text: 'Not switched on yet' }), el('p', { text }), el('p', { text: 'The screens are ready, but they need the business service on your server and a database to keep records in. No example data is shown here, because it could be mistaken for real clients or income.' }), el('p', { text: 'To switch it on, follow backend-module/README.md, then set BUSINESS_API to true in js/config.js.' }), el('p', {}, 'Until then, website enquiries and newsletter sign-ups go to ', el('a', { href: 'https://formspree.io/forms', target: '_blank', rel: 'noopener', text: 'your Formspree inbox' }), '.'));

async function start() {
  const mods = $$('[data-module]'), links = $$('.side a[href^="#"]'), slot = (n) => $(`[data-module="${n}"] .slot`);
  $('#logoutBtn').addEventListener('click', async () => { if (!dirty.size || await ask('Log out without saving?', 'Changes you have not saved will be lost.', 'Log out')) { dirty.clear(); logout(); } });
  const menu = $('#menuBtn'), side = $('.side');
  const shut = () => { side.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); };
  menu.addEventListener('click', () => { const o = side.classList.toggle('is-open'); menu.setAttribute('aria-expanded', String(o)); if (o) $('a', side).focus(); });
  side.addEventListener('keydown', (e) => { if (e.key === 'Escape') { shut(); menu.focus(); } });

  $('#skip').addEventListener('click', (e) => { e.preventDefault(); $('#main-area').focus(); });

  let last = '', first = true;
  async function route() {
    const [name, entity, id] = (location.hash.slice(1) || 'overview').split('/');
    const mod = mods.find((m) => m.dataset.module === name) || mods[0];
    // A half-written record form would be thrown away by moving on.
    const open = [...dirty].filter((f) => f.closest('.biz'));
    if (open.length && location.hash !== last) {
      const to = location.hash; history.replaceState(null, '', last || '#overview');
      if (!await ask('Leave without saving?', 'The changes on this record have not been saved.', 'Leave')) return;
      open.forEach((f) => dirty.delete(f)); location.hash = to; return;
    }
    last = location.hash;
    mods.forEach((m) => { m.hidden = m !== mod; });
    links.forEach((a) => (a.hash === '#' + mod.dataset.module ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    document.title = `${$('h1', mod).textContent} | Mediablast Business Centre`;
    shut(); scrollTo(0, 0); if (!first) $('h1', mod).focus({ preventScroll: true }); first = false;
    const b = BUSINESS[mod.dataset.module], root = $('.biz', mod);
    if (b) {
      if (!cfg.BUSINESS_API) return root.childElementCount || root.append(notReady(b[1]));
      const en = b[0] === entity || b[2]?.some(([e]) => e === entity) ? entity : b[0];
      if (b[2]) $$('.subtabs a', mod).forEach((a) => (a.hash.endsWith('/' + en) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
      if (!id) return B.list(root, en);
      let preset; if (id === 'new') { try { preset = JSON.parse(sessionStorage.getItem('mb_preset')); } catch { /* none */ } sessionStorage.removeItem('mb_preset'); }
      return B.record(root, en, id, preset);
    }
    if (!root) return;
    if (!cfg.BUSINESS_API) return root.childElementCount || root.append(notReady(mod.dataset.module === 'overview' ? 'Enquiries, bookings, money and renewals will be summarised here.' : 'Income by month and by revenue stream, enquiries by service, and campaign views and clicks.'));
    return mod.dataset.module === 'overview' ? B.overview(root) : B.reports(root);
  }
  for (const [name, [, , tabs]] of Object.entries(BUSINESS)) if (tabs && cfg.BUSINESS_API) $(`[data-module="${name}"] .biz`).before(el('nav', { class: 'subtabs', 'aria-label': 'Payments and invoices' }, tabs.map(([e, t]) => el('a', { href: `#${name}/${e}`, text: t }))));
  addEventListener('hashchange', route);
  route();

  api('/api/auth/me').then((d) => { $('#adminEmail').textContent = d.email; }, () => {});
  startViewing($('#viewing'));
  const facts = $('#site-facts'), c = await startContent(slot);
  const line = (h, t, text) => el('li', {}, el('a', { href: h, text: t }), ` ${text}`);
  if (!c.network) return facts.replaceChildren(el('p', { class: 'none is-bad', text: 'The website content could not be loaded. Reload the page in a minute.' }));
  const n = c.network, few = (all, real, one) => (real.length ? `${real.length} on the website${all.length > real.length ? `, ${all.length - real.length} samples hidden` : ''}` : all.length ? `Only sample ${one} so far. The website hides them until you replace them.` : 'None yet');
  facts.replaceChildren(el('ul', { class: 'lines' },
    line('#live-tv', 'Live TV', n.live?.status === 'live' ? `On air: ${n.live.streamTitle || 'no title'}` : 'Off air'), line('#news', 'News', few(n.news || [], c.realNews(n), 'stories')), line('#programmes', 'Programmes', few(n.programs || [], c.realProgrammes(n), 'programmes')),
    c.specials && line('#specials', 'Specials', few(c.specials.gallery || [], c.realGallery(c.specials), 'episodes'))));
  settings();
  async function settings() {
    const rows = [['Website content', 'Connected'], ['Business service', cfg.BUSINESS_API ? 'Checking' : 'Off'], ['Card payments', cfg.BUSINESS_API ? 'Checking' : 'Off']];
    if (cfg.BUSINESS_API) try { const s = await B.load(); rows[1][1] = s.storage === 'supabase' ? 'Connected to Supabase' : 'Connected to a local test store'; rows[2][1] = { off: 'Off. Add a Paystack key to the server.', test: 'Test mode. No real money moves.', live: 'Live' }[s.payments]; } catch (e) { rows[1][1] = e.message; rows[2][1] = 'Unknown'; }
    $('#services').replaceChildren(...rows.map(([t, v]) => el('div', {}, el('dt', { text: t }), el('dd', { text: v }))));
  }
}

if (!token()) location.replace('login.html');
else start();
