// Comments from the live page: approve, hide or delete.
import { el, call, ask, status, sayer, when } from './api.js?v=fc440aa1';
const REST = '/rest/v1/live_comments', KINDS = ['Waiting', 'Shown', 'Hidden'];
export function startComments(root) {
  const st = status(), say = sayer(st), box = el('div', { class: 'rows' }); let kind = 'Waiting', run = 0;
  const pick = el('select', { 'aria-label': 'Which comments', onchange: () => { kind = pick.value; draw(); } }, [['Waiting', 'Waiting for you'], ['Shown', 'On the website'], ['Hidden', 'Hidden']].map(([v, t]) => el('option', { value: v, text: t })));
  root.append(el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', { text: 'Comments' }), el('div', { class: 'acts' }, pick, el('button', { class: 'mini', type: 'button', text: 'Refresh', onclick: () => draw() }))), st, box));
  const move = (c, to) => el('button', { class: 'mini', type: 'button', text: { Shown: 'Show', Hidden: 'Hide' }[to], onclick: async (e) => { e.target.disabled = true; try { await call(`${REST}?id=eq.${c.id}`, { method: 'PATCH', body: { status: to } }); say(to === 'Shown' ? 'Now on the live page.' : 'Hidden from the live page.'); await draw(); } catch (x) { say(x.message, true); e.target.disabled = false; } } });
  async function draw() {
    const mine = ++run;
    try {
      const { data } = await call(`${REST}?status=eq.${kind}&order=id.desc&limit=200`); if (mine !== run) return;
      box.replaceChildren(...(data.length ? data.map((c) => el('article', { class: 'said' }, el('p', { text: c.body }), el('p', { class: 'hint', text: `${c.name}, ${when(c.created_at, true)}` }), el('div', { class: 'acts' }, KINDS.slice(1).filter((k) => k !== c.status).map((k) => move(c, k)), el('button', { class: 'mini danger', type: 'button', text: 'Delete', onclick: async () => { if (!await ask('Delete this comment?', 'It will be removed for good.', 'Delete comment')) return; try { await call(`${REST}?id=eq.${c.id}`, { method: 'DELETE' }); await draw(); } catch (x) { say(x.message, true); } } })))) : [el('p', { class: 'none', text: { Waiting: 'Nothing is waiting for you.', Shown: 'No comments yet.', Hidden: 'Nothing is hidden.' }[kind] })]));
    } catch (e) { if (mine === run) box.replaceChildren(el('p', { class: 'none is-bad', text: e.message })); }
  }
  draw();
  setInterval(() => { if (!document.hidden && root.offsetParent && !root.contains(document.activeElement)) draw(); }, 20_000);
}
