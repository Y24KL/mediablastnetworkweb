-- Live viewer sessions for the public player. Run in the Supabase SQL editor.
-- Works on a new project and on the existing one: ids keep whatever type they already have, and no rows are changed.
-- RUN THIS LAST, after the business service is on. It stops browsers reading viewer names,
-- and the admin's live numbers then come through the business service instead.
begin;
create table if not exists stream_sessions (id bigint generated always as identity primary key, title text not null, started_at timestamptz not null default now(), ended_at timestamptz);
create table if not exists stream_viewers (
  id bigint generated always as identity primary key, session_id bigint not null references stream_sessions(id) on delete cascade, name text,
  group_size integer not null default 1, joined_at timestamptz not null default now(), last_seen timestamptz not null default now(), left_at timestamptz);
create index if not exists stream_viewers_session on stream_viewers (session_id, joined_at desc);
alter table stream_sessions enable row level security;
alter table stream_viewers enable row level security;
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
notify pgrst, 'reload schema';
commit;
