import { $, $$, el, safeUrl, youTubeId } from './dom.js?v=fc440aa1';
import { rpc } from './db.js?v=fc440aa1';
import { animate, calm, EASE } from './motion.js?v=fc440aa1';
const btns = $$('#work-filters button'); let now = 'all';
const show = () => $$('.case').forEach((c) => { c.hidden = now !== 'all' && c.dataset.type !== now; });
function pick(f) {
  now = f; btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === f))); show();
  if (!calm.matches) animate('#cases', { opacity: [0.2, 1] }, { duration: 0.4, ease: EASE });
}
btns.forEach((b) => b.addEventListener('click', () => { pick(b.dataset.filter); history.replaceState(null, '', b.dataset.filter === 'all' ? location.pathname : `?type=${b.dataset.filter}`); }));
const t = new URLSearchParams(location.search).get('type');
if (btns.some((b) => b.dataset.filter === t)) pick(t);

// Projects published in the Business Centre come first.
rpc('published_portfolio').then((list) => {
  const fact = (k, v) => v && el('div', {}, el('dt', { text: k }), el('dd', { text: v }));
  $('#cases').prepend(...(list || []).map((p) => {
    const src = safeUrl(p.image_url), url = safeUrl(p.url), yt = youTubeId(p.youtube);
    return el('article', { class: `case case-${p.type === 'production' ? 'production' : 'software'}`, id: `project-${p.id}`, 'data-type': p.type },
      el('div', { class: 'case-pic' }, src && el('img', { src, alt: '', loading: 'lazy', decoding: 'async' })),
      el('div', { class: 'case-body' }, el('h2', { text: p.title }), el('p', { text: p.summary || '' }), (p.role || p.tech) && el('dl', { class: 'facts' }, fact('What we did', p.role), fact('Built with', p.tech)),
        yt && el('button', { class: 'btn btn-line', type: 'button', 'data-youtube': yt, 'data-title': p.title, text: 'Watch the film' }), url && el('a', { class: 'btn btn-line', href: url, target: '_blank', rel: 'noopener', text: 'Visit the site' })));
  }));
  show();
}).catch(() => {});
