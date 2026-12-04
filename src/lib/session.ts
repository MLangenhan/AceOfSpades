import type { GameRow, ResultRow } from './supabase';

/** Liegen mehr als drei Stunden zwischen zwei Spielen, beginnt eine neue Session (ein neuer Abend) */
export const SESSION_GAP_MS = 3 * 60 * 60 * 1000;

export interface Session {
  results: ResultRow[];
  gameIds: Set<string>;
  start: Date | null;
  games: number;
  /** Wie viele Sessions es an diesem Tisch insgesamt gab */
  count: number;
}

/** Die aktuelle (letzte) Session eines Tisches aus allen Ergebnissen */
export function currentSession(results: ResultRow[]): Session {
  const firstAt = new Map<string, number>();
  for (const r of results) {
    const t = Date.parse(r.created_at);
    firstAt.set(r.game_id, Math.min(firstAt.get(r.game_id) ?? Infinity, t));
  }
  const games = [...firstAt.entries()].sort((a, b) => a[1] - b[1]);
  let startIdx = 0;
  let count = games.length ? 1 : 0;
  for (let i = 1; i < games.length; i++) {
    if (games[i][1] - games[i - 1][1] > SESSION_GAP_MS) {
      startIdx = i;
      count++;
    }
  }
  const ids = new Set(games.slice(startIdx).map(([id]) => id));
  return {
    results: results.filter((r) => ids.has(r.game_id)),
    gameIds: ids,
    start: games.length ? new Date(games[startIdx][1]) : null,
    games: ids.size,
    count,
  };
}

export const sessionGames = (games: GameRow[], s: Session) => games.filter((g) => s.gameIds.has(g.id));
