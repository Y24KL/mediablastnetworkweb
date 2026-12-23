import { readFileSync } from 'node:fs';
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start, PAGES, AXE } from './kit.mjs';
let k; before(async () => { k = await start(); }); after(() => k.stop());
const url = (p) => p === 'article.html' ? 'article.html?id=901' : p;

test('no page scrolls sideways at any supported width, and none logs an error', async () => {
  const bad = [];
  await Promise.all(PAGES.map(async (p) => {
    const { page, errors, context } = await k.open(url(p));
    for (const w of [1440, 1024, 768, 390, 320]) { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(120); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) bad.push(`${p} at ${w}: ${o}px`); }
    bad.push(...errors.map((e) => `${p} ${e}`)); await context.close();
  }));
  assert.deepEqual(bad, []);
});

test('the open form has no accessibility problems and fits every size', async () => {
  await Promise.all([[1440, 900], [390, 844], [320, 568]].map(async ([width, height]) => {
    const { page, context } = await k.open('contact.html?service=Church+event', { width, height, reducedMotion: 'reduce' }), next = page.locator('form.brief [type=submit]'); await page.evaluate(readFileSync(AXE, 'utf8'));
    for (let i = 0; i < 12; i++) {
      const v = await page.evaluate(() => axe.run('.room', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }).then((r) => r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message || '')).join(' | ')}`)));
      const h = await page.locator('form.brief h2').textContent(); assert.deepEqual(v, [], `${width} ${h}`); assert.ok(await page.evaluate(() => { const m = document.querySelector('.room-main'); return m.scrollWidth <= m.clientWidth; }), `${width} ${h} is too wide`);
      if (/reply/.test(h)) break; const name = page.locator('form.brief [name=name]'); if (await name.count()) await name.fill('Ada'); await next.click(); await page.waitForTimeout(30);
    }
    assert.match(await page.locator('form.brief h2').textContent(), /reply/); await context.close();
  }));
});
test('axe finds no accessibility problems on desktop or phone', async () => {
  const bad = [];
  await Promise.all(PAGES.flatMap((p) => [1440, 390].map(async (w) => {
    const { page, context } = await k.open(url(p), { width: w, reducedMotion: 'reduce', bypassCSP: true });
    await page.addScriptTag({ path: AXE });
    const v = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then((r) => r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message || '')).join(' | ')}`)));
    bad.push(...v.map((x) => `${p} ${w} ${x}`)); await context.close();
  })));
  assert.deepEqual(bad, []);
});

test('every local link, anchor and image resolves', async () => {
  const bad = new Set(), seen = new Map();
  for (const p of PAGES) {
    const html = await (await fetch(`${k.site.url}/${p}`)).text(); seen.set(p, html);
  }
  const ok = new Map(), exists = async (u) => { if (!ok.has(u)) ok.set(u, (await fetch(u, { method: 'HEAD' })).ok); return ok.get(u); };
  for (const [p, html] of seen) for (const [, attr, raw] of html.matchAll(/\s(href|src|srcset|data-src)="([^"]*)"/g)) {
    for (const one of attr === 'srcset' ? raw.split(',').map((x) => x.trim().split(' ')[0]) : [raw]) {
      const u = new URL(one.replace(/&amp;/g, '&'), `${k.site.url}/${p}`); if (u.origin !== k.site.url) continue;
      if (!(await exists(u.origin + u.pathname))) bad.add(`${p} -> ${one}`);
      const t = seen.get(u.pathname.slice(1) || 'index.html');
      if (attr === 'href' && u.hash.length > 1 && t && !t.includes(`id="${u.hash.slice(1)}"`)) bad.add(`${p} -> ${one} (no such place)`);
    }
  }
  assert.deepEqual([...bad], []);
});

test('each page has one h1, a unique title and a description', async () => {
  const titles = new Set();
  for (const p of PAGES) { const h = await (await fetch(`${k.site.url}/${p}`)).text(), t = /<title>(.*?)<\/title>/.exec(h)[1]; assert.equal(h.match(/<h1[ >]/g)?.length, 1, p); assert.ok(!titles.has(t), t); titles.add(t); assert.match(h, /<meta name="description" content="[^"]{30,}/, p); }
});
