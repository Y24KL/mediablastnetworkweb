// Story lists. Stories built into the page are joined by the ones published in the Business Centre, newest first.
import { $, el } from './dom.js';
import { networkContent, realNews } from './content.js';
import { storyCard, categoryOf } from './cards.js';
const grid = $('#blogGrid'), q = $('#blogSearch'), count = $('#news-count'), section = grid.dataset.section || '';
const entry = (node, at, more = '') => ({ node, at: +new Date(at) || 0, text: `${node.textContent} ${more}`.toLowerCase() });
let all = [...grid.children].map((n) => entry(n, n.dataset.at));
const none = (text, ...more) => el('div', { class: 'empty' }, el('p', { text }), ...more);
function draw() {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), hits = all.filter((s) => words.every((w) => s.text.includes(w)));
  count.textContent = `${hits.length} ${hits.length === 1 ? 'story' : 'stories'}`;
  grid.replaceChildren(...(hits.length ? hits.map((s) => s.node) : [none(words.length ? `No stories match “${q.value.trim()}”.` : 'New stories are on the way.', words.length && el('button', { class: 'link', type: 'button', text: 'Show all stories', onclick: () => { q.value = ''; draw(); q.focus(); } }))]));
}
$('#news-search').addEventListener('submit', (e) => e.preventDefault());
q.addEventListener('input', draw);
networkContent().then((c) => {
  const added = realNews(c).filter((n) => !section || categoryOf(n).toLowerCase() === section.toLowerCase());
  if (!added.length) return;
  all = [...added.map((n) => entry(storyCard(n), n.publishedAt, n.body)), ...all].sort((a, b) => b.at - a.at);
  draw();
});
