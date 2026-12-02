-- Sonderabzeichen „Kopf hoch!“ für Janne: stille Hochzeit gegen Bots gewonnen (zählt nicht, 0 Punkte)
insert into public.user_achievements (user_id, key, points, earned_at)
select id, 'kopfHoch', 0, now()
from public.profiles
where display_name = 'Janne'
on conflict (user_id, key) do nothing;
