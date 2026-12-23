import { $, el, safeUrl, youTubeId } from './dom.js?v=fc440aa1';
import { networkContent } from './content.js?v=fc440aa1';
import { trackJoin } from './viewers.js?v=fc440aa1';
import { animate, calm, EASE } from './motion.js?v=fc440aa1';
import './comments.js?v=fc440aa1';

const screen = $('#media-container'), gate = $('#live-gate'), note = $('#gate-note');
const nameBox = $('#viewer-name'), count = $('#viewer-count'), status = $('#live-status'), statusText = $('#live-status-text');
const reload = $('#reload-live');
let hls = null, state = null, who = null, retry = 0;

const store = { get: () => { try { return localStorage.getItem('mbn_name'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('mbn_name', v); } catch { /* private mode */ } } };
nameBox.value = store.get() || '';
const size = () => Math.min(5000, Math.max(1, parseInt(count.value, 10) || 1));
$('#step-up').onclick = () => { count.value = Math.min(5000, size() + 1); };
$('#step-down').onclick = () => { count.value = Math.max(1, size() - 1); };

// Live settings come from the API, then from the bundled file if it is down.
async function settings() {
  const c = await Promise.race([networkContent(), new Promise((r) => setTimeout(() => r(null), 12_000))]);
  if (c?.live) return { live: c.live.status === 'live', title: c.live.streamTitle, youtube: c.live.youtubeLink, m3u8: c.live.m3u8Url, offline: c.live.offlineVideoUrl };
  try {
    const f = await (await fetch('data/links.json', { cache: 'no-store' })).json();
    return { live: f.status === 'live', title: f.title, youtube: f.youtubeLink, m3u8: f.liveStream, offline: f.heroVideo };
  } catch { return null; }
}
const ready = settings().then((s) => {
  state = s;
  if (!s) { note.textContent = 'We can’t reach the broadcast right now. You can still try.'; statusText.textContent = 'Status unknown'; return; }
  if (s.title) { $('#stream-title').textContent = s.title; $('#live-now').textContent = s.title; }
  status.classList.toggle('is-live', s.live);
  statusText.textContent = s.live ? 'On air' : 'Off air';
  note.textContent = s.live ? 'We’re on air. Start watching when you’re ready.' : 'We’re off air. You can watch a recorded broadcast until we return.';
});

function show(...nodes) { hls?.destroy(); hls = null; screen.replaceChildren(...nodes); }
function problem(title, text) {
  show(el('div', { class: 'live-msg', role: 'alert' }, el('h2', { text: title }), el('p', { text }),
    el('div', { class: 'acts' }, el('button', { class: 'btn', type: 'button', text: 'Try again', onclick: () => { retry = 0; play(); } }), el('a', { class: 'btn btn-line', href: 'https://youtube.com/@mediablastnetwork', target: '_blank', rel: 'noopener', text: 'Watch on YouTube' }))));
}
function soundButton(video) {
  const b = el('button', { class: 'btn sound', type: 'button', text: 'Turn sound on', onclick: () => { video.muted = false; video.play(); b.remove(); } });
  video.addEventListener('volumechange', () => { if (!video.muted) b.remove(); });
  return b;
}
// Try with sound first (the visitor just pressed a button); fall back to muted.
async function start(video) {
  try { await video.play(); } catch (e) {
    if (e.name !== 'NotAllowedError') return;
    video.muted = true; screen.append(soundButton(video)); video.play().catch(() => {});
  }
}

async function playHls(url) {
  const wait = el('span', { class: 'spin', 'aria-hidden': 'true' });
  const video = el('video', { id: 'live-player', controls: true, playsinline: true, autoplay: true, 'aria-label': state.title || 'Live broadcast' });
  show(video, wait);
  video.addEventListener('playing', () => { wait.remove(); retry = 0; });
  video.addEventListener('waiting', () => { if (!wait.isConnected) screen.append(wait); });
  const fail = () => problem('The stream stopped', 'The signal may be down or your connection may have dropped.');
  const { default: Hls } = await import('../vendor/hls.js?v=fc440aa1');
  if (!video.isConnected) return;
  if (Hls.isSupported()) {
    hls = new Hls({ capLevelToPlayerSize: true, backBufferLength: 60 });
    hls.on(Hls.Events.MANIFEST_PARSED, () => start(video));
    hls.on(Hls.Events.ERROR, (_, d) => {
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR && retry++ < 3) return hls.recoverMediaError();
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && retry++ < 4) { const h = hls; setTimeout(() => { if (h === hls) h.loadSource(url); }, 1500 * retry); return; }
      fail();
    });
    hls.loadSource(url); hls.attachMedia(video);
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = url; video.addEventListener('error', fail); start(video);
  } else problem('This browser can’t play the stream', 'Try the latest version of Chrome, Edge, Firefox or Safari.');
}

function play() {
  if (!state) return problem('We can’t reach the broadcast', 'Check your connection and try again.');
  const yt = youTubeId(state.youtube), stream = safeUrl(state.m3u8);
  reload.hidden = false;
  if (!state.live) {
    const src = safeUrl(state.offline);
    if (!src) return problem('We’re off air', 'There is no broadcast right now.');
    const video = el('video', { src, controls: true, playsinline: true, loop: true, 'aria-label': 'Recorded broadcast' });
    show(video); return start(video);
  }
  if (yt) return show(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&playsinline=1`, title: state.title || 'Live broadcast', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
  if (/\.m3u8(\?|$)/.test(stream)) return playHls(stream);
  return problem('The stream isn’t set up yet', 'We’re marked as on air but no stream has been added.');
}

async function enter(name, group) {
  who = { name, group };
  const b = $('#join-stream-btn'); b.disabled = true; b.textContent = 'Opening';
  await ready;
  if (!calm.matches) await animate(gate, { clipPath: ['polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', 'polygon(100% 0%, 100% 0%, 100% 100%, 85% 100%)'] }, { duration: 0.55, ease: EASE });
  play();
  screen.tabIndex = -1; screen.focus({ preventScroll: true });
  if (state?.live) trackJoin(state.title, who.name, who.group);
}
$('#viewer-form').addEventListener('submit', (e) => { e.preventDefault(); const n = nameBox.value.trim(); if (n) store.set(n); enter(n || 'Anonymous', size()); });
$('#skip-link').addEventListener('click', () => enter('Anonymous', 1));
reload.addEventListener('click', () => { retry = 0; play(); });
$('#share-live').addEventListener('click', async (e) => {
  const b = e.currentTarget, url = location.origin + location.pathname;
  try { if (navigator.share) await navigator.share({ title: 'Mediablast Network live', url }); else { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = 'Share'; }, 2500); } } catch { /* cancelled */ }
});
