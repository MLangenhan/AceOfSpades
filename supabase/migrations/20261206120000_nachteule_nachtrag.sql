-- Nachteule nachträglich: Die Stundenprüfung war kaputt („02 Uhr“ ergab keine Zahl),
-- daher wurde das Achievement nie vergeben. Diese vier haben nach 2 Uhr gespielt.
insert into public.user_achievements (user_id, key, points, earned_at)
select id, 'nachteule', 25, now()
from public.profiles
where lower(display_name) in ('mortz', 'mombusdickusfick', 'somops', 'janne')
on conflict (user_id, key) do nothing;
