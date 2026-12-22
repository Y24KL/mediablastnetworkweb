import { el, safeUrl, youTubeId, plainDate } from './dom.js';
import { storyUrl, isSponsored } from './content.js';

const cap = (s) => { const t = String(s || 'General').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
export const categoryOf = (n) => cap(n.category);

export function storyCard(n) {
  const src = safeUrl(n.imageUrl);
  const text = String(n.body || '').split(/\n\s*\n/)[0];
  return el('article', { class: 'story-card' },
    src && el('div', { class: 'pic' }, el('img', { src, alt: '', loading: 'lazy', decoding: 'async' })),
    el('div', {},
      el('p', { class: 'story-meta' }, isSponsored(n) ? el('span', { class: 'sponsored', text: 'Sponsored' }) : `${categoryOf(n)}, `, plainDate(n.publishedAt)),
      el('h3', {}, el('a', { href: storyUrl(n), text: n.title })),
      el('p', { text: text.length > 150 ? text.slice(0, 150).trim() + '…' : text })));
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
  return el('article', { class: 'vid' }, yt || drive
    ? el('button', { class: 'vid-btn', type: 'button', 'data-title': g.title, ...(yt ? { 'data-youtube': yt } : { 'data-drive': drive }) }, pic, title)
    : el('div', {}, pic, title));
}
export { cap };
