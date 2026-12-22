// Reads the shared content API. Pages keep their built-in content if it is slow or down.
const cfg = () => window.MB_CONFIG || {};
const pending = new Map();

function load(path, key) {
  if (pending.has(key)) return pending.get(key);
  const run = (async () => {
    try {
      const hit = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (hit && Date.now() - hit.at < 60_000) return hit.data;
    } catch { /* storage is optional */ }
    if (!cfg().API_BASE) return null;
    try {
      // The API sleeps when idle and can take most of a minute to wake.
      const res = await fetch(cfg().API_BASE + path, { signal: AbortSignal.timeout(70_000) });
      if (!res.ok) return null;
      const data = await res.json();
      try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch { /* full or blocked */ }
      return data;
    } catch { return null; }
  })();
  pending.set(key, run);
  return run;
}
export const networkContent = () => load('/api/network/content', 'mb-network');
export const specialsContent = () => load('/api/content', 'mb-specials');

// The API ships with sample entries. Until an editor replaces them they are
// not real stories, so the site does not present them as such.
const SAMPLE_BODY = 'Latest insights from our digital newsroom.';
const SAMPLE_VIDEO = 'jfKfPfyJRdk';
const SAMPLE_TAGLINE = 'Experience the next generation of digital media. High-definition storytelling and immersive entertainment blasted directly to you.';
const SAMPLE_PROGRAMMES = new Set(['Join millions around the world in prayer and fasting.', 'Rapid-fire global updates, delivered unfiltered and direct to your screen.']);

export const realNews = (c) => (c?.news || []).filter((n) => n?.title && n.body && n.body.trim() !== SAMPLE_BODY);
export const realTagline = (c) => (c?.hero?.tagline && c.hero.tagline.trim() !== SAMPLE_TAGLINE ? c.hero.tagline : '');
export const realGallery = (c) => (c?.gallery || []).filter((g) => g?.title && g.videoId !== SAMPLE_VIDEO && (g.videoId || g.driveFileId || g.imageUrl));
export const realProgrammes = (c) => {
  const list = (c?.programs || []).filter((p) => p?.title);
  return list.length && !list.every((p) => SAMPLE_PROGRAMMES.has((p.description || '').trim())) ? list : [];
};
export const storyUrl = (n) => {
  const slug = String(n.title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return `article.html?id=${encodeURIComponent(n.id)}&title=${slug}`;
};
export const isSponsored = (n) => /^sponsored$/i.test((n.category || '').trim());
