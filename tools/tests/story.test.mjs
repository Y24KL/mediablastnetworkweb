// story.php and the story sitemap on a real PHP server, with a stand-in database. Skipped where PHP is not installed.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { spawn, spawnSync } from 'node:child_process'; import { ROOT } from './kit.mjs';
const skip = spawnSync('php', ['-v']).error ? 'PHP is not installed' : false, now = new Date().toISOString();
const news = [
  { id: 12, title: 'Fuel <b>price</b> & "queues"', category: 'Nigeria', imageUrl: 'https://x.test/p.jpg', publishedAt: now, body: 'First <script>alert(1)</script> with [a link](https://a.test/x).\n\n## What changed\nNow text\n\n- one\n- [bad](javascript:alert(1))' },
  { id: 11, title: 'Paid', category: 'Sponsored', publishedAt: now, body: 'Buy [this](https://b.test)' }, { id: 3, title: 'Old', publishedAt: '2026-01-02T10:00:00+00:00', body: 'Naïve words here '.repeat(40) },
  { id: 20, title: 'Edited', page: 'pvc-collection-deadline-31-december-2026.html', publishedAt: now, body: 'x' }, { id: 21, title: 'Gone', hidden: true, publishedAt: now, body: 'x' }];
let api, php = [], base, down; const port = () => 20000 + Math.floor(Math.random() * 20000);
const serve = async (db) => { const p = port(), c = spawn('php', ['-S', `127.0.0.1:${p}`, '-t', ROOT], { env: { ...process.env, MB_TEST_API: db }, stdio: 'ignore' }); php.push(c); for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${p}/robots.txt`); break; } catch { await new Promise((r) => setTimeout(r, 50)); } } return `http://127.0.0.1:${p}`; };
before(async () => { if (skip) return; api = http.createServer((q, r) => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ news })); }); await new Promise((r) => api.listen(0, '127.0.0.1', r)); [base, down] = await Promise.all([serve(`http://127.0.0.1:${api.address().port}`), serve('http://127.0.0.1:1')]); });
after(() => { php.forEach((c) => c.kill()); api?.close(); });
test('a story is written into the page, safely, for search engines', { skip }, async () => {
  const t = await (await fetch(`${base}/story.php?id=12`)).text();
  assert.match(t, /<title>Fuel &lt;b&gt;price&lt;\/b&gt; &amp; &quot;queues&quot; \| Mediablast Network<\/title>/); assert.match(t, /rel="canonical" href="https:\/\/mediablastnetwork\.com\/story\.php\?id=12"/); assert.doesNotMatch(t, /noindex|Loading the story|<script>alert|href="javascript/);
  assert.match(t, /og:image" content="https:\/\/x\.test\/p\.jpg"/); assert.match(t, /og:type" content="article"/); assert.match(t, /<h2>What changed<\/h2><p>Now text<\/p><ul><li>one<\/li>/); assert.match(t, /<a href="https:\/\/a\.test\/x" rel="noopener">a link<\/a>/);
  assert.equal(JSON.parse(/data-story>(.*?)<\/script>/.exec(t)[1])['@type'], 'NewsArticle');
});
test('paid stories are labelled, and missing or unreachable ones say so', { skip }, async () => {
  assert.match(await (await fetch(`${base}/story.php?id=11`)).text(), /class="sponsored">Sponsored<[\s\S]*rel="sponsored nofollow noopener"/);
  const moved = await fetch(`${base}/story.php?id=20`, { redirect: 'manual' }); assert.equal(moved.status, 301); assert.equal(moved.headers.get('location'), '/pvc-collection-deadline-31-december-2026.html');
  for (const id of ['21', '99', '1%27', '']) assert.equal((await fetch(`${base}/story.php?id=${id}`)).status, 404);
  const r = await fetch(`${down}/story.php?id=12`); assert.equal(r.status, 503); assert.match(await r.text(), /article\.js/);
});
test('the story sitemap lists every story and marks fresh unpaid ones as news', { skip }, async () => {
  const t = await (await fetch(`${base}/stories-sitemap.php`)).text(); assert.equal(t.split('story.php?id=').length - 1, 3); assert.equal(t.split('<news:news>').length - 1, 1); assert.doesNotMatch(t, /<b>/);
});
