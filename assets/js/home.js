import { $, $$, safeUrl } from './dom.js';
import { networkContent, realNews, realTagline, realProgrammes } from './content.js';
import { storyCard, programmeCard } from './cards.js';
import { animate, calm, stagger, settle, EASE, OUT } from './motion.js';

const pic = $('#hero-pic'), h1 = $('.hero h1');

// Opening: the play triangle appears, then opens into the live picture.
if (!calm.matches) {
  const words = h1.textContent.trim().split(/\s+/);
  const lines = words.length === 3 ? [words[0], words.slice(1).join(' ')] : null;
  if (lines) h1.replaceChildren(...lines.map((t, i) => { const a = document.createElement('span'), b = document.createElement('span'); a.className = 'ln'; b.textContent = t + (i ? '' : ' '); a.append(b); return a; }));
  const { width: w, height: h } = pic.getBoundingClientRect();
  const end = getComputedStyle(pic).clipPath;
  const th = Math.min(h * 0.5, 190), tw = th * 0.62, x = w * 0.52, y = (h - th) / 2;
  const tri = `polygon(${x}px ${y}px, ${x + tw}px ${y + th / 2}px, ${x + tw}px ${y + th / 2}px, ${x}px ${y + th}px)`;
  settle(animate(pic, { clipPath: [tri, tri, end] }, { duration: 1.35, times: [0, 0.18, 1], ease: EASE }), pic, 'clip-path');
  animate(pic.querySelector('picture'), { transform: ['scale(1.12)', 'scale(1)'] }, { duration: 1.8, ease: EASE });
  if (lines) animate($$('.ln > span', h1), { transform: ['translateY(105%)', 'translateY(0%)'] }, { duration: 1, ease: EASE, delay: stagger(0.09, { startDelay: 0.25 }) });
}

// Footage loads after everything else, and never on phones, data saver or reduced motion.
const v = $('#hero-video'), pause = $('#hero-pause');
const lean = calm.matches || matchMedia('(max-width: 760px)').matches || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
if (!lean) {
  const begin = () => setTimeout(() => {
    v.src = v.dataset.src;
    v.play().then(() => { v.classList.add('is-on'); pause.hidden = false; }).catch(() => {});
  }, 1400);
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin, { once: true });
  let chosen = false;
  pause.addEventListener('click', () => { chosen = !v.paused; if (v.paused) v.play(); else v.pause(); });
  v.addEventListener('pause', () => { pause.dataset.paused = ''; pause.setAttribute('aria-label', 'Play background video'); });
  v.addEventListener('play', () => { delete pause.dataset.paused; pause.setAttribute('aria-label', 'Pause background video'); });
  new IntersectionObserver(([e]) => { if (!v.src || chosen) return; if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }).observe(pic);
}

// Source switcher
const keys = $$('.sw-keys li'), shots = $$('.sw-shot');
let on = 0, busy = null;
function cut(i) {
  if (i === on) return;
  const from = shots[on], to = shots[i], down = i > on;
  busy?.complete?.();
  keys.forEach((k, n) => k.classList.toggle('is-on', n === i));
  on = i;
  if (calm.matches) { shots.forEach((s, n) => s.classList.toggle('is-on', n === i)); return; }
  to.classList.add('is-next');
  const a = down ? 'polygon(100% 0%, 100% 0%, 100% 100%, 130% 100%)' : 'polygon(0% 0%, 0% 0%, -30% 100%, 0% 100%)';
  const b = down ? 'polygon(-30% 0%, 100% 0%, 100% 100%, 0% 100%)' : 'polygon(0% 0%, 130% 0%, 100% 100%, 0% 100%)';
  busy = animate(to, { clipPath: [a, b] }, { duration: 0.34, ease: OUT });
  busy.then(() => { if (on !== i) return; shots.forEach((s, n) => { s.classList.toggle('is-on', n === i); s.classList.remove('is-next'); s.style.clipPath = ''; }); from.classList.remove('is-on'); if (shots[on] !== to) to.classList.remove('is-next'); });
}
keys.forEach((k, i) => { k.addEventListener('pointerenter', () => cut(i)); k.addEventListener('focusin', () => cut(i)); });

networkContent().then((c) => {
  if (!c) return;
  const tag = realTagline(c), hero = c.hero || {};
  if (tag) $('[data-field=hero-tagline]').textContent = tag;
  if (hero.title && hero.title.toLowerCase() !== h1.textContent.trim().toLowerCase()) h1.textContent = hero.title;
  const cta = $('[data-field=hero-cta]');
  if (hero.ctaText && hero.ctaText !== 'Watch Live Now') cta.textContent = hero.ctaText;
  if (safeUrl(hero.ctaLink)) cta.href = safeUrl(hero.ctaLink);
  const progs = realProgrammes(c);
  if (progs.length) $('#programmes').replaceChildren(...progs.slice(0, 4).map(programmeCard));
  const box = $('#home-stories'), news = realNews(c);
  if (news.length) box.replaceChildren(...[...news.map((n) => [+new Date(n.publishedAt), storyCard(n)]), ...[...box.children].map((n) => [+new Date(n.dataset.at), n])].sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, n]) => n));
});
