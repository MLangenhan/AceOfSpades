import { describe, expect, it } from 'vitest';
import {
  act,
  blindsAt,
  buildDeck,
  createTable,
  DEFAULT_QP_SETTINGS,
  guess,
  legalOf,
  normalizeCustom,
  nextQuestion,
  nudge,
  publicQp,
  reveal,
  QP_CATALOG,
  type QpQuestion,
  type QpState,
  qpRoundAchievements,
  startGame,
} from '@quizpoker';

const q = (id: string, answer: number): QpQuestion => ({ id, text: `Frage ${id}`, answer, unit: '', category: 'Test', hints: ['H1', 'H2'] });
const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};
const total = (s: QpState) => s.seats.reduce((n, x) => n + x.chips + x.committed, 0);

/** Spiel mit festen Fragen, Button auf Platz 0 (Startwert 0.0 → button = n-1, startRound rückt auf 0) */
function game(players = ['a', 'b', 'c'], answers = [100, 200, 300, 400, 500], settings = {}) {
  const deck = answers.map((a, i) => q(`t${i}`, a));
  return startGame(createTable(players, settings), deck, seq([0]), 0);
}

/** Alle checken bzw. callen, bis die Runde vorbei ist */
function callDown(s: QpState): QpState {
  let n = 0;
  while ((s.phase === 'bet' || s.phase === 'reveal') && n++ < 100) {
    if (s.phase === 'reveal') {
      s = reveal(s, seq([0]), 0);
      continue;
    }
    const l = legalOf(s, s.turn!)!;
    s = act(s, s.turn!, l.canCheck ? { type: 'check' } : { type: 'call' }, seq([0]), 0);
  }
  return s;
}

describe('Quiz-Poker: Katalog', () => {
  it('hat viele Fragen mit Zahl, Text und zwei Hinweisen, IDs eindeutig', () => {
    expect(QP_CATALOG.length).toBeGreaterThan(200);
    expect(new Set(QP_CATALOG.map((x) => x.id)).size).toBe(QP_CATALOG.length);
    expect(new Set(QP_CATALOG.map((x) => x.text)).size).toBe(QP_CATALOG.length);
    for (const x of QP_CATALOG) {
      expect(Number.isFinite(x.answer)).toBe(true);
      expect(x.text.endsWith('?')).toBe(true);
      expect(x.hints[0].length).toBeGreaterThan(3);
      expect(x.hints[1].length).toBeGreaterThan(3);
    }
  });

  it('nur Antworten über 200, Runden immer mit Angabe worauf', () => {
    for (const x of QP_CATALOG) {
      expect(Math.abs(x.answer), x.text).toBeGreaterThan(200);
      if (/gerundet|runden/i.test(x.text)) expect(x.text).toMatch(/auf (ganze|eine|zwei|Hundert|Tausend|Zehn)/);
    }
  });

  it('prüft eigene Fragen', () => {
    expect(normalizeCustom({ text: 'Wie viele?', answer: 7, unit: 'Stück', hints: ['a'] }, 0)).toMatchObject({ id: 'c1', answer: 7, hints: ['a', 'Kein weiterer Hinweis.'] });
    expect(normalizeCustom({ text: '', answer: 3 }, 0)).toBeNull();
    expect(normalizeCustom({ text: 'x?', answer: 'drei' }, 0)).toBeNull();
  });

  it('mischt je nach Quelle', () => {
    const custom = [q('c1', 1), q('c2', 2)];
    expect(buildDeck({ ...DEFAULT_QP_SETTINGS, source: 'eigene' }, QP_CATALOG, custom).length).toBe(2);
    expect(buildDeck({ ...DEFAULT_QP_SETTINGS, source: 'gemischt' }, QP_CATALOG, custom).length).toBe(QP_CATALOG.length + 2);
    expect(buildDeck(DEFAULT_QP_SETTINGS, QP_CATALOG, custom).length).toBe(QP_CATALOG.length);
  });
});

describe('Quiz-Poker: Ablauf', () => {
  it('Blinds aus den Startcoins', () => {
    expect(blindsAt(0, 10000)).toEqual([100, 200]);
    expect(blindsAt(1, 10000)).toEqual([150, 300]);
    expect(blindsAt(0, 5000)).toEqual([50, 100]);
    const [, bb] = blindsAt(20, 10000);
    expect(bb).toBeGreaterThan(10000);
  });

  it('startet mit Blinds und Tipp-Phase, Tipps bleiben geheim', () => {
    const s = game();
    expect(s.phase).toBe('guess');
    expect(s.round).toBe(1);
    expect(s.seats.map((x) => x.committed)).toEqual([0, 100, 200]);
    expect(s.question?.answer).toBeNull();
    expect(s.question?.hints).toEqual([]);
    const g = guess(s, 0, 123, seq([0]), 0);
    expect(g.seats[0].guessed).toBe(true);
    expect(publicQp(g).seats[0].guess).toBeNull();
    expect(publicQp(g).current).toBeNull();
  });

  it('nach allen Tipps: Setzrunden mit Hinweisen, dann Antwort, dann Showdown', () => {
    let s = game();
    s = guess(s, 0, 90, seq([0]), 0);
    s = guess(s, 1, 150, seq([0]), 0);
    s = guess(s, 2, 1000, seq([0]), 0);
    expect(s.phase).toBe('bet');
    expect(s.turn).toBe(0); // nach dem Big Blind
    const stages: number[] = [];
    let n = 0;
    while ((s.phase === 'bet' || s.phase === 'reveal') && n++ < 50) {
      if (s.phase === 'reveal') {
        // Ohne den Gastgeber geht es nicht weiter
        expect(() => nudge(s, seq([0]), 1e12)).toThrow();
        s = reveal(s, seq([0]), 0);
        continue;
      }
      if (!stages.includes(s.stage)) stages.push(s.stage);
      if (s.stage === 1) expect(s.question?.hints).toEqual(['H1']);
      if (s.stage === 3) expect(s.question?.answer).toBe(100);
      const l = legalOf(s, s.turn!)!;
      s = act(s, s.turn!, l.canCheck ? { type: 'check' } : { type: 'call' }, seq([0]), 0);
    }
    expect(stages).toEqual([0, 1, 2, 3]);
    expect(s.phase).toBe('done');
    const rec = s.history[0];
    expect(rec.showdown).toBe(true);
    expect(rec.pots).toEqual([{ amount: 600, winners: ['a'] }]);
    expect(s.seats.map((x) => x.chips)).toEqual([10400, 9800, 9800]);
    expect(rec.seats.find((x) => x.uid === 'a')).toMatchObject({ best: true, wonShowdown: true, guess: 90 });
  });

  it('wer nicht tippt, ist nach Ablauf der Zeit raus aus der Runde', () => {
    let s = game();
    s = guess(s, 1, 150, seq([0]), 0);
    s = guess(s, 2, 1000, seq([0]), 0);
    expect(() => nudge(s, seq([0]), 1000)).toThrow();
    s = nudge(s, seq([0]), 45_000);
    expect(s.phase).toBe('bet');
    expect(s.seats[0].folded).toBe(true);
  });

  it('alle anderen steigen aus: Pot ohne Showdown, Tipps danach trotzdem offen', () => {
    let s = game();
    for (const [i, v] of [[0, 1], [1, 2], [2, 3]]) s = guess(s, i, v, seq([0]), 0);
    s = act(s, 0, { type: 'raise', to: 1000 }, seq([0]), 0);
    s = act(s, 1, { type: 'fold' }, seq([0]), 0);
    s = act(s, 2, { type: 'fold' }, seq([0]), 0);
    expect(s.phase).toBe('done');
    const rec = s.history[0];
    expect(rec.showdown).toBe(false);
    expect(rec.seats.find((x) => x.uid === 'a')!.won).toBe(1300);
    const pub = publicQp(s).history[0];
    // Nach der Auflösung sind alle Tipps offen
    expect(pub.seats.map((x) => x.guess)).toEqual([1, 2, 3]);
    // Die Antwort wird trotzdem gezeigt
    expect(s.question?.answer).toBe(100);
  });

  it('Gleichstand: Pot wird geteilt', () => {
    let s = game(['a', 'b'], [100]);
    s = guess(s, 0, 90, seq([0]), 0);
    s = guess(s, 1, 110, seq([0]), 0);
    s = callDown(s);
    expect(s.history[0].pots[0].winners.sort()).toEqual(['a', 'b']);
    expect(s.seats[0].chips + s.seats[1].chips).toBe(20000);
  });

  it('Nebenpot: kurzer Stack kann nur seinen Anteil gewinnen', () => {
    let s = game(['a', 'b', 'c'], [100, 100]);
    // a hat wenig Coins
    s = { ...s, seats: s.seats.map((x, i) => (i === 0 ? { ...x, chips: 300, startChips: 300 } : x)) };
    for (const [i, v] of [[0, 100], [1, 120], [2, 500]]) s = guess(s, i, v, seq([0]), 0);
    s = act(s, 0, { type: 'raise', to: 300 }, seq([0]), 0); // a All-in
    s = act(s, 1, { type: 'raise', to: 2000 }, seq([0]), 0);
    s = act(s, 2, { type: 'call' }, seq([0]), 0);
    s = callDown(s);
    expect(s.phase).toBe('done');
    const a = s.history[0].seats.find((x) => x.uid === 'a')!;
    const b = s.history[0].seats.find((x) => x.uid === 'b')!;
    expect(a.won).toBe(900);
    expect(b.won).toBe(3400);
    expect(total(s)).toBe(300 + 20000);
  });

  it('feste Fragenanzahl: nach der letzten Frage ist Schluss, Plätze nach Coins', () => {
    const answers = Array.from({ length: 12 }, (_, i) => (i + 1) * 100);
    let s = game(['a', 'b', 'c'], answers, { end: 'questions', questions: 10 });
    for (let r = 0; r < 10; r++) {
      for (let i = 0; i < 3; i++) s = guess(s, i, i === 2 ? s.history.length * 100 + 100 : 5, seq([0]), 0);
      s = callDown(s);
      if (s.phase === 'done') s = nextQuestion(s, seq([0]), 1e9);
    }
    expect(s.phase).toBe('over');
    expect(s.round).toBe(10);
    expect(s.seats.find((x) => x.uid === 'c')!.place).toBe(1);
    expect(s.seats.map((x) => x.place).sort()).toEqual([1, 2, 3]);
  });

  it('K.-o.-Modus: ein Turnier bis zum Ende, Coins bleiben erhalten', () => {
    const deck = Array.from({ length: 300 }, (_, i) => q(`r${i}`, (i * 37) % 1000));
    let s = startGame(createTable(['a', 'b', 'c', 'd'], { startCoins: 5000 }), deck, seq([0.3]), 0);
    let rnd = 7;
    const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    let steps = 0;
    while (s.phase !== 'over' && steps++ < 20000) {
      if (s.phase === 'guess') {
        const i = s.seats.findIndex((x) => !x.out && !x.guessed);
        s = guess(s, i, Math.round(r() * 1000), r, 0);
      } else if (s.phase === 'bet') {
        const l = legalOf(s, s.turn!)!;
        const x = r();
        s = act(s, s.turn!, x < 0.15 ? { type: 'fold' } : x < 0.35 && l.canRaise ? { type: 'raise', to: l.maxTo } : l.canCheck ? { type: 'check' } : { type: 'call' }, r, 0);
      } else if (s.phase === 'reveal') s = reveal(s, r, 0);
      else if (s.phase === 'done') s = nextQuestion(s, r, 1e12);
      expect(total(s)).toBe(20000);
    }
    expect(s.phase).toBe('over');
    expect(s.seats.map((x) => x.place).sort()).toEqual([1, 2, 3, 4]);
    expect(s.seats.find((x) => x.place === 1)!.chips).toBe(20000);
  });

  it('Erfolge: Volltreffer, bester Tipp, Bluff', () => {
    let s = game(['a', 'b'], [100]);
    s = guess(s, 0, 100, seq([0]), 0);
    s = guess(s, 1, 500, seq([0]), 0);
    s = callDown(s);
    const r = s.history[0];
    const ach = qpRoundAchievements(s, r, 'a', { qp_rounds: 1, qp_wins: 0, qp_streak: 1 }, { humans: 2, wonGame: false });
    expect(ach).toEqual(expect.arrayContaining(['qp_ersteFrage', 'qp_pot', 'qp_besterTipp', 'qp_exakt', 'qp_nahDran']));

    let t = game(['a', 'b'], [100]);
    t = guess(t, 0, 900, seq([0]), 0);
    t = guess(t, 1, 100, seq([0]), 0);
    // heads-up: Button a ist Small Blind und zuerst dran
    t = act(t, 0, { type: 'raise', to: 3000 }, seq([0]), 0);
    t = act(t, 1, { type: 'fold' }, seq([0]), 0);
    const ach2 = qpRoundAchievements(t, t.history[0], 'a', { qp_rounds: 1, qp_wins: 0, qp_streak: 0 }, { humans: 2, wonGame: false });
    expect(ach2).toContain('qp_bluff');
  });
});

describe('Quiz-Poker: Zeitablauf', () => {
  it('tippt niemand, bekommen alle ihre Blinds zurück und es geht weiter', () => {
    const s = game();
    const before = total(s);
    const t = nudge(s, seq([0]), s.guessSince + s.settings.guessSeconds * 1000);
    expect(t.phase).toBe('done');
    expect(total(t)).toBe(before);
    expect(t.seats.every((x) => x.chips === x.startChips + 0 || x.chips === 10000)).toBe(true);
    expect(() => nudge(t, seq([0]), t.roundEndedAt + 1e9)).toThrow();
    const u = nextQuestion(t, seq([0]), t.roundEndedAt + 10_000);
    expect(u.phase).toBe('guess');
    expect(u.round).toBe(2);
  });
});
