import { describe, expect, it } from 'vitest';
import {
  act,
  advise,
  botDecision,
  createTable,
  describe as describeHand,
  equity,
  evaluate,
  legalOf,
  nudge,
  NEXT_HAND_SHOWDOWN_MS,
  outs,
  type PkState,
  potSize,
  publicPk,
  startHand,
  startTournament,
  startingHand,
  TURN_MS,
} from '../supabase/functions/_shared/poker';

const seeded = (seed = 1) => {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
};
const c = (s: string) => s.split(' ').map((t) => `${t.slice(-1)}-${t.slice(0, -1)}-0`);
const total = (s: PkState) => s.seats.reduce((n, x) => n + x.chips, 0) + potSize(s);

describe('Handbewertung', () => {
  it('erkennt alle Kategorien', () => {
    expect(evaluate(c('AH KH QH JH 10H 2C 3D')).category).toBe('royal');
    expect(evaluate(c('9S 8S 7S 6S 5S AH AD')).category).toBe('straightFlush');
    expect(evaluate(c('7H 7D 7S 7C KH 2D 3D')).category).toBe('quads');
    expect(evaluate(c('KH KD KS 7C 7H 2D 3D')).category).toBe('fullHouse');
    expect(evaluate(c('AH 9H 7H 4H 2H KD QD')).category).toBe('flush');
    expect(evaluate(c('AH 2D 3S 4C 5H KD QD')).category).toBe('straight');
    expect(evaluate(c('QH QD QS 7C 4H 2D 3D')).category).toBe('trips');
    expect(evaluate(c('QH QD 4S 4C 9H 2D 3D')).category).toBe('twoPair');
    expect(evaluate(c('QH QD 4S 8C 9H 2D 3D')).category).toBe('pair');
    expect(evaluate(c('AH JD 4S 8C 9H 2D 3D')).category).toBe('high');
  });

  it('vergleicht Kicker und die Ass-Fünf-Straße richtig', () => {
    const wheel = evaluate(c('AH 2D 3S 4C 5H 9D 9C'));
    const six = evaluate(c('2D 3S 4C 5H 6H 9D 9C'));
    expect(six.score).toBeGreaterThan(wheel.score);
    const akicker = evaluate(c('QH QD AH 8C 4S 2D 3C'));
    const kkicker = evaluate(c('QS QC KH 8D 4H 2C 3H'));
    expect(akicker.score).toBeGreaterThan(kkicker.score);
    expect(describeHand(evaluate(c('KH KD KS 7C 7H 2D 3D')))).toBe('Full House, Könige über Siebenen');
    expect(describeHand(wheel)).toBe('Straße bis 5');
  });

  it('kürzt Starthände', () => {
    expect(startingHand(c('AH KH'))).toBe('AKs');
    expect(startingHand(c('10D 9C'))).toBe('T9o');
    expect(startingHand(c('7S 7D'))).toBe('77');
  });
});

describe('Mathematik', () => {
  it('Asse gewinnen heads-up rund 85 %', () => {
    const eq = equity(c('AH AD'), [], 1, 3000, seeded(3));
    expect(eq.win).toBeGreaterThan(0.8);
    expect(eq.win).toBeLessThan(0.9);
  });

  it('zählt Outs für einen Flush-Draw', () => {
    // Herz-Flush-Draw: 9 Herz übrig; Paarungen von A und K kommen dazu
    expect(outs(c('AH KH'), c('7H 2H 9C'))).toBeGreaterThanOrEqual(9);
  });

  it('empfiehlt Folden bei schlechten Pot Odds', () => {
    expect(advise(0.15, 100, 100, 1).advice).toBe('fold');
    expect(advise(0.4, 20, 200, 1).advice).toBe('call');
  });
});

describe('Spielablauf', () => {
  const players = ['a', 'b', 'c'];

  it('setzt Blinds und gibt jedem zwei Karten', () => {
    const s = startTournament(createTable(players, { startChips: 1000 }), seeded(1), 0);
    expect(s.phase).toBe('preflop');
    expect(s.seats.every((x) => x.cards.length === 2)).toBe(true);
    expect(potSize(s)).toBe(30);
    expect(total(s)).toBe(3000);
    // Am Zug ist links vom Big Blind
    expect(s.turn).not.toBeNull();
  });

  it('wer allein übrig bleibt, gewinnt den Pot ohne Showdown', () => {
    let s = startTournament(createTable(players, { startChips: 1000 }), seeded(2), 0);
    s = act(s, s.turn!, { type: 'fold' }, seeded(2), 1);
    s = act(s, s.turn!, { type: 'fold' }, seeded(2), 2);
    expect(s.phase).toBe('done');
    const rec = s.history[0];
    expect(rec.showdown).toBe(false);
    expect(total(s)).toBe(3000);
    expect(rec.seats.reduce((n, x) => n + x.delta, 0)).toBe(0);
  });

  it('spielt eine Hand bis zum Showdown durch', () => {
    let s = startTournament(createTable(['a', 'b'], { startChips: 1000 }), seeded(4), 0);
    let guard = 0;
    while (s.phase !== 'done' && s.phase !== 'over' && guard++ < 20) {
      const l = legalOf(s, s.turn!)!;
      s = act(s, s.turn!, l.canCheck ? { type: 'check' } : { type: 'call' }, seeded(4), guard);
    }
    expect(s.phase).toBe('done');
    expect(s.board).toHaveLength(5);
    expect(s.history[0].showdown).toBe(true);
    expect(total(s)).toBe(2000);
  });

  it('Side-Pot: der kurze Stack kann nur seinen Teil gewinnen', () => {
    let s = createTable(['a', 'b', 'c'], { startChips: 1000 });
    s = { ...s, seats: s.seats.map((x, i) => ({ ...x, chips: i === 0 ? 100 : 1000 })) };
    s = startTournament(s, seeded(7), 0);
    // Alle gehen All-in bzw. mit
    let guard = 0;
    while (s.phase === 'preflop' && guard++ < 10) {
      const l = legalOf(s, s.turn!)!;
      s = act(s, s.turn!, l.canRaise ? { type: 'raise', to: l.maxTo } : { type: 'call' }, seeded(7), guard);
    }
    expect(['done', 'over']).toContain(s.phase);
    expect(total(s)).toBe(2100);
    const rec = s.history[0];
    const shortWon = rec.seats.find((x) => x.uid === 'a')!.won;
    expect(shortWon).toBeLessThanOrEqual(300);
  });

  it('Side-Pot mit festen Karten: Hauptpot an den kurzen Stack, Nebenpot an den Zweitbesten', () => {
    let s = createTable(['a', 'b', 'c'], { startChips: 1000 });
    s = { ...s, seats: s.seats.map((x, i) => ({ ...x, chips: i === 0 ? 100 : 1000 })) };
    s = startTournament(s, seeded(7), 0);
    const hole: Record<string, string[]> = { a: c('AH AD'), b: c('KH KD'), c: c('QH QD') };
    const used = new Set(Object.values(hole).flat());
    const board = c('2C 7S 9D 3H 4C');
    const rest = s.deck.filter((k) => !used.has(k) && !board.includes(k));
    s = { ...s, seats: s.seats.map((x) => ({ ...x, cards: hole[x.uid] })), deck: [...board.slice(0, 3), ...board.slice(3), ...rest] };
    let guard = 0;
    while (s.phase === 'preflop' && guard++ < 10) {
      const l = legalOf(s, s.turn!)!;
      s = act(s, s.turn!, l.canRaise ? { type: 'raise', to: l.maxTo } : { type: 'call' }, seeded(7), guard);
    }
    const rec = s.history[0];
    expect(rec.board).toEqual(board);
    expect(rec.seats.find((x) => x.uid === 'a')!.won).toBe(300);
    expect(rec.seats.find((x) => x.uid === 'b')!.won).toBe(1800);
    expect(rec.seats.find((x) => x.uid === 'c')!.won).toBe(0);
    expect(s.seats.find((x) => x.uid === 'c')!.place).toBe(3);
    expect(rec.seats.find((x) => x.uid === 'a')!.allInEquity).toBeGreaterThan(0.5);
  });

  it('Mindesterhöhung wird geprüft', () => {
    const s = startTournament(createTable(players, { startChips: 1000 }), seeded(1), 0);
    expect(() => act(s, s.turn!, { type: 'raise', to: 25 })).toThrow();
  });

  it('Zeitüberschreitung foldet bzw. schiebt, danach kommt die nächste Hand', () => {
    let s = startTournament(createTable(players, { startChips: 1000 }), seeded(1), 0);
    expect(() => nudge(s, seeded(1), 1000)).toThrow();
    s = nudge(s, seeded(1), TURN_MS + 1);
    expect(s.seats.some((x) => x.folded)).toBe(true);
  });

  it('Sit & Go läuft mit Bots bis zum Sieger durch, Chips bleiben erhalten', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const rng = seeded(level.length * 11);
      let s = startTournament(createTable(['mensch'], { startChips: 1000, bots: 3, botLevel: level, speed: 'turbo' }), rng, 0);
      // Der Mensch spielt wie ein Bot mittlerer Stärke
      let now = 0;
      let guard = 0;
      while (s.phase !== 'over' && guard++ < 6000) {
        now += 1000;
        if (s.phase === 'done') s = startHand(s, rng, now + NEXT_HAND_SHOWDOWN_MS);
        else s = act(s, s.turn!, botDecision(s, s.turn!, s.seats[s.turn!].bot ? level : 'medium', rng), rng, now);
        expect(total(s)).toBe(4000);
      }
      expect(s.phase).toBe('over');
      const places = s.seats.map((x) => x.place).sort();
      expect(places).toEqual([1, 2, 3, 4]);
    }
  }, 60_000);

  it('öffentliche Ansicht verdeckt Hole Cards', () => {
    const s = startTournament(createTable(players), seeded(1), 0);
    const p = publicPk(s);
    expect(p.deck).toEqual([]);
    expect(p.seats.every((x) => x.cards.every((k) => k === 'X'))).toBe(true);
  });
});
