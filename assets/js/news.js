import { $, $$, el } from './dom.js';
import { networkContent, realNews } from './content.js';
import { storyCard, categoryOf } from './cards.js';
const grid = $('#blogGrid'), bar = $('#blogFilterBtns'), q = $('#blogSearch'), count = $('#news-count');
let all = [], pick = 'All';
const none = (text, ...more) => el('div', { class: 'empty' }, el('p', { text }), ...more);
function draw() {
  const s = q.value.trim().toLowerCase();
  const hits = all.filter((n) => (pick === 'All' || categoryOf(n) === pick) && (!s || `${n.title} ${n.body} ${n.category}`.toLowerCase().includes(s)));
  count.textContent = `${hits.length} ${hits.length === 1 ? 'story' : 'stories'}`;
  grid.replaceChildren(...(hits.length ? hits.map(storyCard) : [none(`No stories match “${q.value.trim() || pick}”.`, el('button', { class: 'link', type: 'button', text: 'Show all stories', onclick: () => { q.value = ''; pick = 'All'; bars(); draw(); } }))]));
}
function bars() {
  const cats = [...new Set(all.map(categoryOf))];
  bar.replaceChildren(...(cats.length < 2 ? [] : ['All', ...cats].map((t) => el('button', { type: 'button', 'aria-pressed': String(t === pick), text: t, onclick: () => { pick = t; $$('button', bar).forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === t))); draw(); } }))));
}
$('#news-search').addEventListener('submit', (e) => e.preventDefault());
grid.replaceChildren(none('Loading stories.'));
networkContent().then((c) => {
  grid.setAttribute('aria-busy', 'false');
  all = realNews(c);
  if (!all.length) {
    $('#news-search').hidden = true;
    return grid.replaceChildren(none(c ? 'New written stories are on the way. Our latest video reports are below.' : 'We couldn’t load the stories. Check your connection and reload the page. Video reports are below.'));
  }
  bars(); draw(); q.addEventListener('input', draw);
});
