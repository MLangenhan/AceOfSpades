import { describe, expect, it } from 'vitest';
import {
  act,
  type BjCard,
  type BjState,
  bjStats,
  createTable,
  forceDeal,
  handValue,
  isNatural,
  legalActions,
  nudge,
  NUDGE_MS,
  placeBet,
  publicBj,
  recommend,
  RULESETS,
  type BjSettings,
  syncSeats,
  canBet,
  HIDDEN,
  createShoe,
} from '@blackjack';
import { seeded } from './helpers';

/** Schuh so legen, dass die Karten in dieser Reihenfolge gezogen werden (Spieler…, Bank offen, Spieler…, Bank verdeckt, …) */
function rigged(order: string[], players = ['a'], settings: Partial<BjSettings> = {}): BjState {
  const g = createTable(players, { mode: 'local', ruleset: 'casino', ...settings }, seeded(1));
  const cards = order.map((c, i) => `${c}-${i}`);
  // gezogen wird von hinten; vorne Füllkarten, damit nicht neu gemischt wird
  const filler = createShoe(6, seeded(2)).slice(0, 250);
  const shoe = [...filler, ...cards.reverse()];
  return { ...g, shoe, shoeSize: shoe.length };
}

const c = (...xs: string[]): BjCard[] => xs.map((x, i) => `${x}-${i}`);

describe('Blackjack: Handwerte', () => {
  const v = (...x: string[]) => handValue(c(...x));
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

describe('Blackjack: eine Runde', () => {
  it('Spieler-Blackjack zahlt 3:2 und beendet die Runde sofort', () => {
    const s = placeBet(rigged(['S-A', 'H-9', 'D-K', 'C-7']), 0, 100);
    expect(s.phase).toBe('done');
    expect(s.seats[0].hands[0].result).toBe('blackjack');
    expect(s.seats[0].chips).toBe(1150);
    expect(s.history[0].seats[0].delta).toBe(150);
  });

  it('Blackjack gegen Blackjack ist Gleichstand', () => {
    const s = placeBet(rigged(['S-A', 'H-A', 'D-K', 'C-Q']), 0, 100);
    expect(s.seats[0].hands[0].result).toBe('push');
    expect(s.seats[0].chips).toBe(1000);
  });

  it('Bank-Blackjack gewinnt sofort gegen 20', () => {
    const s = placeBet(rigged(['S-K', 'H-A', 'D-Q', 'C-J']), 0, 100);
    expect(s.phase).toBe('done');
    expect(s.seats[0].hands[0].result).toBe('lose');
    expect(s.seats[0].chips).toBe(900);
  });

  it('Überkaufen verliert, die Bank zieht dann nicht mehr', () => {
    let s = placeBet(rigged(['S-K', 'H-6', 'D-6', 'C-10', 'S-9', 'H-5']), 0, 50);
    s = act(s, 0, 'hit');
    expect(s.seats[0].hands[0].result).toBe('bust');
    expect(s.dealer).toHaveLength(2);
    expect(s.seats[0].chips).toBe(950);
  });

  it('Bank zieht bis 17 und überkauft sich', () => {
    let s = placeBet(rigged(['S-10', 'H-6', 'D-8', 'C-10', 'S-K']), 0, 100);
    s = act(s, 0, 'stand');
    expect(handValue(s.dealer).total).toBe(26);
    expect(s.seats[0].hands[0].result).toBe('win');
    expect(s.seats[0].chips).toBe(1100);
  });

  it('Freundlich: Bank steht auf Soft 17 – Casino: Bank zieht', () => {
    const order = ['S-10', 'H-A', 'D-8', 'C-6', 'S-2'];
    let f = placeBet(rigged(order, ['a'], { ruleset: 'freundlich' }), 0, 100);
    f = act(f, 0, 'stand');
    expect(f.dealer).toHaveLength(2);
    expect(f.seats[0].hands[0].result).toBe('win'); // 18 gegen 17
    let k = placeBet(rigged(order), 0, 100);
    k = act(k, 0, 'stand');
    expect(k.dealer).toHaveLength(3); // A,6,2 = 19
    expect(k.seats[0].hands[0].result).toBe('lose');
  });

  it('Verdoppeln: doppelter Einsatz, genau eine Karte', () => {
    let s = placeBet(rigged(['S-5', 'H-9', 'D-6', 'C-8', 'S-K']), 0, 100);
    expect(legalActions(s, 0)).toContain('double');
    s = act(s, 0, 'double');
    expect(s.seats[0].hands[0].cards).toHaveLength(3);
    expect(s.seats[0].hands[0].bet).toBe(200);
    expect(s.seats[0].hands[0].result).toBe('win'); // 21 gegen 17
    expect(s.seats[0].chips).toBe(1200);
  });

  it('Teilen: zwei Hände, jede einzeln abgerechnet', () => {
    let s = placeBet(rigged(['S-8', 'H-10', 'D-8', 'C-7', 'S-3', 'H-K', 'D-10']), 0, 100);
    expect(legalActions(s, 0)).toContain('split');
    s = act(s, 0, 'split');
    expect(s.seats[0].hands).toHaveLength(2);
    expect(s.seats[0].chips).toBe(800);
    s = act(s, 0, 'hit'); // erste Hand: 8+3+10 = 21 → fertig
    expect(s.turn).toEqual({ seat: 0, hand: 1 });
    s = act(s, 0, 'stand');
    expect(s.phase).toBe('done');
    expect(s.seats[0].hands.map((h) => h.result)).toEqual(['win', 'win']);
    expect(s.seats[0].chips).toBe(1200);
  });

  it('geteilte Asse bekommen je nur eine Karte, 21 zählt nicht als Blackjack', () => {
    let s = placeBet(rigged(['S-A', 'H-10', 'D-A', 'C-9', 'S-K', 'H-5']), 0, 100);
    s = act(s, 0, 'split');
    expect(s.phase).toBe('done');
    expect(s.seats[0].hands[0].result).toBe('win');
    expect(s.seats[0].hands[1].result).toBe('lose');
    expect(s.seats[0].chips).toBe(1000);
  });

  it('Freundlich: Aufgeben gibt den halben Einsatz zurück', () => {
    let s = placeBet(rigged(['S-10', 'H-10', 'D-6', 'C-7'], ['a'], { ruleset: 'freundlich' }), 0, 100);
    expect(legalActions(s, 0)).toContain('surrender');
    expect(recommend(s.seats[0].hands[0].cards, s.dealer[0], s.rules, legalActions(s, 0))).toBe('surrender');
    s = act(s, 0, 'surrender');
    expect(s.seats[0].hands[0].result).toBe('surrender');
    expect(s.seats[0].chips).toBe(950);
    expect(s.seats[0].mistakes).toBe(0);
  });

  it('Freundlich: sechs Karten ohne Überkaufen gewinnen sofort', () => {
    let s = placeBet(rigged(['S-2', 'H-10', 'D-2', 'C-9', 'S-2', 'H-3', 'D-2', 'C-A'], ['a'], { ruleset: 'freundlich' }), 0, 100);
    for (let i = 0; i < 4; i++) s = act(s, 0, 'hit');
    expect(s.phase).toBe('done');
    expect(s.seats[0].hands[0].cards).toHaveLength(6);
    expect(s.seats[0].hands[0].result).toBe('win');
  });

  it('lehnt zu hohe oder zu kleine Einsätze ab', () => {
    const g = createTable(['a'], {}, seeded(2));
    expect(() => placeBet(g, 0, 5)).toThrow();
    expect(() => placeBet(g, 0, 5000)).toThrow();
  });

  it('mischt neu, wenn der Schuh weitgehend leer ist', () => {
    const g = createTable(['a'], { ruleset: 'casino' }, seeded(3));
    const s = placeBet({ ...g, shoe: g.shoe.slice(0, 40) }, 0, 10, seeded(4));
    expect(s.reshuffled).toBe(true);
  });

  it('versteckt Schuh und verdeckte Karte in der öffentlichen Ansicht', () => {
    const s = placeBet(rigged(['S-10', 'H-6', 'D-8', 'C-10']), 0, 100);
    const p = publicBj(s);
    expect(p.shoe).toEqual([]);
    expect(p.dealer[1]).toBe(HIDDEN);
    expect(p.shoeLeft).toBe(s.shoe.length);
  });
});

describe('Blackjack: mehrere Plätze', () => {
  it('teilt erst aus, wenn alle gesetzt haben, und spielt Platz für Platz', () => {
    // a: 10,7  b: 9,9  Bank 6 + 10 → zieht 8 = 24
    let s = rigged(['S-10', 'H-9', 'D-6', 'C-7', 'S-9', 'H-10', 'D-8'], ['a', 'b'], { mode: 'table' });
    s = placeBet(s, 0, 50);
    expect(s.phase).toBe('betting');
    s = placeBet(s, 1, 100);
    expect(s.phase).toBe('playing');
    expect(s.turn).toEqual({ seat: 0, hand: 0 });
    expect(legalActions(s, 1)).toEqual([]);
    s = act(s, 0, 'stand');
    expect(s.turn?.seat).toBe(1);
    s = act(s, 1, 'stand');
    expect(s.phase).toBe('done');
    expect(s.seats.map((x) => x.chips)).toEqual([1050, 1100]);
  });

  it('Aussetzen und Austeilen erzwingen', () => {
    let s = createTable(['a', 'b', 'c'], { mode: 'table' }, seeded(5));
    s = placeBet(s, 0, 50);
    s = placeBet(s, 1, 0);
    expect(s.phase).toBe('betting');
    s = forceDeal(s, seeded(6));
    expect(s.seats[2].hands).toEqual([]);
    expect(s.seats[1].hands).toEqual([]);
    expect(s.seats[0].hands).toHaveLength(1);
  });

  it('wer zu lange überlegt, hält nach 30 Sekunden automatisch', () => {
    let s = rigged(['S-10', 'H-9', 'D-6', 'C-7', 'S-9', 'H-10', 'D-8'], ['a', 'b'], { mode: 'table' });
    s = placeBet(s, 0, 50, seeded(1), 1000);
    s = placeBet(s, 1, 50, seeded(1), 1000);
    expect(() => nudge(s, 1000 + NUDGE_MS - 1)).toThrow();
    s = nudge(s, 1000 + NUDGE_MS);
    expect(s.turn?.seat).toBe(1);
  });

  it('neue Spieler bekommen zwischen den Runden einen Platz', () => {
    let s = createTable(['a'], { mode: 'table' }, seeded(5));
    s = syncSeats(s, ['a', 'b']);
    expect(s.seats.map((x) => x.uid)).toEqual(['a', 'b']);
    expect(s.seats[1].chips).toBe(1000);
  });

  it('Turnier endet nach der festgelegten Rundenzahl', () => {
    const rng = seeded(9);
    let s = createTable(['a', 'b'], { mode: 'tournament', rounds: 3 }, rng);
    for (let r = 0; r < 3; r++) {
      s = placeBet(s, 0, 10, rng);
      s = placeBet(s, 1, 10, rng);
      while (s.phase === 'playing') s = act(s, s.turn!.seat, 'stand');
    }
    expect(s.phase).toBe('over');
    expect(() => placeBet(s, 0, 10, rng)).toThrow();
  });

  it('Duell: die Bank wechselt, Gewinn des einen ist Verlust des anderen', () => {
    const rng = seeded(11);
    let s = createTable(['a', 'b'], { mode: 'duel' }, rng);
    expect(s.banker).toBe(0);
    expect(canBet(s, 0, 10)).toBe(false);
    s = placeBet(s, 1, 100, rng);
    while (s.phase === 'playing') s = act(s, 1, 'stand');
    const d = s.history[0].seats[0].delta;
    expect(s.history[0].bankerDelta).toBe(-d);
    expect(s.seats[0].chips + s.seats[1].chips).toBe(2000);
    // nächste Runde: jetzt ist b die Bank
    expect(canBet(s, 1, 10)).toBe(false);
    s = placeBet(s, 0, 50, rng);
    expect(s.banker).toBe(1);
  });
});

describe('Blackjack: Basisstrategie', () => {
  const r = RULESETS.casino;
  const all = ['hit', 'stand', 'double', 'split'] as const;
  const rec = (cards: string[], up: string, rules = r) => recommend(c(...cards), `${up}-9`, rules, [...all]);
  it('kennt die wichtigsten Regeln', () => {
    expect(rec(['S-10', 'H-6'], 'D-10')).toBe('hit');
    expect(rec(['S-10', 'H-6'], 'D-6')).toBe('stand');
    expect(rec(['S-8', 'H-8'], 'D-10')).toBe('split');
    expect(rec(['S-10', 'H-K'], 'D-6')).toBe('stand');
    expect(rec(['S-6', 'H-5'], 'D-A')).toBe('double'); // H17: 11 gegen Ass verdoppeln
    expect(rec(['S-6', 'H-5'], 'D-A', RULESETS.freundlich)).toBe('hit');
    expect(rec(['S-A', 'H-7'], 'D-9')).toBe('hit');
    expect(rec(['S-A', 'H-7'], 'D-4')).toBe('double');
    expect(rec(['S-9', 'H-9'], 'D-7')).toBe('stand');
    expect(rec(['S-5', 'H-5'], 'D-9')).toBe('double');
    expect(rec(['S-2', 'H-10'], 'D-3')).toBe('hit');
  });
  it('zählt Abweichungen als Fehler', () => {
    let s = placeBet(rigged(['S-10', 'H-10', 'D-6', 'C-7', 'S-2']), 0, 100);
    s = act(s, 0, 'stand'); // 16 gegen 10 halten: laut Strategie Karte
    expect(s.history[0].seats[0]).toMatchObject({ decisions: 1, mistakes: 1 });
  });
});

describe('Blackjack: Simulation', () => {
  it('500 Runden zu dritt bleiben konsistent', () => {
    const rng = seeded(42);
    let s = createTable(['a', 'b', 'c'], { mode: 'table', ruleset: 'freundlich', startChips: 100000 }, rng);
    s = { ...s, seats: s.seats.map((x) => ({ ...x, chips: 100000 })) };
    for (let i = 0; i < 500; i++) {
      for (let p = 0; p < 3; p++) s = placeBet(s, p, 10, rng);
      while (s.phase === 'playing') {
        const t = s.turn!;
        const h = s.seats[t.seat].hands[t.hand];
        s = act(s, t.seat, recommend(h.cards, s.dealer[0], s.rules, legalActions(s, t.seat)));
      }
      const seen = new Set<BjCard>([...s.dealer, ...s.seats.flatMap((x) => x.hands.flatMap((h) => h.cards))]);
      expect(seen.size).toBe(s.dealer.length + s.seats.reduce((n, x) => n + x.hands.reduce((m, h) => m + h.cards.length, 0), 0));
      for (const x of s.history.at(-1)!.seats) expect(s.seats.find((y) => y.uid === x.uid)!.chips).toBe(x.chipsAfter);
    }
    const st = bjStats(s.history, 'a', 100000);
    expect(st.rounds).toBe(500);
    expect(st.mistakes).toBe(0);
    expect(s.history.reduce((n, r) => n + r.seats[0].delta, 0)).toBe(s.seats[0].chips - 100000);
  });
});
