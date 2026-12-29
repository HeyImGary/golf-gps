-- A friend asked into a round. They join with one tap instead of typing its code. Phones only reach it through the functions below.
create table private.invites (
  user_id uuid not null references auth.users on delete cascade,
  game_id uuid not null references public.games on delete cascade,
  asker uuid not null references auth.users on delete cascade,
  primary key (user_id, game_id)
);
create index on private.invites (game_id);
create index on private.invites (asker);
alter table private.invites enable row level security;
revoke all on private.invites from public, anon, authenticated;

-- Only your friends, and only into a round you're still playing.
create function public.invite_friends(game uuid, people uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.rounds r where r.game_id = game and r.user_id = auth.uid() and not r.finished) then
    raise exception 'You''re not playing that round';
  end if;
  delete from private.invites i using public.games g where g.id = i.game_id and g.created_at < now() - interval '1 day';
  insert into private.invites (user_id, game_id, asker)
  select distinct p, game, auth.uid() from unnest(people) p where private.are_friends(p)
  on conflict do nothing;
end $$;
create function public.decline_invite(game uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.invites i where i.game_id = game and i.user_id = auth.uid()
$$;
revoke all on function public.invite_friends, public.decline_invite from public, anon;
grant execute on function public.invite_friends, public.decline_invite to authenticated;

-- { code, hide, list: [{ id, name, state }], invites: [{ game, code, course, name }] }. state is friend, asked (by you) or asks (you).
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
  return (select jsonb_build_object('code', p.code, 'hide', p.hide, 'list', (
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
