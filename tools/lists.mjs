// Static HTML for data-driven lists, so pages work before (or without) JavaScript.
const play = '<span class="play" aria-hidden="true"></span>';
const video = ({ esc, img }, v, size, big) => `<article class="vid${big ? ' vid-big' : ''}"><button class="vid-btn" type="button" data-youtube="${v.id}" data-title="${esc(v.title)}"><span class="vid-pic">${img('yt-' + v.id, '', size)}${play}</span><span class="vid-title">${esc(v.title)}</span></button><p class="vid-kind">${esc(v.kind)}</p></article>`;

export const latest = (c, kinds) => {
  const [a, ...r] = c.videos.filter((v) => (kinds ? kinds.split(',').includes(v.kind) : v.home));
  return `<div class="latest">${video(c, a, '(min-width: 900px) 58vw, 100vw', true)}<div class="latest-side">${r.slice(0, 4).map((v) => video(c, v, '(min-width: 900px) 18vw, 40vw')).join('')}</div></div>`;
};
export const videos = (c, kind) => `<div class="vid-grid">${c.videos.filter((v) => !kind || v.kind === kind).map((v) => video(c, v, '(min-width: 900px) 30vw, (min-width: 600px) 45vw, 100vw')).join('')}</div>`;

const programme = (c, p) => `<article class="prog" data-tag="${c.esc(p.tag)}"><div class="prog-pic">${c.img(p.image, p.alt, '(min-width: 900px) 30vw, 100vw')}</div><div class="prog-body"><h3>${c.esc(p.title)}</h3><p class="prog-tag">${c.esc(p.tag)}</p><p>${c.esc(p.description)}</p>${p.youtube ? `<button class="link" type="button" data-youtube="${p.youtube}" data-title="${c.esc(p.title)}">Watch a preview</button>` : `<a class="link" href="${p.href}">${c.esc(p.cta)}</a>`}</div></article>`;
export const programmes = (c, n) => `<div class="progs" id="programmes" data-limit="${n || ''}">${c.programmes.slice(0, n || 99).map((p) => programme(c, p)).join('')}</div>`;

export const events = (c) => `<ol class="events" id="events">${[...c.events].sort((a, b) => b.start.localeCompare(a.start)).map((e) => `<li class="event" data-start="${e.start}" data-end="${e.end}"><div class="event-pic">${c.img(e.image, e.alt, '(min-width: 900px) 22vw, 40vw')}</div><div><h3>${c.esc(e.title)}</h3><p class="event-when"><time datetime="${e.start}">${c.esc(e.when)}</time></p><p>${c.esc(e.description)}</p></div></li>`).join('')}</ol>`;

export const work = (c) => c.portfolio.filter((p) => p.publish).map((p, i) => `<article class="case case-${p.type}" id="${p.id}" data-type="${p.type}"><div class="case-pic" data-cut>${c.img(p.image, p.alt, '(min-width: 900px) 62vw, 100vw')}${p.phone ? `<div class="case-phone">${c.img(p.phone, '', '180px')}</div>` : ''}</div><div class="case-body"><h2>${c.esc(p.title)}</h2><p>${c.esc(p.summary)}</p><dl class="facts"><div><dt>What we did</dt><dd>${c.esc(p.role)}</dd></div>${p.tech ? `<div><dt>Built with</dt><dd>${c.esc(p.tech)}</dd></div>` : ''}</dl>${p.youtube ? `<button class="btn btn-line" type="button" data-youtube="${p.youtube}" data-title="${c.esc(p.title)}">Watch the film</button>` : ''}${p.url ? `<a class="btn btn-line" href="${p.url}" target="_blank" rel="noopener">Visit the site</a>` : ''}</div></article>`).join('');

// Every episode on the channel. Pictures are ours, so nothing loads from YouTube until someone presses play.
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-');
const GROUPS = ['Mediablast Specials', 'Testimonies of Praise', 'Broadcasts', 'Music', 'Weddings and events', 'Healing and testimonies', 'Features', 'Shorts'];
const APP = 'https://testimoniesofpraiseapp.com/#/download', APP_GROUP = 'Testimonies of Praise'; // watched in its own app
export const episodes = (c) => `<div class="vid-grid eps" id="eps">${c.episodes.map((e) => {
  const app = e.group === APP_GROUP, inner = `<span class="vid-pic">${c.img('ep-' + e.id, '', '(min-width: 900px) 30vw, (min-width: 600px) 45vw, 100vw')}${app ? '' : play}</span><span class="vid-title">${c.esc(e.title)}</span>`;
  return `<article class="vid" data-group="${slug(e.group)}" data-video="${e.id}">${app ? `<a class="vid-btn" href="${APP}" target="_blank" rel="noopener">${inner}</a>` : `<button class="vid-btn" type="button" data-youtube="${e.id}" data-title="${c.esc(e.title)}">${inner}</button>`}<p class="vid-kind">${app ? 'Watch in the app' : c.esc(e.group)}${e.length ? `, ${e.length}` : ''}</p></article>`;
}).join('')}</div>`;
export const episodeFilters = (c) => `<button type="button" aria-pressed="true" data-filter="all">Everything</button>${GROUPS.filter((g) => c.episodes.some((e) => e.group === g)).map((g) => `<button type="button" aria-pressed="false" data-filter="${slug(g)}">${g}</button>`).join('')}`;

// Stories written in src/stories. The first argument picks a section, the second a limit.
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
export const storyDay = day;
export const stories = (c, a = '') => { const [section, n, not] = a.split('|'); return c.stories.filter((s) => (!section || s.category === section) && s.file !== not).slice(0, +n || 99).map((s) => `<article class="story-card" data-at="${s.published}">${s.image ? `<div class="pic">${c.img(s.image, '', '(min-width: 900px) 60vw, 100vw')}</div>` : ''}<div><p class="story-meta">${s.category}, ${day(s.published)}</p><h3><a href="${s.file}">${c.esc(s.title)}</a></h3><p>${c.esc(s.summary)}</p></div></article>`).join(''); };
