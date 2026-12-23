import { $, $$, el } from './dom.js?v=fc440aa1';
import { networkContent, realProgrammes } from './content.js?v=fc440aa1';
import { programmeCard } from './cards.js?v=fc440aa1';
const list = $('#programmes'), bar = $('#prog-filters');
function filters() {
  const tags = [...new Set($$('.prog', list).map((p) => p.dataset.tag).filter(Boolean))];
  if (tags.length < 2) return bar.replaceChildren();
  bar.replaceChildren(...['All', ...tags].map((t, i) => el('button', { type: 'button', 'aria-pressed': String(i === 0), text: t, onclick: (e) => {
    $$('button', bar).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    $$('.prog', list).forEach((p) => { p.hidden = i > 0 && p.dataset.tag !== t; p.style.display = p.hidden ? 'none' : ''; });
  } })));
}
filters();
networkContent().then((c) => { const p = realProgrammes(c); if (p.length) { list.replaceChildren(...p.map(programmeCard)); filters(); } });
