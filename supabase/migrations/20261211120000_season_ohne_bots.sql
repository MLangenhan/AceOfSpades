-- Season-Wertung: Doppelkopf-Spiele mit Bots zählen nicht.
-- Die Wertung wird live aus den Ergebnissen berechnet, das gilt damit auch rückwirkend für die laufende Season 2.
-- Bereits verteilte Belohnungen (Season 1) bleiben unverändert.

create or replace function public.is_bot(p_user uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_user = any (array[
    '00000000-0000-4000-8000-0000000000b1',
    '00000000-0000-4000-8000-0000000000b2',
    '00000000-0000-4000-8000-0000000000b3',
    '00000000-0000-4000-8000-0000000000b4'
  ]::uuid[]);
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
