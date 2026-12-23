import { describe, test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './kit.mjs';
let k, payment = null; const REF = 'MBN-0123456789abcdef01234567';
let comments = [], talk = 'open';
before(async () => { k = await start({ route: async (q, r, headers, sent) => {
  const u = q.url(), give = async (json, status = 200) => { await r.fulfill({ status, json, headers }); return true; };
  if (/\/functions\/v1\/paystack/.test(u)) return payment === 'absent' ? give({}, 404) : payment ? give({ status: payment, amount: 25000000, currency: 'NGN', reference: REF }) : give({ error: 'not found' }, 404);
  if (/rpc\/read_comments$/.test(u) && comments !== null) return give({ mode: talk, comments });
  if (/rpc\/read_comments$/.test(u)) return give({}, 404);
  if (/rpc\/post_comment$/.test(u)) { const b = q.postDataJSON(); if (/https?:/.test(b.p_body)) return give({ code: 'P0001', message: 'Links can’t be posted here.' }, 400); sent.push(b); comments = [...comments, { id: comments.length + 1, at: new Date().toISOString(), name: b.p_name, body: b.p_body }]; return give('Shown'); }
} }); }); after(() => k.stop());
const T = { timeout: 30_000 };
const until = async (l, re) => { for (let i = 0; i < 80; i++) { if (re.test(await l.textContent())) return; await new Promise((r) => setTimeout(r, 50)); } assert.match(await l.textContent(), re); };

describe('features', { concurrency: 4 }, () => {

test('desktop menu opens by click and keyboard, and Escape returns focus', T, async () => {
  const { page } = await k.open('index.html'), b = page.locator('.has-sub > button').first();
  await b.focus(); await page.keyboard.press('Enter'); assert.equal(await b.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => !!document.activeElement.closest('.sub')));
  await page.keyboard.press('Escape'); assert.equal(await b.getAttribute('aria-expanded'), 'false'); assert.ok(await b.evaluate((n) => n === document.activeElement));
});
test('phone menu opens, blocks the page behind it and closes', T, async () => {
  const { page } = await k.open('index.html', { width: 390, height: 844, hasTouch: true });
  await page.click('.burger'); await page.locator('#nav >> text=Contact').waitFor({ state: 'visible' }); assert.ok(await page.evaluate(() => document.querySelector('main').inert));
  await page.keyboard.press('Escape'); await page.locator('#nav').waitFor({ state: 'hidden' }); assert.ok(!(await page.evaluate(() => document.querySelector('main').inert)));
});
test('the guided form asks, writes the brief, checks, sends to both places and keeps answers when sending fails', T, async () => {
  const { page, sent } = await k.open('technology.html?service=Web+application#quote', { config: {} }), f = page.locator('form.brief'), next = f.locator('[type=submit]'), title = f.locator('h2');
  await until(title, /Who will use it/); await f.locator('.choices button', { hasText: 'Both' }).click(); await until(title, /What must it handle/); await f.locator('.chip', { hasText: 'Payments' }).click();
  assert.match(await page.locator('.room .brief-line').first().textContent(), /I need a web application for our staff and customers that handles payments\./);
  await next.click(); await until(title, /using today/); assert.equal(await next.textContent(), 'Skip this one'); await next.click(); await until(title, /live/); await f.locator('.choices button', { hasText: 'As soon as' }).click(); await until(title, /budget/); await next.click();
  await until(title, /problem/); await f.locator('[name=words]').fill('Paper registers take all day'); await next.click(); await until(title, /talking to/); await next.click(); assert.equal(await page.evaluate(() => document.activeElement.name), 'name'); await f.locator('[name=name]').fill('Test Person'); await next.click();
  await until(title, /reply, Test/); await next.click(); assert.equal(await page.evaluate(() => document.activeElement.name), 'email'); assert.equal(sent.length, 0); await f.locator('[name=email]').fill('test@example.com');
  page.failForms = page.dbFails = true; await next.click(); await until(f.locator('.form-status'), /didn’t send/); assert.doesNotMatch(await f.textContent(), /internal detail/); assert.equal(await f.locator('[name=email]').inputValue(), 'test@example.com');
  page.failForms = page.dbFails = false; sent.length = 0; await next.click(); await until(f, /Thank you, Test/);
  const db = sent.find((x) => x.fn)?.p, mail = sent.find((x) => !x.fn);
  for (const x of [db, mail]) { assert.equal(x.service, 'Web application'); assert.equal(x.division, 'technology'); assert.match(x.message, /Paper registers[\s\S]*Payments[\s\S]*Reply by: Email/); }
  await page.click('.room-shut'); await page.locator('.room').waitFor({ state: 'hidden' }); await page.locator('.door button', { hasText: 'Website' }).click(); await until(title, /Who is it for/); assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
});
test('one place failing still delivers the enquiry', T, async () => {
  for (const broken of ['failForms', 'dbFails']) {
    const { page, context } = await k.open('contact.html?service=Something+else', { config: {} }), f = page.locator('form.brief'), next = f.locator('[type=submit]'); page[broken] = true;
    await f.locator('[name=words]').fill('Hello'); await next.click(); await f.locator('[name=name]').fill('Test Person'); await next.click(); await f.locator('[name=email]').fill('test@example.com'); await next.click(); await until(f, /Thank you/); await context.close();
  }
});
test('contact branches into each division, and every offered service can be finished', T, async () => {
  const { page } = await k.open('contact.html', { config: {}, reducedMotion: 'reduce' });
  const bad = await page.evaluate(async () => {
    const { FLOWS, PICS } = await import(performance.getEntriesByType('resource').find((x) => /flows\.js/.test(x.name)).name), out = [], wait = () => new Promise((r) => setTimeout(r, 4));
    const f = document.querySelector('form.brief'), h = () => f.querySelector('.brief-stage h2').textContent, press = async (l, t) => { [...document.querySelectorAll(`${l} .choices button`)].find((b) => b.textContent === t).click(); await wait(); };
    const who = (n, v) => { const i = f.querySelector(`[name=${n}]`); if (i) { i.value = v; i.dispatchEvent(new Event('input')); } };
    for (const [name, s] of Object.entries(FLOWS.general.services)) for (const sub of s.to ? Object.keys(FLOWS[s.to].services) : [null]) {
      await press('.door', name); if (sub) await press('.room', sub);
      for (let i = 0; i < 14 && !/reply/.test(h()); i++) { const was = h(); const c = f.querySelector('.chip input') || f.querySelector('.choices button') || f.querySelector('.cal-days button:not(:disabled)'); c?.click(); who('name', 'Ada'); who('place', 'Lagos'); await wait(); if (h() === was) { f.requestSubmit(); await wait(); } }
      const line = document.querySelector('.room .brief-line').textContent, img = document.querySelector('.room .screen img');
      if (!/reply/.test(h()) || /undefined|  |…| ,/.test(line)) out.push(`${name}/${sub}: ${h()} ${line}`);
      if (!(await fetch(img.src)).ok) out.push(img.src);
      document.querySelector('.room-shut').click(); await new Promise((r) => setTimeout(r, 40)); [...document.querySelectorAll('.door button')].find((b) => /again/.test(b.textContent)).click();
    }
    for (const fl of Object.values(FLOWS)) for (const s of [fl, ...Object.values(fl.services)]) if (!(await fetch(`assets/img/${s.pic}-${PICS[s.pic.split('-')[0]][1]}.webp`)).ok) out.push(s.pic);
    return out;
  });
  assert.deepEqual(bad, []);
});
test('a half-finished form is kept, Back goes back a question, and links choose the service', T, async () => {
  const { page } = await k.open('technology.html', { config: {} }), f = page.locator('form.brief'), room = page.locator('.room'), door = page.locator('.door'), title = f.locator('h2');
  await door.locator('button', { hasText: 'Website' }).click(); await until(title, /Who is it for/); await f.locator('.choices button', { hasText: 'A shop' }).click(); await until(title, /visitors/);
  await page.goBack(); await until(title, /Who is it for/); assert.equal(await f.locator('.choices button', { hasText: 'A shop' }).getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape'); await room.waitFor({ state: 'hidden' }); await until(door, /Carry on[\s\S]*a website for a shop/); await page.reload(); await door.locator('button', { hasText: 'Carry on' }).click(); await until(title, /visitors/);
  await page.click('.room-shut'); await room.waitFor({ state: 'hidden' }); await page.click('#t2'); await page.click('#p2 a'); await until(title, /Which phones/); await page.click('.room-shut'); await room.waitFor({ state: 'hidden' }); assert.doesNotMatch(page.url(), /service=/);
  await door.locator('text=Start again').click(); await until(door, /What do you need built/); await page.reload(); await until(door, /What do you need built/);
});
test('every script and style carries the current version, so old copies are never mixed with new ones', T, async () => {
  for (const u of ['index.html', 'technology.html', 'live.html', 'admin/login.html']) { const { page, context } = await k.open(u); const l = await page.evaluate(() => performance.getEntriesByType('resource').map((x) => x.name).filter((n) => n.startsWith(location.origin) && /\.(js|css)(\?|$)/.test(n))); assert.ok(l.length > 3, u); assert.equal(new Set(l.map((n) => new URL(n).search)).size, 1, l.join(' ')); assert.match(l[0], /\?v=[0-9a-f]{8}$/); assert.equal(new Set(l.map((n) => n.split('?')[0])).size, l.length, 'nothing loads twice'); await context.close(); }
});
test('the calendar takes a date and never one that has passed', T, async () => {
  const { page } = await k.open('technology.html?service=IT+consultancy#quote', { config: {} }), f = page.locator('form.brief'), next = f.locator('[type=submit]'); await next.click(); await next.click(); await until(f.locator('h2'), /live/);
  const today = await page.evaluate(() => new Date().getDate()); assert.equal(await f.locator('.cal-days button:disabled').count(), today - 1); assert.ok(await f.locator('.cal-turn').first().isDisabled());
  await f.locator('.cal-turn').last().click(); await f.locator('.cal-days button').nth(16).click(); await until(f.locator('h2'), /budget/); assert.match(await page.locator('.room .brief-line').first().textContent(), /on or around 17 /);
});
test('the short form still works, and the services match the guided ones', T, async () => {
  const { page, sent } = await k.open('technology.html', { config: {} }), f = page.locator('form[data-enquiry]');
  await page.click('text=Use the short form instead'); await f.locator('[type=submit]').click(); assert.match(await f.locator('.form-status').textContent(), /marked answers/); assert.equal(sent.length, 0);
  await f.locator('[name=name]').fill('Test Person'); await f.locator('[name=email]').fill('test@example.com'); await f.locator('[name=message]').fill('A new site'); await f.locator('select[name=service]').selectOption({ index: 1 }); await f.locator('[type=submit]').click(); await until(f.locator('.form-status'), /^Sent/);
  for (const u of ['media-production.html', 'technology.html', 'advertise.html', 'partnerships.html', 'contact.html']) {
    const o = await k.open(u); const odd = await o.page.evaluate(async () => { const { FLOWS } = await import(performance.getEntriesByType('resource').find((x) => /flows\.js/.test(x.name)).name); return [...document.querySelectorAll('form[data-enquiry]')].flatMap((x) => { const a = [...x.querySelectorAll('select[name=service] option')].map((n) => n.value).filter(Boolean), b = Object.keys(FLOWS[x.dataset.enquiry].services); return [...a.filter((v) => !b.includes(v)), ...b.filter((v) => !a.includes(v))]; }); });
    assert.deepEqual(odd, [], u); await o.context.close();
  }
});
test('live comments show as text, post, explain problems and close cleanly', T, async () => {
  comments = [{ id: 1, at: new Date().toISOString(), name: 'Ada', body: '<img src=x onerror="window.__xss=1">Hello' }]; talk = 'open';
  const { page, sent } = await k.open('live.html', { config: {} }), t = page.locator('#talk'); await until(t, /<img src=x/); assert.equal(await page.evaluate(() => window.__xss), undefined);
  await page.click('#talk-form [type=submit]'); await until(page.locator('#talk-status'), /name/);
  await page.fill('#talk-name', 'Tunde'); await page.fill('#talk-body', 'see https://x.test'); await page.click('#talk-form [type=submit]'); await until(page.locator('#talk-status'), /Links/); assert.equal(await page.inputValue('#talk-body'), 'see https://x.test');
  await page.fill('#talk-body', 'Good evening'); await page.click('#talk-form [type=submit]'); await until(page.locator('#talk-list'), /Good evening/); assert.equal(sent.length, 1);
  talk = 'off'; const b = await k.open('live.html', { config: {} }); assert.ok(await b.page.locator('#talk').isHidden());
  comments = null; const c = await k.open('live.html', { config: {} }); await until(c.page.locator('#talk'), /closed right now/); assert.ok(await c.page.locator('#talk-form').isHidden()); comments = []; talk = 'open';
});
test('the welcome plays once per visit, never over a video, and can be turned off', T, async () => {
  const { page, context } = await k.open('about.html'), chip = page.locator('.hello');
  await page.evaluate(() => { window.__n = 0; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (this.src.includes('welcome')) window.__n++; return p.call(this); }; });
  if (/Hear it/.test(await chip.textContent())) await page.mouse.click(5, 400);
  await until(chip, /Reaching Every World/); await chip.waitFor({ state: 'hidden', timeout: 9000 });
  await page.goto(k.site.url + '/work.html'); await page.waitForTimeout(400); await page.mouse.click(5, 400); await page.waitForTimeout(300); assert.ok(await chip.isHidden());
  await page.click('#voice-toggle'); assert.match(await page.textContent('#voice-toggle'), /off/); await page.evaluate(() => sessionStorage.clear()); await page.reload(); await page.waitForTimeout(300); assert.ok(await chip.isHidden()); await context.close();
  const v = await k.open('specials.html'); await v.page.locator('[data-youtube]').first().click(); await v.page.waitForTimeout(400); assert.ok(await v.page.locator('.hello').isHidden());
});
test('every episode is listed, can be filtered and searched, and added ones come first without repeats', T, async () => {
  const { page, errors } = await k.open('specials.html', { content: { hero: {}, live: { status: 'offline' }, socials: {}, news: [], programs: [], episodes: [{ id: 'a', title: 'A new special', videoId: 'H6VifLSFz00', group: 'Mediablast Specials' }] } });
  await until(page.locator('#eps .vid').first(), /A new special/); assert.equal(await page.locator('#eps [data-youtube="H6VifLSFz00"]').count(), 1);
  assert.match(await page.textContent('#ep-count'), /^200 episodes/); assert.equal(await page.locator('#eps .vid:visible').count(), 12);
  for (let i = 0; i < 12 && await page.locator('#ep-more').isVisible(); i++) await page.click('#ep-more'); assert.equal(await page.locator('#eps .vid:visible').count(), 200);
  await page.click('[data-filter=music]'); assert.ok((await page.locator('#eps .vid:visible .vid-kind').allTextContents()).every((t) => t.startsWith('Music')));
  await page.click('[data-filter=all]'); await page.fill('#ep-q', 'episode 43'); assert.equal(await page.locator('#eps .vid:visible').count(), 1); await page.fill('#ep-q', 'zzzz'); await until(page.locator('#ep-count'), /Nothing matches/);
  assert.deepEqual(errors, []);
});
test('newsletter sign-up works', T, async () => {
  const { page, sent } = await k.open('index.html', { config: {} }); await page.fill('form[data-newsletter] [name=email]', 'test@example.com'); await page.click('form[data-newsletter] [type=submit]');
  await until(page.locator('form[data-newsletter] .form-status'), /signed up/); assert.ok(sent.some((x) => x.email === 'test@example.com') && sent.some((x) => x.p_email === 'test@example.com'));
});
test('news lists, searches and shows stories as text, never as markup', T, async () => {
  const { page } = await k.open('news.html'), built = await page.evaluate(async () => (await (await fetch('news.html')).text()).split('class="story-card"').length - 1);
  assert.ok(built >= 4); assert.equal(await page.locator('.story-card').count(), built + 2); assert.equal(await page.evaluate(() => window.__xss), undefined);
  const n = await k.open('nigeria-news.html'); await until(n.page.locator('#blogGrid'), /Choir festival/); assert.ok((await n.page.locator('.story-meta').allTextContents()).every((t) => /^Nigeria/.test(t)));
  await page.fill('#blogSearch', 'festival'); await page.waitForTimeout(400); assert.equal(await page.locator('.story-card:visible').count(), 1);
  await page.fill('#blogSearch', 'zzzz'); await page.waitForTimeout(400); assert.ok(await page.locator('#blogGrid .empty').isVisible());
  const a = await k.open('article.html?id=902'); await a.page.waitForTimeout(400); assert.match(await a.page.textContent('#story-title'), /<img src=x/); assert.equal(await a.page.evaluate(() => window.__xss), undefined);
});
test('a story shows headings, lists and safe links', T, async () => {
  const story = { id: 7, title: 'A story', category: 'World', publishedAt: '2026-12-02T09:00:00Z', body: 'One [link](https://a.test/x).\n\n## A heading\n\n- first\n- [bad](javascript:alert(1))' };
  const { page, errors } = await k.open('article.html?id=7', { content: { news: [story] } }); await until(page.locator('#story-title'), /A story/);
  assert.equal(await page.locator('#story-body h2').textContent(), 'A heading'); assert.equal(await page.locator('#story-body li').count(), 2); assert.deepEqual(await page.locator('#story-body a').evaluateAll((l) => l.map((a) => a.href)), ['https://a.test/x']); assert.deepEqual(errors, []);
});
test('Testimonies of Praise opens the app, never a player', T, async () => {
  const { page } = await k.open('specials.html', { content: { news: [], programs: [], episodes: [{ id: 'a', title: 'New one', videoId: 'aaaaaaaaaaa', group: 'Testimonies of Praise' }] } }), app = 'https://testimoniesofpraiseapp.com/#/download';
  assert.ok(await page.locator('#ep-app').isHidden()); await page.click('[data-filter=testimonies-of-praise]'); assert.equal(await page.locator('#ep-app a').getAttribute('href'), app);
  const own = page.locator('#eps [data-group=testimonies-of-praise]'); assert.equal(await own.count(), 16); assert.equal(await own.locator('[data-youtube], .play').count(), 0); assert.ok((await own.locator('a').evaluateAll((l) => l.map((a) => a.href))).every((h) => h === app));
  await page.click('[data-filter=music]'); assert.ok(await page.locator('#ep-app').isHidden());
});
test('the home and Specials film plays silently, can be paused, and waits for people who prefer less motion', T, async () => {
  const h = await k.open('index.html', { width: 390, height: 844 }); await h.page.locator('.hero-pic iframe.is-on').waitFor({ state: 'attached' });
  const { page } = await k.open('specials.html'), f = page.locator('.split-pic iframe'); await f.waitFor({ state: 'attached' }); assert.match(await f.getAttribute('src'), /nocookie\.com\/embed\/_7CdMO9mHe4\?.*mute=1/);
  await page.waitForFunction(() => document.querySelector('.split-pic iframe.is-on')); await page.click('#hero-pause'); assert.equal(await page.locator('.split-pic iframe.is-on').count(), 0); assert.match(await page.getAttribute('#hero-pause', 'aria-label'), /Play/);
  const r = await k.open('specials.html', { reducedMotion: 'reduce' }); assert.equal(await r.page.locator('iframe').count(), 0); await r.page.click('#hero-pause'); assert.equal(await r.page.locator('.split-pic iframe').count(), 1);
});
test('pages still work when the content service is down', T, async () => {
  for (const u of ['index.html', 'live.html', 'news.html', 'programs.html', 'specials.html', 'article.html?id=1']) { const { page, errors, context } = await k.open(u, { content: null }); assert.ok(await page.locator('h1').isVisible(), u); assert.deepEqual(errors.filter((e) => e.startsWith('page:')), [], u); await context.close(); }
});
test('videos open in a dialog, load nothing early, and give focus back', T, async () => {
  const { page } = await k.open('index.html'); assert.equal(await page.locator('iframe:not([title="Background film"])').count(), 0);
  const b = page.locator('[data-youtube]').first(); await b.click(); assert.match(await page.locator('#player iframe').getAttribute('src'), /youtube-nocookie\.com\/embed/);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); assert.equal(await page.locator('#player iframe').count(), 0); assert.ok(await b.evaluate((n) => n === document.activeElement));
});
test('reduced motion: nothing moves, and nothing stays hidden', T, async () => {
  const { page } = await k.open('index.html', { reducedMotion: 'reduce' }); await page.waitForTimeout(1800);
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0); assert.equal(await page.locator('iframe').count(), 0);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((n) => n.style.opacity === '0').length), 0);
});
test('everything that waits for scroll does arrive', T, async () => {
  const { page } = await k.open('index.html'); const h = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 600) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(150); } await page.waitForTimeout(1300);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((n) => n.style.opacity === '0' || n.style.clipPath).length), 0);
});
test('payment page reports only what the server verified', T, async () => {
  const title = async (u) => { const { page, context } = await k.open(u, { config: {} }); await page.waitForTimeout(300); const t = await page.textContent('#pay-title'); await context.close(); return t; };
  payment = 'Received'; assert.equal(await title(`payment.html?reference=${REF}`), 'Payment received');
  payment = 'Pending'; assert.match(await title(`payment.html?reference=${REF}&status=success`), /waiting/);
  payment = 'Failed'; assert.match(await title(`payment.html?reference=${REF}`), /didn’t go through/);
  payment = null; assert.match(await title(`payment.html?reference=${REF}`), /can’t find/); assert.match(await title('payment.html?reference=<b>x'), /can’t find/);
  payment = 'absent'; assert.match(await title(`payment.html?reference=${REF}`), /aren’t open/);
});
test('admin sends signed-out visitors to the login page', T, async () => {
  const { page } = await k.open('admin/dashboard.html', { config: {} }); await page.waitForURL('**/admin/login.html');
});
});
