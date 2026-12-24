-- Each round remembers its course. Everything so far was at West End, and older copies of the app still mean that.
alter table public.games add course text not null default 'west-end' check (course in ('west-end', 'outlane'));
alter table public.rounds
  add course text not null default 'west-end' check (course in ('west-end', 'outlane')),
  add constraint outlane_has_no_blue_tees check (course <> 'outlane' or tees <> 'Blue');
grant insert (course) on public.rounds to authenticated;

-- A card always takes its course from the game.
create or replace function private.add_card(game uuid, tees text, scores jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.rounds (id, user_id, played_at, course, tees, scores, game_id, finished, name)
  select gen_random_uuid(), u.id, now(), g.course,
    case when g.course = 'outlane' and add_card.tees = 'Blue' then 'White' else add_card.tees end,
    add_card.scores, g.id, false, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Player'), 40)
  from auth.users u, public.games g where u.id = auth.uid() and g.id = add_card.game
  on conflict (game_id, user_id) do nothing
$$;

drop function public.start_game(text, jsonb);
create function public.start_game(tees text, scores jsonb, course text default 'west-end') returns void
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
end $$;

-- course is where the scores you bring were played. Scores from another course are left out.
drop function public.join_game(text, text, jsonb);
create function public.join_game(code text, tees text, scores jsonb, course text default 'west-end') returns void
language plpgsql security definer set search_path = '' as $$
declare game public.games;
begin
  select * into game from public.games g
  where g.code = upper(trim(join_game.code)) and g.created_at > now() - interval '1 day';
  if game.id is null then raise exception 'No round with that code today'; end if;
  perform private.add_card(game.id, tees, case when game.course = join_game.course then scores else '{}' end);
end $$;

revoke all on function public.start_game, public.join_game from public, anon;
grant execute on function public.start_game, public.join_game to authenticated;
