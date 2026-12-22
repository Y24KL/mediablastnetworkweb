// Assembles src/ into the static pages at the repository root.
//   node build.mjs          write pages
//   node build.mjs --check  fail if a committed page is out of date
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enquiryForm } from './forms.mjs';
import * as lists from './lists.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const read = (p) => readFile(path.join(root, p), 'utf8');
const json = async (p) => JSON.parse(await read(p));
const check = process.argv.includes('--check');

export const SITE = 'https://mediablastnetwork.com';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const icons = new Map();
async function icon(name) {
  if (!icons.has(name)) {
    const own = path.join(root, 'src/icons', name + '.svg');
    const file = existsSync(own) ? own : path.join(here, 'node_modules/lucide-static/icons', name + '.svg');
    const svg = await readFile(file, 'utf8');
    const inner = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*/, '').replace(/\s*\n\s*/g, '');
    icons.set(name, `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`);
  }
  return icons.get(name);
}

const data = {
  videos: await json('data/videos.json'),
  events: await json('data/events.json'),
  programmes: await json('data/programmes.json'),
  portfolio: await json('data/portfolio.json'),
  episodes: await json('data/episodes.json'),
};
const sizesOf = {};
for (const f of await readdir(path.join(root, 'assets/img'))) {
  const m = f.match(/^(.+)-(\d+)\.webp$/);
  if (m) (sizesOf[m[1]] ||= []).push(+m[2]);
}
const { imageSize } = await import('./webpsize.mjs');
const img = (name, alt = '', sizes = '100vw', opts = '') => {
  const ws = (sizesOf[name] || []).sort((a, b) => a - b);
  if (!ws.length) throw new Error('No image ' + name);
  const max = ws.at(-1);
  const { w, h } = imageSize(path.join(root, `assets/img/${name}-${max}.webp`));
  const eager = opts.includes('eager');
  return `<img src="assets/img/${name}-${max}.webp" srcset="${ws.map((x) => `assets/img/${name}-${x}.webp ${x}w`).join(', ')}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
};
const ctx = { esc, img, ...data };

async function expand(html) {
  html = html.replace(/\{\{list:([\w-]+)(?:\|([^}]*))?\}\}/g, (_, n, a) => {
    if (!lists[n]) throw new Error('No list ' + n);
    return lists[n](ctx, a);
  });
  html = html.replace(/\{\{form:([\w-]+)\}\}/g, (_, t) => enquiryForm(t));
  html = html.replace(/\{\{img:([^}]+)\}\}/g, (_, a) => img(...a.split('|')));
  for (const n of new Set([...html.matchAll(/\{\{icon:([\w-]+)\}\}/g)].map((m) => m[1]))) {
    html = html.replaceAll(`{{icon:${n}}}`, await icon(n));
  }
  return html;
}

const layout = await read('src/partials/layout.html');
const header = await read('src/partials/header.html');
const footer = await read('src/partials/footer.html');
const pages = (await readdir(path.join(root, 'src/pages'))).filter((f) => f.endsWith('.html')).sort();
let stale = 0;

async function emit(file, content) {
  const p = path.join(root, file);
  const old = existsSync(p) ? await readFile(p, 'utf8') : '';
  if (old === content) return;
  if (check) { console.error('Out of date: ' + file); stale++; } else { await writeFile(p, content); console.log('wrote ' + file); }
}

const map = [];
for (const file of pages) {
  const raw = await read('src/pages/' + file);
  const m = raw.match(/^<!--meta\s*([\s\S]*?)-->\s*/);
  const meta = JSON.parse(m[1]);
  const url = file === 'index.html' ? SITE + '/' : `${SITE}/${file}`;
  if (!meta.noindex) map.push(url);
  const ld = [{ '@context': 'https://schema.org', '@type': 'Organization', name: 'Mediablast Network', url: SITE + '/', logo: SITE + '/assets/img/icon-512.png', telephone: '+2348021432016', sameAs: ['https://www.youtube.com/@mediablastnetwork', 'https://x.com/mediablastnet', 'https://kingschat.online/user/mediablastnetwork', 'https://www.instagram.com/mediablastnetwork'] }];
  if (file !== 'index.html' && !meta.noindex) ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: meta.nav || meta.title, item: url }] });
  if (meta.service) ld.push({ '@context': 'https://schema.org', '@type': 'Service', name: meta.service, provider: { '@type': 'Organization', name: 'Mediablast Network' }, url, description: meta.description });
  let html = layout
    .replace('{{header}}', () => header).replace('{{footer}}', () => footer)
    .replace('{{content}}', () => raw.slice(m[0].length).trim())
    .replace('{{scripts}}', () => (meta.scripts || []).map((s) => `<script type="module" src="assets/js/${s}.js"></script>`).join('\n'))
    .replace('{{jsonld}}', () => ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`).join('\n'))
    .replace('{{robots}}', meta.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`)
    .replace('{{preload}}', meta.preload || '')
    .replaceAll('{{title}}', esc(file === 'index.html' ? meta.title : meta.title + ' | Mediablast Network'))
    .replaceAll('{{description}}', esc(meta.description))
    .replaceAll('{{url}}', url)
    .replaceAll('{{ogimage}}', SITE + '/assets/img/og.jpg')
    .replaceAll('{{page}}', file.replace('.html', ''))
    .replaceAll('{{head}}', meta.head || 'light');
  html = await expand(html);
  // Mark the current page in navigation
  html = html.replaceAll(`data-nav href="${file}"`, `data-nav href="${file}" aria-current="page"`);
  if (/\{\{/.test(html)) throw new Error(`${file}: unexpanded ${html.match(/\{\{[^}]*\}?\}?/)[0]}`);
  await emit(file, html);
}
await emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${map.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
await emit('robots.txt', `User-agent: *\nDisallow: /admin/\n\nSitemap: ${SITE}/sitemap.xml\n`);
// The admin pages show this script, ready to copy, until the database is set up.
await emit('admin/setup.txt', await read('supabase/setup.sql'));
if (stale) process.exit(1);
