import { $, $$ } from './dom.js';
import { animate, calm, EASE } from './motion.js';
const btns = $$('#work-filters button'), cases = $$('.case');
function pick(f) {
  btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === f)));
  cases.forEach((c) => { c.hidden = f !== 'all' && c.dataset.type !== f; });
  if (!calm.matches) animate('#cases', { opacity: [0.2, 1] }, { duration: 0.4, ease: EASE });
}
btns.forEach((b) => b.addEventListener('click', () => { pick(b.dataset.filter); history.replaceState(null, '', b.dataset.filter === 'all' ? location.pathname : `?type=${b.dataset.filter}`); }));
const t = new URLSearchParams(location.search).get('type');
if (btns.some((b) => b.dataset.filter === t)) pick(t);
