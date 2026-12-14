-- Live, anonymous game sessions. Public clients receive no table access.
-- The separate per-tab write token is a capability: only its SHA-256 hash is kept.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.live_game_sessions (
  session_id uuid primary key,
  write_token_hash bytea not null,
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  day integer not null check (day between 1 and 25),
  mode text not null check (mode in ('authentic', 'demo')),
  delivered bigint not null check (delivered between 0 and 1000000000000),
  rate double precision not null check (rate >= 0 and rate <= 1000000000),
  completed_regions integer not null check (completed_regions between 0 and 25),
  hubs integer not null check (hubs between 0 and 25),
  activity text not null check (activity in ('playing', 'paused', 'menu')),
  language text not null check (language in ('en', 'uk', 'hi', 'ru', 'fr')),
  created_at timestamptz not null default clock_timestamp(),
  last_seen timestamptz not null default clock_timestamp()
);

create index if not exists live_game_sessions_last_seen_idx
  on private.live_game_sessions (last_seen);

create table if not exists private.live_dashboard_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);

alter table private.live_game_sessions enable row level security;
alter table private.live_dashboard_admins enable row level security;
revoke all on private.live_game_sessions from public, anon, authenticated;
revoke all on private.live_dashboard_admins from public, anon, authenticated;

-- No RLS policies grant direct access. Only these narrowly scoped, owner-run
-- functions may read or write sessions. None accept client timestamps or identity.
create or replace function private.prune_live_game_sessions(p_batch integer default 10000)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  if p_batch is null or p_batch < 1 or p_batch > 10000 then
    raise exception 'Invalid cleanup batch' using errcode = '22023';
  end if;
  delete from private.live_game_sessions
  where session_id in (
    select session_id from private.live_game_sessions
    where last_seen < clock_timestamp() - interval '23 hours'
    order by last_seen
    limit p_batch
  );
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function private.prune_live_game_sessions(integer) from public, anon, authenticated;

create or replace function public.live_heartbeat(
  p_session_id uuid,
  p_write_token uuid,
  p_device text,
  p_day integer,
  p_mode text,
  p_delivered bigint,
  p_rate double precision,
  p_completed_regions integer,
  p_hubs integer,
  p_activity text,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer;
  received_at timestamptz := clock_timestamp();
begin
  if p_session_id is null or p_write_token is null
    or p_device is null or p_device not in ('mobile', 'tablet', 'desktop')
    or p_day is null or p_day not between 1 and 25
    or p_mode is null or p_mode not in ('authentic', 'demo')
    or p_delivered is null or p_delivered not between 0 and 1000000000000
    or p_rate is null or not (p_rate >= 0 and p_rate <= 1000000000)
    or p_completed_regions is null or p_completed_regions not between 0 and 25
    or p_hubs is null or p_hubs not between 0 and 25
    or p_activity is null or p_activity not in ('playing', 'paused', 'menu')
    or p_language is null or p_language not in ('en', 'uk', 'hi', 'ru', 'fr') then
    raise exception 'Invalid live session payload' using errcode = '22023';
  end if;

  -- Bound the work done by each public request. The scheduled job below also
  -- cleans up when no players are online.
  perform private.prune_live_game_sessions(100);

  insert into private.live_game_sessions as existing (
    session_id, write_token_hash, device, day, mode, delivered, rate,
    completed_regions, hubs, activity, language, created_at, last_seen
  ) values (
    p_session_id, sha256(convert_to(p_write_token::text, 'UTF8')),
    p_device, p_day, p_mode, p_delivered, p_rate,
    p_completed_regions, p_hubs, p_activity, p_language, received_at, received_at
  )
  on conflict (session_id) do update set
    device = excluded.device,
    day = excluded.day,
    mode = excluded.mode,
    delivered = excluded.delivered,
    rate = excluded.rate,
    completed_regions = excluded.completed_regions,
    hubs = excluded.hubs,
    activity = excluded.activity,
    language = excluded.language,
    last_seen = received_at
  where existing.write_token_hash = excluded.write_token_hash;

  get diagnostics affected = row_count;
  if affected = 0 then
    raise exception 'Invalid session capability' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.live_heartbeat(uuid, uuid, text, integer, text, bigint, double precision, integer, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.live_heartbeat(uuid, uuid, text, integer, text, bigint, double precision, integer, integer, text, text)
  to anon;

create or replace function public.live_disconnect(p_session_id uuid, p_write_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer;
begin
  if p_session_id is null or p_write_token is null then
    raise exception 'Invalid live session payload' using errcode = '22023';
  end if;
  delete from private.live_game_sessions
  where session_id = p_session_id
    and write_token_hash = sha256(convert_to(p_write_token::text, 'UTF8'));
  get diagnostics affected = row_count;
  if affected = 0 and exists (
    select 1 from private.live_game_sessions where session_id = p_session_id
  ) then
    raise exception 'Invalid session capability' using errcode = '42501';
  end if;
  -- Repeated disconnects after an authorized deletion are harmless.
end;
$$;
revoke all on function public.live_disconnect(uuid, uuid) from public, anon, authenticated;
grant execute on function public.live_disconnect(uuid, uuid) to anon;

create or replace function public.live_dashboard_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  generated timestamptz := clock_timestamp();
  result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from private.live_dashboard_admins where user_id = auth.uid()
  ) then
    raise exception 'Dashboard access denied' using errcode = '42501';
  end if;

  with live as materialized (
    select session_id, device, day, mode, delivered, rate,
      completed_regions, hubs, activity, language, last_seen
    from private.live_game_sessions
    where last_seen >= generated - interval '75 seconds'
  ), totals as (
    select count(*) as session_count, count(distinct day) as region_count,
      coalesce(sum(delivered), 0) as presents, coalesce(sum(rate), 0) as delivery_rate,
      count(*) filter (where device = 'mobile') as mobile,
      count(*) filter (where device = 'tablet') as tablet,
      count(*) filter (where device = 'desktop') as desktop
    from live
  ), sampled as (
    select * from live order by last_seen desc, session_id limit 100
  ), region_counts as (
    select day, count(*) as sessions from live group by day
  )
  select jsonb_build_object(
    'generated_at', generated,
    'active_sessions', totals.session_count,
    'regions_active', totals.region_count,
    'presents_in_saves', totals.presents,
    'total_rate', totals.delivery_rate,
    'by_device', jsonb_build_object('mobile', totals.mobile, 'tablet', totals.tablet, 'desktop', totals.desktop),
    'by_region', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'sessions', sessions) order by day)
      from region_counts
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'session_id', session_id, 'device', device, 'day', day, 'mode', mode,
        'delivered', delivered, 'rate', rate, 'completed_regions', completed_regions,
        'hubs', hubs, 'activity', activity, 'language', language, 'last_seen', last_seen
      ) order by last_seen desc, session_id)
      from sampled
    ), '[]'::jsonb),
    'truncated', totals.session_count > 100
  ) into result from totals;
  return result;
end;
$$;
revoke all on function public.live_dashboard_snapshot() from public, anon, authenticated;
grant execute on function public.live_dashboard_snapshot() to authenticated;

-- Supabase's pg_cron is optional. If enabled before applying this migration,
-- install/refresh a named job; otherwise enable it and run the documented SQL.
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $schedule$
      select cron.schedule(
        'santa-prune-live-sessions', '*/15 * * * *',
        'select private.prune_live_game_sessions(10000);'
      )
    $schedule$;
  end if;
end;
$cron$;

-- Ask PostgREST to refresh RPC definitions after installation or reapplication.
notify pgrst, 'reload schema';
