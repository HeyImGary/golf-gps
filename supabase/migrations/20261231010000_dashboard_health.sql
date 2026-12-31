-- The owner's dashboard is now about how the app is doing: accounts, problems and storage. No names, scores or emails.
create or replace function public.dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise exception 'This page is only for the owner of the app';
  end if;
  return jsonb_build_object(
    'accounts', (select jsonb_build_object('total', count(*), 'new', count(*) filter (where a.created_at > now() - interval '30 days'),
        'active', count(*) filter (where greatest(a.last_sign_in_at, s.seen) > now() - interval '7 days'))
      from auth.users a left join (select user_id, max(updated_at) as seen from auth.sessions group by user_id) s on s.user_id = a.id),
    -- live problems in the last 7 days, and the phones they were on
    'week', (select jsonb_build_object('problems', count(*), 'phones', count(distinct phone))
      from public.logs where env = 'prod' and received > now() - interval '7 days'),
    -- live problems on each of the last 30 days, oldest first
    'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'problems', coalesce(l.problems, 0), 'phones', coalesce(l.phones, 0)) order by d.day)
      from (select (now() at time zone 'Europe/London')::date - n as day from generate_series(0, 29) n) d
      left join (select (received at time zone 'Europe/London')::date as day, count(*) as problems, count(distinct phone) as phones
        from public.logs where env = 'prod' group by 1) l on l.day = d.day),
    -- the same problem counted once, wherever its line has moved to since. version is the newest copy of the app it was seen in
    'issues', (select coalesce(jsonb_agg(i order by i.last desc), '[]') from (
      select env, kind, regexp_replace(message, '(\.(html|js)):\d+(:\d+)?', '\1', 'g') as message,
        count(*) as times, count(distinct phone) as phones, min(received) as first, max(received) as last, max(version) as version
      from public.logs group by 1, 2, 3 order by last desc limit 100) i),
    'space', pg_database_size(current_database()),
    'stored', jsonb_build_array(
      jsonb_build_object('name', 'Accounts', 'rows', (select count(*) from auth.users), 'size', pg_total_relation_size('auth.users')),
      jsonb_build_object('name', 'Scorecards', 'rows', (select count(*) from public.rounds), 'size', pg_total_relation_size('public.rounds')),
      jsonb_build_object('name', 'Shared rounds', 'rows', (select count(*) from public.games), 'size', pg_total_relation_size('public.games')),
      jsonb_build_object('name', 'Clubs and settings', 'rows', (select count(*) from public.bags), 'size', pg_total_relation_size('public.bags')),
      jsonb_build_object('name', 'Friendships and requests', 'rows', (select count(*) from private.friends), 'size', pg_total_relation_size('private.friends')),
      jsonb_build_object('name', 'Logs', 'rows', (select count(*) from public.logs), 'size', pg_total_relation_size('public.logs'))),
    'cleanup', (select jsonb_build_object('at', r.start_time, 'ok', r.status in ('succeeded', 'running', 'starting'))
      from cron.job_run_details r join cron.job j on j.jobid = r.jobid where j.jobname = 'delete old logs' order by r.start_time desc limit 1),
    -- shortcut: the newest 500 logs, load in pages if there are ever more worth reading
    'logs', (select coalesce(jsonb_agg(l order by l.received desc, l.id desc), '[]') from (
      select * from public.logs order by received desc, id desc limit 500) l));
end $$;
