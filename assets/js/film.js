// The home and Specials openings: our own film from YouTube, silent and looping over the still picture.
import { $, el } from './dom.js?v=fc440aa1';
import { calm } from './motion.js?v=fc440aa1';
const pic = $('[data-film]'), btn = $('#hero-pause'), id = pic?.dataset.film, HOME = 'https://www.youtube-nocookie.com';
// The part of the 1280 by 720 film inside its decorative frame and above its captions.
const LOOP = [1.5, 24.5]; // seconds: arrivals, the congregation and the interview, before the title cards
const CROP = { x: 190, y: 62, w: 1025, h: 438 };
let frame = null, playing = false, chosen = false, timer, stall;
const tell = (func, args = []) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), HOME);
function fit() {
  if (!frame) return;
  const { width: W, height: H } = pic.getBoundingClientRect(), s = Math.max(W / CROP.w, H / CROP.h);
  Object.assign(frame.style, { width: `${1280 * s}px`, height: `${720 * s}px`, left: `${(W - CROP.w * s) / 2 - CROP.x * s}px`, top: `${-CROP.y * s}px` });
}
function show(on) {
  playing = on; clearTimeout(timer);
  if (on) timer = setTimeout(() => frame.classList.add('is-on'), 3200); // YouTube shows its title for the first moments
  else frame?.classList.remove('is-on');
  btn.toggleAttribute('data-paused', !on); btn.setAttribute('aria-label', on ? 'Pause background video' : 'Play background video');
}
function load() {
  const q = new URLSearchParams({ autoplay: 1, mute: 1, controls: 0, loop: 1, playlist: id, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, enablejsapi: 1, origin: location.origin });
  frame = el('iframe', { src: `${HOME}/embed/${id}?${q}`, title: 'Background film', tabindex: '-1', 'aria-hidden': 'true', allow: 'autoplay; encrypted-media', referrerpolicy: 'strict-origin-when-cross-origin' });
  frame.addEventListener('load', () => { let n = 0; const t = setInterval(() => { frame.contentWindow.postMessage('{"event":"listening","id":1}', HOME); if (playing || ++n > 40) clearInterval(t); }, 250); });
  pic.append(frame); fit(); new ResizeObserver(fit).observe(pic);
}
if (pic) {
  addEventListener('message', (e) => {
    if (e.origin !== HOME || e.source !== frame?.contentWindow) return;
    let info; try { info = JSON.parse(e.data).info; } catch { return; }
    const s = info?.playerState;
    if (info?.currentTime > LOOP[1]) tell('seekTo', [LOOP[0], true]);
    // If the film stops to load, the still picture comes back until it moves again.
    if (s != null) { clearTimeout(stall); if (s === 3 && playing) stall = setTimeout(() => show(false), 1200); }
    if (s === 1 && !playing) show(true); else if (s === 2 && playing) show(false);
  });
  btn.hidden = false; btn.dataset.paused = ''; btn.setAttribute('aria-label', 'Play background video');
  btn.addEventListener('click', () => { chosen = playing; if (!frame) load(); else if (playing) { tell('pauseVideo'); show(false); } else tell('playVideo'); });
  new IntersectionObserver(([e]) => { if (frame && !chosen) tell(e.isIntersecting ? 'playVideo' : 'pauseVideo'); }).observe(pic);
  const lean = calm.matches || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
  if (!lean) { if (document.readyState === 'complete') load(); else addEventListener('load', load, { once: true }); }
}
