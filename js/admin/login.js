import { $, cfg, token, setToken } from './api.js';
if (token()) location.replace('dashboard.html');
const form = $('#loginForm'), box = $('#loginStatus'), btn = $('button', form);
if (location.search === '?expired') box.textContent = 'Your login has expired. Sign in again.';
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const say = (t) => { box.textContent = t; box.classList.toggle('is-bad', !!t); };
  const email = form.email.value.trim(), password = form.password.value;
  if (!email || !password) { (email ? form.password : form.email).focus(); return say('Enter your email and password.'); }
  if (!cfg.API_BASE) return say('The server address is missing from js/config.js.');
  btn.disabled = true; btn.textContent = 'Signing in'; say('');
  const slow = setTimeout(() => { box.textContent = 'The server is waking up. This can take a minute.'; }, 5000);
  try {
    const res = await fetch(cfg.API_BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(75_000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) throw new Error(res.status === 401 ? 'That email and password don’t match.' : data.error || 'Sign-in failed. Try again.');
    setToken(data.token); location.replace('dashboard.html');
  } catch (err) {
    say(err instanceof TypeError || err.name === 'TimeoutError' ? 'The server did not answer. Try again in a minute.' : err.message);
    form.password.focus();
  } finally { clearTimeout(slow); btn.disabled = false; btn.textContent = 'Sign in'; }
});
