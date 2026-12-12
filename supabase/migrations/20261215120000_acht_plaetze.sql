-- Poker und Quiz-Poker haben bis zu acht Plätze; die alte Prüfung erlaubte nur 0–4 (Doppelkopf).
-- Wie viele Plätze ein Tisch hat, regelt weiterhin table_capacity beim Beitreten.
alter table public.table_players drop constraint if exists table_players_seat_check;
alter table public.table_players add constraint table_players_seat_check check (seat between 0 and 7);
