import { describe, expect, it } from 'vitest';
import { act, type BjCard, type BjState, bjStats, createBjGame, handValue, isNatural, legalActions, startRound } from '@blackjack';
import { seeded } from './helpers';

/** Schuh so legen, dass die Karten in dieser Reihenfolge gezogen werden (Reihenfolge: Spieler, Bank, Spieler, Bank, …) */
function rigged(order: string[], patch: Partial<BjState> = {}): BjState {
  const g = createBjGame({}, seeded(1));
  const cards = order.map((c, i) => `${c}-${i}`);
  // gezogen wird von hinten; vorne Füllkarten, damit nicht neu gemischt wird
  const filler = g.shoe.slice(0, 250);
  return { ...g, shoe: [...filler, ...cards.reverse()], ...patch };
}

describe('Blackjack: Handwerte', () => {
  const v = (...c: string[]) => handValue(c.map((x, i) => `${x}-${i}`));
  it('zählt Bilder als 10 und Asse weich', () => {
    expect(v('S-K', 'H-7')).toEqual({ total: 17, soft: false });
    expect(v('S-A', 'H-6')).toEqual({ total: 17, soft: true });
    expect(v('S-A', 'H-6', 'D-9')).toEqual({ total: 16, soft: false });
    expect(v('S-A', 'H-A', 'D-9')).toEqual({ total: 21, soft: true });
  });
  it('erkennt Blackjack nur mit zwei Karten', () => {
    expect(isNatural(['S-A-0', 'H-J-0'])).toBe(true);
    expect(isNatural(['S-7-0', 'H-7-0', 'D-7-0'])).toBe(false);
  });
});

describe('Blackjack: Runden', () => {
  it('Spieler-Blackjack zahlt 3:2 und beendet die Runde sofort', () => {
    const s = startRound(rigged(['S-A', 'H-9', 'D-K', 'C-7']), 100);
    expect(s.phase).toBe('done');
    expect(s.hands[0].result).toBe('blackjack');
    expect(s.chips).toBe(1000 + 150);
    expect(s.history[0].delta).toBe(150);
  });

  it('Blackjack gegen Blackjack ist Gleichstand', () => {
    const s = startRound(rigged(['S-A', 'H-A', 'D-K', 'C-Q']), 100);
    expect(s.hands[0].result).toBe('push');
    expect(s.chips).toBe(1000);
  });

  it('Bank-Blackjack gewinnt sofort gegen 20', () => {
    const s = startRound(rigged(['S-K', 'H-A', 'D-Q', 'C-J']), 100);
    expect(s.phase).toBe('done');
    expect(s.hands[0].result).toBe('lose');
    expect(s.chips).toBe(900);
  });

  it('Überkaufen verliert, die Bank zieht dann nicht mehr', () => {
    let s = startRound(rigged(['S-K', 'H-6', 'D-6', 'C-10', 'S-9', 'H-5']), 50);
    s = act(s, 'hit');
    expect(s.hands[0].result).toBe('bust');
    expect(s.dealer).toHaveLength(2);
    expect(s.chips).toBe(950);
  });

  it('Bank zieht bis 17 und überkauft sich', () => {
    // Spieler 10+8=18, Bank 6+10=16, zieht K → 26
    let s = startRound(rigged(['S-10', 'H-6', 'D-8', 'C-10', 'S-K']), 100);
    s = act(s, 'stand');
    expect(handValue(s.dealer).total).toBe(26);
    expect(s.hands[0].result).toBe('win');
    expect(s.chips).toBe(1100);
  });

  it('Bank steht auf Soft 17', () => {
    let s = startRound(rigged(['S-10', 'H-A', 'D-7', 'C-6']), 100);
    s = act(s, 'stand');
    expect(s.dealer).toHaveLength(2);
    expect(s.hands[0].result).toBe('push');
  });

  it('Verdoppeln: doppelter Einsatz, genau eine Karte', () => {
    let s = startRound(rigged(['S-5', 'H-9', 'D-6', 'C-8', 'S-K']), 100);
    expect(legalActions(s)).toContain('double');
    s = act(s, 'double');
    expect(s.hands[0].cards).toHaveLength(3);
    expect(s.hands[0].bet).toBe(200);
    expect(s.hands[0].result).toBe('win'); // 21 gegen 17
    expect(s.chips).toBe(1200);
  });

  it('Teilen: zwei Hände, jede einzeln abgerechnet', () => {
    // Spieler 8,8 – Bank 10,7. Nach dem Teilen: 8+3 → hit 10 = 21; 8+K=18 stand
    let s = startRound(rigged(['S-8', 'H-10', 'D-8', 'C-7', 'S-3', 'H-K', 'D-10']), 100);
    expect(legalActions(s)).toContain('split');
    s = act(s, 'split');
    expect(s.hands).toHaveLength(2);
    expect(s.chips).toBe(800);
    s = act(s, 'hit'); // erste Hand: 8+3+10 = 21 → fertig
    expect(s.active).toBe(1);
    s = act(s, 'stand');
    expect(s.phase).toBe('done');
    expect(s.hands.map((h) => h.result)).toEqual(['win', 'win']);
    expect(s.chips).toBe(1200);
    expect(legalActions(s)).toEqual([]);
  });

  it('geteilte Asse bekommen je nur eine Karte, 21 zählt nicht als Blackjack', () => {
    let s = startRound(rigged(['S-A', 'H-10', 'D-A', 'C-9', 'S-K', 'H-5']), 100);
    s = act(s, 'split');
    expect(s.phase).toBe('done');
    expect(s.hands[0].result).toBe('win'); // 21 aus zwei Karten nach Teilen: 1:1
    expect(s.hands[1].result).toBe('lose'); // 16 gegen 19
    expect(s.chips).toBe(1000);
  });

  it('lehnt zu hohe oder zu kleine Einsätze ab', () => {
    const g = createBjGame({}, seeded(2));
    expect(() => startRound(g, 5)).toThrow();
    expect(() => startRound(g, 5000)).toThrow();
  });

  it('mischt neu, wenn der Schuh zu drei Vierteln leer ist', () => {
    const g = createBjGame({}, seeded(3));
    const low = { ...g, shoe: g.shoe.slice(0, 40) };
    const s = startRound(low, 10, seeded(4));
    expect(s.reshuffled).toBe(true);
    expect(s.shoe.length).toBe(6 * 52 - 4);
  });
});

describe('Blackjack: Simulation', () => {
  it('500 Runden mit einfacher Strategie bleiben konsistent', () => {
    const rng = seeded(42);
    let s = createBjGame({ startChips: 100000 }, rng);
    for (let i = 0; i < 500; i++) {
      s = startRound(s, 10, rng);
      while (s.phase === 'player') {
        const total = handValue(s.hands[s.active].cards).total;
        s = act(s, total < 17 ? 'hit' : 'stand');
      }
      const seen = new Set<BjCard>([...s.dealer, ...s.hands.flatMap((h) => h.cards)]);
      expect(seen.size).toBe(s.dealer.length + s.hands.reduce((n, h) => n + h.cards.length, 0));
      expect(s.history.at(-1)!.chipsAfter).toBe(s.chips);
    }
    const st = bjStats(s);
    expect(st.rounds).toBe(500);
    expect(st.wins + st.losses + st.pushes).toBeGreaterThanOrEqual(500);
    // Summe der Deltas = Chip-Veränderung
    expect(s.history.reduce((n, r) => n + r.delta, 0)).toBe(s.chips - 100000);
  });
});
