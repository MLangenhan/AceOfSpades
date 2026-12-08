-- Quiz-Poker online: Schätzfragen mit Poker-Einsätzen (tables.game = 'quizpoker'), nur Menschen, bis zu 8 Plätze.
-- Öffentlicher Stand ohne Tipps und ohne Antwort; der eigene Tipp liegt in qp_guesses und ist nur für einen selbst lesbar.
-- Eigene Fragen des Gastgebers liegen in qp_secrets.custom (mit Antworten, also nur für die Edge Function).

-- ---------------------------------------------------------------------------
-- Tische
-- ---------------------------------------------------------------------------
alter table public.tables drop constraint if exists tables_game_check;
alter table public.tables add constraint tables_game_check check (game in ('doppelkopf', 'blackjack', 'poker', 'quizpoker'));

create or replace function public.table_capacity(p_game text, p_settings jsonb)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_game = 'blackjack' then case p_settings ->> 'mode' when 'solo' then 1 when 'duel' then 2 else 4 end
    when p_game = 'poker' then greatest(1, 8 - least(7, greatest(0, coalesce((p_settings ->> 'bots')::int, 0))))
    when p_game = 'quizpoker' then 8
    else 5
  end;
$$;

create function public.create_qp_table(p_settings jsonb, p_name text default null)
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
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.tables where code = v_code);
  end loop;

  insert into public.tables (code, name, host_id, settings, game)
  values (v_code, coalesce(nullif(trim(p_name), ''), 'Quizrunde'), v_uid, coalesce(p_settings, '{}'::jsonb), 'quizpoker')
  returning * into v_table;

  insert into public.table_players (table_id, user_id, seat) values (v_table.id, v_uid, 0);
  return v_table;
end;
$$;
revoke execute on function public.create_qp_table(jsonb, text) from public, anon;
grant execute on function public.create_qp_table(jsonb, text) to authenticated;

create function public.update_qp_settings(p_table uuid, p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.tables where id = p_table and host_id = (select auth.uid()) and game = 'quizpoker') then
    raise exception 'Nur der Gastgeber kann die Einstellungen ändern.';
  end if;
  update public.tables set settings = coalesce(p_settings, '{}'::jsonb) where id = p_table;
end;
$$;
revoke execute on function public.update_qp_settings(uuid, jsonb) from public, anon;
grant execute on function public.update_qp_settings(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Spielstand
-- ---------------------------------------------------------------------------
create table public.qp_sessions (
  table_id uuid primary key references public.tables (id) on delete cascade,
  -- Öffentlicher Stand: ohne Tipps, Fragenstapel und (bis zur Auflösung) Antwort
  state jsonb not null,
  version int not null default 0,
  updated_at timestamptz not null default now()
);

-- Vollständiger Stand und eigene Fragen: nur für die Edge Function
create table public.qp_secrets (
  table_id uuid primary key references public.tables (id) on delete cascade,
  state jsonb not null,
  custom jsonb not null default '[]'::jsonb
);

-- Eigener Tipp der laufenden Frage
create table public.qp_guesses (
  table_id uuid not null references public.tables (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  value double precision not null,
  primary key (table_id, user_id)
);

-- Eine Zeile je Spieler und Frage. Tipp und Abweichung nur, wenn aufgedeckt (Showdown).
create table public.qp_results (
  id bigint generated always as identity primary key,
  table_id uuid references public.tables (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  level int not null,
  bb int not null,
  players int not null,
  start_coins int not null,
  committed int not null,
  won int not null,
  delta int not null,
  chips_after int not null,
  folded_on int,
  all_in boolean not null default false,
  all_in_stage int,
  stage int not null default 0,
  showdown boolean not null default false,
  shown boolean not null default false,
  won_showdown boolean not null default false,
  best boolean not null default false,
  guess double precision,
  error double precision,
  question_id text not null,
  question text not null,
  category text,
  answer double precision not null,
  unit text,
  created_at timestamptz not null default now()
);
create index qp_results_user_idx on public.qp_results (user_id, created_at);
create index qp_results_table_idx on public.qp_results (table_id, round);

-- Endstand je Spiel
create table public.qp_finals (
  table_id uuid references public.tables (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  place int not null,
  players int not null,
  rounds int not null,
  start_coins int not null,
  end_mode text not null default 'knockout',
  created_at timestamptz not null default now()
);
create index qp_finals_user_idx on public.qp_finals (user_id);

alter table public.qp_sessions enable row level security;
alter table public.qp_secrets enable row level security;
alter table public.qp_guesses enable row level security;
alter table public.qp_results enable row level security;
alter table public.qp_finals enable row level security;

create policy "Quiz-Poker-Stand ist für den Tisch sichtbar"
  on public.qp_sessions for select to authenticated using (public.is_table_member(table_id));
create policy "Eigener Tipp ist nur für einen selbst sichtbar"
  on public.qp_guesses for select to authenticated using (user_id = (select auth.uid()));
create policy "Quiz-Poker-Ergebnisse sind für angemeldete Nutzer sichtbar"
  on public.qp_results for select to authenticated using (true);
create policy "Quiz-Poker-Endstände sind für angemeldete Nutzer sichtbar"
  on public.qp_finals for select to authenticated using (true);
-- qp_secrets: absichtlich keine Policy

-- Speichert einen neuen Stand mit optimistischer Sperre. p_expected_version = -1 legt den Stand neu an.
-- p_custom:  eigene Fragen (null = unverändert)
-- p_guesses: [{user_id, round, value}] – neue bzw. geänderte Tipps
-- p_results: [{user_id, round, level, bb, players, start_coins, committed, won, delta, chips_after, folded_on, all_in,
--              all_in_stage, stage, showdown, shown, won_showdown, best, guess, error, question_id, question, category, answer, unit}]
-- p_finals:  [{user_id, place, players, rounds, start_coins, end_mode}]
create function public.qp_save(
  p_table uuid,
  p_expected_version int,
  p_public jsonb,
  p_secret jsonb,
  p_custom jsonb,
  p_guesses jsonb,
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
    insert into public.qp_sessions (table_id, state, version) values (p_table, p_public, 0)
    on conflict (table_id) do nothing;
    if not found then
      return false;
    end if;
    insert into public.qp_secrets (table_id, state, custom) values (p_table, p_secret, coalesce(p_custom, '[]'::jsonb))
    on conflict (table_id) do update set state = excluded.state;
  else
    update public.qp_sessions
    set state = p_public, version = p_expected_version + 1, updated_at = now()
    where table_id = p_table and version = p_expected_version;
    if not found then
      return false;
    end if;
    update public.qp_secrets set state = p_secret, custom = coalesce(p_custom, custom) where table_id = p_table;
  end if;

  for r in select * from jsonb_array_elements(coalesce(p_guesses, '[]'::jsonb)) loop
    insert into public.qp_guesses (table_id, user_id, round, value)
    values (p_table, (r ->> 'user_id')::uuid, (r ->> 'round')::int, (r ->> 'value')::double precision)
    on conflict (table_id, user_id) do update set round = excluded.round, value = excluded.value;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    insert into public.qp_results (
      table_id, user_id, round, level, bb, players, start_coins, committed, won, delta, chips_after, folded_on, all_in,
      all_in_stage, stage, showdown, shown, won_showdown, best, guess, error, question_id, question, category, answer, unit
    ) values (
      p_table, (r ->> 'user_id')::uuid, (r ->> 'round')::int, (r ->> 'level')::int, (r ->> 'bb')::int, (r ->> 'players')::int,
      (r ->> 'start_coins')::int, (r ->> 'committed')::int, (r ->> 'won')::int, (r ->> 'delta')::int, (r ->> 'chips_after')::int,
      (r ->> 'folded_on')::int, coalesce((r ->> 'all_in')::boolean, false), (r ->> 'all_in_stage')::int,
      coalesce((r ->> 'stage')::int, 0), coalesce((r ->> 'showdown')::boolean, false), coalesce((r ->> 'shown')::boolean, false),
      coalesce((r ->> 'won_showdown')::boolean, false), coalesce((r ->> 'best')::boolean, false),
      (r ->> 'guess')::double precision, (r ->> 'error')::double precision,
      r ->> 'question_id', r ->> 'question', r ->> 'category', (r ->> 'answer')::double precision, r ->> 'unit'
    );
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_finals, '[]'::jsonb)) loop
    insert into public.qp_finals (table_id, user_id, place, players, rounds, start_coins, end_mode)
    values (
      p_table, (r ->> 'user_id')::uuid, (r ->> 'place')::int, (r ->> 'players')::int, (r ->> 'rounds')::int,
      (r ->> 'start_coins')::int, coalesce(r ->> 'end_mode', 'knockout')
    );
  end loop;

  return true;
end;
$$;
revoke execute on function public.qp_save(uuid, int, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.qp_save(uuid, int, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;

alter publication supabase_realtime add table public.qp_sessions;
alter publication supabase_realtime add table public.qp_guesses;

drop trigger if exists qp_sessions_touch_table on public.qp_sessions;
create trigger qp_sessions_touch_table after insert or update on public.qp_sessions
for each row execute function public.touch_table_played();

-- Rangliste: Spielpunkte wie beim Poker (10 je geschlagenem Gegner, 10 extra für den Sieg), dazu Fragen und Treffer
create view public.qp_leaderboard with (security_invoker = true) as
select
  p.id as user_id,
  p.display_name,
  coalesce((select sum(public.pk_points(f.place, f.players)) from public.qp_finals f where f.user_id = p.id and f.players > 1), 0)::int as points,
  (select count(*) from public.qp_finals f where f.user_id = p.id and f.players > 1)::int as games,
  (select count(*) from public.qp_finals f where f.user_id = p.id and f.players > 1 and f.place = 1)::int as wins,
  count(r.id)::int as rounds,
  (count(*) filter (where r.won > 0))::int as pots_won,
  (count(*) filter (where r.best))::int as best_guesses,
  (count(*) filter (where r.shown and r.error = 0))::int as exact,
  round(avg(least(r.error, 10)) filter (where r.shown)::numeric, 4) as avg_error,
  coalesce(max(r.won), 0)::int as biggest_pot
from public.profiles p
join public.qp_results r on r.user_id = p.id
group by p.id, p.display_name;

-- ---------------------------------------------------------------------------
-- Erfolge, Titel, Seasons
-- ---------------------------------------------------------------------------
create or replace function public.title_game(p_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_key like 'bj\_%' then 'blackjack'
    when p_key like 'pk\_%' then 'poker'
    when p_key like 'qp\_%' then 'quizpoker'
    else 'doppelkopf'
  end;
$$;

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
    ('bj_legende', 350),
    ('pk_fisch', 20),
    ('pk_callingStation', 30),
    ('pk_grinder', 50),
    ('pk_riverratte', 60),
    ('pk_pokerhai', 80),
    ('pk_bluffer', 100),
    ('pk_pokerface', 120),
    ('pk_allinLegende', 200),
    ('pk_weltmeister', 350),
    ('qp_schaetzer', 20),
    ('qp_bauchgefuehl', 40),
    ('qp_besserwisser', 60),
    ('qp_zahlenmensch', 80),
    ('qp_hellseher', 120),
    ('qp_quizmaster', 200),
    ('qp_lexikon', 350)
  ) as t(key, cost) where key = p_key;
$$;

alter table public.season_rewards drop constraint if exists season_rewards_game_check;
alter table public.season_rewards add constraint season_rewards_game_check check (game in ('doppelkopf', 'blackjack', 'poker', 'quizpoker'));

create or replace function public.season_min_played(p_game text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_game when 'blackjack' then 20 when 'poker' then 3 when 'quizpoker' then 3 else 5 end;
$$;

-- Quiz-Poker: Spielpunkte aus Spielen mit mindestens zwei Menschen
create or replace function public.season_standings(p_game text, p_season int)
returns table (user_id uuid, display_name text, points int, played int, rank int)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select starts_at, ends_at from public.seasons where id = p_season),
  raw as (
    select r.user_id, sum(r.points)::int as pts, count(*)::int as n
    from public.game_results r
    join public.games g on g.id = r.game_id, s
    where p_game = 'doppelkopf' and r.created_at >= s.starts_at and r.created_at < s.ends_at
      and not exists (select 1 from unnest(g.players) u where public.is_bot(u))
    group by r.user_id
    union all
    select r.user_id, sum(r.delta)::int, count(*)::int
    from public.bj_results r, s
    where p_game = 'blackjack' and r.created_at >= s.starts_at and r.created_at < s.ends_at
    group by r.user_id
    union all
    select f.user_id, sum(public.pk_points(f.place, f.players))::int, count(*)::int
    from public.pk_finals f, s
    where p_game = 'poker' and f.created_at >= s.starts_at and f.created_at < s.ends_at and f.bots = 0 and f.players > 1
    group by f.user_id
    union all
    select f.user_id, sum(public.pk_points(f.place, f.players))::int, count(*)::int
    from public.qp_finals f, s
    where p_game = 'quizpoker' and f.created_at >= s.starts_at and f.created_at < s.ends_at and f.players > 1
    group by f.user_id
  ),
  q as (
    select raw.*, raw.n >= public.season_min_played(p_game) as ok from raw
  )
  select q.user_id, p.display_name, q.pts, q.n,
    case when q.ok then (rank() over (partition by q.ok order by q.pts desc))::int end
  from q join public.profiles p on p.id = q.user_id
  order by q.ok desc, q.pts desc, p.display_name;
$$;
revoke all on function public.season_standings(text, int) from public;
grant execute on function public.season_standings(text, int) to anon, authenticated;

-- Season abschließen: jetzt auch Quiz-Poker
create or replace function public.close_season(p_id int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g text;
  short text;
  label text;
  t record;
  v_key text;
begin
  foreach g in array array['doppelkopf', 'blackjack', 'poker', 'quizpoker'] loop
    short := case g when 'blackjack' then 'bj' when 'poker' then 'pk' when 'quizpoker' then 'qp' else 'dk' end;
    label := case g when 'blackjack' then 'Blackjack' when 'poker' then 'Poker' when 'quizpoker' then 'Quiz-Poker' else 'Doppelkopf' end;

    insert into public.season_rewards (season, game, user_id, rank, points, played, tier)
    select p_id, g, s.user_id, s.rank, s.points, s.played,
      case when s.rank = 1 then 'champion' when s.rank <= 3 then 'podium' when s.rank <= 10 then 'top10' else 'teilnahme' end
    from public.season_standings(g, p_id) s
    where s.rank is not null
    on conflict do nothing;

    -- Ein Abzeichen je Stufe, jede Season mit eigener Farbe
    for t in select distinct tier from public.season_rewards where season = p_id and game = g loop
      v_key := 'season_' || short || '_' || p_id || '_' || t.tier;
      insert into public.special_achievements (key, name, description, icon, hue)
      values (
        v_key,
        case t.tier when 'champion' then 'Champion' when 'podium' then 'Podium' when 'top10' then 'Top 10' else 'Dabei' end
          || ' · S' || p_id || ' ' || label,
        case t.tier
          when 'champion' then 'Platz 1 der Season ' || p_id || ' im ' || label || '.'
          when 'podium' then 'Platz 2 oder 3 der Season ' || p_id || ' im ' || label || '.'
          when 'top10' then 'Unter den besten zehn der Season ' || p_id || ' im ' || label || '.'
          else 'In der Wertung der Season ' || p_id || ' im ' || label || '.'
        end,
        case t.tier when 'champion' then 'Crown' when 'podium' then 'Trophy' when 'top10' then 'Medal' else 'Star' end,
        ((p_id * 67 + 20) % 360)
      )
      on conflict (key) do nothing;
      insert into public.user_achievements (user_id, key, points, earned_at, game)
      select user_id, v_key, 0, now(), g from public.season_rewards where season = p_id and game = g and tier = t.tier
      on conflict (user_id, key) do nothing;
    end loop;

    -- Titel „Champion“ für Platz 1
    insert into public.user_titles (user_id, key, game)
    select user_id, 'season_champion_' || short || '_' || p_id, g
    from public.season_rewards where season = p_id and game = g and tier = 'champion'
    on conflict do nothing;
  end loop;

  update public.seasons set closed_at = now() where id = p_id;

  -- Kronen gelten bis zum Ende der nächsten Season
  update public.profiles set crown = null where crown is not null;
  update public.profiles p
  set crown = (select array_agg(r.game order by r.game) from public.season_rewards r where r.season = p_id and r.user_id = p.id and r.tier = 'champion')
  where exists (select 1 from public.season_rewards r where r.season = p_id and r.user_id = p.id and r.tier = 'champion');
end;
$$;
revoke all on function public.close_season(int) from public, anon, authenticated;

-- Globale Zahlen: Quiz-Poker dazu
create or replace function public.global_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'players', (select count(*) from public.profiles),
    'tables', (select count(*) from public.tables),
    'achievements', (select count(*) from public.user_achievements),
    'season', (select jsonb_build_object('id', id, 'ends_at', ends_at) from public.seasons where closed_at is null order by id limit 1),
    'doppelkopf', jsonb_build_object(
      'games', (select count(*) from public.games where status = 'finished'),
      'players', (select count(distinct user_id) from public.game_results),
      'evenings', (select count(distinct table_id) from public.game_results),
      'solos', (select count(*) from public.game_results where is_soloist),
      'top', (
        select jsonb_build_object('name', p.display_name, 'points', sum(r.points)::int)
        from public.game_results r join public.profiles p on p.id = r.user_id
        group by p.id, p.display_name
        order by sum(r.points) desc
        limit 1
      ),
      'most', (
        select jsonb_build_object('name', p.display_name, 'games', count(*)::int)
        from public.game_results r join public.profiles p on p.id = r.user_id
        group by p.id, p.display_name
        order by count(*) desc
        limit 1
      )
    ),
    'blackjack', jsonb_build_object(
      'rounds', (select count(*) from public.bj_results where not banker),
      'players', (select count(distinct user_id) from public.bj_results),
      'wagered', (select coalesce(sum(staked), 0)::bigint from public.bj_results where not banker),
      'net', (select coalesce(sum(delta), 0)::bigint from public.bj_results where not banker),
      'blackjacks', (
        select count(*) from public.bj_results r, jsonb_array_elements(r.hands) h
        where not r.banker and h ->> 'result' = 'blackjack'
      ),
      'tournaments', (select count(distinct table_id) from public.bj_finals where mode = 'tournament' and players > 1),
      'top', (
        select jsonb_build_object('name', p.display_name, 'net', sum(r.delta)::int)
        from public.bj_results r join public.profiles p on p.id = r.user_id
        group by p.id, p.display_name
        order by sum(r.delta) desc
        limit 1
      ),
      'biggest', (
        select jsonb_build_object('name', p.display_name, 'delta', r.delta)
        from public.bj_results r join public.profiles p on p.id = r.user_id
        where r.delta > 0
        order by r.delta desc, r.created_at
        limit 1
      )
    ),
    'poker', jsonb_build_object(
      'hands', (select count(distinct (table_id, hand)) from public.pk_results),
      'players', (select count(distinct user_id) from public.pk_results),
      'tournaments', (select count(distinct table_id) from public.pk_finals),
      'showdowns', (select count(*) from public.pk_results where won_showdown),
      'biggest', (
        select jsonb_build_object('name', p.display_name, 'won', r.won)
        from public.pk_results r join public.profiles p on p.id = r.user_id
        where r.won > 0
        order by r.won desc, r.created_at
        limit 1
      ),
      'top', (
        select jsonb_build_object('name', p.display_name, 'wins', count(*)::int)
        from public.pk_finals f join public.profiles p on p.id = f.user_id
        where f.place = 1 and f.players > 1
        group by p.id, p.display_name
        order by count(*) desc
        limit 1
      )
    ),
    'quizpoker', jsonb_build_object(
      'rounds', (select count(distinct (table_id, round)) from public.qp_results),
      'players', (select count(distinct user_id) from public.qp_results),
      'games', (select count(distinct table_id) from public.qp_finals),
      'exact', (select count(*) from public.qp_results where shown and error = 0),
      'biggest', (
        select jsonb_build_object('name', p.display_name, 'won', r.won)
        from public.qp_results r join public.profiles p on p.id = r.user_id
        where r.won > 0
        order by r.won desc, r.created_at
        limit 1
      ),
      'top', (
        select jsonb_build_object('name', p.display_name, 'wins', count(*)::int)
        from public.qp_finals f join public.profiles p on p.id = f.user_id
        where f.place = 1 and f.players > 1
        group by p.id, p.display_name
        order by count(*) desc
        limit 1
      )
    )
  );
$$;
