// Assembles src/ into the static pages at the repository root.
//   node build.mjs          write pages
//   node build.mjs --check  fail if a committed page is out of date
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enquiryForm } from './forms.mjs';
import * as lists from './lists.mjs';
import { mark, stamp } from './version.mjs';
import { blocks } from '../assets/js/prose.js';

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
data.stories = [];
for (const f of (await readdir(path.join(root, 'src/stories'))).filter((x) => x.endsWith('.md'))) {
  const raw = await read('src/stories/' + f), m = raw.match(/^<!--meta\s*([\s\S]*?)-->\s*/);
  data.stories.push({ ...JSON.parse(m[1]), file: f.replace('.md', '.html') });
  const s = data.stories.at(-1); // sources are part of the words, so they can be edited with them
  s.body = `${raw.slice(m[0].length).trim()}\n\n## Sources\n\n${s.sources.map(([t, u]) => `- [${t}](${u})`).join('\n')}`;
}
data.stories.sort((a, b) => b.published.localeCompare(a.published) || a.file.localeCompare(b.file));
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
  if (/\.html$/.test(file)) content = mark(content);
  const p = path.join(root, file);
  const old = existsSync(p) ? await readFile(p, 'utf8') : '';
  if (old === content) return;
  if (check) { console.error('Out of date: ' + file); stale++; } else { await writeFile(p, content); console.log('wrote ' + file); }
}

// A written story, as a page of its own.
const line = (r) => r.map((x) => (x.href ? `<a href="${esc(x.href)}"${/^http/.test(x.href) ? ' rel="noopener"' : ''}>${esc(x.text)}</a>` : esc(x.text))).join('');
const prose = (body) => blocks(body).map((b) => (b.items ? `<ul>${b.items.map((i) => `<li>${line(i)}</li>`).join('')}</ul>` : `<${b.tag}>${line(b.runs)}</${b.tag}>`)).join('\n');
const SECTION = { Nigeria: 'nigeria-news.html', World: 'world-news.html', Ministry: 'ministry-news.html' };
const storyPage = (s) => `<div class="read-bar" id="read-bar" aria-hidden="true"></div>
<article class="story" id="story" data-page="${s.file}"><header class="wrap-text"><a class="link" id="story-back" href="${SECTION[s.category]}">${s.category} news</a><h1 id="story-title">${esc(s.title)}</h1><p class="story-meta" id="story-meta">${s.category}, <time datetime="${s.published}">${lists.storyDay(s.published)}</time>. By ${esc(s.author)}</p></header>
<div class="wrap story-pic" id="story-pic"${s.image ? `>{{img:${s.image}|${s.alt}|(min-width: 1200px) 1100px, 100vw|eager}}` : ' hidden>'}</div><div class="wrap-text prose" id="story-body">${prose(s.body)}</div>
<div class="wrap-text share" id="story-share" hidden><h2>Share this story</h2><div class="acts"><button class="btn btn-line" type="button" id="share-btn">Share</button><button class="btn btn-line" type="button" id="copy-btn">Copy link</button></div><p class="form-status" id="share-status" role="status"></p></div></article>
<section class="band tint" id="more"><div class="wrap"><h2>More stories</h2><div class="stories" id="more-stories">{{list:stories||3|${s.file}}}</div></div></section>`;

const map = [];
const all = [...await Promise.all(pages.map(async (file) => { const raw = await read('src/pages/' + file), m = raw.match(/^<!--meta\s*([\s\S]*?)-->\s*/); return { file, meta: JSON.parse(m[1]), body: raw.slice(m[0].length).trim() }; })),
  ...data.stories.map((s) => ({ file: s.file, body: storyPage(s), story: s, meta: { scripts: ['article'], title: s.title, description: s.summary, parent: [`${s.category} news`, SECTION[s.category]] } }))];
for (const { file, meta, body, story } of all) {
  const url = file === 'index.html' ? SITE + '/' : `${SITE}/${file}`;
  if (!meta.noindex) map.push([url, story && (story.updated || story.published)]);
  const share = story?.image ? `${SITE}/assets/img/${story.image}-${Math.max(...sizesOf[story.image])}.webp` : SITE + '/assets/img/og.jpg';
  const ld = [{ '@context': 'https://schema.org', '@type': 'Organization', name: 'Mediablast Network', url: SITE + '/', logo: SITE + '/assets/img/icon-512.png', telephone: '+2348021432016', sameAs: ['https://www.youtube.com/@mediablastnetwork', 'https://x.com/mediablastnet', 'https://kingschat.online/user/mediablastnetwork', 'https://www.instagram.com/mediablastnetwork'] }];
  if (file !== 'index.html' && !meta.noindex) ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, ...(meta.parent ? [{ '@type': 'ListItem', position: 2, name: meta.parent[0], item: `${SITE}/${meta.parent[1]}` }] : []), { '@type': 'ListItem', position: meta.parent ? 3 : 2, name: meta.nav || meta.title, item: url }] });
  if (meta.service) ld.push({ '@context': 'https://schema.org', '@type': 'Service', name: meta.service, provider: { '@type': 'Organization', name: 'Mediablast Network' }, url, description: meta.description });
  if (story) ld.push({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: story.title, description: story.summary, datePublished: story.published, dateModified: story.updated || story.published, articleSection: story.category, image: [share], mainEntityOfPage: url, author: { '@type': 'Organization', name: story.author, url: SITE + '/about.html' }, publisher: { '@type': 'Organization', name: 'Mediablast Network', logo: { '@type': 'ImageObject', url: SITE + '/assets/img/icon-512.png' } } });
  let html = layout
    .replace('{{header}}', () => header).replace('{{footer}}', () => footer)
    .replace('{{content}}', () => body)
    .replace('{{scripts}}', () => (meta.scripts || []).map((s) => `<script type="module" src="assets/js/${s}.js"></script>`).join('\n'))
    .replace('{{jsonld}}', () => ld.map((x) => `<script type="application/ld+json"${x['@type'] === 'NewsArticle' ? ' data-story' : ''}>${JSON.stringify(x)}</script>`).join('\n'))
    .replace('{{robots}}', meta.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`)
    .replace('{{preload}}', meta.preload || '')
    .replaceAll('{{title}}', esc(file === 'index.html' ? meta.title : meta.title + ' | Mediablast Network'))
    .replaceAll('{{description}}', esc(meta.description))
    .replaceAll('{{url}}', url)
    .replaceAll('{{ogimage}}', share)
    .replaceAll('{{ogtype}}', story ? 'article' : 'website')
    .replaceAll('{{page}}', file.replace('.html', ''))
    .replaceAll('{{head}}', meta.head || 'light');
  html = await expand(html);
  // Mark the current page in navigation
  html = html.replaceAll(`data-nav href="${file}"`, `data-nav href="${file}" aria-current="page"`);
  if (/\{\{/.test(html)) throw new Error(`${file}: unexpanded ${html.match(/\{\{[^}]*\}?\}?/)[0]}`);
  await emit(file, html);
}
await emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${map.map(([u, at]) => `  <url><loc>${u}</loc>${at ? `<lastmod>${at}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
await emit('robots.txt', `User-agent: *\nDisallow: /admin/\n\nSitemap: ${SITE}/sitemap.xml\nSitemap: ${SITE}/stories-sitemap.php\n`);
// The admin pages show this script, ready to copy, until the database is set up.
await emit('admin/setup.txt', await read('supabase/setup.sql'));
// The Business Centre lists these, so the built-in stories can be edited there.
await emit('data/stories.json', JSON.stringify(data.stories.map(({ file, title, summary, category, author, published, image, alt, body }) => ({ page: file, title, summary, category, author, published, body, ...(image ? { alt, imageUrl: `assets/img/${image}-${Math.max(...sizesOf[image])}.webp` } : {}) })), null, 1) + '\n');
if (await stamp(emit)) console.log('new version stamp');
if (stale) process.exit(1);
