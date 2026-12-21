# Ideen für später

## Globale Erfolge (Ace of Spades)

Festgehalten am 08.12.2026, noch nicht umgesetzt.

- Es gibt weiter Erfolge pro Spiel (Doppelkopf, Blackjack, Poker, Quiz-Poker) und zusätzlich
  spielübergreifende Erfolge.
- Das Profil sieht in jedem Spiel gleich aus: derselbe Titel, dieselben Abzeichen, dieselbe Vitrine.

Ausgangslage im Code:

- `user_achievements` speichert Erfolge nur als `key` pro Person, ohne Spiel. `user_titles` und die
  Profilfelder `title`, `showcase` und `show_badges` hängen am Profil, nicht am Spiel. Titel und
  Abzeichen sind damit schon heute global; es fehlt nur die Zuordnung der Erfolge zu einem Spiel.
- Vergeben wird in der Edge Function (`supabase/functions/_shared/engine/achievements.ts`), Punkte
  für den Titel-Shop kommen aus den Erfolgen.

Offene Fragen, bevor es losgeht:

- Spiel-Zuordnung: neue Spalte `game` (`doppelkopf`, `blackjack`, …, `global`) oder Präfix im Key.
  Bestehende Erfolge würden zu `doppelkopf`.
- Ein Punktekonto für alle Spiele oder eins pro Spiel? Ein gemeinsames passt zum globalen Profil.
- Welche globalen Erfolge? Ideen: jedes Spiel einmal gespielt, Nachteule in jedem Spiel,
  100 Abende insgesamt, an einem Abend zwei verschiedene Spiele.
- Profilkarte und Abzeichen als gemeinsame Komponente, die jedes Spiel einbindet.

## King's Cup: mehrere Handys

- King's Cup: mehrere Handys per Raumcode verbinden (Supabase Realtime). Ein Handy bleibt der Tisch,
  die anderen zeigen die gezogene Karte und Werkzeuge wie Trivia oder Personenwahl.
