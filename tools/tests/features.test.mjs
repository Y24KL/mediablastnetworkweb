import { describe, test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './kit.mjs';
let k, payment = null; const REF = 'MBN-0123456789abcdef01234567';
before(async () => { k = await start({ route: async (q, r, headers, sent) => {
  const u = q.url();
  if (/\/api\/payments\//.test(u)) { await r.fulfill({ status: payment ? 200 : 404, json: payment ? { status: payment, amount: 25000000, currency: 'NGN', reference: REF } : {}, headers }); return true; }
  if (/\/api\/enquiries$/.test(u)) { sent.push({ api: q.postDataJSON() }); await r.fulfill({ status: 201, json: {}, headers }); return true; }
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
  await page.click('.burger'); await page.waitForTimeout(700); assert.ok(await page.locator('#nav >> text=Contact').isVisible()); assert.ok(await page.evaluate(() => document.querySelector('main').inert));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); assert.ok(!(await page.locator('#nav').isVisible())); assert.ok(!(await page.evaluate(() => document.querySelector('main').inert)));
});
test('forms explain mistakes, send, and keep answers when sending fails', T, async () => {
  const { page, sent } = await k.open('technology.html?service=Website#quote', { config: {} }), f = page.locator('form[data-enquiry]');
  await f.locator('[type=submit]').click(); assert.match(await f.locator('.form-status').textContent(), /marked answers/); assert.equal(await page.evaluate(() => document.activeElement.name), 'name'); assert.equal(sent.length, 0);
  await f.locator('[name=name]').fill('Test Person'); await f.locator('[name=email]').fill('test@example.com'); await f.locator('[name=message]').fill('A new site');
  const s = f.locator('select[name=service]'); if (!(await s.inputValue())) await s.selectOption({ index: 1 });
  page.failForms = true; await f.locator('[type=submit]').click(); await until(page.locator('form[data-enquiry] .form-status'), /didn’t send/); assert.equal(await f.locator('[name=message]').inputValue(), 'A new site');
  page.failForms = false; await f.locator('[type=submit]').click(); await until(page.locator('form[data-enquiry] .form-status'), /^Sent/); assert.equal(sent.at(-1).email, 'test@example.com');
});
test('with the business service on, enquiries go to it instead', T, async () => {
  const { page, sent } = await k.open('contact.html', { config: { BUSINESS_API: true } }), f = page.locator('form[data-enquiry]');
  await f.locator('[name=name]').fill('Test Person'); await f.locator('[name=email]').fill('test@example.com'); await f.locator('select[name=service]').selectOption({ index: 1 }); await f.locator('[name=message]').fill('Hello');
  await f.locator('[type=submit]').click(); await until(page.locator('form[data-enquiry] .form-status'), /^Sent/); assert.equal(sent.length, 1); assert.equal(sent[0].api.name, 'Test Person');
});
test('newsletter sign-up works', T, async () => {
  const { page, sent } = await k.open('index.html', { config: {} }); await page.fill('form[data-newsletter] [name=email]', 'test@example.com'); await page.click('form[data-newsletter] [type=submit]');
  await until(page.locator('form[data-newsletter] .form-status'), /signed up/); assert.equal(sent[0].email, 'test@example.com');
});
test('news lists, searches and shows stories as text, never as markup', T, async () => {
  const { page } = await k.open('news.html'); assert.equal(await page.locator('.story-card').count(), 2);
  await page.fill('#blogSearch', 'festival'); await page.waitForTimeout(400); assert.equal(await page.locator('.story-card:visible').count(), 1);
  await page.fill('#blogSearch', 'zzzz'); await page.waitForTimeout(400); assert.ok(await page.locator('#blogGrid .empty').isVisible());
  const a = await k.open('article.html?id=902'); await a.page.waitForTimeout(400); assert.match(await a.page.textContent('#story-title'), /<img src=x/); assert.equal(await a.page.evaluate(() => window.__xss), undefined);
});
test('pages still work when the content service is down', T, async () => {
  for (const u of ['index.html', 'live.html', 'news.html', 'programs.html', 'specials.html', 'article.html?id=1']) { const { page, errors, context } = await k.open(u, { content: null }); assert.ok(await page.locator('h1').isVisible(), u); assert.deepEqual(errors.filter((e) => e.startsWith('page:')), [], u); await context.close(); }
});
test('videos open in a dialog, load nothing early, and give focus back', T, async () => {
  const { page } = await k.open('index.html'); assert.equal(await page.locator('iframe').count(), 0);
  const b = page.locator('[data-youtube]').first(); await b.click(); assert.match(await page.locator('#player iframe').getAttribute('src'), /youtube-nocookie\.com\/embed/);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); assert.equal(await page.locator('#player iframe').count(), 0); assert.ok(await b.evaluate((n) => n === document.activeElement));
});
test('reduced motion: nothing moves, and nothing stays hidden', T, async () => {
  const { page } = await k.open('index.html', { reducedMotion: 'reduce' }); await page.waitForTimeout(1800);
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0); assert.equal(await page.locator('#hero-video').getAttribute('src'), null);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((n) => n.style.opacity === '0').length), 0);
});
test('everything that waits for scroll does arrive', T, async () => {
  const { page } = await k.open('index.html'); const h = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 600) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(150); } await page.waitForTimeout(1300);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((n) => n.style.opacity === '0' || n.style.clipPath).length), 0);
});
test('payment page reports only what the server verified', T, async () => {
  const on = { config: { BUSINESS_API: true } }, title = async (u, c = on) => { const { page, context } = await k.open(u, c); await page.waitForTimeout(300); const t = await page.textContent('#pay-title'); await context.close(); return t; };
  payment = 'Received'; assert.equal(await title(`payment.html?reference=${REF}`), 'Payment received');
  payment = 'Pending'; assert.match(await title(`payment.html?reference=${REF}&status=success`), /waiting/);
  payment = 'Failed'; assert.match(await title(`payment.html?reference=${REF}`), /didn’t go through/);
  payment = null; assert.match(await title(`payment.html?reference=${REF}`), /can’t find/); assert.match(await title('payment.html?reference=<b>x'), /can’t find/); assert.match(await title(`payment.html?reference=${REF}`, { config: {} }), /aren’t open/);
});
test('admin sends signed-out visitors to the login page', T, async () => {
  const { page } = await k.open('admin/dashboard.html', { config: {} }); await page.waitForURL('**/admin/login.html');
});
});
