// Shared browser set-up. Every outside service is replaced, so tests never send real entries.
import { createRequire } from 'node:module'; import { readdirSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { serve } from '../serve.mjs';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const AXE = require.resolve('axe-core/axe.min.js');
export const PAGES = [...readdirSync(path.join(ROOT, 'src/pages')), ...readdirSync(path.join(ROOT, 'src/stories')).map((f) => f.replace('.md', '.html'))].sort();
export const CONTENT = {
  hero: { title: 'Reaching Every World', tagline: '', ctaText: 'Watch Live Now', ctaLink: 'live.html' },
  live: { status: 'live', m3u8Url: 'https://stream.test/live.m3u8', streamTitle: 'Test broadcast' }, episodes: [],
  programs: [], socials: { youtube: 'https://youtube.com/@mediablastnetwork' },
  news: [{ id: 901, title: 'Choir festival returns', category: 'Nigeria', body: 'First paragraph.\n\nSecond paragraph.', imageUrl: '', publishedAt: '2026-12-01T09:00:00Z' }, { id: 902, title: '<img src=x onerror="window.__xss=1">Hostile title', category: 'News', body: '<script>window.__xss=1</script>Text', imageUrl: 'javascript:window.__xss=1', publishedAt: '2026-12-02T09:00:00Z' }],
};
export async function start(opts = {}) {
  const site = await serve(), browser = await chromium.launch();
  const open = async (url, { width = 1440, height = 900, content = CONTENT, config, ...ctx } = {}) => {
    const c = await browser.newContext({ viewport: { width, height }, ...ctx }); c.setDefaultTimeout(8000); const page = await c.newPage(), errors = [], sent = [];
    page.on('pageerror', (e) => errors.push('page: ' + e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    await c.route((u) => u.origin !== site.url, async (r) => {
      const q = r.request(), u = q.url();
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (opts.route) { const a = await opts.route(q, r, cors, sent); if (a) return; }
      const fn = /\/rest\/v1\/rpc\/(\w+)$/.exec(u)?.[1], body = fn && q.postDataJSON();
      if (fn) {
        if (!content) return r.abort();
        if (page.dbFails) return r.fulfill({ status: 500, json: { message: 'internal detail' }, headers: cors });
        if (/^(send_enquiry|join_newsletter|post_comment)$/.test(fn)) sent.push({ fn, ...body });
        const reply = { site: content, live_campaigns: [], published_portfolio: [], read_comments: { mode: 'open', comments: [] }, post_comment: 'Shown', get_or_create_stream_session: 1, join_stream_session: 1 };
        return r.fulfill({ json: reply[fn] ?? null, headers: cors });
      }
      if (u.includes('formspree.io')) { sent.push(q.postDataJSON()); return r.fulfill({ status: page.failForms ? 500 : 200, json: { ok: true }, headers: cors }); }
      if (/ytimg|\.(png|jpe?g|webp)/.test(u)) return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>' });
      if (u.includes('youtube-nocookie.com/embed')) return r.fulfill({ contentType: 'text/html', body: '<script>onmessage=(e)=>{if(/listening/.test(e.data))parent.postMessage(JSON.stringify({info:{playerState:1}}),"*")}</script>' });
      return r.fulfill({ status: 200, contentType: 'text/html', body: '', headers: cors });
    });
    if (config) await c.route(/\/js\/config\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: `window.MB_CONFIG=${JSON.stringify({ FORMSPREE_FORM_ID: 'test', SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'x', ...config })}` }));
    await page.goto(site.url + '/' + url); await page.waitForTimeout(500);
    return { page, errors, sent, context: c };
  };
  return { site, browser, open, stop: async () => { await browser.close(); site.close(); } };
}
