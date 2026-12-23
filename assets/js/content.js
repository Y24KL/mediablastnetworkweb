// Website content from the database. Pages keep their built-in content if it is slow, down or not set up.
import { rpc } from './db.js?v=703d8a32';
const KEY = 'mb-site', FRESH = 60_000;
let pending = null;
export function networkContent() {
  return (pending ||= (async () => {
    try { const hit = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (hit && Date.now() - hit.at < FRESH) return hit.data; } catch { /* storage is optional */ }
    let data = null;
    try { data = await rpc('site', {}, { timeout: 12_000 }); } catch (e) { if (!e.missing) return null; }
    try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data })); } catch { /* full or blocked */ }
    return data;
  })());
}
// A story built into the site has a page of its own. Once it is edited in the Business Centre, the saved copy carries that page's name and replaces it.
export const realNews = (c) => (c?.news || []).filter((n) => n?.title && n.body && !n.hidden).map((n) => (n.page && n.published ? { ...n, publishedAt: n.published } : n));
export const savedPage = (c, page) => (c?.news || []).find((n) => n?.page === page);
export const realTagline = (c) => c?.hero?.tagline || '';
export const realEpisodes = (c) => (c?.episodes || []).filter((g) => g?.title && (g.videoId || g.driveFileId));
export const realProgrammes = (c) => (c?.programs || []).filter((p) => p?.title);
// On the main address the server writes the story into the page (story.php), so search engines and link previews can read it.
export const storyUrl = (n) => /^[\w-]+\.html$/.test(n.page || '') ? n.page : `${/(^|\.)mediablastnetwork\.com$/.test(location.hostname) ? 'story.php' : 'article.html'}?id=${encodeURIComponent(n.id)}`;
export const isSponsored = (n) => /^sponsored$/i.test((n.category || '').trim());
