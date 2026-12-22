import { $ } from './dom.js';
import { el } from './dom.js';
import { specialsContent, realGallery } from './content.js';
import { episodeCard } from './cards.js';
specialsContent().then((c) => {
  const badge = $('#specialsStatusBadge'), text = $('span:last-child', badge);
  if (!c) { text.textContent = 'Live status unavailable'; return; }
  const on = c.live?.status === 'live';
  badge.classList.toggle('is-live', on);
  const next = c.live?.nextStreamAt ? new Date(c.live.nextStreamAt) : null;
  text.textContent = on ? 'On air now' : next && next > new Date() ? `Next live: ${next.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}` : 'Off air';
  const list = realGallery(c);
  if (list.length) $('#specialsGallery').replaceChildren(el('div', { class: 'vid-grid' }, list.map(episodeCard)));
});
