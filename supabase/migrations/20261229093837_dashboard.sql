-- Who may open dashboard.html. Added by hand in Supabase, so no ids are kept in this public project:
--   insert into private.admins select id from auth.users where email = '…';
create table private.admins (user_id uuid primary key references auth.users on delete cascade);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

-- Everything the dashboard shows. It counts rounds, but leaves out scores and emails.
create function public.dashboard() returns jsonb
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
    'problems', (select count(*) from public.logs where env = 'prod' and received > now() - interval '7 days'),
    -- shortcut: the newest 500 logs, load in pages if there are ever more worth reading
    'logs', (select coalesce(jsonb_agg(l order by l.received desc, l.id desc), '[]') from (
      select * from public.logs order by received desc, id desc limit 500) l));
end $$;
revoke all on function public.dashboard() from public, anon;
grant execute on function public.dashboard() to authenticated;
