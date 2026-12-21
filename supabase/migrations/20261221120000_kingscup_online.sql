-- King's Cup online: eine Runde mit Code, alle sehen den Tisch live auf dem eigenen Handy (tables.game = 'kingscup').
-- Bis zu acht Handys mit Kamera; weitere Leute ohne Handy trägt man als Gäste ein (nur im Spielstand).
-- Die Spiel-Logik läuft im Browser (Trinkspiel, nichts zu gewinnen). Geschrieben wird nur über kc_save
-- mit optimistischer Sperre, und nur von Leuten am Tisch.

alter table public.tables drop constraint if exists tables_game_check;
alter table public.tables add constraint tables_game_check check (game in ('doppelkopf', 'blackjack', 'poker', 'quizpoker', 'kingscup'));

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
    when p_game = 'kingscup' then 8
    else 5
  end;
$$;

create function public.create_kc_table(p_name text default null)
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
  values (v_code, coalesce(nullif(trim(p_name), ''), 'King''s Cup'), v_uid, '{}'::jsonb, 'kingscup')
  returning * into v_table;

  insert into public.table_players (table_id, user_id, seat) values (v_table.id, v_uid, 0);
  return v_table;
end;
$$;
revoke execute on function public.create_kc_table(text) from public, anon;
grant execute on function public.create_kc_table(text) to authenticated;

-- Spielstand (Lobby und laufendes Spiel) als JSON
create table public.kc_sessions (
  table_id uuid primary key references public.tables (id) on delete cascade,
  state jsonb not null,
  version int not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.kc_sessions enable row level security;
create policy "King's-Cup-Stand ist für den Tisch sichtbar"
  on public.kc_sessions for select to authenticated using (public.is_table_member(table_id));

-- Speichert einen neuen Stand. p_expected_version = -1 legt ihn an. false = jemand war schneller.
create function public.kc_save(p_table uuid, p_expected_version int, p_state jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_table_member(p_table) then
    raise exception 'Du sitzt nicht an diesem Tisch';
  end if;
  if not exists (select 1 from public.tables where id = p_table and game = 'kingscup') then
    raise exception 'Das ist kein King''s-Cup-Tisch';
  end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' or octet_length(p_state::text) > 400000 then
    raise exception 'Ungültiger Spielstand';
  end if;
  if p_expected_version < 0 then
    insert into public.kc_sessions (table_id, state, version) values (p_table, p_state, 0)
    on conflict (table_id) do nothing;
    return found;
  end if;
  update public.kc_sessions
  set state = p_state, version = p_expected_version + 1, updated_at = now()
  where table_id = p_table and version = p_expected_version;
  return found;
end;
$$;
revoke execute on function public.kc_save(uuid, int, jsonb) from public, anon;
grant execute on function public.kc_save(uuid, int, jsonb) to authenticated;

alter publication supabase_realtime add table public.kc_sessions;

drop trigger if exists kc_sessions_touch_table on public.kc_sessions;
create trigger kc_sessions_touch_table after insert or update on public.kc_sessions
for each row execute function public.touch_table_played();
