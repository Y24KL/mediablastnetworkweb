import { $, $$ } from './dom.js?v=fc440aa1';
$$('[data-place]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-place]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('#place-map').dataset.on = b.dataset.place;
}));
