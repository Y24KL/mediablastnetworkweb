-- Live viewer sessions for the public player. Run once in the Supabase SQL editor.
-- For a NEW project. If stream_sessions already exists, take a backup and compare first.
-- Visitors may only call the four functions. Nobody can read names from a browser.
begin;
create table if not exists stream_sessions (id uuid primary key default gen_random_uuid(), title text not null, started_at timestamptz not null default now(), ended_at timestamptz);
create table if not exists stream_viewers (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references stream_sessions(id) on delete cascade, name text,
  group_size integer not null default 1 check (group_size between 1 and 5000), joined_at timestamptz not null default now(), last_seen timestamptz not null default now(), left_at timestamptz);
create index if not exists stream_viewers_session on stream_viewers (session_id, joined_at desc);
alter table stream_sessions enable row level security;
alter table stream_viewers enable row level security;
revoke all on stream_sessions, stream_viewers from anon, authenticated;
grant all on stream_sessions, stream_viewers to service_role;

-- A session closes on its own once nobody has been seen for 30 minutes.
create or replace function get_or_create_stream_session(p_title text) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_title text := coalesce(nullif(left(btrim(p_title), 160), ''), 'Live stream');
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
end $$;

create or replace function join_stream_session(p_session_id uuid, p_name text default null, p_group_size integer default 1) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not exists (select 1 from stream_sessions where id = p_session_id and ended_at is null) then raise exception 'session closed'; end if;
  insert into stream_viewers (session_id, name, group_size) values (p_session_id, nullif(left(btrim(p_name), 80), ''), least(greatest(coalesce(p_group_size, 1), 1), 5000)) returning id into v_id;
  return v_id;
end $$;
create or replace function heartbeat_stream_viewer(p_viewer_id uuid) returns void language sql security definer set search_path = public as $$
  update stream_viewers set last_seen = now() where id = p_viewer_id and left_at is null $$;
create or replace function leave_stream_session(p_viewer_id uuid) returns void language sql security definer set search_path = public as $$
  update stream_viewers set left_at = now(), last_seen = now() where id = p_viewer_id and left_at is null $$;

revoke all on function get_or_create_stream_session(text), join_stream_session(uuid, text, integer), heartbeat_stream_viewer(uuid), leave_stream_session(uuid) from public;
grant execute on function get_or_create_stream_session(text), join_stream_session(uuid, text, integer), heartbeat_stream_viewer(uuid), leave_stream_session(uuid) to anon, authenticated, service_role;
commit;
