-- Globale Kennzahlen für die Startseite (beide Spiele), auch ohne Anmeldung lesbar.
-- Liefert nur Summen und die Namen der Spitzenreiter, keine Einzeldaten.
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

revoke all on function public.global_stats() from public;
grant execute on function public.global_stats() to anon, authenticated;
