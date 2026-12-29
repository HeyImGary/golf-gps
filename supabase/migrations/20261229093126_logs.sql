-- Problems the app ran into. Phones can add them but never read them: look in Supabase. env is prod for the live site, dev for anywhere else.
create table public.logs (
  id bigint generated always as identity primary key,
  received timestamptz not null default now(),
  at timestamptz not null, -- when it happened, by the phone's clock
  env text not null check (env in ('dev', 'prod')),
  phone uuid not null, -- random, not linked to an account
  kind text not null check (length(kind) <= 20),
  message text not null check (length(message) <= 500),
  version timestamptz not null, -- when that copy of the app was published
  browser text not null check (length(browser) <= 200)
);
create index on public.logs (received);
alter table public.logs enable row level security;
revoke all on public.logs from anon, authenticated;
grant insert (at, env, phone, kind, message, version, browser) on public.logs to anon;
create policy "add logs" on public.logs for insert to anon with check (true);

-- Anyone can send logs, so quietly drop them past 50 a day from one phone, or 1,000 a day from everyone, to protect the free space.
create function private.limit_logs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) >= 1000 or count(*) filter (where phone = new.phone) >= 50
      from public.logs where received > now() - interval '1 day') then
    return null;
  end if;
  return new;
end $$;
revoke all on function private.limit_logs() from public;
create trigger limit_logs before insert on public.logs for each row execute function private.limit_logs();

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('delete old logs', '0 4 * * *', $$delete from public.logs where received < now() - interval '30 days'$$);
