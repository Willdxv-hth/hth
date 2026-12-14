\set ON_ERROR_STOP on
\o /dev/null
begin;

create function public.analytics_assert(ok boolean, message text) returns void
language plpgsql as $$
begin
  if ok is not true then raise exception 'Assertion failed: %', message; end if;
end;
$$;

create function public.analytics_expect_error(statement text, expected_state text) returns void
language plpgsql as $$
declare
  failed boolean := false;
begin
  begin
    execute statement;
  exception when others then
    if sqlstate <> expected_state then
      raise exception 'Expected SQLSTATE %, received %: %', expected_state, sqlstate, sqlerrm;
    end if;
    failed := true;
  end;
  if not failed then raise exception 'Expected SQLSTATE %, but command succeeded', expected_state; end if;
end;
$$;

insert into auth.users (id, email) values
  ('30000000-0000-4000-8000-000000000001', 'owner@example.invalid'),
  ('30000000-0000-4000-8000-000000000002', 'visitor@example.invalid');
insert into private.live_dashboard_admins (user_id)
values ('30000000-0000-4000-8000-000000000001');

select public.analytics_assert(
  (select bool_and(relrowsecurity) from pg_class where oid in (
    'private.live_game_sessions'::regclass, 'private.live_dashboard_admins'::regclass
  )), 'RLS is enabled on both private tables'
);
select public.analytics_assert(
  not has_function_privilege('anon', 'public.live_dashboard_snapshot()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.live_dashboard_snapshot()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.live_disconnect(uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated',
    'public.live_heartbeat(uuid,uuid,text,integer,text,bigint,double precision,integer,integer,text,text)', 'EXECUTE'),
  'RPC grants remain correct after reapplying the migration'
);

set local role anon;
select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en');
select public.live_heartbeat('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002',
  'desktop', 12, 'demo', 100, 5, 11, 7, 'paused', 'uk');
select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en');

select public.analytics_expect_error('select * from private.live_game_sessions', '42501');
select public.analytics_expect_error('select * from private.live_dashboard_admins', '42501');
select public.analytics_expect_error('delete from private.live_game_sessions', '42501');
select public.analytics_expect_error('select private.prune_live_game_sessions(1)', '42501');
select public.analytics_expect_error('select public.live_dashboard_snapshot()', '42501');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000009',
    'desktop', 25, 'demo', 999, 999, 25, 25, 'menu', 'fr')
$q$, '42501');
select public.analytics_expect_error($q$
  select public.live_disconnect('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000009')
$q$, '42501');

-- All numeric and categorical inputs are validated before any write.
select public.analytics_expect_error($q$
  select public.live_heartbeat(null, '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', null,
    'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'watch', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 26, 'authentic', 20, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'preview', 20, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', -1, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 1000000000001, 3.5, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 'NaN'::double precision, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 'Infinity'::double precision, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, -1, 0, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 3.5, 26, 0, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 3.5, 0, 26, 'playing', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'afk', 'en')
$q$, '22023');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'xx')
$q$, '22023');
reset role;

select public.analytics_assert((select count(*) = 2 from private.live_game_sessions), 'upserts do not duplicate sessions');
select public.analytics_assert((select delivered = 20 and device = 'mobile'
  from private.live_game_sessions where session_id = '10000000-0000-4000-8000-000000000001'),
  'forged capability cannot modify or delete another session');
select public.analytics_assert((select octet_length(write_token_hash) = 32
  and write_token_hash = sha256(convert_to('20000000-0000-4000-8000-000000000001', 'UTF8'))
  and last_seen > clock_timestamp() - interval '30 seconds'
  from private.live_game_sessions where session_id = '10000000-0000-4000-8000-000000000001'),
  'only the token hash is stored and receipt time belongs to the server');

update private.live_game_sessions
set created_at = clock_timestamp() - interval '1 hour', last_seen = clock_timestamp() - interval '1 minute'
where session_id = '10000000-0000-4000-8000-000000000001';
set local role anon;
select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en');
reset role;
select public.analytics_assert((select created_at < clock_timestamp() - interval '59 minutes'
  and last_seen > clock_timestamp() - interval '5 seconds'
  from private.live_game_sessions where session_id = '10000000-0000-4000-8000-000000000001'),
  'heartbeats refresh server receipt time without replacing session creation');

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
select public.analytics_expect_error('select public.live_dashboard_snapshot()', '42501');
select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"user_metadata":{"admin":true},"app_metadata":{"admin":true}}', true);
select public.analytics_expect_error('select public.live_dashboard_snapshot()', '42501');
select public.analytics_expect_error('select * from private.live_game_sessions', '42501');
select public.analytics_expect_error($q$
  select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en')
$q$, '42501');
select public.analytics_expect_error($q$
  select public.live_disconnect('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001')
$q$, '42501');
select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
do $$
declare s jsonb := public.live_dashboard_snapshot();
begin
  perform public.analytics_assert((s ->> 'active_sessions')::integer = 2, 'admin sees both sessions');
  perform public.analytics_assert((s ->> 'regions_active')::integer = 2, 'distinct live regions');
  perform public.analytics_assert((s ->> 'presents_in_saves')::bigint = 120, 'save totals across live sessions');
  perform public.analytics_assert((s ->> 'total_rate')::numeric = 8.5, 'live rate aggregate');
  perform public.analytics_assert(s -> 'by_device' = '{"mobile":1,"tablet":0,"desktop":1}'::jsonb, 'device counts include zeros');
  perform public.analytics_assert(s -> 'by_region' = '[{"day":1,"sessions":1},{"day":12,"sessions":1}]'::jsonb, 'ordered region counts');
  perform public.analytics_assert(jsonb_array_length(s -> 'sessions') = 2 and s ->> 'truncated' = 'false', 'small snapshot includes all rows');
  perform public.analytics_assert((s ->> 'generated_at')::timestamptz > clock_timestamp() - interval '5 seconds', 'snapshot has server generation time');
  perform public.analytics_assert(s::text not like '%write_token%' and s::text not like '%email%' and s::text not like '%created_at%',
    'snapshot excludes capability hashes and identifying information');
end;
$$;
reset role;

update private.live_game_sessions set last_seen = clock_timestamp() - interval '76 seconds'
where session_id = '10000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
declare s jsonb := public.live_dashboard_snapshot();
begin
  perform public.analytics_assert((s ->> 'active_sessions')::integer = 1 and (s ->> 'regions_active')::integer = 1, 'stale sessions disappear');
  perform public.analytics_assert((s ->> 'presents_in_saves')::bigint = 20 and (s ->> 'total_rate')::numeric = 3.5, 'expired sessions excluded from all aggregates');
end;
$$;
reset role;

delete from private.live_dashboard_admins where user_id = '30000000-0000-4000-8000-000000000001';
set local role authenticated;
select public.analytics_expect_error('select public.live_dashboard_snapshot()', '42501');
reset role;
insert into private.live_dashboard_admins (user_id) values ('30000000-0000-4000-8000-000000000001');

insert into private.live_game_sessions (
  session_id, write_token_hash, device, day, mode, delivered, rate,
  completed_regions, hubs, activity, language, last_seen
)
select md5('expired-' || n)::uuid, sha256(convert_to('test-only-' || n, 'UTF8')),
  'tablet', 2, 'demo', 0, 0, 0, 0, 'menu', 'fr', clock_timestamp() - interval '25 hours'
from generate_series(1, 105) n;
insert into private.live_game_sessions (
  session_id, write_token_hash, device, day, mode, delivered, rate,
  completed_regions, hubs, activity, language, last_seen
) values (
  '10000000-0000-4000-8000-000000000003', sha256(convert_to('retained-test', 'UTF8')),
  'tablet', 2, 'demo', 0, 0, 0, 0, 'menu', 'fr', clock_timestamp() - interval '22 hours'
);
set local role anon;
select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en');
reset role;
select public.analytics_assert((select count(*) = 5 from private.live_game_sessions
  where last_seen < clock_timestamp() - interval '23 hours'), 'each heartbeat prunes at most 100 expired rows');
set local role anon;
select public.live_heartbeat('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'mobile', 1, 'authentic', 20, 3.5, 0, 0, 'playing', 'en');
reset role;
select public.analytics_assert(not exists (select 1 from private.live_game_sessions
  where last_seen < clock_timestamp() - interval '23 hours'), 'subsequent cleanup finishes the expired batch');
select public.analytics_assert(exists (select 1 from private.live_game_sessions
  where session_id = '10000000-0000-4000-8000-000000000003'), 'cleanup preserves rows within the retention window');

insert into private.live_game_sessions (
  session_id, write_token_hash, device, day, mode, delivered, rate,
  completed_regions, hubs, activity, language, last_seen
)
select md5('live-' || n)::uuid, sha256(convert_to('test-only-' || n, 'UTF8')),
  'tablet', 25, 'demo', 1, 2, 2, 1, 'menu', 'fr', clock_timestamp()
from generate_series(1, 105) n;
set local role authenticated;
do $$
declare s jsonb := public.live_dashboard_snapshot();
begin
  perform public.analytics_assert((s ->> 'active_sessions')::integer = 106, 'aggregates cover rows beyond the sample');
  perform public.analytics_assert(jsonb_array_length(s -> 'sessions') = 100 and s ->> 'truncated' = 'true', 'session samples are bounded and labeled');
  perform public.analytics_assert((s ->> 'presents_in_saves')::bigint = 125 and (s ->> 'total_rate')::numeric = 213.5, 'full totals are not truncated');
  perform public.analytics_assert((s #>> '{by_device,tablet}')::integer = 105 and (s ->> 'regions_active')::integer = 2, 'full group counts are not truncated');
end;
$$;
reset role;

set local role anon;
select public.live_disconnect('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001');
select public.live_disconnect('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001');
reset role;
select public.analytics_assert(not exists (select 1 from private.live_game_sessions
  where session_id = '10000000-0000-4000-8000-000000000001'), 'authorized disconnect deletes its session and is repeatable');

rollback;
\o
\echo 'PASS: capability isolation, admin authorization, direct-access denial, server time, bounds, stale filtering, cleanup, truncation, and repeated disconnect.'
