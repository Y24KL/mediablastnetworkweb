// Story lists. Stories built into the page are joined by the ones published in the Business Centre, newest first.
import { $, el } from './dom.js?v=703d8a32';
import { networkContent } from './content.js?v=703d8a32';
import { joinStories, categoryOf } from './cards.js?v=703d8a32';
const grid = $('#blogGrid'), q = $('#blogSearch'), count = $('#news-count'), section = grid.dataset.section || '';
const entry = ({ node, more }) => ({ node, text: `${node.textContent} ${more}`.toLowerCase() }), built = [...grid.children];
let all = built.map((node) => entry({ node, more: '' }));
const none = (text, ...more) => el('div', { class: 'empty' }, el('p', { text }), ...more);
function draw() {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), hits = all.filter((s) => words.every((w) => s.text.includes(w)));
  count.textContent = `${hits.length} ${hits.length === 1 ? 'story' : 'stories'}`;
  grid.replaceChildren(...(hits.length ? hits.map((s) => s.node) : [none(words.length ? `No stories match “${q.value.trim()}”.` : 'New stories are on the way.', words.length && el('button', { class: 'link', type: 'button', text: 'Show all stories', onclick: () => { q.value = ''; draw(); q.focus(); } }))]));
}
$('#news-search').addEventListener('submit', (e) => e.preventDefault());
q.addEventListener('input', draw);
networkContent().then((c) => {
  if (!c?.news?.length) return;
  all = joinStories(built, c, (n) => !section || categoryOf(n).toLowerCase() === section.toLowerCase()).map(entry);
  draw();
});
