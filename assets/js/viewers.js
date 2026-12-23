// Live viewer sessions (Supabase). Never blocks playback: every call may fail quietly.
import { rpc } from './db.js?v=fc440aa1';
let viewer = null, timer = 0, joined = false, args = null;
async function join() {
  const session = await rpc('get_or_create_stream_session', { p_title: args.title || 'Live Stream' });
  viewer = await rpc('join_stream_session', { p_session_id: session, p_name: args.name || null, p_group_size: args.size || 1 });
  clearInterval(timer);
  timer = setInterval(() => { if (viewer != null) rpc('heartbeat_stream_viewer', { p_viewer_id: viewer }).catch(() => {}); }, 20_000);
}
export async function trackJoin(title, name, size) {
  if (joined) return;
  joined = true; args = { title, name, size };
  addEventListener('pagehide', () => { if (viewer != null) { rpc('leave_stream_session', { p_viewer_id: viewer }, { keepalive: true }).catch(() => {}); viewer = null; clearInterval(timer); } });
  // Coming back through the browser's back button starts a new session.
  addEventListener('pageshow', (e) => { if (e.persisted && viewer == null) join().catch(() => {}); });
  try { await join(); } catch { console.info('Viewer counting is unavailable. Playback is not affected.'); }
}
