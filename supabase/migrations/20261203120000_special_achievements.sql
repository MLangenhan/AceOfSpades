-- Sonderabzeichen: von Admins live verliehen, eigene Sparte im Trophäenschrank, 0 Punkte

create table if not exists public.admins (
  user_id uuid primary key references public.profiles (id) on delete cascade
);
alter table public.admins enable row level security;
create policy "Eigenen Admin-Status sehen" on public.admins for select to authenticated using (user_id = (select auth.uid()));

-- Mortz ist Admin
insert into public.admins (user_id) select id from public.profiles where display_name = 'Mortz' on conflict do nothing;

create table if not exists public.special_achievements (
  key text primary key,
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 200),
  icon text not null default 'Star',
  hue int not null default 300 check (hue between 0 and 360),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.special_achievements enable row level security;
create policy "Sonderabzeichen sind für angemeldete Nutzer sichtbar" on public.special_achievements for select to authenticated using (true);

-- Das erste Sonderabzeichen gibt es schon
insert into public.special_achievements (key, name, description, icon, hue)
values ('kopfHoch', 'Kopf hoch!', 'Stille Hochzeit gewonnen – leider gegen Bots. Zählt nicht. Aber hey: Die Bots fanden’s beeindruckend.', 'HeartCrack', 330)
on conflict (key) do nothing;

alter publication supabase_realtime add table public.special_achievements;

-- Verleihen: legt das Abzeichen bei Bedarf an (p_key null = neu) und vergibt es (0 Punkte)
create or replace function public.award_special(
  p_user uuid,
  p_key text,
  p_name text default null,
  p_description text default null,
  p_icon text default null,
  p_hue int default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text := p_key;
begin
  if not exists (select 1 from public.admins where user_id = v_uid) then
    raise exception 'Nur Admins können Sonderabzeichen verleihen';
  end if;
  if v_key is null then
    if coalesce(trim(p_name), '') = '' then
      raise exception 'Bitte einen Namen angeben';
    end if;
    v_key := 'special_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    insert into public.special_achievements (key, name, description, icon, hue, created_by)
    values (v_key, trim(p_name), coalesce(trim(p_description), ''), coalesce(p_icon, 'Star'), coalesce(p_hue, 300), v_uid);
  elsif not exists (select 1 from public.special_achievements where key = v_key) then
    raise exception 'Dieses Sonderabzeichen gibt es nicht';
  end if;
  insert into public.user_achievements (user_id, key, points, earned_at)
  values (p_user, v_key, 0, now())
  on conflict (user_id, key) do nothing;
  if not found then
    raise exception 'Diese Person hat das Abzeichen schon';
  end if;
  return v_key;
end;
$$;

revoke execute on function public.award_special(uuid, text, text, text, text, int) from public, anon;
grant execute on function public.award_special(uuid, text, text, text, text, int) to authenticated;
