-- Willow Valley (its main 18), Baildon and Bradford Moor. Outlane and Bradford Moor have no blue tees.
alter table public.games drop constraint games_course_check,
  add constraint games_course_check check (course in ('west-end', 'outlane', 'willow-valley', 'baildon', 'bradford-moor'));
alter table public.rounds drop constraint rounds_course_check, drop constraint outlane_has_no_blue_tees,
  add constraint rounds_course_check check (course in ('west-end', 'outlane', 'willow-valley', 'baildon', 'bradford-moor')),
  add constraint no_blue_tees check (course not in ('outlane', 'bradford-moor') or tees <> 'Blue');

create or replace function private.add_card(game uuid, tees text, scores jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.rounds (id, user_id, played_at, course, tees, scores, game_id, finished, name)
  select gen_random_uuid(), u.id, now(), g.course,
    case when g.course in ('outlane', 'bradford-moor') and add_card.tees = 'Blue' then 'White' else add_card.tees end,
    add_card.scores, g.id, false, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Player'), 40)
  from auth.users u, public.games g where u.id = auth.uid() and g.id = add_card.game
  on conflict (game_id, user_id) do nothing
$$;
