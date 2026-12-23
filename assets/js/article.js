// One story. Either written in the Business Centre (?id=), or built into the site as its own page (data-page), where a saved edit replaces the text.
import { $, el, safeUrl, plainDate } from './dom.js?v=fc440aa1';
import { networkContent, realNews, isSponsored, savedPage } from './content.js?v=fc440aa1';
import { joinStories, categoryOf } from './cards.js?v=fc440aa1';
import { blocks, summaryOf } from './prose.js?v=fc440aa1';
import { scroll, animate } from './motion.js?v=fc440aa1';
const id = new URLSearchParams(location.search).get('id'), page = $('#story').dataset.page, body = $('#story-body'), title = $('#story-title');
const SECTION = { Nigeria: 'nigeria-news.html', World: 'world-news.html', Ministry: 'ministry-news.html' };
const ready = body.children.length > 0; // the words are already in the page

function missing(heading, text) {
  title.textContent = heading; document.title = `${heading} | Mediablast Network`;
  body.replaceChildren(el('p', { text }), el('p', {}, el('a', { href: 'news.html', text: 'Go to all stories' })));
}
function takenDown() {
  missing('This story is no longer available', 'It has been taken off the website.');
  $('#story-meta').replaceChildren(); $('#story-pic').hidden = true;
  document.head.append(el('meta', { name: 'robots', content: 'noindex' }));
}
function write(n) {
  const paid = isSponsored(n), section = categoryOf(n), meta = $('#story-meta'), src = safeUrl(n.imageUrl), pic = $('#story-pic'), back = $('#story-back');
  title.textContent = n.title; document.title = `${n.title} | Mediablast Network`; $('meta[name=description]').content = summaryOf(n);
  back.href = SECTION[section] || 'news.html'; back.textContent = SECTION[section] ? `${section} news` : 'All news';
  meta.replaceChildren(...(paid ? [el('span', { class: 'sponsored', text: 'Sponsored' }), el('a', { href: 'disclosure.html', text: 'What this means' }), ' '] : [`${section}, `]), plainDate(n.publishedAt), n.author ? `. By ${n.author}` : '');
  pic.hidden = !src; pic.replaceChildren(...(src ? [el('img', { src, alt: n.alt || '' })] : []));
  const line = (r) => r.map((x) => (x.href ? el('a', { href: safeUrl(x.href), rel: paid ? 'sponsored nofollow noopener' : 'noopener', text: x.text }) : x.text));
  body.replaceChildren(...blocks(n.body).map((b) => (b.items ? el('ul', {}, b.items.map((i) => el('li', {}, line(i)))) : el(b.tag, {}, line(b.runs)))));
  $('script[data-story]')?.remove();
  document.head.append(el('script', { type: 'application/ld+json', 'data-story': true, text: JSON.stringify({ '@context': 'https://schema.org', '@type': paid ? 'AdvertiserContentArticle' : 'NewsArticle', headline: n.title, description: summaryOf(n), datePublished: n.publishedAt, image: src ? [src] : undefined, author: n.author ? { '@type': 'Person', name: n.author } : { '@type': 'Organization', name: 'Mediablast Newsroom' }, publisher: { '@type': 'Organization', name: 'Mediablast Network' } }) }));
}
function tools() {
  const say = (t) => { $('#share-status').textContent = t; };
  $('#story-share').hidden = false; $('#share-btn').hidden = !navigator.share;
  $('#share-btn').addEventListener('click', () => navigator.share({ title: title.textContent, url: location.href }).catch(() => {}));
  $('#copy-btn').addEventListener('click', () => navigator.clipboard.writeText(location.href).then(() => say('Link copied.'), () => say('Copy the address from your browser’s address bar.')));
  scroll(animate('#read-bar', { transform: ['scaleX(0)', 'scaleX(1)'] }, { ease: 'linear' }), { target: $('#story'), offset: ['start start', 'end end'] });
}

networkContent().then((c) => {
  $('#story').setAttribute('aria-busy', 'false');
  const n = realNews(c).find((x) => (page ? x.page === page : String(x.id) === id));
  if (page && savedPage(c, page)?.hidden) takenDown();
  else if (n) write(n);
  // Otherwise keep what is there. A copy held by the browser can be a minute old.
  else if (!ready) missing(c ? 'We can’t find that story' : 'We couldn’t load this story', c ? 'It may have been removed or the link may be incomplete.' : 'Check your connection and reload the page.');
  if (n || (ready && !savedPage(c, page)?.hidden)) tools();
  const box = $('#more-stories'), more = joinStories([...box.children], c, (x) => x !== n && (page ? x.page !== page : String(x.id) !== id)).slice(0, 3);
  box.replaceChildren(...more.map((s) => s.node)); $('#more').hidden = !more.length;
});
