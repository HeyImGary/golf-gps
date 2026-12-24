-- handicap is the player's handicap for that round, so friends' phones can work out points.
-- stats is the player's own { "hole number": { "putts": 2, "fairway": true } }.
alter table public.rounds
  add handicap numeric(3, 1) check (handicap between -20 and 54),
  add stats jsonb not null default '{}' check (
    jsonb_typeof(stats) = 'object' and length(stats::text) < 2000
    and not jsonb_path_exists(stats, '$.keyvalue() ? (!(@.key like_regex "^([1-9]|1[0-8])$") || @.value.type() != "object")')
    and not jsonb_path_exists(stats, '$.*.putts ? (@.type() != "number" || @ < 0 || @ > 29)')
    and not jsonb_path_exists(stats, '$.*.fairway ? (@.type() != "boolean")')
  );
grant insert (handicap, stats), update (handicap, stats) on public.rounds to authenticated;

-- What else you've told the app: { "handicap": 14.2, "miss 7 iron": "right", "shots 7 iron": [158, 163] }. Only you can see it.
alter table public.bags add notes jsonb not null default '{}' check (jsonb_typeof(notes) = 'object' and length(notes::text) < 8000);
