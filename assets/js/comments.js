// Live comments beside the player. Names and messages are only ever added as text.
import { $, el } from './dom.js?v=703d8a32';
import { rpc } from './db.js?v=703d8a32';
const EVERY = 8000;
const box = $('#talk'), list = $('#talk-list'), form = $('#talk-form'), says = $('#talk-status'), fresh = $('#talk-new');
const store = (k, v, area) => { try { if (v === undefined) return area.getItem(k); area.setItem(k, v); } catch { /* storage is optional */ } return null; };
let visitor = store('mbn_visitor', undefined, sessionStorage);
if (!visitor) { visitor = crypto.randomUUID?.() || String(Math.random()).slice(2); store('mbn_visitor', visitor, sessionStorage); }
let seen = 0, timer = 0, failed = 0, busy = false;

const say = (t, bad) => { says.textContent = t; says.classList.toggle('is-error', !!bad); };
const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const atEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
const toEnd = () => { list.scrollTop = list.scrollHeight; fresh.hidden = true; };

function draw(comments) {
  const stick = atEnd() || !seen, keep = new Map([...list.children].filter((n) => n.dataset.id).map((n) => [n.dataset.id, n]));
  const last = Number(comments.at(-1)?.id || 0), news = seen && last > seen;
  const rows = comments.map((c) => keep.get(String(c.id)) || el('li', { 'data-id': c.id }, el('p', { class: 'talk-who' }, el('b', { text: c.name }), ' ', el('time', { datetime: c.at, text: time(c.at) })), el('p', { text: c.body })));
  if (rows.length !== list.children.length || rows.some((r, i) => r !== list.children[i])) list.replaceChildren(...(rows.length ? rows : [el('li', { class: 'talk-none', text: 'No comments yet. Say hello.' })]));
  if (stick) toEnd(); else if (news) fresh.hidden = false;
  seen = Math.max(seen, last, 1);
}
async function load() {
  clearTimeout(timer);
  if (document.hidden) return;
  try {
    const r = await rpc('read_comments', {}, { timeout: 10_000 });
    failed = 0; box.hidden = r.mode === 'off'; form.hidden = false;
    box.parentElement.classList.toggle('has-talk', !box.hidden);
    draw(r.comments || []);
  } catch (e) {
    failed++;
    if (!seen) { box.hidden = false; form.hidden = true; box.parentElement.classList.add('has-talk'); list.replaceChildren(el('li', { class: 'talk-none', text: 'Comments are closed right now.' })); if (e.missing) return; }
  }
  // Slow down politely when the connection or the database is struggling.
  timer = setTimeout(load, Math.min(60_000, EVERY * 2 ** Math.min(failed, 3)));
}

if (box) {
  form.elements.name.value = store('mbn_name', undefined, localStorage) || '';
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy) return;
    const name = form.elements.name.value.trim(), body = form.elements.body.value.trim();
    if (!name) { say('Enter a name to show with your comment.', true); return form.elements.name.focus(); }
    if (!body) { say('Write a comment first.', true); return form.elements.body.focus(); }
    busy = true; $('button', form).disabled = true; say('');
    try {
      const status = await rpc('post_comment', { p_name: name, p_body: body, p_visitor: visitor });
      store('mbn_name', name, localStorage); form.elements.body.value = '';
      say(status === 'Waiting' ? 'Thank you. Your comment will show once our team has checked it.' : 'Posted.');
      await load(); toEnd();
    } catch (x) { say(x.shown ? x.message : 'That didn’t post. Your comment is still here, so try again.', true); }
    busy = false; $('button', form).disabled = false; form.elements.body.focus();
  });
  form.elements.body.addEventListener('input', () => { if (says.textContent) say(''); });
  fresh.addEventListener('click', toEnd);
  list.addEventListener('scroll', () => { if (atEnd()) fresh.hidden = true; }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();
}
