// Paid placements. A slot stays hidden unless a real, active campaign is assigned to it.
import { $$, el, safeUrl } from './dom.js?v=fc440aa1';
import { rpc } from './db.js?v=fc440aa1';
export async function startAds() {
  const slots = $$('[data-ad-slot]');
  if (!slots.length) return;
  let list; try { list = await rpc('live_campaigns'); } catch { return; }
  for (const slot of slots) {
    const c = list.find((x) => x.placement === slot.dataset.adSlot), art = safeUrl(c?.artwork_url), to = safeUrl(c?.destination_url);
    if (!art || !to) continue;
    const count = (kind) => rpc('count_campaign', { p_campaign: c.id, p_kind: kind }, { keepalive: true }).catch(() => {});
    slot.append(el('a', { class: 'ad-unit', href: to, target: '_blank', rel: 'sponsored noopener', onclick: () => count('clicks') }, el('small', { text: `Advertisement: ${c.advertiser}` }), el('img', { src: art, alt: c.title, loading: 'lazy' })));
    slot.hidden = false;
    // Counted once, after half the unit has been visible for a full second.
    let t;
    const io = new IntersectionObserver(([e]) => { clearTimeout(t); if (e.isIntersecting) t = setTimeout(() => { io.disconnect(); count('impressions'); }, 1000); }, { threshold: 0.5 });
    io.observe(slot);
  }
}
