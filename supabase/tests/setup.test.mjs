import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { startDb, setup } from './db.mjs';
// Starts from the layout already on the live project: open viewer tables with bigint ids and rows in them.
const LIVE = `create table stream_sessions (id bigint generated always as identity primary key, title text not null, started_at timestamptz not null default now(), ended_at timestamptz);
create table stream_viewers (id bigint generated always as identity primary key, session_id bigint not null references stream_sessions(id) on delete cascade, name text, group_size integer not null default 1, joined_at timestamptz not null default now(), last_seen timestamptz not null default now(), left_at timestamptz);
alter table stream_viewers enable row level security; create policy "open" on stream_viewers for select using (true);
insert into stream_sessions (title) values ('Old'); insert into stream_viewers (session_id, name) values (1, 'Private Name');`;
let d; before(async () => { d = await startDb({ before: LIVE }); }); after(() => d.stop());
const E = { name: 'Ada', email: 'ADA@example.com', service: 'Conference', division: 'livestream', message: 'Two days', date: '2027-02-31' };
const TABLES = ['clients', 'enquiries', 'projects', 'bookings', 'sponsorships', 'campaigns', 'campaign_stats', 'portfolio', 'quotes', 'invoices', 'payments', 'subscriptions', 'subscribers', 'activity', 'admins', 'site_content', 'site_items', 'live_comments', 'form_secret', 'form_hits', 'stream_sessions', 'stream_viewers'];

test('it can be run again, and explains what is missing', () => {
  d.sql(setup()); d.sql(setup('PUT-YOUR-EMAIL-HERE'));
  assert.throws(() => d.sql(setup('nobody@example.com')), /There is no account for nobody@example.com/); assert.throws(() => d.sql(setup('waiting@example.com')), /not confirmed/);
  assert.equal(d.sql('select count(*) from admins'), '1'); assert.equal(d.sql('select name from stream_viewers'), 'Private Name');
});
test('a fresh project without an email is refused with a clear message', async () => { const f = await startDb({ run: false }); try { assert.throws(() => f.sql(setup('PUT-YOUR-EMAIL-HERE')), /Put your email on the line/); } finally { f.stop(); } });
test('visitors and other accounts can read and write nothing', async () => {
  await d.rpc('send_enquiry', { p: E });
  for (const t of TABLES) {
    const anon = await d.call(null, `${t}?limit=1`), other = await d.call(d.stranger, `${t}?limit=1`);
    assert.ok(anon.status >= 401, `${t} anon ${anon.status}`); assert.ok(other.status >= 401 || other.body.length === 0, `${t} stranger`);
  }
  for (const who of [null, d.stranger]) for (const [t, b] of [['clients', { name: 'x' }], ['site_content', { section: 'hero', data: {} }], ['site_items', { kind: 'news', data: { title: 'x' } }], ['live_comments', { name: 'x', body: 'x' }], ['admins', { user_id: '00000000-0000-0000-0000-00000000000b', email: 'x' }], ['payments', {}], ['activity', { record_type: 'x', record_id: '00000000-0000-0000-0000-00000000000b', kind: 'note', body: 'x', author: 'x' }]]) assert.ok((await d.call(who, t, { method: 'POST', body: b })).status >= 401, t);
  for (const f of ['record_payment', 'bump_campaign', 'allow_hit']) assert.ok((await d.rpc(f, { record_payment: { p_invoice: '00000000-0000-0000-0000-00000000000b', p_amount: 1, p_method: 'Cash', p_reference: 'x' }, bump_campaign: { p_campaign: '00000000-0000-0000-0000-00000000000b', p_kind: 'clicks' }, allow_hit: { p_kind: 'x', p_max: 1, p_within: '1 day' } }[f], d.stranger)).status >= 401, f);
  assert.equal((await d.rpc('is_admin', {}, d.stranger)).body, false); assert.equal((await d.rpc('is_admin', {}, d.owner)).body, true);
});
test('enquiries are cleaned, checked and never carry internal fields', async () => {
  const r = await d.rpc('send_enquiry', { p: { ...E, name: 'Bola', status: 'Completed', assigned_to: 'me', date: '2027-02-28' } }); assert.equal(r.status, 204);
  const row = (await d.call(d.owner, 'enquiries?name=eq.Bola')).body[0]; assert.equal(row.status, 'New Enquiry'); assert.equal(row.assigned_to, null); assert.equal(row.email, 'ada@example.com'); assert.equal(row.date, '2027-02-28');
  assert.equal((await d.call(d.owner, 'enquiries?name=eq.Ada')).body[0].date, null, 'an impossible date is dropped, not fatal');
  assert.match((await d.rpc('send_enquiry', { p: { ...E, email: 'x' } })).body.message, /marked answers/);
  const h = { 'cf-connecting-ip': '203.0.113.9' }; let last; for (let i = 0; i < 21; i++) last = await d.rpc('send_enquiry', { p: E }, null, h); assert.match(last.body.message, /Too many/);
  assert.equal(d.sql("select count(*) from form_hits where key like '%203.0.113%'"), '0');
  for (let i = 0; i < 2; i++) assert.equal((await d.rpc('join_newsletter', { p_email: 'Fan@example.com' })).status, 204); assert.equal((await d.call(d.owner, 'subscribers')).body.length, 1);
});
test('invoices follow the money and cannot be faked', async () => {
  const c = (await d.call(d.owner, 'clients', { method: 'POST', body: { name: 'Ada' } })).body[0], add = (b) => d.call(d.owner, 'invoices', { method: 'POST', body: { title: 'Stream', client_id: c.id, kind: 'Full payment', stream: 'Livestreaming', amount: 100000, ...b } });
  assert.ok((await add({ status: 'Paid' })).status >= 400); const i = (await add({ status: 'Sent' })).body[0]; assert.match(i.number, /^INV-\d{5}$/);
  const pay = (n, ref) => d.rpc('record_payment', { p_invoice: i.id, p_amount: n, p_method: 'Bank transfer', p_reference: ref, p_paid_on: '2026-12-01' }, d.owner), now = async () => (await d.call(d.owner, `invoices?id=eq.${i.id}`)).body[0].status, patch = (b) => d.call(d.owner, `invoices?id=eq.${i.id}`, { method: 'PATCH', body: b });
  assert.equal((await pay(40000, 'A1')).status, 200); assert.equal(await now(), 'Part paid'); assert.match((await pay(70000, 'A2')).body.message, /more than the balance/); assert.ok((await pay(10, 'A1')).status >= 400, 'same reference twice');
  assert.match((await patch({ amount: 5 })).body.message, /can’t change/); assert.equal((await patch({ status: 'Paid' })).body[0].status, 'Part paid'); assert.ok((await d.call(d.owner, 'payments?status=eq.Received', { method: 'PATCH', body: { amount: 1 } })).status >= 401);
  const both = await Promise.all([pay(60000, 'B1'), pay(60000, 'B2')]); assert.equal(both.filter((r) => r.status === 200).length, 1, 'only one last payment wins'); assert.equal(await now(), 'Paid');
  assert.equal((await d.call(d.owner, `invoices?id=eq.${i.id}`, { method: 'DELETE' })).body.code, '23503');
});
test('content is public to read, only admins change it', async () => {
  assert.equal((await d.call(d.owner, 'site_items', { method: 'POST', body: { kind: 'news', data: { title: 'Hello', body: 'Text' } } })).status, 201);
  const s = (await d.rpc('site')).body; assert.equal(s.news[0].title, 'Hello'); assert.ok(s.news[0].publishedAt); assert.equal(s.live.status, 'offline'); assert.deepEqual(s.episodes, []); assert.equal(s.comments, undefined);
  await d.call(d.owner, 'site_content?section=eq.live', { method: 'PATCH', body: { data: { ...s.live, status: 'live' } } }); d.sql(setup()); assert.equal((await d.rpc('site')).body.live.status, 'live', 'running setup again keeps edits');
});
test('comments: shown, held, closed, limited, never links', async () => {
  const say = (b, n = 'Ada', v = 'v1') => d.rpc('post_comment', { p_name: n, p_body: b, p_visitor: v }), mode = (data) => d.call(d.owner, 'site_content?section=eq.comments', { method: 'PATCH', body: { data } }), read = async () => (await d.rpc('read_comments')).body;
  assert.equal((await say('Amen <b>x</b>')).body, 'Shown'); assert.equal((await read()).comments[0].body, 'Amen <b>x</b>'); assert.match((await say('Amen <b>x</b>')).body.message, /already/);
  for (const b of ['see https://x.y', 'go to bad.com now', 'www.x']) assert.match((await say(b, 'Z', b)).body.message, /Links/); assert.match((await say('  ')).body.message, /Write/); assert.match((await say('x', '')).body.message, /name/);
  await mode({ mode: 'open', words: 'scam, bad phrase' }); assert.equal((await say('This is a SCAM!', 'A', 'v2')).body, 'Waiting'); assert.equal((await say('scampi is food', 'A', 'v2')).body, 'Shown'); assert.equal((await say('a bad  phrase', 'A', 'v2')).body, 'Waiting');
  assert.equal(JSON.stringify(await read()).includes('scam,'), false); await mode({ mode: 'check' }); assert.equal((await say('Hold me', 'A', 'v3')).body, 'Waiting');
  let last; for (let i = 0; i < 7; i++) last = await say('m' + i, 'Q', 'v9'); assert.match(last.body.message, /quickly/);
  const id = (await read()).comments[0].id; await d.call(d.owner, `live_comments?id=eq.${id}`, { method: 'PATCH', body: { status: 'Hidden' } }); assert.ok(!(await read()).comments.some((c) => c.id === id));
  await mode({ mode: 'off' }); assert.match((await say('hi', 'A', 'v5')).body.message, /closed/); assert.deepEqual((await read()).comments, []);
});
test('adverts count once per visitor and stop when they end; stories need agreement', async () => {
  const mk = (b) => d.call(d.owner, 'campaigns', { method: 'POST', body: { title: 'T', advertiser: 'A', placement: 'home-banner', status: 'Active', starts_on: '2026-01-01', ends_on: '2099-01-01', artwork_url: 'https://a/b.png', destination_url: 'https://a/', ...b } });
  const c = (await mk({})).body[0]; await mk({ ends_on: '2026-01-02' }); assert.equal((await d.rpc('live_campaigns')).body.length, 1);
  for (let i = 0; i < 3; i++) await d.rpc('count_campaign', { p_campaign: c.id, p_kind: 'impressions' }); await d.rpc('count_campaign', { p_campaign: c.id, p_kind: 'impressions' }, null, { 'User-Agent': 'Googlebot', 'cf-connecting-ip': '1.1.1.1' }); assert.equal((await d.call(d.owner, 'campaign_stats')).body[0].impressions, 1);
  assert.ok((await d.call(d.owner, 'portfolio', { method: 'POST', body: { title: 'P', type: 'software', summary: 's', publish: true } })).status >= 400); assert.deepEqual((await d.rpc('published_portfolio')).body, []);
});
test('viewer counting still works and names stay private', async () => {
  const s = (await d.rpc('get_or_create_stream_session', { p_title: 'Now' })).body, v = (await d.rpc('join_stream_session', { p_session_id: s, p_name: 'Bo', p_group_size: 3 })).body; assert.equal((await d.rpc('heartbeat_stream_viewer', { p_viewer_id: v })).status, 204);
  assert.ok((await d.call(d.owner, 'stream_viewers?name=eq.Bo')).body[0].group_size === 3); assert.ok((await d.call(null, 'stream_viewers')).status >= 401);
});
test('only admins may add pictures', () => {
  const as = (id) => `begin; select set_config('request.jwt.claims', '{"sub":"${id}"}', true); set local role authenticated; insert into storage.objects (bucket_id, name) values ('site', 'x.png'); commit;`;
  d.sql(as('00000000-0000-0000-0000-00000000000a')); assert.throws(() => d.sql(as('00000000-0000-0000-0000-00000000000b')), /row-level security/);
});
