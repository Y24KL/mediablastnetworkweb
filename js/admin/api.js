// Sign-in, requests, uploads and small shared pieces of the admin.
// Every request carries the signed-in person's own token. The rules in supabase/setup.sql decide what it may do.
import { $, el } from '../../assets/js/dom.js?v=fc440aa1';
export const cfg = window.MB_CONFIG || {};
const KEY = 'mb_admin', EARLY = 60_000;
try { localStorage.removeItem('mb_admin_token'); } catch { /* from the previous version */ }

export const session = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const keep = (d) => localStorage.setItem(KEY, JSON.stringify({ access: d.access_token, refresh: d.refresh_token, until: Date.now() + d.expires_in * 1000, email: d.user?.email || session()?.email }));
export async function logout(why) {
  const s = session(); localStorage.removeItem(KEY);
  if (s && !why) await fetch(`${cfg.SUPABASE_URL}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${s.access}` }, signal: AbortSignal.timeout(4000) }).catch(() => {});
  location.replace('login.html' + (why ? `?${why}` : ''));
}
const lost = () => new Error('The database did not answer. Check your connection and try again. If it keeps happening, the Supabase project may be paused.');
async function auth(grant, body) {
  let res; try { res = await fetch(`${cfg.SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: cfg.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) }); } catch { throw lost(); }
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) throw Object.assign(new Error(d.msg || d.error_description || 'Sign-in failed.'), { status: res.status, code: d.error_code });
  keep(d);
}
export const signIn = (email, password) => auth('password', { email, password });

// Refresh tokens work once, so tabs take turns and check whether another tab has already done it.
let turn = null;
const alone = (fn) => (navigator.locks ? navigator.locks.request('mb-admin', fn) : fn());
async function access(stale) {
  const s = session(); if (!s) { logout('expired'); throw new Error('Sign in again.'); }
  if (s.access !== stale && s.until - EARLY > Date.now()) return s.access;
  return (turn ||= alone(async () => {
    const now = session(); if (now && now.access !== s.access) return now.access;
    try { await auth('refresh_token', { refresh_token: s.refresh }); } catch (e) { if (e.status) logout('expired'); throw e.status ? new Error('Your login has expired.') : e; }
    return session().access;
  }).finally(() => { turn = null; }));
}

const SAID = { 23505: 'That one is already on record.', 23503: 'Other records use this one, so it can’t be deleted.', 23514: 'One of the answers can’t be saved. Check them and try again.', 42501: 'This account isn’t allowed to do that.' };
/** One request to Supabase. Returns { data, total }. */
export async function call(path, { method = 'GET', body, headers = {}, raw = false, timeout = 25_000 } = {}, again = true) {
  const token = await access();
  let res;
  try { res = await fetch(cfg.SUPABASE_URL + path, { method, headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, ...(raw ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: raw ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(timeout) }); } catch { throw lost(); }
  if (res.status === 401 && again) { await access(token); return call(path, { method, body, headers, raw, timeout }, false); }
  if (res.status === 401) { logout('expired'); throw new Error('Your login has expired.'); }
  const text = await res.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) throw Object.assign(new Error(data?.code === 'P0001' ? data.message : SAID[data?.code] || data?.error || `The database refused that (${data?.code || res.status}).`), { status: res.status, code: data?.code });
  return { data, total: Number((res.headers.get('content-range') || '').split('/')[1]) || 0 };
}
export const rpc = async (fn, body = {}) => (await call(`/rest/v1/rpc/${fn}`, { method: 'POST', body })).data;
/** 'yes', 'no' (a real account that is not an admin) or 'setup' (the setup script has not been run). */
export async function standing() { try { return await rpc('is_admin') === true ? 'yes' : 'no'; } catch (e) { if (e.status === 404) return 'setup'; throw e; } }
export const changePassword = (password) => call('/auth/v1/user', { method: 'PUT', body: { password } });

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], MAX = 5 * 1024 * 1024;
export async function upload(file) {
  if (!TYPES.includes(file.type)) throw new Error('Use a JPG, PNG, WebP or GIF image.');
  if (file.size > MAX) throw new Error(`That image is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`);
  const name = `${crypto.randomUUID()}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
  try { await call(`/storage/v1/object/site/${name}`, { method: 'POST', raw: true, body: file, headers: { 'Content-Type': file.type, 'Cache-Control': 'max-age=31536000' }, timeout: 75_000 }); }
  catch (e) { throw e.status ? new Error('The picture could not be uploaded. Run the setup script again, or paste a link to the picture instead.') : e; }
  return `${cfg.SUPABASE_URL}/storage/v1/object/public/site/${name}`;
}
/** A text box for an image address with an upload button beside it. */
export function imageField(input, say) {
  const file = el('input', { type: 'file', accept: TYPES.join(','), class: 'vh', onchange: async () => {
    if (!file.files[0]) return;
    btn.classList.add('is-busy'); say('Uploading the image.');
    try { input.value = await upload(file.files[0]); input.dispatchEvent(new Event('input', { bubbles: true })); say('Image uploaded. Save to use it.'); }
    catch (e) { say(e.message, true); }
    btn.classList.remove('is-busy'); file.value = '';
  } });
  const btn = el('label', { class: 'mini' }, 'Upload', file);
  return el('div', { class: 'with-btn' }, input, btn);
}

export const status = () => el('p', { class: 'say', role: 'status', 'aria-live': 'polite' });
export const sayer = (node) => { let t; return (text, bad) => { clearTimeout(t); node.textContent = text; node.classList.toggle('is-bad', !!bad); if (text && !bad) t = setTimeout(() => { node.textContent = ''; }, 6000); }; };

/** Ask before anything that cannot be undone. Resolves to true or false. */
export function ask(title, text, yes) {
  return new Promise((done) => {
    const d = el('dialog', { class: 'ask', 'aria-labelledby': 'ask-t' }, el('h2', { id: 'ask-t', text: title }), el('p', { text }), el('div', { class: 'acts' }, el('button', { class: 'mini danger', type: 'button', text: yes, onclick: () => d.close('yes') }), el('button', { class: 'mini', type: 'button', text: 'Keep it', autofocus: true, onclick: () => d.close('') })));
    d.addEventListener('close', () => { done(d.returnValue === 'yes'); d.remove(); });
    document.body.append(d); d.showModal();
  });
}
export const dirty = new Set();
addEventListener('beforeunload', (e) => { if (dirty.size) e.preventDefault(); });
export const track = (form) => form.addEventListener('input', () => dirty.add(form));
export const when = (iso, time) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) }); };
export const naira = (n, c = 'NGN') => new Intl.NumberFormat('en-NG', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).format(Number(n || 0) / 100);
export { $, el };
