-- Adds the scores of finished rounds to the owner's dashboard. Still no emails.
create or replace function public.dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise exception 'This page is only for the owner of the app';
  end if;
  return jsonb_build_object(
    'users', (select coalesce(jsonb_agg(u order by u.seen desc nulls last), '[]') from (
      select coalesce(nullif(trim(a.raw_user_meta_data ->> 'full_name'), ''), 'No name yet') as name, a.created_at as joined,
        greatest(a.last_sign_in_at, (select max(s.updated_at) from auth.sessions s where s.user_id = a.id)) as seen,
        (select count(*) from public.rounds r where r.user_id = a.id and r.finished) as rounds,
        (select b.notes ->> 'home' from public.bags b where b.user_id = a.id) as home
      from auth.users a) u),
    'courses', (select coalesce(jsonb_object_agg(c.course, c), '{}') from (
      select r.course, count(*) as rounds, count(distinct r.user_id) as players, max(r.played_at) as last
      from public.rounds r where r.finished group by r.course) c),
    -- shortcut: the newest 500 rounds, work out best and average here if there are ever more
    'rounds', (select coalesce(jsonb_agg(q order by q.played_at desc), '[]') from (
      select coalesce(nullif(trim(a.raw_user_meta_data ->> 'full_name'), ''), 'No name yet') as name, r.played_at, r.course, r.tees, r.scores
      from public.rounds r join auth.users a on a.id = r.user_id where r.finished order by r.played_at desc limit 500) q),
    'problems', (select count(*) from public.logs where env = 'prod' and received > now() - interval '7 days'),
    -- shortcut: the newest 500 logs, load in pages if there are ever more worth reading
    'logs', (select coalesce(jsonb_agg(l order by l.received desc, l.id desc), '[]') from (
      select * from public.logs order by received desc, id desc limit 500) l));
end $$;
