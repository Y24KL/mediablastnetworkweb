-- MEDIABLAST NETWORK: DATABASE SETUP
-- Everything the website and the Business Centre need, in one file.
-- Safe to run more than once. It never deletes records.
--
-- BEFORE YOU RUN IT
--   1. In Supabase open Authentication, then Users, then "Add user", "Create new user".
--      Type the email and password you want to sign in with, and tick "Auto Confirm User".
--   2. On the line below, put that same email between the quotes.
begin;
select set_config('mbn.admin_email', 'PUT-YOUR-EMAIL-HERE', true);

-- 1. BUSINESS RECORDS
create sequence if not exists invoice_number_seq;

create table if not exists clients (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  name text not null, organisation text, email text, phone text, address text, status text not null default 'Active' check (status in ('Active','Past','Prospect')));

create table if not exists enquiries (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  status text not null default 'New Enquiry' check (status in ('New Enquiry','Under Review','Quotation Sent','Negotiation','Approved','In Progress','Completed')),
  assigned_to text, next_step_on date, name text not null, email text not null, phone text, organisation text, division text not null default 'general', service text not null,
  date date, location text, budget text, message text not null, source text, client_id uuid references clients(id));

create table if not exists projects (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  title text not null, client_id uuid references clients(id), division text not null default 'production', status text not null default 'Planned', assigned_to text,
  starts_on date, due_on date, currency text not null default 'NGN', value bigint check (value >= 0), description text, check (due_on >= starts_on));

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  title text not null, client_id uuid references clients(id), service text, starts_at timestamptz not null, ends_at timestamptz, location text, assigned_to text,
  status text not null default 'Tentative', requirements text, check (ends_at >= starts_at));

create table if not exists sponsorships (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  sponsor text not null, client_id uuid references clients(id), programme text not null, package text not null, status text not null default 'Proposed',
  starts_on date, ends_on date, renewal_on date, currency text not null default 'NGN', value bigint check (value >= 0), logo_url text, agreement_url text, deliverables text, check (ends_on >= starts_on));

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  title text not null, advertiser text not null, client_id uuid references clients(id), placement text not null, status text not null default 'Draft' check (status in ('Draft','Active','Paused','Ended')),
  starts_on date not null, ends_on date not null, artwork_url text, destination_url text, currency text not null default 'NGN', value bigint check (value >= 0),
  check (ends_on >= starts_on), check (status <> 'Active' or (artwork_url is not null and destination_url is not null)));

create table if not exists campaign_stats (
  campaign_id uuid not null references campaigns(id) on delete cascade, day date not null, impressions bigint not null default 0, clicks bigint not null default 0, primary key (campaign_id, day));

create table if not exists portfolio (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  title text not null, type text not null, summary text not null, role text, tech text, image_url text, url text, youtube text, credit_confirmed boolean not null default false, publish boolean not null default false,
  check (not publish or credit_confirmed));

create table if not exists quotes (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  title text not null, client_id uuid not null references clients(id), enquiry_id uuid references enquiries(id) on delete set null, status text not null default 'Draft',
  currency text not null default 'NGN', amount bigint not null check (amount >= 0), deposit bigint check (deposit between 0 and amount), valid_until date, scope text);

create table if not exists invoices (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  number text not null unique default 'INV-' || lpad(nextval('invoice_number_seq')::text, 5, '0'),
  title text not null, client_id uuid not null references clients(id), project_id uuid references projects(id) on delete set null, kind text not null, stream text not null,
  status text not null default 'Draft' check (status in ('Draft','Sent','Part paid','Paid','Void')), currency text not null default 'NGN', amount bigint not null check (amount >= 0), due_on date, notes text);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  invoice_id uuid not null references invoices(id), currency text not null, amount bigint not null check (amount > 0), method text not null,
  status text not null default 'Pending' check (status in ('Pending','Received','Failed')), reference text not null unique, paid_at timestamptz);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  plan text not null, client_id uuid not null references clients(id), kind text not null, status text not null default 'Active', currency text not null default 'NGN',
  amount bigint not null check (amount >= 0), interval text not null default 'Monthly', next_billing_on date, includes text);

create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  email text not null unique, status text not null default 'Subscribed', source text);

create table if not exists activity (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  record_type text not null, record_id uuid not null, kind text not null check (kind in ('note','change')), body text not null, author text not null);

create index if not exists enquiries_status on enquiries (status, created_at desc);
create index if not exists activity_record on activity (record_type, record_id, created_at desc);
create index if not exists payments_invoice on payments (invoice_id);
create index if not exists campaigns_status on campaigns (status, starts_on, ends_on);

create or replace function touch_updated_at() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['clients','enquiries','projects','bookings','sponsorships','campaigns','campaign_stats','portfolio','quotes','invoices','payments','subscriptions','subscribers','activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'campaign_stats' then
      execute format('drop trigger if exists touch on public.%I', t);
      execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    end if;
  end loop;
end $$;
grant usage on sequence invoice_number_seq to service_role;
revoke all on sequence invoice_number_seq from anon, authenticated;

-- Adds one to a day's count without two requests overwriting each other.
create or replace function bump_campaign(p_campaign uuid, p_kind text) returns void language plpgsql set search_path = public as $$
begin
  if p_kind not in ('impressions','clicks') then raise exception 'unknown kind'; end if;
  insert into campaign_stats as s (campaign_id, day, impressions, clicks)
    values (p_campaign, (now() at time zone 'Africa/Lagos')::date, (p_kind = 'impressions')::int, (p_kind = 'clicks')::int)
    on conflict (campaign_id, day) do update set impressions = s.impressions + excluded.impressions, clicks = s.clicks + excluded.clicks;
end $$;
revoke all on function bump_campaign(uuid, text) from public, anon, authenticated;
grant execute on function bump_campaign(uuid, text) to service_role;

-- 2. LIVE VIEWER NUMBERS
-- Ids keep whatever type they already have, and no rows are changed. Names can no longer be read by the public.
create table if not exists stream_sessions (id bigint generated always as identity primary key, title text not null, started_at timestamptz not null default now(), ended_at timestamptz);
create table if not exists stream_viewers (
  id bigint generated always as identity primary key, session_id bigint not null references stream_sessions(id) on delete cascade, name text,
  group_size integer not null default 1, joined_at timestamptz not null default now(), last_seen timestamptz not null default now(), left_at timestamptz);
create index if not exists stream_viewers_session on stream_viewers (session_id, joined_at desc);
alter table stream_sessions enable row level security;
alter table stream_viewers enable row level security;
do $$ declare r record; begin -- earlier versions let anyone read viewer names
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('stream_sessions', 'stream_viewers') loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;
revoke all on stream_sessions, stream_viewers from public, anon, authenticated;
grant all on stream_sessions, stream_viewers to service_role;

do $do$
declare
  sid text := (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'public.stream_sessions'::regclass and attname = 'id');
  vid text := (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'public.stream_viewers'::regclass and attname = 'id');
  f record;
begin
  -- Return types cannot be replaced in place, so remove earlier versions first.
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('get_or_create_stream_session', 'join_stream_session', 'heartbeat_stream_viewer', 'leave_stream_session')
  loop execute 'drop function ' || f.sig; end loop;

  -- A session closes on its own once nobody has been seen for 30 minutes.
  execute format($f$
    create function public.get_or_create_stream_session(p_title text) returns %1$s language plpgsql security definer set search_path = public as $b$
    declare v_id %1$s; v_title text := coalesce(nullif(left(btrim(p_title), 160), ''), 'Live stream');
    begin
      perform pg_advisory_xact_lock(hashtext('stream_session'));
      update stream_sessions s set ended_at = coalesce((select max(last_seen) from stream_viewers v where v.session_id = s.id), s.started_at)
        where s.ended_at is null and s.started_at < now() - interval '30 minutes'
          and not exists (select 1 from stream_viewers v where v.session_id = s.id and v.last_seen > now() - interval '30 minutes');
      select id into v_id from stream_sessions where ended_at is null and title = v_title order by started_at desc limit 1;
      if v_id is null then
        update stream_sessions set ended_at = now() where ended_at is null;
        insert into stream_sessions (title) values (v_title) returning id into v_id;
      end if;
      return v_id;
    end $b$ $f$, sid);

  execute format($f$
    create function public.join_stream_session(p_session_id %1$s, p_name text default null, p_group_size integer default 1) returns %2$s language plpgsql security definer set search_path = public as $b$
    declare v_id %2$s;
    begin
      if not exists (select 1 from stream_sessions where id = p_session_id and ended_at is null) then raise exception 'session closed'; end if;
      insert into stream_viewers (session_id, name, group_size) values (p_session_id, nullif(left(btrim(p_name), 80), ''), least(greatest(coalesce(p_group_size, 1), 1), 5000)) returning id into v_id;
      return v_id;
    end $b$ $f$, sid, vid);

  execute format($f$
    create function public.heartbeat_stream_viewer(p_viewer_id %1$s) returns void language sql security definer set search_path = public as $b$
      update stream_viewers set last_seen = now() where id = p_viewer_id and left_at is null $b$ $f$, vid);
  execute format($f$
    create function public.leave_stream_session(p_viewer_id %1$s) returns void language sql security definer set search_path = public as $b$
      update stream_viewers set left_at = now(), last_seen = now() where id = p_viewer_id and left_at is null $b$ $f$, vid);

  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('get_or_create_stream_session', 'join_stream_session', 'heartbeat_stream_viewer', 'leave_stream_session')
  loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
  end loop;
end $do$;

-- 3. WHO MAY USE THE BUSINESS CENTRE
-- Having an account is not enough: anyone can make one. Only people listed here get in.
create table if not exists admins (user_id uuid primary key references auth.users(id) on delete cascade, email text not null, added_at timestamptz not null default now());
alter table admins enable row level security;
revoke all on admins from public, anon, authenticated;

do $$ declare want text := lower(btrim(current_setting('mbn.admin_email', true))); u record; begin
  if want = '' or want = 'put-your-email-here' then
    if not exists (select 1 from public.admins) then raise exception 'Put your email on the line near the top that says PUT-YOUR-EMAIL-HERE, then run this again.'; end if;
    return;
  end if;
  select id, email, email_confirmed_at into u from auth.users where lower(email) = want;
  if u.id is null then raise exception 'There is no account for % yet. Create it first under Authentication, Users, Add user. Then run this again.', want; end if;
  if u.email_confirmed_at is null then raise exception 'The account for % is not confirmed. Delete it, add it again with "Auto Confirm User" ticked, then run this again.', want; end if;
  insert into public.admins (user_id, email) values (u.id, u.email) on conflict (user_id) do update set email = excluded.email;
end $$;

create or replace function is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;
revoke all on function is_admin() from public, anon;
grant execute on function is_admin() to authenticated, service_role;

-- 4. ADMINS CAN READ AND WRITE BUSINESS RECORDS. NOBODY ELSE CAN.
do $$ declare t text; begin
  foreach t in array array['clients','enquiries','projects','bookings','sponsorships','campaigns','portfolio','quotes','invoices','subscriptions','subscribers'] loop
    execute format('drop policy if exists admins_all on public.%I', t);
    execute format('create policy admins_all on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  -- Payments are written by record_payment() or the Paystack function, never edited by hand.
  foreach t in array array['payments','campaign_stats','activity','stream_sessions','stream_viewers'] loop
    execute format('drop policy if exists admins_read on public.%I', t);
    execute format('create policy admins_read on public.%I for select to authenticated using ((select public.is_admin()))', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
drop policy if exists admins_add on activity;
create policy admins_add on activity for insert to authenticated with check ((select public.is_admin()));
grant insert on activity to authenticated;
grant usage on sequence invoice_number_seq to authenticated;

-- 5. MONEY RULES
-- An invoice's paid state always comes from the payments received against it.
create or replace function invoice_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare got bigint := coalesce((select sum(amount) from payments where invoice_id = new.id and status = 'Received'), 0);
begin
  if tg_op = 'UPDATE' and got > 0 and (new.amount, new.currency, new.client_id) is distinct from (old.amount, old.currency, old.client_id) then
    raise exception 'Payments have been received, so the amount, currency and client can’t change. Raise a second invoice for the difference.' using errcode = 'P0001';
  end if;
  if new.status = 'Void' then return new; end if;
  if got > 0 then new.status := case when got >= new.amount then 'Paid' else 'Part paid' end;
  elsif new.status in ('Paid', 'Part paid') then raise exception 'This is set automatically when a payment is received.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists guard on invoices;
create trigger guard before insert or update on invoices for each row execute function invoice_guard();

create or replace function payment_settles() returns trigger language plpgsql security definer set search_path = public as $$
begin update invoices set updated_at = now() where id = new.invoice_id; return null; end $$;
drop trigger if exists settle on payments;
create trigger settle after insert or update on payments for each row execute function payment_settles();

create or replace function record_payment(p_invoice uuid, p_amount bigint, p_method text, p_reference text, p_paid_on date default null) returns payments language plpgsql security definer set search_path = public as $$
declare inv invoices; balance bigint; ref text := left(btrim(coalesce(p_reference, '')), 80); out payments;
begin
  if not is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into inv from invoices where id = p_invoice for update; -- two people cannot record the last payment twice
  if inv.id is null then raise exception 'That invoice no longer exists.'; end if;
  if inv.status = 'Void' then raise exception 'This invoice is void.'; end if;
  balance := inv.amount - coalesce((select sum(amount) from payments where invoice_id = inv.id and status = 'Received'), 0);
  if balance <= 0 then raise exception 'This invoice is already paid.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter an amount.'; end if;
  if p_amount > balance then raise exception 'That is more than the balance.'; end if;
  if p_method is null or p_method not in ('Bank transfer', 'Cash', 'Other') then raise exception 'Choose how it was paid.'; end if;
  if ref = '' then raise exception 'Enter the bank or receipt reference.'; end if;
  insert into payments (invoice_id, currency, amount, method, status, reference, paid_at) values (inv.id, inv.currency, p_amount, p_method, 'Received', ref, coalesce(p_paid_on::timestamptz, now())) returning * into out;
  insert into activity (record_type, record_id, kind, body, author) values ('invoices', inv.id, 'change', format('Recorded a payment by %s (%s)', lower(p_method), ref), coalesce(auth.jwt() ->> 'email', 'Admin'));
  return out;
end $$;
revoke all on function record_payment(uuid, bigint, text, text, date) from public, anon;
grant execute on function record_payment(uuid, bigint, text, text, date) to authenticated;
revoke all on function invoice_guard(), payment_settles() from public, anon, authenticated;

-- 6. WEBSITE CONTENT
create table if not exists site_content (section text primary key check (section in ('hero', 'live', 'socials', 'comments')), data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000), updated_at timestamptz not null default now());
create table if not exists site_items (
  id bigint generated always as identity primary key, kind text not null check (kind in ('news', 'programme', 'episode')), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  data jsonb not null check (jsonb_typeof(data) = 'object' and coalesce(btrim(data ->> 'title'), '') <> '' and pg_column_size(data) < 200000));
create index if not exists site_items_kind on site_items (kind, created_at desc);
do $$ declare t text; begin
  foreach t in array array['site_content', 'site_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists admins_all on public.%I', t);
    execute format('create policy admins_all on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
-- What was on the site before. Your own changes are never overwritten.
insert into site_content (section, data) values
  ('live', '{"status":"offline","streamTitle":"Mediablast Network Stream","youtubeLink":"","m3u8Url":"https://vcpout-lw-wdc-01-sp.ceflixcdn.com/lxp/play1/playlist.m3u8","offlineVideoUrl":"https://res.cloudinary.com/duw6xrnpn/video/upload/v1775429666/GLORIOUS_IN_ALL_YOUR_WAYS_j6hfbn.mp4"}'),
  ('hero', '{"title":"Reaching Every World","tagline":"","ctaText":"","ctaLink":""}'),
  ('socials', '{"youtube":"https://youtube.com/@mediablastnetwork","kingschat":"https://kingschat.online/user/mediablastnetwork","twitter":"https://x.com/mediablastnet"}'),
  ('comments', '{"mode":"open","words":""}')
on conflict (section) do nothing;

-- Everything the public pages need, in one request. The comment word list is left out.
create or replace function site() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'hero', (select data from public.site_content where section = 'hero'), 'live', (select data from public.site_content where section = 'live'), 'socials', (select data from public.site_content where section = 'socials'),
    'news', coalesce((select jsonb_agg(data || jsonb_build_object('id', id, 'publishedAt', created_at) order by created_at desc) from public.site_items where kind = 'news'), '[]'),
    'programs', coalesce((select jsonb_agg(data || jsonb_build_object('id', id) order by created_at) from public.site_items where kind = 'programme'), '[]'),
    'episodes', coalesce((select jsonb_agg(data || jsonb_build_object('id', id) order by created_at desc) from public.site_items where kind = 'episode'), '[]')) $$;

-- 7. LIMITS ON PUBLIC FORMS
-- Addresses are never stored. A one-way code, made with a secret kept here, is held for up to a day.
create table if not exists form_secret (only_one boolean primary key default true check (only_one), salt text not null default gen_random_uuid()::text || gen_random_uuid()::text);
insert into form_secret default values on conflict do nothing;
create table if not exists form_hits (key text not null, at timestamptz not null default now());
create index if not exists form_hits_key on form_hits (key, at);
alter table form_secret enable row level security; alter table form_hits enable row level security;
revoke all on form_secret, form_hits from public, anon, authenticated;

create or replace function allow_hit(p_kind text, p_max int, p_within interval, p_who text default null) returns boolean language plpgsql security definer set search_path = public as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb; k text;
begin
  k := p_kind || ':' || encode(sha256(convert_to((select salt from form_secret) || coalesce(p_who, h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), 'unknown'), 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtext(k));
  delete from form_hits where at < now() - interval '1 day';
  if (select count(*) from form_hits where key = k and at > now() - p_within) >= p_max then return false; end if;
  insert into form_hits (key) values (k); return true;
end $$;
revoke all on function allow_hit(text, int, interval, text) from public, anon, authenticated;

create or replace function tidy(p text, p_max int) returns text language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(p, ''), '[\x01-\x08\x0b-\x1f\x7f]', ' ', 'g')), p_max), '') $$;

-- 8. WEBSITE FORMS
create or replace function send_enquiry(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare v_name text := tidy(p ->> 'name', 120); v_email text := lower(tidy(p ->> 'email', 200)); v_service text := tidy(p ->> 'service', 160); v_message text := tidy(p ->> 'message', 4000); v_div text := p ->> 'division'; v_id uuid; v_date date;
begin
  begin if p ->> 'date' ~ '^20\d\d-\d\d-\d\d$' then v_date := (p ->> 'date')::date; end if; exception when others then v_date := null; end; -- a bad date never loses an enquiry
  if v_name is null or v_service is null or v_message is null or v_email is null or v_email !~ '^[^\s@<>"'']+@[^\s@<>"'']+\.[^\s@<>"'']{2,}$' then raise exception 'Check the marked answers.'; end if;
  if not allow_hit('enquiry', 20, interval '15 minutes') or not allow_hit('enquiry-all', 200, interval '1 hour', 'all') then raise exception 'Too many messages. Try again in a few minutes.'; end if;
  insert into enquiries (name, email, phone, organisation, division, service, date, location, budget, message, source) values (
    v_name, v_email, tidy(p ->> 'phone', 40), tidy(p ->> 'organisation', 160), case when v_div in ('production','livestream','technology','advertising','partnership') then v_div else 'general' end, v_service,
    v_date,
    tidy(p ->> 'location', 160), tidy(p ->> 'budget', 80), v_message, tidy(p ->> 'source', 200)) returning id into v_id;
  insert into activity (record_type, record_id, kind, body, author) values ('enquiries', v_id, 'change', 'Enquiry received from the website', 'Website');
end $$;

create or replace function join_newsletter(p_email text) returns void language plpgsql security definer set search_path = public as $$
declare v text := lower(tidy(p_email, 200));
begin
  if v is null or v !~ '^[^\s@<>"'']+@[^\s@<>"'']+\.[^\s@<>"'']{2,}$' then raise exception 'Enter an email address, like you@example.com.'; end if;
  if not allow_hit('newsletter', 20, interval '15 minutes') then raise exception 'Too many sign-ups. Try again in a few minutes.'; end if;
  insert into subscribers (email, source) values (v, 'Website') on conflict (email) do nothing; -- same answer either way
end $$;

-- 9. ADVERTS AND PROJECT STORIES
create or replace function live_campaigns() returns table (id uuid, title text, advertiser text, artwork_url text, destination_url text, placement text) language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.advertiser, c.artwork_url, c.destination_url, c.placement from public.campaigns c
  where c.status = 'Active' and (now() at time zone 'Africa/Lagos')::date between c.starts_on and c.ends_on and c.artwork_url is not null and c.destination_url is not null order by c.created_at desc $$;
create or replace function count_campaign(p_campaign uuid, p_kind text) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_kind is null or p_kind not in ('impressions', 'clicks') or not exists (select 1 from live_campaigns() c where c.id = p_campaign) then return; end if;
  if coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'user-agent' ~* 'bot|crawl|spider|slurp|preview|headless|lighthouse' then return; end if;
  if allow_hit(p_kind || p_campaign::text, 1, interval '30 minutes') then perform bump_campaign(p_campaign, p_kind); end if;
end $$;
create or replace function published_portfolio() returns table (id uuid, title text, type text, summary text, role text, tech text, image_url text, url text, youtube text) language sql stable security definer set search_path = '' as $$
  select p.id, p.title, p.type, p.summary, p.role, p.tech, p.image_url, p.url, p.youtube from public.portfolio p where p.publish and p.credit_confirmed order by p.created_at desc $$;

-- 10. COMMENTS ON THE LIVE PAGE
create table if not exists live_comments (id bigint generated always as identity primary key, created_at timestamptz not null default now(), name text not null, body text not null, status text not null default 'Shown' check (status in ('Shown', 'Waiting', 'Hidden')));
create index if not exists live_comments_time on live_comments (created_at desc);
alter table live_comments enable row level security;
revoke all on live_comments from public, anon, authenticated;
grant select, update, delete on live_comments to authenticated;
grant all on live_comments to service_role;
drop policy if exists admins_all on live_comments;
create policy admins_all on live_comments for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function read_comments() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mode', coalesce((select data ->> 'mode' from public.site_content where section = 'comments'), 'open'),
    'comments', case when (select data ->> 'mode' from public.site_content where section = 'comments') = 'off' then '[]'::jsonb else
      coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'at', c.created_at, 'name', c.name, 'body', c.body) order by c.id) from
        (select * from public.live_comments where status = 'Shown' and created_at > now() - interval '24 hours' order by id desc limit 100) c), '[]') end) $$;

create or replace function post_comment(p_name text, p_body text, p_visitor text default null) returns text language plpgsql security definer set search_path = public as $$
declare v_name text := regexp_replace(tidy(p_name, 60), '\s+', ' ', 'g'); v_body text := regexp_replace(tidy(p_body, 300), '\s+', ' ', 'g'); cfg jsonb := (select data from site_content where section = 'comments'); v_status text := 'Shown'; w text;
begin
  if cfg ->> 'mode' = 'off' then raise exception 'Comments are closed right now.'; end if;
  if v_name is null then raise exception 'Enter a name to show with your comment.'; end if;
  if v_body is null then raise exception 'Write a comment first.'; end if;
  if (v_name || ' ' || v_body) ~* '(https?:|www\.|\w\.(com|net|org|ru|xyz|info|io|co|ng|link|top)\M)' then raise exception 'Links can’t be posted here.'; end if;
  -- Many homes and phones share one address, so the shared limit is wide and the per-visitor one is tight.
  if not allow_hit('comment-visitor', 6, interval '1 minute', left(coalesce(p_visitor, 'none'), 60)) or not allow_hit('comment', 60, interval '1 minute') then raise exception 'You’re posting quickly. Wait a moment and try again.'; end if;
  if exists (select 1 from live_comments where name = v_name and body = v_body and created_at > now() - interval '10 minutes') then raise exception 'You’ve already posted that.'; end if;
  if cfg ->> 'mode' = 'check' then v_status := 'Waiting'; end if;
  foreach w in array regexp_split_to_array(lower(coalesce(cfg ->> 'words', '')), '\s*[,\n]\s*') loop
    if btrim(w) <> '' and position(' ' || btrim(w) || ' ' in ' ' || regexp_replace(lower(v_name || ' ' || v_body), '[^[:alnum:]]+', ' ', 'g') || ' ') > 0 then v_status := 'Waiting'; end if;
  end loop;
  delete from live_comments where created_at < now() - interval '90 days';
  insert into live_comments (name, body, status) values (v_name, v_body, v_status);
  return v_status;
end $$;

-- 11. WHAT THE PUBLIC PAGES MAY CALL
do $$ declare f regprocedure; begin
  foreach f in array array['site()','send_enquiry(jsonb)','join_newsletter(text)','live_campaigns()','count_campaign(uuid,text)','published_portfolio()','read_comments()','post_comment(text,text,text)']::regprocedure[] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
end $$;

-- 12. PICTURES UPLOADED IN THE BUSINESS CENTRE
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('site', 'site', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists mbn_site_pictures on storage.objects;
  create policy mbn_site_pictures on storage.objects for all to authenticated using (bucket_id = 'site' and (select public.is_admin())) with check (bucket_id = 'site' and (select public.is_admin()));
exception when insufficient_privilege or undefined_table or invalid_schema_name then
  raise notice 'Picture uploads were not set up: %. Everything else is ready.', sqlerrm;
end $$;

notify pgrst, 'reload schema';
commit;
select 'All set. You can sign in to the Business Centre now.' as result, (select string_agg(email, ', ') from admins) as admins;
