// Shown until the database setup has been run: what to press, in order, with the script ready to paste.
import { el, cfg } from './api.js?v=703d8a32';
export function setupPanel() {
  const ref = new URL(cfg.SUPABASE_URL).hostname.split('.')[0], dash = `https://supabase.com/dashboard/project/${ref}`;
  const email = el('input', { type: 'email', id: 'setup-email', autocomplete: 'email' }), said = el('p', { class: 'say', role: 'status' }), hand = el('textarea', { rows: 6, readonly: true, hidden: true, 'aria-label': 'Setup script' });
  const say = (t, bad) => { said.textContent = t; said.classList.toggle('is-bad', !!bad); };
  const copy = el('button', { class: 'btn', type: 'button', text: 'Copy the setup script', onclick: async () => {
    const who = email.value.trim().toLowerCase();
    if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(who)) { email.focus(); return say('Type the email you used in step 1 first.', true); }
    let sql; try { const r = await fetch('setup.txt', { cache: 'no-store' }); if (!r.ok) throw 0; sql = (await r.text()).replace('PUT-YOUR-EMAIL-HERE', () => who); } catch { return say('The script could not be loaded. Reload the page and try again.', true); }
    try { await navigator.clipboard.writeText(sql); say('Copied. Now do step 3.'); } catch { hand.value = sql; hand.hidden = false; hand.select(); say('Copy the selected text, then do step 3.'); }
  } });
  const go = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });
  return el('section', { class: 'panel setup' }, el('h2', { text: 'One setup step is left' }), el('p', { text: 'The Business Centre keeps its records in your Supabase database. That database needs its tables once. It takes about two minutes.' }),
    el('ol', {},
      el('li', {}, el('b', { text: 'Make your login. ' }), 'Open ', go(`${dash}/auth/users`, 'Users in Supabase'), '. Press Add user, then Create new user. Type your email and a new password, tick Auto Confirm User, and press Create user. If your email is already in the list, go to step 2.'),
      el('li', {}, el('b', { text: 'Copy the script. ' }), 'Type the same email here, then press the button.', el('div', { class: 'field' }, el('label', { for: 'setup-email', text: 'Your email' }), email), copy, said, hand),
      el('li', {}, el('b', { text: 'Run it. ' }), 'Open the ', go(`${dash}/sql/new`, 'Supabase SQL editor'), ', paste, and press Run. If Supabase asks you to confirm, choose Run. It should answer “All set”.'),
      el('li', {}, el('b', { text: 'Sign in here ' }), 'with that email and password.')));
}
