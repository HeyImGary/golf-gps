-- Friends. One row per pair: who asked, who was asked, and whether they said yes. Phones only reach it through the functions below.
create table private.friends (
  asker uuid not null references auth.users on delete cascade,
  asked uuid not null references auth.users on delete cascade,
  accepted boolean not null default false,
  primary key (asker, asked),
  check (asker <> asked)
);
create unique index one_row_a_pair on private.friends (least(asker, asked), greatest(asker, asked));
create index on private.friends (asked);
-- Each player's friend code, and whether all their rounds are hidden from friends.
create table private.people (
  user_id uuid primary key references auth.users on delete cascade,
  code text not null unique,
  hide boolean not null default false
);
alter table private.friends enable row level security;
alter table private.people enable row level security;
revoke all on private.friends, private.people from public, anon, authenticated;

-- One round hidden from friends. People who played in it still see it.
alter table public.rounds add hidden boolean not null default false;
grant update (hidden) on public.rounds to authenticated;

create function private.are_friends(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.friends f where f.accepted
    and ((f.asker = auth.uid() and f.asked = person) or (f.asked = auth.uid() and f.asker = person)))
$$;
revoke all on function private.are_friends from public;

-- { code, hide, list: [{ id, name, state }] }. state is friend, asked (by you) or asks (you).
create function public.my_friends() returns jsonb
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
    where p.user_id in (f.asker, f.asked)))
    from private.people p where p.user_id = auth.uid());
end $$;

-- By friend code, or by id for someone you've played with. If they've already asked you, it says yes to them.
create function public.ask_friend(code text default null, person uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare them uuid;
begin
  if code is not null then
    select p.user_id into them from private.people p where p.code = upper(trim(ask_friend.code));
    if them is null then raise exception 'No one has that friend code'; end if;
  else
    select r.user_id into them from public.rounds r join public.rounds mine on mine.game_id = r.game_id and mine.user_id = auth.uid()
    where r.user_id = ask_friend.person limit 1;
    if them is null then raise exception 'You can only add people you''ve played with, or by their code'; end if;
  end if;
  if them = auth.uid() then raise exception 'That''s your own code. Send it to a friend'; end if;
  update private.friends f set accepted = true where f.asker = them and f.asked = auth.uid();
  if not found then insert into private.friends (asker, asked) values (auth.uid(), them) on conflict do nothing; end if;
end $$;

-- Yes to someone who asked you. No also takes back your own ask, or ends a friendship.
create function public.answer_friend(person uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if yes then update private.friends f set accepted = true where f.asker = person and f.asked = auth.uid();
  else delete from private.friends f where (f.asker = person and f.asked = auth.uid()) or (f.asker = auth.uid() and f.asked = person);
  end if;
end $$;

create function public.hide_rounds(hide boolean) returns void
language sql security definer set search_path = '' as $$
  update private.people p set hide = hide_rounds.hide where p.user_id = auth.uid()
$$;

-- A friend's newest 50 finished rounds: only their own card, and none they've hidden.
create function public.friend_rounds(person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q order by q.played_at desc), '[]') from (
    select r.id, r.played_at, r.course, r.tees, r.scores from public.rounds r
    where r.user_id = person and r.finished and not r.hidden and private.are_friends(person)
      and not exists (select 1 from private.people p where p.user_id = person and p.hide)
    order by r.played_at desc limit 50) q
$$;
revoke all on function public.my_friends, public.ask_friend, public.answer_friend, public.hide_rounds, public.friend_rounds from public, anon;
grant execute on function public.my_friends, public.ask_friend, public.answer_friend, public.hide_rounds, public.friend_rounds to authenticated;
