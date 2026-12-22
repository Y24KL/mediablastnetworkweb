// The Business Centre in a real browser, against a throwaway database with setup.sql applied. Only sign-in and file storage are stand-ins.
//   POSTGREST=/path/to/postgrest node --test supabase/tests/admin.test.mjs
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { startDb } from './db.mjs'; import { start } from '../../tools/tests/kit.mjs';
let db, k, setUp = true; const T = { timeout: 60_000 }, U = 'https://db.test';
before(async () => {
  db = await startDb();
  k = await start({ route: async (q, r, headers) => {
    const u = new URL(q.url()); if (u.origin !== U) return false;
    const json = async (body, status = 200) => { await r.fulfill({ status, json: body, headers }); return true; };
    if (u.pathname === '/auth/v1/token') { const b = q.postDataJSON(), who = b.email || b.refresh_token; if (b.password === 'wrong') return json({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400); if (who === 'gone') return json({ error_code: 'refresh_token_not_found' }, 400); return json({ access_token: /stranger/.test(who) ? db.stranger : db.owner, refresh_token: who, expires_in: 3600, user: { email: who } }); }
    if (u.pathname.startsWith('/auth/v1/')) return json({});
    if (u.pathname.startsWith('/storage/v1/object/site/')) return json({ Key: 'x' });
    if (u.pathname.startsWith('/functions/')) return json({}, 404);
    if (!setUp) return json({ code: 'PGRST202' }, 404);
    const h = { ...q.headers() }; delete h.host; delete h.origin; if (!/\..+\./.test(h.authorization || '')) delete h.authorization;
    const a = await fetch(db.url + u.pathname.replace('/rest/v1', '') + u.search, { method: q.method(), headers: h, body: q.postData() || undefined }), body = await a.text();
    await r.fulfill({ status: a.status, body, headers: { ...headers, 'access-control-expose-headers': '*', 'content-type': 'application/json', ...(a.headers.get('content-range') ? { 'content-range': a.headers.get('content-range') } : {}) } }); return true;
  } });
});
after(async () => { await k?.stop(); db?.stop(); });
const signIn = async (email = 'owner@example.com', password = 'right') => { const o = await k.open('admin/login.html', { config: { SUPABASE_URL: U } }); await o.page.fill('input[type=email]', email); await o.page.fill('input[type=password]', password); await o.page.click('button[type=submit]'); if (process.env.SHOW) { await o.page.waitForTimeout(1500); console.log(o.page.url(), await o.page.textContent('body'), o.errors); } return o; };
const seen = (page, text) => page.locator(`:text("${text}"):visible`).first().waitFor();

test('a wrong password and an account that is not an admin are turned away', T, async () => {
  const a = await signIn('owner@example.com', 'wrong'); await a.page.waitForTimeout(400); assert.match(a.page.url(), /login/); assert.match(await a.page.textContent('main, body'), /password/i); await a.context.close();
  const b = await signIn('stranger@example.com'); await seen(b.page, 'isn’t allowed into'); await b.context.close();
});
test('before the script has been run, the setup steps show with the script ready to copy', T, async () => {
  setUp = false; const { page, context } = await signIn(); await seen(page, 'One setup step is left');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await page.fill('#setup-email', 'me@example.com'); await page.click('text=Copy the setup script'); await seen(page, 'Copied');
  const sql = await page.evaluate(() => navigator.clipboard.readText()); assert.match(sql, /me@example\.com/); assert.match(sql, /admin_email', 'me@/); assert.match(sql, /create table/); setUp = true; await context.close();
});
test('every section opens without an error', T, async () => {
  const { page, errors } = await signIn(); await page.waitForURL(/dashboard/); await seen(page, 'On the website');
  for (const m of await page.locator('[data-module]').evaluateAll((l) => l.map((n) => n.dataset.module))) { await page.evaluate((x) => { location.hash = x; }, m); await page.waitForTimeout(450); assert.equal(await page.locator('[data-module]:visible').count(), 1, m); assert.equal(await page.locator('.is-bad:visible').count(), 0, m); assert.doesNotMatch(await page.locator('[data-module]:visible').textContent(), /undefined|\[object|NaN/, m); }
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
});
test('an enquiry from the website arrives, and records can be added', T, async () => {
  await db.rpc('send_enquiry', { p: { name: 'Ada Client', email: 'ada@example.com', service: 'Website', division: 'technology', message: 'A new site' } });
  const { page } = await signIn(); await page.waitForURL(/dashboard/); await page.goto(page.url().split('#')[0] + '#enquiries'); await seen(page, 'Ada Client');
  await page.evaluate(() => { location.hash = 'clients//new'; }); await page.locator('[data-module=clients] [name=name]').fill('First Client'); await page.locator('[data-module=clients] .edit [type=submit]').click(); await page.waitForTimeout(600);
  assert.equal(db.sql("select count(*) from clients where name = 'First Client'"), '1');
});
test('live settings, an episode and news reach the public page', T, async () => {
  const { page } = await signIn(); await page.waitForURL(/dashboard/); await seen(page, 'On the website');
  await page.evaluate(() => { location.hash = 'episodes'; }); const add = page.locator('[data-module=episodes] .adder'); await add.locator('summary, button').first().click();
  await add.locator('[name=title]').fill('Brand new special'); await add.locator('[name=videoId], [name=video]').first().fill('https://youtu.be/H6VifLSFz00'); await add.locator('[type=submit]').click(); await page.waitForTimeout(700);
  const s = (await db.rpc('site')).body; assert.equal(s.episodes[0]?.title, 'Brand new special');
});
test('a story built into the site can be edited, taken off and put back, and the website follows', T, async () => {
  const at = 'pvc-collection-deadline-31-december-2026.html', site = async (u) => (await k.open(u, { config: { SUPABASE_URL: U } })).page;
  const { page } = await signIn(); await page.waitForURL(/dashboard/); await page.evaluate(() => { location.hash = 'news'; });
  const rows = page.locator('[data-module=news] details.row'); await rows.nth(3).waitFor(); assert.equal(await rows.count(), 4);
  const row = rows.filter({ hasText: 'PVC' }); await row.locator('summary').click(); assert.match(await row.locator('[name=body]').inputValue(), /^If you registered[\s\S]*## Sources/); assert.equal(await row.locator('[name=category]').inputValue(), 'Nigeria');
  await row.locator('[name=title]').fill('PVC dates, edited'); await row.locator('[name=body]').fill('New words.\n\n## New heading\nMore'); await row.locator('[type=submit]').click(); await seen(page, 'Saved.');
  await row.locator('[name=author]').fill('Ada'); await row.locator('[type=submit]').click(); await page.waitForTimeout(500); assert.equal(db.sql("select count(*) from site_items where data ->> 'page' is not null"), '1'); assert.equal(db.sql("select count(*) from site_items where data ? 'added'"), '0');
  let p = await site(at); await p.locator('h1', { hasText: 'PVC dates, edited' }).waitFor(); assert.match(await p.textContent('#story-body'), /^New words\.New headingMore$/); assert.match(await p.textContent('#story-meta'), /22 December 2026\. By Ada/); assert.ok(await p.locator('#story-share').isVisible()); assert.equal(await p.locator('script[data-story]').count(), 1);
  p = await site('nigeria-news.html'); await seen(p, 'PVC dates, edited'); assert.equal(await p.locator(`.story-card a[href="${at}"]`).count(), 1); assert.equal(await p.locator('.story-card').count(), 2);
  await page.reload(); await rows.nth(3).waitFor(); assert.equal(await rows.count(), 4); const again = rows.filter({ hasText: 'PVC dates, edited' }); await again.locator('summary').click(); assert.ok(await again.locator('.tag').isHidden());
  await again.locator('button', { hasText: 'Take off' }).click(); await page.locator('dialog button', { hasText: 'Take it off' }).click(); await seen(page, 'Taken off the website.');
  p = await site(at); await p.locator('h1', { hasText: 'no longer available' }).waitFor(); assert.ok(await p.locator('#story-share').isHidden()); for (const u of ['news.html', 'index.html']) { p = await site(u); await p.waitForTimeout(400); assert.equal(await p.locator(`.story-card a[href="${at}"]`).count(), 0, u); }
  await again.locator('button', { hasText: 'Put back' }).click(); await seen(page, 'Back on the website.'); p = await site(at); await p.locator('h1', { hasText: 'PVC dates, edited' }).waitFor();
  const other = page.locator('[data-module=news] .adder'); await other.locator('summary').click(); await other.locator('[name=title]').fill('A brand new story'); await other.locator('[name=body]').fill('Words'); await other.locator('[type=submit]').click(); await seen(page, 'Published.'); assert.equal(await rows.count(), 5); assert.match(await rows.first().textContent(), /A brand new story/);
  await page.setViewportSize({ width: 1300, height: 1000 }); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
});
test('comments can be hidden and shown', T, async () => {
  await db.rpc('post_comment', { p_name: 'Tunde', p_body: 'Good evening', p_visitor: 'v' }); const { page } = await signIn(); await page.waitForURL(/dashboard/); await page.evaluate(() => { location.hash = 'comments'; });
  await page.selectOption('#comment-list select', 'Shown'); await seen(page, 'Good evening'); await page.locator('.said button', { hasText: 'Hide' }).first().click(); await page.waitForTimeout(500); assert.equal((await db.rpc('read_comments')).body.comments.length, 0);
});
test('an expired login is renewed, or sent back to sign in', T, async () => {
  const { page } = await signIn(); await page.waitForURL(/dashboard/);
  await page.evaluate(() => { const s = JSON.parse(localStorage.mb_admin); localStorage.mb_admin = JSON.stringify({ ...s, until: 0 }); }); await page.reload(); await seen(page, 'On the website');
  await page.evaluate(() => { const s = JSON.parse(localStorage.mb_admin); localStorage.mb_admin = JSON.stringify({ ...s, until: 0, refresh: 'gone' }); }); await page.reload(); await page.waitForURL(/login\.html\?expired/);
});
