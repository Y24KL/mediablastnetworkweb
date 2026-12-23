import { $, cfg, session, signIn, standing } from './api.js?v=fc440aa1';
import { setupPanel } from './setup.js?v=fc440aa1';
if (session()) location.replace('dashboard.html');
const form = $('#loginForm'), box = $('#loginStatus'), btn = $('button', form), setup = $('#setup');
const say = (t) => { box.textContent = t; box.classList.toggle('is-bad', !!t); };
if (location.search === '?expired') box.textContent = 'Your login has expired. Sign in again.';
if (location.search === '?not-admin') say('This account isn’t allowed into the Business Centre.');
const showSetup = () => { if (!setup.childElementCount) setup.append(setupPanel()); };
// A 404 here means the setup script has never been run.
fetch(`${cfg.SUPABASE_URL}/rest/v1/rpc/site`, { method: 'POST', headers: { apikey: cfg.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: '{}' }).then((r) => { if (r.status === 404) showSetup(); }, () => {});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = form.email.value.trim(), password = form.password.value;
  if (!email || !password) { (email ? form.password : form.email).focus(); return say('Enter your email and password.'); }
  btn.disabled = true; btn.textContent = 'Signing in'; say('');
  try {
    await signIn(email, password);
    const is = await standing();
    if (is === 'yes') return location.replace('dashboard.html');
    localStorage.removeItem('mb_admin');
    if (is === 'setup') { showSetup(); say('Your login works, but the database setup has not been run. Follow steps 2 and 3.'); } else say('This account isn’t allowed into the Business Centre. Run the setup script with this email to add it.');
  } catch (err) {
    say(err.code === 'invalid_credentials' || err.status === 400 ? 'That email and password don’t match. Use the login you made in Supabase. The old admin password no longer works.' : err.message);
    form.password.focus();
  } finally { btn.disabled = false; btn.textContent = 'Sign in'; }
});
