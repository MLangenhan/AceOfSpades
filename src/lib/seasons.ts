import { useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from './supabase';

// Seasons: ein Monat je Season, Ranglistenpunkte je Spiel. Abgelaufene Seasons schließt
// der erste Client ab, der vorbeikommt (settle_seasons ist idempotent).

export type SeasonGame = 'doppelkopf' | 'blackjack' | 'poker' | 'quizpoker';

export const GAME_LABEL: Record<SeasonGame, string> = { doppelkopf: 'Doppelkopf', blackjack: 'Blackjack', poker: 'Poker', quizpoker: 'Quiz-Poker' };
/** Kurzform in Titeln, z. B. „Doko-Champion“ */
export const GAME_SHORT: Record<SeasonGame, string> = { doppelkopf: 'Doko', blackjack: 'Blackjack', poker: 'Poker', quizpoker: 'Quiz-Poker' };
const GAME_CODE: Record<SeasonGame, string> = { doppelkopf: 'dk', blackjack: 'bj', poker: 'pk', quizpoker: 'qp' };
export type SeasonTier = 'champion' | 'podium' | 'top10' | 'teilnahme';

export interface Season {
  id: number;
  starts_at: string;
  ends_at: string;
  closed_at: string | null;
}

export interface SeasonRow {
  user_id: string;
  display_name: string;
  points: number;
  played: number;
  rank: number | null;
}

export interface SeasonReward {
  season: number;
  game: SeasonGame;
  user_id: string;
  rank: number;
  points: number;
  played: number;
  tier: SeasonTier;
}

export const MIN_PLAYED: Record<SeasonGame, number> = { doppelkopf: 5, blackjack: 20, poker: 3, quizpoker: 3 };
export const UNIT: Record<SeasonGame, { points: string; played: string }> = {
  doppelkopf: { points: 'Punkte', played: 'Spiele' },
  blackjack: { points: 'Chips', played: 'Runden' },
  poker: { points: 'Punkte', played: 'Turniere' },
  quizpoker: { points: 'Punkte', played: 'Spiele' },
};

export const TIER_LABEL: Record<SeasonTier, string> = { champion: 'Champion', podium: 'Podium', top10: 'Top 10', teilnahme: 'Dabei' };
export const TIER_ICON: Record<SeasonTier, string> = { champion: 'Crown', podium: 'Trophy', top10: 'Medal', teilnahme: 'Star' };
export const tierOf = (rank: number): SeasonTier => (rank === 1 ? 'champion' : rank <= 3 ? 'podium' : rank <= 10 ? 'top10' : 'teilnahme');
/** Schlüssel des Season-Abzeichens (Sonderabzeichen) */
export const seasonBadgeKey = (game: SeasonGame, season: number, tier: SeasonTier) => `season_${GAME_CODE[game]}_${season}_${tier}`;
export const seasonTitleKey = (game: SeasonGame, season: number) => `season_champion_${GAME_CODE[game]}_${season}`;

let seasonsPromise: Promise<Season[]> | null = null;

// Neu laden ohne Seitenwechsel: z. B. wenn eine Season abläuft, während die Seite offen ist
let version = 0;
const listeners = new Set<() => void>();
export function refreshSeasons() {
  seasonsPromise = null;
  version++;
  listeners.forEach((l) => l());
}
const useVersion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
function loadSeasons(): Promise<Season[]> {
  seasonsPromise ??= (async () => {
    await supabase.rpc('settle_seasons');
    const { data } = await supabase.from('seasons').select('*').order('id');
    return (data ?? []) as Season[];
  })();
  return seasonsPromise;
}

/** Alle Seasons und die laufende */
export function useSeasons() {
  const [all, setAll] = useState<Season[] | null>(null);
  const v = useVersion();
  useEffect(() => {
    let live = true;
    void loadSeasons().then((s) => live && setAll(s));
    return () => {
      live = false;
    };
  }, [v]);
  const current = all?.find((s) => !s.closed_at) ?? null;
  return { all, current };
}

export function useSeasonStandings(game: SeasonGame, season: number | null) {
  const [rows, setRows] = useState<SeasonRow[] | null>(null);
  useEffect(() => {
    if (season === null) return;
    let live = true;
    setRows(null);
    void supabase.rpc('season_standings', { p_game: game, p_season: season }).then(({ data }) => live && setRows((data ?? []) as SeasonRow[]));
    return () => {
      live = false;
    };
  }, [game, season]);
  return rows;
}

export function useMyRewards(uid: string | null | undefined) {
  const [rows, setRows] = useState<SeasonReward[] | null>(null);
  const v = useVersion();
  useEffect(() => {
    if (!uid) return;
    let live = true;
    void supabase
      .from('season_rewards')
      .select('season, game, user_id, rank, points, played, tier')
      .eq('user_id', uid)
      .order('season', { ascending: false })
      .then(({ data }) => live && setRows((data ?? []) as SeasonReward[]));
    return () => {
      live = false;
    };
  }, [uid, v]);
  return rows;
}

export const daysLeft = (s: Season) => Math.max(0, Math.ceil((new Date(s.ends_at).getTime() - Date.now()) / 86_400_000));
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
