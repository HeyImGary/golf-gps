-- What your friends are playing now, and their newest finished rounds. Never anything they've hidden, and only their own card.
create function public.friends_feed() returns jsonb
language sql stable security definer set search_path = '' as $$
  with theirs as (
    select r.id, r.played_at, r.course, r.tees, r.scores, r.finished, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Player'), 40) as name
    from private.friends f
    join public.rounds r on r.user_id = case when f.asker = auth.uid() then f.asked else f.asker end
    join auth.users u on u.id = r.user_id
    where f.accepted and auth.uid() in (f.asker, f.asked) and not r.hidden
      and not exists (select 1 from private.people p where p.user_id = r.user_id and p.hide)
  )
  select jsonb_build_object(
    -- a round nobody finished stops showing after 10 hours
    'playing', (select coalesce(jsonb_agg(to_jsonb(t) - 'finished' order by t.played_at desc), '[]') from theirs t where not t.finished and t.played_at > now() - interval '10 hours'),
    'rounds', (select coalesce(jsonb_agg(to_jsonb(q) - 'finished' order by q.played_at desc), '[]') from (select * from theirs t where t.finished order by t.played_at desc limit 20) q))
$$;
revoke all on function public.friends_feed() from public, anon;
grant execute on function public.friends_feed() to authenticated;

-- A round can be hidden from the very start, so friends never see it being played.
grant insert (hidden) on public.rounds to authenticated;
drop function public.start_game(text, jsonb, text);
drop function public.join_game(text, text, jsonb, text);
create function public.start_game(tees text, scores jsonb, course text default 'west-end', hidden boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare game uuid; letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0, O, 1, I or L
begin
  loop
    insert into public.games (code, course)
    select string_agg(substr(letters, 1 + get_byte(b, i) % length(letters), 1), ''), start_game.course
    from (select extensions.gen_random_bytes(6) b) r, generate_series(0, 5) i
    on conflict (code) do nothing returning id into game;
    exit when game is not null;
  end loop;
  perform private.add_card(game, tees, scores);
  if start_game.hidden then update public.rounds r set hidden = true where r.game_id = game and r.user_id = auth.uid(); end if;
end $$;
create function public.join_game(code text, tees text, scores jsonb, course text default 'west-end', hidden boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare game public.games;
begin
  select * into game from public.games g
  where g.code = upper(trim(join_game.code)) and g.created_at > now() - interval '1 day';
  if game.id is null then raise exception 'No round with that code today'; end if;
  perform private.add_card(game.id, tees, case when game.course = join_game.course then scores else '{}' end);
  if join_game.hidden then update public.rounds r set hidden = true where r.game_id = game.id and r.user_id = auth.uid(); end if;
end $$;
revoke all on function public.start_game, public.join_game from public, anon;
grant execute on function public.start_game, public.join_game to authenticated;
