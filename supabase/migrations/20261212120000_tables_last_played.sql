-- Tische nach „zuletzt gespielt“ sortieren: Zeitpunkt des letzten Spiels bzw. der letzten Blackjack-Runde
alter table public.tables add column if not exists last_played_at timestamptz;

update public.tables t
set last_played_at = greatest(
  t.created_at,
  (select max(coalesce(g.finished_at, g.created_at)) from public.games g where g.table_id = t.id),
  (select max(s.updated_at) from public.bj_sessions s where s.table_id = t.id)
);

alter table public.tables alter column last_played_at set default now();
update public.tables set last_played_at = created_at where last_played_at is null;
alter table public.tables alter column last_played_at set not null;
create index if not exists tables_last_played_idx on public.tables (last_played_at desc);

-- Bei jedem Spielzug (Doppelkopf) bzw. jeder gespeicherten Blackjack-Runde nachziehen
create or replace function public.touch_table_played()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tables set last_played_at = now()
  where id = new.table_id and last_played_at < now() - interval '1 minute';
  return new;
end;
$$;

drop trigger if exists games_touch_table on public.games;
create trigger games_touch_table after insert or update on public.games
for each row execute function public.touch_table_played();

drop trigger if exists bj_sessions_touch_table on public.bj_sessions;
create trigger bj_sessions_touch_table after insert or update on public.bj_sessions
for each row execute function public.touch_table_played();
