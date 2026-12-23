import { $, el, session, logout, standing, changePassword, dirty, ask } from './api.js?v=703d8a32';
import { $$ } from '../../assets/js/dom.js?v=703d8a32';
import { startContent } from './content.js?v=703d8a32';
import { startViewing } from './viewing.js?v=703d8a32';
import { startComments } from './comments.js?v=703d8a32';
import { setupPanel } from './setup.js?v=703d8a32';
import { paymentsMode } from './records.js?v=703d8a32';
import * as B from './business.js?v=703d8a32';

const BUSINESS = {
  enquiries: ['enquiries'], clients: ['clients'], projects: ['projects'], bookings: ['bookings'], sponsorship: ['sponsorships'], 'ad-campaigns': ['campaigns'], 'tech-portfolio': ['portfolio'],
  payments: ['invoices', [['invoices', 'Invoices'], ['quotes', 'Quotes'], ['payments', 'Payments received']]], subscriptions: ['subscriptions'], newsletter: ['subscribers'],
};

async function start() {
  // Nothing loads until the database says who this is.
  let is; try { is = await standing(); } catch (e) { return $('#main-area').replaceChildren(el('section', { class: 'panel' }, el('h1', { text: 'We can’t reach the database' }), el('p', { text: e.message }), el('button', { class: 'btn', type: 'button', text: 'Try again', onclick: () => location.reload() }))); }
  if (is === 'no') return logout('not-admin');
  if (is === 'setup') { $('.side').hidden = true; $('#menuBtn').hidden = true; $('#logoutBtn').addEventListener('click', () => logout()); return $('#main-area').replaceChildren(setupPanel()); }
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
      const en = b[0] === entity || b[1]?.some(([e]) => e === entity) ? entity : b[0];
      if (b[1]) $$('.subtabs a', mod).forEach((a) => (a.hash.endsWith('/' + en) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
      if (!id) return B.list(root, en);
      let preset; if (id === 'new') { try { preset = JSON.parse(sessionStorage.getItem('mb_preset')); } catch { /* none */ } sessionStorage.removeItem('mb_preset'); }
      return B.record(root, en, id, preset);
    }
    if (!root) return;
    return mod.dataset.module === 'overview' ? B.overview(root) : B.reports(root);
  }
  for (const [name, [, tabs]] of Object.entries(BUSINESS)) if (tabs) $(`[data-module="${name}"] .biz`).before(el('nav', { class: 'subtabs', 'aria-label': 'Payments and invoices' }, tabs.map(([e, t]) => el('a', { href: `#${name}/${e}`, text: t }))));
  addEventListener('hashchange', route);
  route();

  $('#adminEmail').textContent = session()?.email || '';
  startViewing($('#viewing')); startComments($('#comment-list')); settings();
  const facts = $('#site-facts'), c = await startContent(slot);
  if (!c) return facts.replaceChildren(el('p', { class: 'none is-bad', text: 'Some website content could not be loaded. Reload the page in a minute.' }));
  const line = (h, t, text) => el('li', {}, el('a', { href: h, text: t }), ` ${text}`), few = (l) => (l.length ? `${l.length} on the website` : 'None added yet');
  facts.replaceChildren(el('ul', { class: 'lines' }, line('#live-tv', 'Live TV', c.live?.status === 'live' ? `On air: ${c.live.streamTitle || 'no title'}` : 'Off air'), line('#news', 'News', few(c.news)), line('#programmes', 'Programmes', few(c.programme)), line('#episodes', 'Episodes', c.episode.length ? `${c.episode.length} added by you, as well as the channel videos` : 'The channel videos are on the website'), line('#comments', 'Live comments', { open: 'Open', check: 'Open, each one waits for you', off: 'Closed' }[c.comments?.mode] || 'Open')));
  function settings() {
    const pay = el('dd', { text: 'Checking' });
    $('#services').replaceChildren(el('div', {}, el('dt', { text: 'Database' }), el('dd', { text: 'Connected to Supabase' })), el('div', {}, el('dt', { text: 'Card payments' }), pay));
    paymentsMode().then((m) => { pay.textContent = { off: 'Off. You can still record transfers and cash.', test: 'Test mode. No real money moves.', live: 'Live' }[m] || 'Unknown'; });
    const form = $('#passForm'), out = $('.say', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const say = (t, bad) => { out.textContent = t; out.classList.toggle('is-bad', !!bad); }, p = form.elements.password.value;
      if (p.length < 10) return say('Use at least 10 characters.', true);
      if (p !== form.elements.again.value) return say('The two passwords are not the same.', true);
      try { await changePassword(p); form.reset(); say('Password changed.'); } catch (x) { say(x.message, true); }
    });
  }
}

if (!session()) location.replace('login.html');
else start();
