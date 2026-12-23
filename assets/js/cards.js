import { $, el, safeUrl, youTubeId, plainDate } from './dom.js?v=703d8a32';
import { storyUrl, isSponsored, realNews, savedPage } from './content.js?v=703d8a32';
import { summaryOf } from './prose.js?v=703d8a32';

// Testimonies of Praise is watched in its own app.
export const APP = 'https://testimoniesofpraiseapp.com/#/download', APP_GROUP = 'Testimonies of Praise';

const cap = (s) => { const t = String(s || 'General').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
export const categoryOf = (n) => cap(n.category);

export function storyCard(n) {
  const src = safeUrl(n.imageUrl);
  return el('article', { class: 'story-card' },
    src && el('div', { class: 'pic' }, el('img', { src, alt: '', loading: 'lazy', decoding: 'async' })),
    el('div', {},
      el('p', { class: 'story-meta' }, isSponsored(n) ? el('span', { class: 'sponsored', text: 'Sponsored' }) : `${categoryOf(n)}, `, plainDate(n.publishedAt)),
      el('h3', {}, el('a', { href: storyUrl(n), text: n.title })),
      el('p', { text: summaryOf(n) })));
}

/** Cards built into the page joined by the saved stories, newest first. A saved copy replaces its built-in card. */
export function joinStories(cards, c, keep = () => true) {
  const built = cards.filter((n) => !savedPage(c, $('h3 a', n).getAttribute('href'))).map((node) => ({ node, at: +new Date(node.dataset.at) || 0, more: '' }));
  return [...realNews(c).filter(keep).map((n) => ({ node: storyCard(n), at: +new Date(n.publishedAt) || 0, more: n.body })), ...built].sort((a, b) => b.at - a.at);
}

export function programmeCard(p) {
  const src = safeUrl(p.imageUrl);
  const yt = youTubeId(p.videoUrl);
  return el('article', { class: 'prog', 'data-tag': p.tag || '' },
    el('div', { class: 'prog-pic' }, src && el('img', { src, alt: '', loading: 'lazy', decoding: 'async' })),
    el('div', { class: 'prog-body' },
      el('h3', { text: p.title }),
      el('p', { class: 'prog-tag', text: p.tag || 'Programme' }),
      el('p', { text: p.description || '' }),
      yt ? el('button', { class: 'link', type: 'button', 'data-youtube': yt, 'data-title': p.title, text: 'Watch a preview' })
        : el('a', { class: 'link', href: 'live.html', text: 'Open the live player' })));
}

export function episodeCard(g) {
  const yt = youTubeId(g.videoId);
  const drive = !yt && /^[\w-]{10,80}$/.test(g.driveFileId || '') ? g.driveFileId : '';
  const src = safeUrl(g.imageUrl) || (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : '');
  const pic = el('span', { class: 'vid-pic' }, src && el('img', { src, alt: '', loading: 'lazy' }), (yt || drive) && el('span', { class: 'play', 'aria-hidden': 'true' }));
  const title = el('span', { class: 'vid-title', text: g.title });
  if (g.group === APP_GROUP) { $('.play', pic)?.remove(); return el('article', { class: 'vid', 'data-video': yt }, el('a', { class: 'vid-btn', href: APP, target: '_blank', rel: 'noopener' }, pic, title)); }
  return el('article', { class: 'vid', 'data-video': yt }, yt || drive
    ? el('button', { class: 'vid-btn', type: 'button', 'data-title': g.title, ...(yt ? { 'data-youtube': yt } : { 'data-drive': drive }) }, pic, title)
    : el('div', {}, pic, title));
}
export { cap };
