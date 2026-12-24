-- One row is one player's bag. clubs is { "club name": carry in yards }. Only the player can see it.
create table public.bags (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  clubs jsonb not null check (
    jsonb_typeof(clubs) = 'object' and length(clubs::text) < 2000
    and not jsonb_path_exists(clubs, '$.keyvalue() ? (@.value.type() != "number" || @.value < 1 || @.value > 400)')
  )
);
alter table public.bags enable row level security;
revoke all on public.bags from anon, authenticated;
grant select, insert, update on public.bags to authenticated;
create policy "see own bag" on public.bags for select to authenticated using (user_id = (select auth.uid()));
create policy "add own bag" on public.bags for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own bag" on public.bags for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
