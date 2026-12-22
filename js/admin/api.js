// Login token, requests, uploads and small shared pieces of the admin.
import { $, el } from '../../assets/js/dom.js';
export const cfg = window.MB_CONFIG || {};
const KEY = 'mb_admin_token';

export function token() {
  const t = localStorage.getItem(KEY);
  if (!t) return null;
  try {
    const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (p.exp && p.exp * 1000 < Date.now()) { localStorage.removeItem(KEY); return null; }
  } catch { /* not readable here: the server decides */ }
  return t;
}
export const setToken = (t) => localStorage.setItem(KEY, t);
export function logout(why) { localStorage.removeItem(KEY); location.replace('login.html' + (why ? `?${why}` : '')); }

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(cfg.API_BASE + path, { method, headers: { Authorization: `Bearer ${token()}`, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: body instanceof FormData ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(75_000) });
  } catch { throw new Error('The server did not answer. It can take a minute to wake up. Try again.'); }
  if (res.status === 401) { logout('expired'); throw new Error('Your login has expired.'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || `The server refused that (${res.status}).`), { errors: data?.errors, status: res.status });
  return data;
}
export const biz = (path, opt) => api('/api/admin/business' + path, opt);

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], MAX = 5 * 1024 * 1024;
export async function upload(file) {
  if (!TYPES.includes(file.type)) throw new Error('Use a JPG, PNG, WebP or GIF image.');
  if (file.size > MAX) throw new Error(`That image is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`);
  const form = new FormData(); form.append('image', file);
  return (await api('/api/admin/upload', { method: 'POST', body: form })).url;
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
