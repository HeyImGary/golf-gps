-- A game is a round played together. Each player's card is still one row in rounds.
create table public.games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.rounds
  add game_id uuid references public.games on delete set null,
  add name text,
  add entered jsonb not null default '{}', -- { "hole": { "by": user id, "at": time } }
  add finished boolean not null default true, -- rounds played alone are only sent once finished
  add constraint one_card_each unique (game_id, user_id);

create schema private;
grant usage on schema private to authenticated;
create function private.in_game(game uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.rounds where game_id = game and user_id = auth.uid()) $$;
revoke all on function private.in_game from public;
grant execute on function private.in_game to authenticated;

alter table public.games enable row level security;
revoke all on public.games from anon, authenticated;
grant select on public.games to authenticated;
create policy "see games you're in" on public.games for select to authenticated using (private.in_game(id));

drop policy "see own rounds" on public.rounds;
create policy "see own rounds and rounds played together" on public.rounds for select to authenticated
  using (user_id = (select auth.uid()) or (game_id is not null and private.in_game(game_id)));

-- Only these columns, so nobody can put themselves in a game without its code.
revoke insert on public.rounds from authenticated;
grant insert (id, user_id, played_at, tees, scores) on public.rounds to authenticated;
grant update (tees, finished) on public.rounds to authenticated;
create policy "change own rounds" on public.rounds for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function private.add_card(game uuid, tees text, scores jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.rounds (id, user_id, played_at, tees, scores, game_id, finished, name)
  select gen_random_uuid(), u.id, now(), add_card.tees, add_card.scores, game, false,
    left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Player'), 40)
  from auth.users u where u.id = auth.uid()
  on conflict (game_id, user_id) do nothing
$$;
revoke all on function private.add_card from public;

create function public.start_game(tees text, scores jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare game uuid; letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0, O, 1, I or L
begin
  loop
    insert into public.games (code)
    select string_agg(substr(letters, 1 + get_byte(b, i) % length(letters), 1), '')
    from (select extensions.gen_random_bytes(6) b) r, generate_series(0, 5) i
    on conflict (code) do nothing returning id into game;
    exit when game is not null;
  end loop;
  perform private.add_card(game, tees, scores);
end $$;

create function public.join_game(code text, tees text, scores jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare game uuid;
begin
  select g.id into game from public.games g
  where g.code = upper(trim(join_game.code)) and g.created_at > now() - interval '1 day';
  if game is null then raise exception 'No round with that code today'; end if;
  perform private.add_card(game, tees, scores);
end $$;

-- Anyone in the game can set anyone's score until that player finishes. age is how long ago it was typed, so a
-- score that waited for signal can't replace one somebody else typed later.
create function public.set_score(card uuid, hole int, strokes int, age_ms bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare typed timestamptz := now() - greatest(age_ms, 0) * interval '1 millisecond';
begin
  if not exists (select 1 from public.rounds r where r.id = card and not r.finished and private.in_game(r.game_id)) then
    raise exception 'That card is finished or not in your round';
  end if;
  if hole not between 1 and 18 or strokes not between 1 and 30 then raise exception 'Not a real score'; end if;
  update public.rounds r set
    scores = case when strokes is null then r.scores - hole::text else jsonb_set(r.scores, array[hole::text], to_jsonb(strokes)) end,
    entered = jsonb_set(r.entered, array[hole::text], jsonb_build_object('by', auth.uid(), 'at', typed))
  where r.id = card and not r.finished
    and (r.entered -> hole::text is null or r.entered -> hole::text ->> 'by' = auth.uid()::text
      or (r.entered -> hole::text ->> 'at')::timestamptz <= typed);
end $$;

revoke all on function public.start_game, public.join_game, public.set_score from public, anon;
grant execute on function public.start_game, public.join_game, public.set_score to authenticated;

alter publication supabase_realtime add table public.rounds;
