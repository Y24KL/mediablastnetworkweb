// Live viewer numbers. Browsers, group sizes and people are kept apart on purpose.
import { el, biz, cfg, when } from './api.js';
const ACTIVE = 45_000;
async function read() {
  if (cfg.BUSINESS_API) return biz('/viewing');
  const get = async (q) => {
    let r; try { r = await fetch(`${cfg.SUPABASE_URL}/rest/v1/${q}`, { headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}` }, signal: AbortSignal.timeout(15_000) }); } catch { throw new Error('The viewer database can’t be reached. Its Supabase project may be paused or deleted. The live player still works without it.'); }
    if (!r.ok) throw new Error(`The viewer database refused the request (${r.status}).`);
    return r.json();
  };
  const sessions = await get('stream_sessions?select=*&order=started_at.desc&limit=11');
  const viewers = sessions[0] ? await get(`stream_viewers?select=id,name,group_size,joined_at,last_seen,left_at&session_id=eq.${encodeURIComponent(sessions[0].id)}&order=joined_at.desc`) : [];
  return { sessions, viewers };
}
export function startViewing(root) {
  const box = el('div', {}), stamp = el('span', { class: 'hint' });
  const btn = el('button', { class: 'mini', type: 'button', text: 'Refresh', onclick: draw });
  root.append(el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', { text: 'Live viewing' }), el('div', { class: 'acts' }, stamp, btn)), box));
  async function draw() {
    btn.disabled = true;
    try {
      const { sessions, viewers } = await read(), now = Date.now();
      if (!sessions.length) box.replaceChildren(el('p', { class: 'none', text: 'No broadcast has been counted yet. Numbers appear when someone opens the live page.' }));
      else {
        const s = sessions[0], open = !s.ended_at, on = viewers.filter((v) => open && !v.left_at && now - new Date(v.last_seen) < ACTIVE), size = (l) => l.reduce((t, v) => t + (v.group_size || 1), 0);
        const fact = (t, v, h) => el('div', {}, el('dt', { text: t }), el('dd', {}, el('b', { text: v.toLocaleString() }), el('span', { text: h })));
        box.replaceChildren(
          el('p', {}, el('b', { text: s.title }), open ? `, open since ${when(s.started_at, true)}` : `, ended ${when(s.ended_at, true)}`),
          el('dl', { class: 'figures' }, fact('Watching now', on.length, 'browsers seen in the last 45 seconds'), fact('Viewing sessions', viewers.length, 'times the player was opened. One person can open it twice.'), fact('Group size, self-reported', size(viewers), 'what viewers typed in. An estimate, not verified people.')),
          viewers.length ? el('details', { class: 'row' }, el('summary', { text: 'Latest viewers' }), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['Name', 'Group', 'Joined', 'Now'].map((x) => el('th', { scope: 'col', text: x })))), el('tbody', {}, viewers.slice(0, 25).map((v) => el('tr', {}, el('td', { text: v.name || 'No name given' }), el('td', { text: v.group_size || 1 }), el('td', { text: when(v.joined_at, true) }), el('td', { text: on.includes(v) ? 'Watching' : 'Left' }))))))) : null,
          sessions.length > 1 ? el('details', { class: 'row' }, el('summary', { text: 'Earlier broadcasts' }), el('ul', { class: 'lines' }, sessions.slice(1).map((x) => el('li', {}, el('b', { text: x.title }), ` ${when(x.started_at, true)}${x.ended_at ? ` to ${when(x.ended_at, true)}` : ''}`)))) : null);
        [...box.childNodes].forEach((c) => c.nodeType === 3 && c.remove());
      }
      stamp.textContent = `Updated ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
    } catch (e) { box.replaceChildren(el('p', { class: 'none is-bad', text: e.message })); }
    btn.disabled = false;
  }
  draw();
}
