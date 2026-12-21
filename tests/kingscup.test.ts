import { describe, expect, it } from 'vitest';
import {
  buddyChains,
  buildDeck,
  cardInfo,
  counts,
  createGame,
  type DeckConfig,
  DEFAULT_DECK,
  draw,
  drawRandom,
  drinksWith,
  finish,
  freeSlots,
  glassLevel,
  type KcGame,
  type KcPlayer,
  mulberry32,
  nextSuggestion,
  parseGame,
  reshuffle,
  setPlayers,
  summary,
  undo,
} from '../src/kingscup/engine';
import { EXTRAS } from '../src/kingscup/rules';

const P = (names: string[]): KcPlayer[] => names.map((n, i) => ({ id: `p${i}`, name: n, drinksOn: null }));
const STD_ONLY: DeckConfig = { disabledRanks: [], extras: Object.fromEntries(EXTRAS.map((x) => [x.id, false])), custom: [] };
const game = (deck: DeckConfig = STD_ONLY, seed = 1, names = ['Anna', 'Ben', 'Cem']) => createGame({ players: P(names), aceMode: 'end' }, deck, mulberry32(seed));

/** Platz der ersten offenen Karte mit diesem Wert */
const slotOf = (g: KcGame, rank: string) => g.ring.findIndex((c, i) => c.kind === 'std' && c.rank === rank && !g.drawn.some((d) => d.slot === i));
const play = (g: KcGame, rank: string, input = {}) => finish(draw(g, slotOf(g, rank)), input);

describe('Deck', () => {
  it('hat 52 Standardkarten plus 12 Extras', () => {
    expect(buildDeck(STD_ONLY)).toHaveLength(52);
    expect(buildDeck(DEFAULT_DECK)).toHaveLength(64);
    expect(new Set(buildDeck(DEFAULT_DECK).map((c) => c.id)).size).toBe(64);
  });
  it('lässt Werte abschalten, aber nie Ass und König', () => {
    const d = buildDeck({ ...STD_ONLY, disabledRanks: ['2', '3', '4', 'A', 'K'] });
    expect(d).toHaveLength(40);
    expect(d.filter((c) => c.kind === 'std' && c.rank === 'A')).toHaveLength(4);
    expect(d.filter((c) => c.kind === 'std' && c.rank === 'K')).toHaveLength(4);
  });
  it('legt eigene Karten mit Anzahl dazu und begrenzt sie', () => {
    const d = buildDeck({
      ...STD_ONLY,
      extras: { ...STD_ONLY.extras, wasserfall: true },
      custom: [
        { id: 'a', title: 'Hut', text: 'Setz einen Hut auf.', count: 2 },
        { id: 'b', title: 'Zu viel', text: 'x', count: 9 },
        { id: 'c', title: '', text: 'leer', count: 1 },
      ],
    });
    expect(d).toHaveLength(52 + 1 + 2 + 4);
  });
  it('mischt mit Seed gleich, mit anderem Seed anders', () => {
    expect(game(STD_ONLY, 7).ring).toEqual(game(STD_ONLY, 7).ring);
    expect(game(STD_ONLY, 7).ring).not.toEqual(game(STD_ONLY, 8).ring);
  });
  it('prüft Personen', () => {
    expect(() => game(STD_ONLY, 1, ['Anna'])).toThrow();
    expect(() => game(STD_ONLY, 1, ['Anna', ' anna '])).toThrow();
    expect(() => game(STD_ONLY, 1, Array.from({ length: 17 }, (_, i) => `P${i}`))).toThrow();
  });
});

describe('Ziehen', () => {
  it('verbietet doppeltes Ziehen und Ziehen bei offener Karte', () => {
    const g = draw(game(), 0);
    expect(() => draw(g, 1)).toThrow();
    const g2 = finish(g);
    expect(() => draw(g2, 0)).toThrow();
    expect(g2.turn).toBe(1);
  });
  it('gibt den Zug im Uhrzeigersinn weiter', () => {
    let g = game();
    for (let i = 0; i < 4; i++) g = finish(drawRandom(g, mulberry32(i)));
    expect(g.turn).toBe(1);
    expect(g.drawn.map((d) => d.by)).toEqual(['p0', 'p1', 'p2', 'p0']);
  });
  it('füllt das Glas mit Königen und exed beim vierten', () => {
    let g = game();
    expect(glassLevel(g)).toBe(0);
    for (let k = 1; k <= 3; k++) {
      g = play(g, 'K');
      expect(glassLevel(g)).toBe(k);
    }
    g = draw(g, slotOf(g, 'K'));
    expect(glassLevel(g)).toBe('drunk');
    expect(cardInfo(g, g.drawn.at(-1)!).title).toBe('Ex das Glas!');
    g = finish(g);
    expect(g.over).toBe(false);
    expect(summary(g).glassBy).toBe('p0');
  });
  it('endet genau beim vierten Ass', () => {
    let g = game();
    for (let a = 1; a <= 3; a++) {
      g = play(g, 'A', { ruleText: `Regel ${a}` });
      expect(g.over).toBe(false);
    }
    expect(counts(g).activeRules.map((r) => r.text)).toEqual(['Regel 1', 'Regel 2', 'Regel 3']);
    g = draw(g, slotOf(g, 'A'));
    expect(cardInfo(g, g.drawn.at(-1)!).kicker).toBe('Viertes Ass · Spielende');
    g = finish(g, { ruleText: 'zählt nicht' });
    expect(g.over).toBe(true);
    expect(g.drawn.at(-1)!.ruleText).toBeUndefined();
    expect(() => drawRandom(g, Math.random)).toThrow();
    expect(summary(g).lastAceBy).toBe('p0');
  });
  it('lässt im Modus „nächstes Ass“ nur die neueste Regel gelten', () => {
    let g = createGame({ players: P(['A', 'B']), aceMode: 'next' }, STD_ONLY, mulberry32(3));
    g = play(g, 'A', { ruleText: 'Eins' });
    g = play(g, 'A', { ruleText: 'Zwei' });
    expect(counts(g).activeRules.map((r) => r.text)).toEqual(['Zwei']);
    g = play(g, 'A');
    expect(counts(g).activeRules).toEqual([]);
  });
  it('nennt markierte Personen bei Bube und Dame', () => {
    const players = P(['Max', 'Lea', 'Tim']);
    players[0].drinksOn = 'J';
    players[2].drinksOn = 'J';
    players[1].drinksOn = 'Q';
    let g = createGame({ players, aceMode: 'end' }, STD_ONLY, mulberry32(1));
    g = draw(g, slotOf(g, 'J'));
    expect(cardInfo(g, g.drawn.at(-1)!).text).toBe('Prost: Max, Tim');
  });
});

describe('Trinkbuddies', () => {
  it('speichert die Acht und bildet Ketten', () => {
    let g = game(STD_ONLY, 1, ['A', 'B', 'C', 'D']);
    g = play(g, '8', { picked: ['p1'] }); // p0 → p1
    g = play(g, '8', { picked: ['p2'] }); // p1 → p2
    g = play(g, '8', {}); // ohne Wahl kein Buddy
    expect(g.buddies).toEqual([
      ['p0', 'p1'],
      ['p1', 'p2'],
    ]);
    expect(buddyChains(g)).toEqual([['p0', 'p1', 'p2']]);
    expect(drinksWith(g, 'p0')).toEqual(['p1', 'p2']);
  });
  it('kommt mit Kreisen ohne Endlosschleife zurecht', () => {
    const g = { ...game(STD_ONLY, 1, ['A', 'B', 'C']), buddies: [['p0', 'p1'], ['p1', 'p2'], ['p2', 'p0']] as [string, string][] };
    expect(buddyChains(g)).toEqual([['p0', 'p1', 'p2']]);
    expect(drinksWith(g, 'p1').sort()).toEqual(['p0', 'p2']);
  });
  it('ignoriert die ziehende Person als eigene Wahl', () => {
    let g = game();
    g = play(g, '8', { picked: ['p0'] });
    expect(g.buddies).toEqual([]);
  });
});

describe('Rückgängig', () => {
  it('stellt Ass, König und Acht komplett wieder her', () => {
    let g = game();
    g = play(g, 'K');
    const before = g;
    for (const [rank, input] of [
      ['A', { ruleText: 'Keine Namen' }],
      ['K', {}],
      ['8', { picked: ['p0'] }],
    ] as const) {
      const after = play(before, rank, input);
      const back = undo(after);
      expect(back.drawn).toEqual(before.drawn);
      expect(back.turn).toBe(before.turn);
      expect(back.buddies).toEqual(before.buddies);
      expect(counts(back)).toEqual(counts(before));
      expect(freeSlots(back)).toEqual(freeSlots(before));
    }
  });
  it('legt eine offene Karte zurück', () => {
    const g = game();
    const back = undo(draw(g, 3));
    expect(back.current).toBeNull();
    expect(back.drawn).toEqual([]);
    expect(() => undo(back)).toThrow();
  });
});

describe('Personen ändern', () => {
  it('lässt die Person am Zug dran und rückt nach, wenn sie fehlt', () => {
    let g = game(STD_ONLY, 1, ['A', 'B', 'C', 'D']);
    g = finish(draw(g, 0)); // B ist dran
    const g1 = setPlayers(g, [...g.players, { id: 'p9', name: 'E', drinksOn: null }]);
    expect(g1.players[g1.turn].name).toBe('B');
    const g2 = setPlayers(g, g.players.filter((p) => p.id !== 'p1'));
    expect(g2.players[g2.turn].name).toBe('C');
    // letzte Person entfernt, die gerade dran ist: weiter bei der ersten
    const g3 = { ...g, turn: 3 };
    const g4 = setPlayers(g3, g3.players.slice(0, 3));
    expect(g4.players[g4.turn].name).toBe('A');
  });
  it('entfernt Buddies entfernter Personen', () => {
    const g = { ...game(STD_ONLY, 1, ['A', 'B', 'C']), buddies: [['p0', 'p1'], ['p1', 'p2']] as [string, string][] };
    expect(setPlayers(g, g.players.filter((p) => p.id !== 'p2')).buddies).toEqual([['p0', 'p1']]);
  });
});

describe('Sonstiges', () => {
  it('wiederholt Vorschläge nicht, solange der Vorrat reicht', () => {
    let g = game();
    const seen: number[] = [];
    const rng = mulberry32(5);
    for (let i = 0; i < 5; i++) {
      let idx: number;
      [g, idx] = nextSuggestion(g, 'never', 5, rng);
      seen.push(idx);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
    const [, again] = nextSuggestion(g, 'never', 5, rng);
    expect(again).toBeGreaterThanOrEqual(0);
  });
  it('mischt nur die offenen Plätze neu', () => {
    let g = game();
    g = finish(draw(g, 5));
    const r = reshuffle(g, mulberry32(9));
    expect(r.ring[5]).toEqual(g.ring[5]);
    expect(r.ring).not.toEqual(g.ring);
    expect([...r.ring].map((c) => c.id).sort()).toEqual([...g.ring].map((c) => c.id).sort());
  });
  it('übersteht den Weg über JSON', () => {
    let g = game(DEFAULT_DECK);
    g = draw(finish(draw(g, 2)), 4);
    const back = parseGame(JSON.parse(JSON.stringify(g)));
    expect(back).toEqual(g);
    expect(parseGame({ version: 2 })).toBeNull();
    expect(parseGame('kaputt')).toBeNull();
  });
});
