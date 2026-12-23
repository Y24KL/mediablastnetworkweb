import { $, $$, el, safeUrl } from './dom.js?v=fc440aa1';
import { networkContent } from './content.js?v=fc440aa1';
import { startMotion, animate, calm, settle, OUT } from './motion.js?v=fc440aa1';
import { startForms } from './forms.js?v=fc440aa1';
import { startAds } from './ads.js?v=fc440aa1';
import { startWelcome } from './welcome.js?v=fc440aa1';

function header() {
  const top = $('.top'), nav = $('#nav'), burger = $('.burger');
  const onScroll = () => top.classList.toggle('is-stuck', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const wide = matchMedia('(min-width: 1101px)');
  const subs = $$('.has-sub', nav);
  const setSub = (li, open) => $('button', li).setAttribute('aria-expanded', String(open));
  const closeSubs = (except) => subs.forEach((li) => li !== except && setSub(li, false));

  for (const li of subs) {
    if ($('[aria-current]', li)) li.classList.add('is-here');
    const btn = $('button', li);
    let hoverOpened = 0;
    btn.addEventListener('click', (e) => {
      // Keyboard use is instant; only pointer use animates.
      nav.toggleAttribute('data-instant', e.detail === 0);
      // On touch-and-mouse devices a hover opens first; do not let the click undo it.
      if (performance.now() - hoverOpened < 400) return;
      const open = btn.getAttribute('aria-expanded') !== 'true';
      if (wide.matches) closeSubs(li);
      setSub(li, open);
    });
    let timer;
    li.addEventListener('pointerenter', (e) => { if (wide.matches && e.pointerType === 'mouse') { clearTimeout(timer); nav.removeAttribute('data-instant'); closeSubs(li); if (btn.getAttribute('aria-expanded') !== 'true') hoverOpened = performance.now(); setSub(li, true); } });
    li.addEventListener('pointerleave', (e) => { if (wide.matches && e.pointerType === 'mouse') timer = setTimeout(() => setSub(li, false), 180); });
    li.addEventListener('focusout', (e) => { if (wide.matches && e.relatedTarget && !li.contains(e.relatedTarget)) setSub(li, false); });
  }
  document.addEventListener('click', (e) => { if (wide.matches && !e.target.closest('.has-sub')) closeSubs(); });

  const toggle = (open) => {
    burger.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    document.body.toggleAttribute('data-lock', open);
    for (const n of [$('main'), $('.foot')]) n.inert = open;
    if (open && !calm.matches) animate($$(':scope > ul > li, :scope > .btn', nav), { opacity: [0, 1], transform: ['translateX(20px)', 'translateX(0px)'] }, { duration: 0.3, ease: OUT, delay: (i) => 0.06 + i * 0.03 }).then(() => $$(':scope > ul > li, :scope > .btn', nav).forEach((n) => n.removeAttribute('style')));
  };
  burger.addEventListener('click', () => toggle(burger.getAttribute('aria-expanded') !== 'true'));
  wide.addEventListener('change', () => { toggle(false); closeSubs(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = subs.find((li) => $('button', li).getAttribute('aria-expanded') === 'true');
    if (wide.matches && open) { const f = open.contains(document.activeElement); setSub(open, false); if (f) $('button', open).focus(); } else if (nav.classList.contains('is-open')) { toggle(false); burger.focus(); }
  });
}

// One dialog plays every video. Nothing loads from YouTube until it is opened.
function player() {
  const box = $('#player'), frame = $('#player-frame'), title = $('#player-title');
  if (!box) return;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-youtube], [data-drive]');
    if (!b) return;
    const yt = b.dataset.youtube, name = b.dataset.title || 'Video';
    const src = yt ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}?autoplay=1&rel=0&playsinline=1` : `https://drive.google.com/file/d/${encodeURIComponent(b.dataset.drive)}/preview`;
    title.textContent = name;
    frame.replaceChildren(el('iframe', { src, title: name, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
    box.showModal();
    document.body.setAttribute('data-lock', '');
    if (!calm.matches) {
      const r = b.getBoundingClientRect(), t = box.getBoundingClientRect();
      const dx = r.left + r.width / 2 - (t.left + t.width / 2), dy = r.top + r.height / 2 - (t.top + t.height / 2);
      settle(animate(box, { transform: [`translate(${dx}px, ${dy}px) scale(${Math.max(0.25, r.width / t.width)})`, 'translate(0px, 0px) scale(1)'], opacity: [0.3, 1] }, { duration: 0.36, ease: OUT }), box, 'transform', 'opacity');
    }
  });
  box.addEventListener('close', () => { frame.replaceChildren(); document.body.removeAttribute('data-lock'); });
  box.addEventListener('click', (e) => { if (e.target !== box && !e.target.closest('[data-close]')) return;
    if (calm.matches || e.detail === 0) { box.close(); return; }
    animate(box, { opacity: [1, 0], transform: ['scale(1)', 'scale(.97)'] }, { duration: 0.15, ease: OUT }).then(() => { box.close(); requestAnimationFrame(() => { box.style.removeProperty('opacity'); box.style.removeProperty('transform'); }); });
  });
}

function tabs() {
  for (const root of $$('[data-tabs]')) {
    const list = $$('[role=tab]', root), panels = $$('[role=tabpanel]', root);
    $('.panels', root).classList.add('js');
    const pick = (i, focus) => {
      const was = list.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      list.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; });
      panels.forEach((p, n) => p.classList.toggle('is-on', n === i));
      if (focus) { list[i].focus({ preventScroll: true }); list[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      if (was !== i && !focus && !calm.matches) animate(panels[i], { opacity: [0, 1], transform: [`translateY(${i > was ? 10 : -10}px)`, 'translateY(0px)'] }, { duration: 0.22, ease: OUT });
    };
    list.forEach((t, i) => {
      t.addEventListener('click', () => pick(i));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        const to = d ? (i + d + list.length) % list.length : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1;
        if (to >= 0) { e.preventDefault(); pick(to, true); }
      });
    });
    pick(0);
  }
}

function applyLive(c) {
  if (!c?.live) return;
  const on = c.live.status === 'live';
  const bar = $('#onair');
  if (bar) {
    bar.classList.toggle('is-live', on);
    $('[data-live-state]', bar).textContent = on ? 'On air' : 'Off air';
    $('[data-live-title]', bar).textContent = c.live.streamTitle || 'Mediablast Network';
  }
  $$('[data-live-link]').forEach((n) => n.classList.toggle('is-live', on));
  for (const a of $$('[data-social]')) { const u = safeUrl(c.socials?.[a.dataset.social]); if (u) a.href = u; }
}

$$('[data-year]').forEach((n) => { n.textContent = new Date().getFullYear(); });
header(); player(); tabs(); startForms(); startAds(); startWelcome();
startMotion();
networkContent().then(applyLive);
