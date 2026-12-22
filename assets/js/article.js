import { $, el, safeUrl, plainDate } from './dom.js';
import { networkContent, realNews, isSponsored } from './content.js';
import { storyCard, categoryOf } from './cards.js';
import { blocks, summaryOf } from './prose.js';
import { scroll, animate } from './motion.js';
const id = new URLSearchParams(location.search).get('id');
networkContent().then((c) => {
  $('#story').setAttribute('aria-busy', 'false');
  const ready = $('#story-body').children.length > 0; // story.php has already written it
  if (!c && ready) return;
  const all = realNews(c), n = all.find((x) => String(x.id) === id);
  if (!n && ready) return; // a copy kept by the browser can be a minute old
  if (!n) {
    $('#story-title').textContent = c ? 'We can’t find that story' : 'We couldn’t load this story';
    $('#story-body').replaceChildren(el('p', { text: c ? 'It may have been removed or the link may be incomplete.' : 'Check your connection and reload the page.' }), el('p', {}, el('a', { href: 'news.html', text: 'Go to all stories' })));
    return;
  }
  document.title = `${n.title} | Mediablast Network`;
  $('#story-title').textContent = n.title;
  const meta = $('#story-meta'); meta.replaceChildren();
  if (isSponsored(n)) meta.append(el('span', { class: 'sponsored', text: 'Sponsored' }), el('a', { href: 'disclosure.html', text: 'What this means' }), ' ');
  else meta.append(`${categoryOf(n)}, `);
  meta.append(plainDate(n.publishedAt), n.author ? `. By ${n.author}` : '');
  const src = safeUrl(n.imageUrl);
  if (src) { $('#story-pic').replaceChildren(el('img', { src, alt: '' })); $('#story-pic').hidden = false; }
  const line = (r) => r.map((x) => (x.href ? el('a', { href: safeUrl(x.href), rel: isSponsored(n) ? 'sponsored nofollow noopener' : 'noopener', text: x.text }) : x.text));
  $('#story-body').replaceChildren(...blocks(n.body).map((b) => (b.items ? el('ul', {}, b.items.map((i) => el('li', {}, line(i)))) : el(b.tag, {}, line(b.runs)))));
  $('meta[name=description]').content = summaryOf(n);
  if (!$('script[data-story]')) document.head.append(el('script', { type: 'application/ld+json', text: JSON.stringify({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: n.title, datePublished: n.publishedAt, image: src ? [src] : undefined, publisher: { '@type': 'Organization', name: 'Mediablast Network' } }) }));
  $('#story-share').hidden = false;
  const say = (t) => { $('#share-status').textContent = t; };
  $('#share-btn').hidden = !navigator.share;
  $('#share-btn').addEventListener('click', () => navigator.share({ title: n.title, url: location.href }).catch(() => {}));
  $('#copy-btn').addEventListener('click', () => navigator.clipboard.writeText(location.href).then(() => say('Link copied.'), () => say('Copy the address from your browser’s address bar.')));
  const more = all.filter((x) => x !== n).slice(0, 3);
  if (more.length) { $('#more-stories').append(...more.map(storyCard)); $('#more').hidden = false; }
  scroll(animate('#read-bar', { transform: ['scaleX(0)', 'scaleX(1)'] }, { ease: 'linear' }), { target: $('#story'), offset: ['start start', 'end end'] });
});
