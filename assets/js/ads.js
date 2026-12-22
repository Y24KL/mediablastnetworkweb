// Paid placements. A slot stays hidden unless a real, active campaign is assigned to it.
import { $$, el, safeUrl } from './dom.js';
export async function startAds() {
  const cfg = window.MB_CONFIG || {};
  const slots = $$('[data-ad-slot]');
  if (!cfg.BUSINESS_API || !cfg.API_BASE || !slots.length) return;
  let list = [];
  try { const r = await fetch(cfg.API_BASE + '/api/campaigns'); if (r.ok) list = await r.json(); } catch { return; }
  for (const slot of slots) {
    const c = list.find((x) => x.placement === slot.dataset.adSlot);
    const art = safeUrl(c?.artwork_url);
    if (!c || !art) continue;
    const hit = `${cfg.API_BASE}/api/campaigns/${encodeURIComponent(c.id)}`;
    slot.append(el('a', { class: 'ad-unit', href: hit + '/click', target: '_blank', rel: 'sponsored noopener' }, el('small', { text: `Advertisement: ${c.advertiser}` }), el('img', { src: art, alt: c.title, loading: 'lazy' })));
    slot.hidden = false;
    // Counted once, after half the unit has been visible for a full second.
    let t;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e.isIntersecting) t = setTimeout(() => { io.disconnect(); fetch(hit + '/impression', { method: 'POST', keepalive: true }).catch(() => {}); }, 1000);
    }, { threshold: 0.5 });
    io.observe(slot);
  }
}
