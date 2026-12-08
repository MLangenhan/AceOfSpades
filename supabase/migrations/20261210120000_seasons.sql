-- Seasons: Ranglistenpunkte je Spiel zählen pro Season (ein Monat).
-- Am Ende gibt es nach Platzierung: Season-Abzeichen (Sonderabzeichen, 0 Erfolgspunkte),
-- für Platz 1–3 einen einzigartigen Season-Rahmen, für Platz 1 den Titel „Champion“ und
-- eine Krone am Namen während der folgenden Season.
-- Season 1 umfasst alles bis zum Einspielen dieser Migration, danach startet Season 2.

create table if not exists public.seasons (
  id int primary key,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  closed_at timestamptz,
  check (ends_at > starts_at)
);
alter table public.seasons enable row level security;
create policy "Seasons sind öffentlich" on public.seasons for select to anon, authenticated using (true);

create table if not exists public.season_rewards (
  season int not null references public.seasons (id) on delete cascade,
  game text not null check (game in ('doppelkopf', 'blackjack')),
  user_id uuid not null references public.profiles (id) on delete cascade,
  rank int not null,
  points int not null,
  played int not null,
  tier text not null check (tier in ('champion', 'podium', 'top10', 'teilnahme')),
  created_at timestamptz not null default now(),
  primary key (season, game, user_id)
);
create index if not exists season_rewards_user_idx on public.season_rewards (user_id);
alter table public.season_rewards enable row level security;
create policy "Season-Belohnungen sind für angemeldete Nutzer sichtbar" on public.season_rewards for select to authenticated using (true);

-- Krone am Namen: Spiele, in denen man die letzte Season gewonnen hat
alter table public.profiles add column if not exists crown text[];

-- Mindestens so viel muss man gespielt haben, um in die Season-Wertung zu kommen
create or replace function public.season_min_played(p_game text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_game when 'blackjack' then 20 else 5 end;
$$;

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
    from public.game_results r, s
    where p_game = 'doppelkopf' and r.created_at >= s.starts_at and r.created_at < s.ends_at
    group by r.user_id
    union all
    select r.user_id, sum(r.delta)::int, count(*)::int
    from public.bj_results r, s
    where p_game = 'blackjack' and r.created_at >= s.starts_at and r.created_at < s.ends_at
    group by r.user_id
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

-- Season abschließen: Platzierungen festschreiben und Belohnungen verteilen (intern)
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
  foreach g in array array['doppelkopf', 'blackjack'] loop
    short := case g when 'blackjack' then 'bj' else 'dk' end;
    label := case g when 'blackjack' then 'Blackjack' else 'Doppelkopf' end;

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

-- Abgelaufene Seasons abschließen und die nächste anlegen; jeder Client darf das anstoßen
create or replace function public.settle_seasons()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  perform pg_advisory_xact_lock(hashtext('seasons'));
  loop
    select * into v from public.seasons where closed_at is null order by id limit 1;
    exit when v.id is null or v.ends_at > now();
    perform public.close_season(v.id);
    insert into public.seasons (id, starts_at, ends_at)
    values (v.id + 1, v.ends_at, v.ends_at + interval '1 month')
    on conflict (id) do nothing;
  end loop;
  return (select id from public.seasons where closed_at is null order by id limit 1);
end;
$$;
revoke all on function public.settle_seasons() from public;
grant execute on function public.settle_seasons() to anon, authenticated;

-- Season-Rahmen: freigeschaltet mit Platz 1–3 in irgendeinem Spiel dieser Season („season:N“)
create or replace function public.set_cosmetics(p_frame text, p_avatar text, p_avatar_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_points int := case p_frame
    when 'bronze' then 10 when 'silver' then 25 when 'gold' then 50 when 'holo' then 100 when 'crystal' then 250
    else null end;
  v_season int;
begin
  if p_frame like 'season:%' then
    v_season := nullif(regexp_replace(p_frame, '^season:(\d+)$', '\1'), p_frame)::int;
    if v_season is null or not exists (
      select 1 from public.season_rewards where user_id = v_uid and season = v_season and tier in ('champion', 'podium')
    ) then
      raise exception 'Diesen Season-Rahmen hast du nicht gewonnen.';
    end if;
  else
    if p_frame is not null and v_points is null then
      raise exception 'Diesen Rahmen gibt es nicht.';
    end if;
    if v_points is not null and not exists (
      select 1 from public.user_achievements where user_id = v_uid and points = v_points
    ) then
      raise exception 'Diesen Rahmen hast du noch nicht freigeschaltet.';
    end if;
  end if;
  update public.profiles
  set frame = p_frame, avatar = left(p_avatar, 24), avatar_color = left(p_avatar_color, 24)
  where id = v_uid;
end;
$$;
revoke execute on function public.set_cosmetics(text, text, text) from public, anon;
grant execute on function public.set_cosmetics(text, text, text) to authenticated;

-- Season 1: alles bis jetzt. Season 2 beginnt sofort und dauert einen Monat.
insert into public.seasons (id, starts_at, ends_at) values (1, '2020-01-01', now()) on conflict (id) do nothing;
insert into public.seasons (id, starts_at, ends_at) values (2, now(), now() + interval '1 month') on conflict (id) do nothing;
select public.settle_seasons();

-- Globale Zahlen: laufende Season dazu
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
    )
  );
$$;
