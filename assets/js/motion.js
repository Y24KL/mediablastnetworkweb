// The site's whole motion vocabulary lives here (see docs/DESIGN.md, Motion).
import { $, $$ } from './dom.js';
import { animate, inView, scroll, stagger } from '../vendor/motion.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const EASE = [0.16, 1, 0.3, 1];
const below = (n) => n.getBoundingClientRect().top > innerHeight * 0.92;

// Cut: pictures open along the logo's play-triangle angle.
function cuts() {
  for (const n of $$('[data-cut]')) {
    if (n.dataset.cut !== 'now' && !below(n)) continue;
    if (getComputedStyle(n).clipPath === 'none') continue;
    const end = getComputedStyle(n).clipPath;
    const wide = n.classList.contains('wide-pic');
    const start = wide ? 'polygon(0px 0px, 12% 0px, 0% 100%, 0px 100%)' : 'polygon(100% 0px, 100% 0px, 100% 100%, 88% 100%)';
    const open = () => animate(n, { clipPath: [start, end] }, { duration: 1.1, ease: EASE }).then(() => { n.style.clipPath = ''; });
    if (n.dataset.cut === 'now') { open(); continue; }
    n.style.clipPath = start;
    // A fully clipped element never intersects, so watch its parent.
    inView(n.parentElement, () => { open(); }, { margin: '0px 0px -15% 0px', amount: 'some' });
  }
}

// Arrive: rows that enter together, only when they start below the fold.
function arrivals() {
  const groups = ['.latest-side', '.vid-grid', '.progs', '.deflist', '.rundown', '.plain-list', '.ticks', '.built', '.sw-keys', '.events', 'tbody'];
  for (const g of $$(groups.join(','))) {
    const kids = [...g.children];
    if (!kids.length || !below(g)) continue;
    kids.forEach((k) => { k.style.opacity = '0'; });
    inView(g, () => {
      animate(kids, { opacity: [0, 1], transform: ['translateY(22px)', 'translateY(0px)'] }, { duration: 0.7, ease: EASE, delay: stagger(0.06) })
        .then(() => kids.forEach((k) => { k.style.opacity = ''; k.style.transform = ''; }));
    }, { amount: 0.08 });
  }
  for (const h of $$('main h2')) {
    if (!below(h) || h.classList.contains('vh') || h.closest('[hidden], dialog')) continue;
    h.style.clipPath = 'inset(-10% 100% -20% 0)';
    inView(h.parentElement, () => { animate(h, { clipPath: ['inset(-10% 100% -20% 0)', 'inset(-10% -2% -20% 0)'] }, { duration: 0.9, ease: EASE }).then(() => { h.style.clipPath = ''; }); }, { margin: '0px 0px -12% 0px' });
  }
}

// Depth: a small drift tied to scroll, on two elements at most per page.
function drift() {
  const phone = $('#device .device-phone');
  if (phone) scroll(animate(phone, { transform: ['translateY(48px)', 'translateY(-36px)'] }, { ease: 'linear' }), { target: $('#device'), offset: ['start end', 'end start'] });
  const still = $('.air-pic img');
  if (still) scroll(animate(still, { transform: ['scale(1.14) translateY(-3%)', 'scale(1.14) translateY(3%)'] }, { ease: 'linear' }), { target: $('.air-pic'), offset: ['start end', 'end start'] });
}

export function startMotion() {
  if (calm.matches) return;
  cuts(); arrivals(); drift();
}
export { animate, inView, scroll, stagger };
