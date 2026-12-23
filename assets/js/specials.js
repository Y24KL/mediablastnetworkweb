// The episode library: built into the page, with anything added in the Business Centre placed first.
import { $, $$, el } from './dom.js?v=fc440aa1';
import { networkContent, realEpisodes } from './content.js?v=fc440aa1';
import { episodeCard, APP_GROUP } from './cards.js?v=fc440aa1';
import './film.js?v=fc440aa1';
import { animate, calm, stagger, OUT } from './motion.js?v=fc440aa1';
const grid = $('#eps'), bar = $('#ep-filters'), box = $('#ep-q'), count = $('#ep-count'), more = $('#ep-more'), app = $('#ep-app');
const STEP = 24, slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-'), flat = (s) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '');
let group = 'all', shown = 12;
grid.classList.add('js');

function draw(from = -1) {
  const words = flat(box.value).split(/\s+/).filter(Boolean);
  const hits = $$('.vid', grid).filter((v) => { const text = flat(v.textContent), ok = (group === 'all' || v.dataset.group === group) && words.every((w) => text.includes(w)); v.hidden = true; return ok; });
  hits.slice(0, shown).forEach((v) => { v.hidden = false; });
  more.hidden = hits.length <= shown;
  count.replaceChildren(hits.length ? `${hits.length} ${hits.length === 1 ? 'episode' : 'episodes'}` : 'Nothing matches that. ', ...(hits.length ? [] : [el('button', { class: 'link', type: 'button', text: 'Show everything', onclick: () => { box.value = ''; pick('all'); box.focus(); } })]));
  if (from < 0) return;
  const fresh = hits.slice(from, shown);
  if (!fresh.length) return;
  $('.vid-btn', fresh[0])?.focus({ preventScroll: true });
  if (!calm.matches) animate(fresh, { opacity: [0, 1], transform: ['translateY(12px)', 'translateY(0px)'] }, { duration: 0.28, ease: OUT, delay: stagger(0.02) }).then(() => fresh.forEach((n) => { n.style.opacity = ''; n.style.transform = ''; }));
}
function pick(g) {
  group = g; shown = 12;
  $$('button', bar).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === g)));
  app.hidden = g !== slug(APP_GROUP);
  draw();
  history.replaceState(null, '', g === 'all' ? location.pathname : `?show=${g}`);
}
bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(b.dataset.filter); });
box.addEventListener('input', () => { shown = 12; draw(); });
$('#ep-search').addEventListener('submit', (e) => e.preventDefault());
more.addEventListener('click', () => { const was = shown; shown += STEP; draw(was); });
const want = new URLSearchParams(location.search).get('show');
if ($$('button', bar).some((b) => b.dataset.filter === want)) pick(want); else draw();

networkContent().then((c) => {
  const added = realEpisodes(c);
  if (!added.length) return;
  const known = new Map($$('[data-video]', grid).map((v) => [v.dataset.video, v]));
  grid.prepend(...added.map((e) => {
    const n = episodeCard(e), g = e.group || 'Mediablast Specials', id = n.dataset.video;
    if (id) known.get(id)?.remove();
    n.dataset.group = slug(g); n.append(el('p', { class: 'vid-kind', text: g === APP_GROUP ? 'Watch in the app' : g }));
    if (![...bar.children].some((b) => b.dataset.filter === n.dataset.group)) bar.append(el('button', { type: 'button', 'aria-pressed': 'false', 'data-filter': n.dataset.group, text: g }));
    return n;
  }));
  draw();
});
