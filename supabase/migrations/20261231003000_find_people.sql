-- Finding people by name, to ask them to be friends. Anyone can take themselves out of it.
alter table private.people add findable boolean not null default true;

-- Someone who has given a name and hasn't taken themselves out. No row in people yet means they haven't.
create function private.can_find(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = person and trim(u.raw_user_meta_data ->> 'full_name') <> '')
    and not exists (select 1 from private.people p where p.user_id = person and not p.findable)
$$;
revoke all on function private.can_find from public;

-- [{ id, name }], 20 at most. looking is the start of any of their names, so "smi" finds Jo Smith. Only ever gives the name, never an email.
create function public.find_people(looking text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
-- phones type a curly apostrophe, and names can have either
declare start text := lower(replace(regexp_replace(trim(looking), '\s+', ' ', 'g'), '’', ''''));
begin
  if length(start) < 2 then raise exception 'Type at least 2 letters of their name'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name) order by lower(q.name), q.id), '[]') from (
    select u.id, n.name from auth.users u
    cross join lateral (select left(trim(u.raw_user_meta_data ->> 'full_name'), 40) as name) n
    where u.id <> auth.uid() and private.can_find(u.id)
      and position(' ' || start in ' ' || lower(replace(regexp_replace(n.name, '\s+', ' ', 'g'), '’', ''''))) > 0
    order by lower(n.name), u.id limit 20) q);
end $$;

create function public.let_find(findable boolean) returns void
language sql security definer set search_path = '' as $$
  update private.people p set findable = let_find.findable where p.user_id = auth.uid()
$$;
revoke all on function public.find_people, public.let_find from public, anon;
grant execute on function public.find_people, public.let_find to authenticated;

-- By friend code, or by id for someone you've played with or found by name. If they've already asked you, it says yes to them.
create or replace function public.ask_friend(code text default null, person uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare them uuid;
begin
  if code is not null then
    select p.user_id into them from private.people p where p.code = upper(trim(ask_friend.code));
    if them is null then raise exception 'No one has that friend code'; end if;
  else
    select r.user_id into them from public.rounds r join public.rounds mine on mine.game_id = r.game_id and mine.user_id = auth.uid()
    where r.user_id = ask_friend.person limit 1;
    if them is null and private.can_find(person) then them := person; end if;
    if them is null then raise exception 'You can''t add them by name. Ask for their code'; end if;
  end if;
  if them = auth.uid() then raise exception 'That''s your own code. Send it to a friend'; end if;
  update private.friends f set accepted = true where f.asker = them and f.asked = auth.uid();
  if not found then insert into private.friends (asker, asked) values (auth.uid(), them) on conflict do nothing; end if;
end $$;

-- { code, hide, findable, list: [{ id, name, state }], invites: [{ game, code, course, name }] }. state is friend, asked (by you) or asks (you).
create or replace function public.my_friends() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0, O, 1, I or L
begin
  while not exists (select 1 from private.people where user_id = auth.uid()) loop
    insert into private.people (user_id, code)
    select auth.uid(), string_agg(substr(letters, 1 + get_byte(b, i) % length(letters), 1), '')
    from (select extensions.gen_random_bytes(8) b) r, generate_series(0, 7) i
    on conflict do nothing;
  end loop;
  return (select jsonb_build_object('code', p.code, 'hide', p.hide, 'findable', p.findable, 'list', (
    select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Player'), 40),
      'state', case when f.accepted then 'friend' when f.asker = p.user_id then 'asked' else 'asks' end) order by lower(u.raw_user_meta_data ->> 'full_name')), '[]')
    from private.friends f join auth.users u on u.id = case when f.asker = p.user_id then f.asked else f.asker end
    where p.user_id in (f.asker, f.asked)),
    'invites', (
    -- gone once you've joined, they've finished or left, you're not friends any more, or it's a day old
    select coalesce(jsonb_agg(jsonb_build_object('game', g.id, 'code', g.code, 'course', g.course, 'name', left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Player'), 40)) order by g.created_at desc), '[]')
    from private.invites i join public.games g on g.id = i.game_id join auth.users u on u.id = i.asker
    where i.user_id = p.user_id and g.created_at > now() - interval '1 day' and private.are_friends(i.asker)
      and exists (select 1 from public.rounds r where r.game_id = g.id and r.user_id = i.asker and not r.finished)
      and not exists (select 1 from public.rounds r where r.game_id = g.id and r.user_id = p.user_id)))
    from private.people p where p.user_id = auth.uid());
end $$;
