-- One row is one player's card for one round. scores is { "hole number": strokes }.
create table public.rounds (
  id uuid primary key, -- made on the phone, so sending the same round twice is harmless
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  played_at timestamptz not null,
  tees text not null check (tees in ('Blue', 'White', 'Yellow', 'Red')),
  scores jsonb not null check (
    jsonb_typeof(scores) = 'object'
    and not jsonb_path_exists(scores, '$.keyvalue() ? (!(@.key like_regex "^([1-9]|1[0-8])$") || @.value.type() != "number" || @.value < 1 || @.value > 30)')
  )
);
create index rounds_user_played on public.rounds (user_id, played_at desc);

alter table public.rounds enable row level security;
revoke all on public.rounds from anon, authenticated;
grant select, insert, delete on public.rounds to authenticated;

create policy "see own rounds" on public.rounds for select to authenticated using (user_id = (select auth.uid()));
create policy "add own rounds" on public.rounds for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete own rounds" on public.rounds for delete to authenticated using (user_id = (select auth.uid()));
