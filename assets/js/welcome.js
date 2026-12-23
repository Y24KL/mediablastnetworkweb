// The spoken welcome: once each time the site is opened.
// Browsers block sound until someone taps or presses a key, so when that happens it waits for the first one.
import { $, el } from './dom.js?v=fc440aa1';
const DONE = 'mb_welcomed', OFF = 'mb_welcome', WORDS = 'Welcome to Mediablast Network, Reaching Every World';
const get = (s, k) => { try { return s.getItem(k); } catch { return null; } }, set = (s, k, v) => { try { s.setItem(k, v); } catch { /* storage is optional */ } };
const TAPS = ['pointerup', 'keydown'];

export function startWelcome() {
  const toggle = $('#voice-toggle'), voice = new Audio(); voice.preload = 'none'; voice.src = 'assets/audio/welcome.mp3';
  const chip = el('aside', { class: 'hello', hidden: true, 'aria-label': 'Spoken welcome' }), text = el('span'), act = el('button', { type: 'button', class: 'link' }); chip.append(text, act); document.body.append(chip);
  const off = () => get(localStorage, OFF) === 'off';
  let waiting = false, wanted = false, timer;
  // Another sound is, or is about to be, playing.
  const otherSound = () => $('#player')?.open || [...document.querySelectorAll('video, audio')].some((m) => !m.paused && !m.muted) || !!$('#media-container > iframe');

  const hide = () => { clearTimeout(timer); chip.hidden = true; };
  const unwait = () => { waiting = false; TAPS.forEach((t) => removeEventListener(t, first, true)); };
  const stop = () => { unwait(); wanted = false; voice.pause(); hide(); };
  const finish = () => { set(sessionStorage, DONE, '1'); stop(); };
  function wait() {
    if (waiting) return; waiting = true;
    TAPS.forEach((t) => addEventListener(t, first, true));
    text.textContent = 'We have a welcome for you'; act.textContent = 'Hear it'; act.onclick = () => speak(); chip.hidden = false;
    // The offer leaves by itself. The first tap still plays the welcome.
    timer = setTimeout(hide, 7000);
  }
  function first(e) {
    if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey)) return;
    // Pressing play on a video, or using the live player, is a request for that sound and not ours.
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest('[data-youtube], [data-drive], #media-container, video, #voice-toggle, input, textarea, select, .hello')) return;
    // Keep clear of the answers when the first tap is on a form.
    chip.classList.toggle('is-top', !!t?.closest('form')); speak();
  }
  async function speak() {
    if (wanted) return; if (otherSound()) return stop();
    wanted = true;
    try {
      voice.currentTime = 0; await voice.play(); if (!wanted) return voice.pause();
      unwait(); clearTimeout(timer); timer = setTimeout(finish, 9000); text.textContent = WORDS; act.textContent = 'Stop'; act.onclick = finish; chip.hidden = false;
    } catch (e) { wanted = false; if (e.name === 'NotAllowedError') wait(); else if (e.name !== 'AbortError') stop(); }
  }
  voice.addEventListener('timeupdate', () => { if (voice.duration && voice.currentTime / voice.duration > 0.6) set(sessionStorage, DONE, '1'); });
  voice.addEventListener('ended', () => setTimeout(finish, 900));
  document.addEventListener('play', (e) => { if (e.target !== voice && !e.target.muted) finish(); }, true);
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-youtube], [data-drive]') || e.target.closest?.('#join-stream-btn, #skip-link')) stop(); }, true);

  if (toggle) {
    const show = () => { toggle.setAttribute('aria-pressed', String(!off())); toggle.textContent = `Spoken welcome: ${off() ? 'off' : 'on'}`; };
    toggle.hidden = false; show();
    toggle.addEventListener('click', () => { set(localStorage, OFF, off() ? 'on' : 'off'); show(); if (off()) finish(); else speak(); });
  }
  if (!off() && !get(sessionStorage, DONE)) speak();
}
