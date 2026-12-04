import { describe, expect, it } from 'vitest';
import { currentSession } from '../src/lib/session';
import type { ResultRow } from '../src/lib/supabase';

const row = (game: string, at: string, user = 'a', points = 1) =>
  ({ game_id: game, user_id: user, table_id: 't', points, party: 're', won: true, kind: 'normal', solo: null, is_soloist: false, created_at: at }) as ResultRow;

describe('currentSession', () => {
  it('trennt Abende bei mehr als drei Stunden Pause', () => {
    const s = currentSession([
      row('g1', '2026-12-01T19:00:00Z'),
      row('g2', '2026-12-01T19:20:00Z'),
      row('g3', '2026-12-03T18:00:00Z'),
      row('g4', '2026-12-03T18:15:00Z', 'b', -2),
    ]);
    expect([...s.gameIds].sort()).toEqual(['g3', 'g4']);
    expect(s.count).toBe(2);
    expect(s.results).toHaveLength(2);
  });
  it('ohne Spiele leer', () => {
    expect(currentSession([]).games).toBe(0);
  });
});
