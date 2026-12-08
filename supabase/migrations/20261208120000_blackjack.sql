-- Blackjack online: Tische teilen sich Lobby, Plätze und Kamera mit Doppelkopf (Spalte "game").
-- Spielstand je Tisch (öffentlich + geheim mit Schuh), Ergebnisse je Runde, Endstände von Turnier und Duell.
-- Erfolge und Titel bekommen ein Spiel: Erfolgspunkte gelten nur im Spiel, in dem sie verdient wurden.

-- ---------------------------------------------------------------------------
-- Tische
-- ---------------------------------------------------------------------------
alter table public.tables add column if not exists game text not null default 'doppelkopf';
alter table public.tables drop constraint if exists tables_game_check;
alter table public.tables add constraint tables_game_check check (game in ('doppelkopf', 'blackjack'));

-- Plätze: Blackjack hat höchstens 4, Solo 1, Duell 2
create or replace function public.table_capacity(p_game text, p_settings jsonb)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_game = 'blackjack' then case p_settings ->> 'mode' when 'solo' then 1 when 'duel' then 2 else 4 end
    else 5
  end;
$$;

create function public.create_bj_table(p_settings jsonb, p_name text default null)
returns public.tables
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
  v_table public.tables;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_mode text := coalesce(p_settings ->> 'mode', 'table');
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  if v_mode not in ('solo', 'table', 'tournament', 'duel') then
    raise exception 'Diesen Spielmodus gibt es nicht';
  end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.tables where code = v_code);
  end loop;

  insert into public.tables (code, name, host_id, settings, game)
  values (v_code, coalesce(nullif(trim(p_name), ''), 'Blackjack-Tisch'), v_uid, coalesce(p_settings, '{}'::jsonb), 'blackjack')
  returning * into v_table;

  insert into public.table_players (table_id, user_id, seat) values (v_table.id, v_uid, 0);
  return v_table;
end;
$$;

-- Beitreten wie bisher, aber mit der Platzzahl des Spiels
create or replace function public.join_table(p_code text)
returns public.tables
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_table public.tables;
  v_seat int;
  v_cap int;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  select * into v_table from public.tables where code = upper(trim(p_code)) for update;
  if not found then
    raise exception 'Diesen Tisch gibt es nicht';
  end if;
  if exists (select 1 from public.table_players where table_id = v_table.id and user_id = v_uid) then
    return v_table;
  end if;
  if v_table.status <> 'open' then
    raise exception 'Dieser Tisch ist geschlossen';
  end if;
  v_cap := public.table_capacity(v_table.game, v_table.settings);
  select s into v_seat
  from generate_series(0, v_cap - 1) s
  where s not in (select seat from public.table_players where table_id = v_table.id)
  order by s
  limit 1;
  if v_seat is null then
    raise exception 'Der Tisch ist voll (maximal % Spieler)', v_cap;
  end if;
  insert into public.table_players (table_id, user_id, seat) values (v_table.id, v_uid, v_seat);
  return v_table;
end;
$$;

revoke execute on function public.create_bj_table(jsonb, text) from public, anon;
grant execute on function public.create_bj_table(jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Spielstand
-- ---------------------------------------------------------------------------
create table public.bj_sessions (
  table_id uuid primary key references public.tables (id) on delete cascade,
  -- Öffentlicher Stand: ohne Schuh, verdeckte Bankkarte als "X"
  state jsonb not null,
  version int not null default 0,
  updated_at timestamptz not null default now()
);

-- Vollständiger Stand mit Schuh: nur für die Edge Function
create table public.bj_secrets (
  table_id uuid primary key references public.tables (id) on delete cascade,
  state jsonb not null
);

create table public.bj_results (
  id bigint generated always as identity primary key,
  table_id uuid references public.tables (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  mode text not null,
  ruleset text not null,
  staked int not null,
  delta int not null,
  chips_after int not null,
  -- [{cards, total, result, doubled, split}]
  hands jsonb not null default '[]'::jsonb,
  dealer jsonb not null default '{}'::jsonb,
  decisions int not null default 0,
  mistakes int not null default 0,
  -- Duell: diese Zeile ist die Bank
  banker boolean not null default false,
  created_at timestamptz not null default now()
);

create index bj_results_user_idx on public.bj_results (user_id, created_at);
create index bj_results_table_idx on public.bj_results (table_id, round);

-- Endstand von Turnier und Duell
create table public.bj_finals (
  table_id uuid references public.tables (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null,
  ruleset text not null,
  rank int not null,
  chips int not null,
  players int not null,
  created_at timestamptz not null default now()
);

create index bj_finals_user_idx on public.bj_finals (user_id);

alter table public.bj_sessions enable row level security;
alter table public.bj_secrets enable row level security;
alter table public.bj_results enable row level security;
alter table public.bj_finals enable row level security;

create policy "Blackjack-Stand ist für den Tisch sichtbar"
  on public.bj_sessions for select to authenticated using (public.is_table_member(table_id));

create policy "Blackjack-Ergebnisse sind für angemeldete Nutzer sichtbar"
  on public.bj_results for select to authenticated using (true);

create policy "Blackjack-Endstände sind für angemeldete Nutzer sichtbar"
  on public.bj_finals for select to authenticated using (true);

-- bj_secrets: absichtlich keine Policy

-- Speichert einen neuen Stand mit optimistischer Sperre. p_expected_version = -1 legt den Stand neu an.
-- p_results: [{user_id, round, mode, ruleset, staked, delta, chips_after, hands, dealer, decisions, mistakes, banker}]
-- p_finals:  [{user_id, mode, ruleset, rank, chips, players}]
create function public.bj_save(
  p_table uuid,
  p_expected_version int,
  p_public jsonb,
  p_secret jsonb,
  p_results jsonb,
  p_finals jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if p_expected_version < 0 then
    insert into public.bj_sessions (table_id, state, version) values (p_table, p_public, 0)
    on conflict (table_id) do nothing;
    if not found then
      return false;
    end if;
    insert into public.bj_secrets (table_id, state) values (p_table, p_secret)
    on conflict (table_id) do update set state = excluded.state;
  else
    update public.bj_sessions
    set state = p_public, version = p_expected_version + 1, updated_at = now()
    where table_id = p_table and version = p_expected_version;
    if not found then
      return false;
    end if;
    update public.bj_secrets set state = p_secret where table_id = p_table;
  end if;

  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    insert into public.bj_results (table_id, user_id, round, mode, ruleset, staked, delta, chips_after, hands, dealer, decisions, mistakes, banker)
    values (
      p_table,
      (r ->> 'user_id')::uuid,
      (r ->> 'round')::int,
      r ->> 'mode',
      r ->> 'ruleset',
      (r ->> 'staked')::int,
      (r ->> 'delta')::int,
      (r ->> 'chips_after')::int,
      coalesce(r -> 'hands', '[]'::jsonb),
      coalesce(r -> 'dealer', '{}'::jsonb),
      coalesce((r ->> 'decisions')::int, 0),
      coalesce((r ->> 'mistakes')::int, 0),
      coalesce((r ->> 'banker')::boolean, false)
    );
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_finals, '[]'::jsonb)) loop
    insert into public.bj_finals (table_id, user_id, mode, ruleset, rank, chips, players)
    values (p_table, (r ->> 'user_id')::uuid, r ->> 'mode', r ->> 'ruleset', (r ->> 'rank')::int, (r ->> 'chips')::int, (r ->> 'players')::int);
  end loop;

  return true;
end;
$$;

revoke execute on function public.bj_save(uuid, int, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.bj_save(uuid, int, jsonb, jsonb, jsonb, jsonb) to service_role;

alter publication supabase_realtime add table public.bj_sessions;

-- Rangliste: wer insgesamt die meisten Chips gewonnen hat (nur Online-Spiele)
create view public.bj_leaderboard with (security_invoker = true) as
select
  p.id as user_id,
  p.display_name,
  coalesce(sum(r.delta), 0)::int as net,
  (count(*) filter (where not r.banker))::int as rounds,
  coalesce(sum(r.staked), 0)::int as wagered,
  coalesce(max(r.delta), 0)::int as biggest_win,
  coalesce(sum(r.decisions), 0)::int as decisions,
  coalesce(sum(r.mistakes), 0)::int as mistakes,
  (select count(*) from public.bj_finals f where f.user_id = p.id and f.rank = 1 and f.mode = 'tournament' and f.players > 1)::int as tournaments_won,
  (select count(*) from public.bj_finals f where f.user_id = p.id and f.rank = 1 and f.mode = 'duel')::int as duels_won
from public.profiles p
join public.bj_results r on r.user_id = p.id
group by p.id, p.display_name;

-- ---------------------------------------------------------------------------
-- Erfolge und Titel je Spiel
-- ---------------------------------------------------------------------------
alter table public.user_achievements add column if not exists game text not null default 'doppelkopf';
alter table public.user_titles add column if not exists game text not null default 'doppelkopf';

create or replace function public.title_game(p_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_key like 'bj\_%' then 'blackjack' else 'doppelkopf' end;
$$;

-- Preise der Titel (wie TITLES und BJ_TITLES in der Engine)
create or replace function public.title_cost(p_key text)
returns int
language sql
immutable
set search_path = ''
as $$
  select cost from (values
    ('pechvogel', 20),
    ('kartenschubser', 30),
    ('stichsammler', 40),
    ('fuchsfluesterer', 50),
    ('karokoenig', 60),
    ('dullenschwinger', 70),
    ('ansagenass', 80),
    ('schweinchenzuechter', 90),
    ('hochzeitsplaner', 100),
    ('kontrarebell', 110),
    ('solokuenstler', 120),
    ('unbestechlich', 130),
    ('schwarzmaler', 250),
    ('grossmeister', 300),
    ('legende', 400),
    ('bj_glueckspilz', 20),
    ('bj_kartenzaehler', 30),
    ('bj_highroller', 50),
    ('bj_croupier', 60),
    ('bj_kartenhai', 80),
    ('bj_mister21', 100),
    ('bj_bankraeuber', 120),
    ('bj_vegas', 200),
    ('bj_assImAermel', 300),
    ('bj_legende', 350)
  ) as t(key, cost) where key = p_key;
$$;

-- Titel kaufen: mit den freien Punkten des Spiels, zu dem der Titel gehört
create or replace function public.buy_title(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cost int := public.title_cost(p_key);
  v_game text := public.title_game(p_key);
  v_earned int;
  v_spent int;
begin
  if v_cost is null then
    raise exception 'Diesen Titel gibt es nicht.';
  end if;
  if exists (select 1 from public.user_titles where user_id = v_uid and key = p_key) then
    raise exception 'Den Titel hast du schon.';
  end if;
  select coalesce(sum(points), 0) into v_earned from public.user_achievements where user_id = v_uid and game = v_game;
  select coalesce(sum(public.title_cost(key)), 0) into v_spent from public.user_titles where user_id = v_uid and game = v_game;
  if v_earned - v_spent < v_cost then
    raise exception 'Nicht genug Erfolgspunkte.';
  end if;
  insert into public.user_titles (user_id, key, game) values (v_uid, p_key, v_game);
end;
$$;
