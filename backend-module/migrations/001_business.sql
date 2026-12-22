-- Business records for the Mediablast Business Centre.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Every table has row level security ON and no policies, so the public (anon)
-- and signed-in keys can read nothing. Only the API's service key gets in.
begin;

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
commit;
