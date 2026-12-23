// The site's whole motion vocabulary lives here (see docs/DESIGN.md, Motion).
import { $, $$ } from './dom.js?v=703d8a32';
import { animate, inView, scroll, stagger } from '../vendor/motion.js?v=703d8a32';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const EASE = [0.16, 1, 0.3, 1];
export const OUT = [0.23, 1, 0.32, 1];
// Motion writes the last frame inline after it finishes; hand the element back to the stylesheet.
export const settle = (motion, nodes, ...props) => motion.then(() => requestAnimationFrame(() => { for (const n of [nodes].flat()) for (const p of props) n.style.removeProperty(p); }));
const below = (n) => n.getBoundingClientRect().top > innerHeight * 0.92;

// Cut: pictures open along the logo's play-triangle angle.
function cuts() {
  for (const n of $$('[data-cut]')) {
    if (n.dataset.cut !== 'now' && !below(n)) continue;
    if (getComputedStyle(n).clipPath === 'none') continue;
    const end = getComputedStyle(n).clipPath;
    const wide = n.classList.contains('wide-pic');
    const start = wide ? 'polygon(0px 0px, 12% 0px, 0% 100%, 0px 100%)' : 'polygon(100% 0px, 100% 0px, 100% 100%, 88% 100%)';
    const open = () => settle(animate(n, { clipPath: [start, end] }, { duration: 1.1, ease: EASE }), n, 'clip-path');
    if (n.dataset.cut === 'now') { open(); continue; }
    n.style.clipPath = start;
    // A fully clipped element never intersects, so watch its parent.
    inView(n.parentElement, () => { open(); }, { margin: '0px 0px -15% 0px', amount: 'some' });
  }
}

// Arrive: picture sets enter once, with uneven gaps. Text and tables never move.
const GAPS = [0, 0.05, 0.09, 0.12];
function arrivals() {
  for (const g of $$('.latest-side, .vid-grid, .progs, .strip')) {
    const kids = [...g.children];
    if (!kids.length || !below(g)) continue;
    kids.forEach((k) => { k.style.opacity = '0'; });
    inView(g, () => {
      settle(animate(kids, { opacity: [0, 1], transform: ['translateY(14px)', 'translateY(0px)'] }, { duration: 0.5, ease: OUT, delay: (n) => GAPS[n] ?? 0.14 }), kids, 'opacity', 'transform');
    }, { amount: 'some', margin: '0px 0px -8% 0px' }); // a share of the height would never be reached on a long list
  }
}

// Depth: one phone screenshot drifts against the page behind it.
function drift() {
  const phone = $('#device .device-phone');
  if (phone) scroll(animate(phone, { transform: ['translateY(48px)', 'translateY(-36px)'] }, { ease: 'linear' }), { target: $('#device'), offset: ['start end', 'end start'] });
}

export function startMotion() {
  if (calm.matches) return;
  cuts(); arrivals(); drift();
}
export { animate, inView, scroll, stagger };
