// King's Cup: reine Spiel-Logik ohne React und ohne DOM. Der Zustand ist reines JSON.
// Zufall kommt immer als Parameter (rng), damit Tests mit festem Seed laufen.

import {
  ACES_TO_END,
  type AceMode,
  type CardInfo,
  EXTRA_COPIES,
  EXTRAS,
  extraById,
  KINGS_TO_EMPTY,
  LOCKED_RANKS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAME_MAX,
  type Rank,
  RANKS,
  stdInfo,
  type Suit,
  SUITS,
  CUSTOM_COUNT_MAX,
  CUSTOM_TEXT_MAX,
  CUSTOM_TITLE_MAX,
} from './rules';

export type { Rank, Suit, AceMode };
export type Rng = () => number;

export type KcCard = { kind: 'std'; id: string; rank: Rank; suit: Suit } | { kind: 'extra'; id: string; extraId: string } | { kind: 'custom'; id: string; customId: string };

export interface KcPlayer {
  id: string;
  name: string;
  drinksOn: 'J' | 'Q' | null;
}
export interface KcRule {
  ace: number;
  by: string;
  text: string;
  /** Im Modus „bis zum nächsten Ass“ von einem neueren Ass abgelöst */
  superseded?: boolean;
}
export interface KcDraw {
  slot: number;
  card: KcCard;
  by: string;
  ruleText?: string;
  picked?: string[];
}
export interface CustomCard {
  id: string;
  title: string;
  text: string;
  count: number;
}
export interface KcSetup {
  players: KcPlayer[];
  aceMode: AceMode;
}
export interface DeckConfig {
  /** abgeschaltete Standardwerte (Ass und König werden ignoriert) */
  disabledRanks: Rank[];
  /** Extra-Karten an/aus; fehlt ein Eintrag, ist die Karte an */
  extras: Record<string, boolean>;
  custom: CustomCard[];
}

export interface KcGame {
  version: 1;
  players: KcPlayer[];
  aceMode: AceMode;
  ring: KcCard[];
  drawn: KcDraw[];
  turn: number;
  current: number | null;
  buddies: [string, string][];
  usedContent: Record<string, number[]>;
  over: boolean;
  /** Eigene Karten, wie sie bei Spielbeginn waren (falls sie später gelöscht werden) */
  customs: Omit<CustomCard, 'count'>[];
  /** Stand vor dem letzten Zug (ein Schritt Rückgängig) */
  prev?: Omit<KcGame, 'prev'> | null;
  /** Zustand der Werkzeuge in der offenen Karte (gewählte Personen, Trivia, Vorschläge …), damit alle Handys dasselbe sehen */
  cardUi?: CardUi | null;
}

export type CardUi = Record<string, unknown>;

export const DEFAULT_DECK: DeckConfig = { disabledRanks: [], extras: {}, custom: [] };

// ---------------------------------------------------------------------------------------------
// Zufall

/** Kleine Zufallsquelle mit Seed (für Tests und reproduzierbare Partien) */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(list: T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------------------------------
// Personen und Deck

export const normName = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
export const sameName = (a: string, b: string) => normName(a).toLocaleLowerCase('de') === normName(b).toLocaleLowerCase('de');

export function validatePlayers(players: KcPlayer[]) {
  if (players.length < MIN_PLAYERS) throw new Error(`Mindestens ${MIN_PLAYERS} Personen`);
  if (players.length > MAX_PLAYERS) throw new Error(`Höchstens ${MAX_PLAYERS} Personen`);
  for (const p of players) if (!normName(p.name)) throw new Error('Jede Person braucht einen Namen');
  for (let i = 0; i < players.length; i++)
    for (let j = i + 1; j < players.length; j++) if (sameName(players[i].name, players[j].name)) throw new Error(`„${normName(players[i].name)}“ gibt es schon`);
  if (new Set(players.map((p) => p.id)).size !== players.length) throw new Error('Doppelte Personen');
}

export function cleanCustom(c: CustomCard): CustomCard {
  return {
    id: c.id,
    title: c.title.trim().slice(0, CUSTOM_TITLE_MAX),
    text: c.text.trim().slice(0, CUSTOM_TEXT_MAX),
    count: Math.max(1, Math.min(CUSTOM_COUNT_MAX, Math.round(c.count) || 1)),
  };
}

export const activeRanks = (deck: DeckConfig) => RANKS.filter((r) => LOCKED_RANKS.includes(r) || !deck.disabledRanks.includes(r));
export const activeExtras = (deck: DeckConfig) => EXTRAS.filter((x) => deck.extras[x.id] !== false).map((x) => x.id);

/** Alle Karten des Decks in fester Reihenfolge (noch ungemischt) */
export function buildDeck(deck: DeckConfig): KcCard[] {
  const cards: KcCard[] = [];
  for (const rank of activeRanks(deck)) for (const suit of SUITS) cards.push({ kind: 'std', id: `${rank}${suit}`, rank, suit });
  for (const extraId of activeExtras(deck)) for (let n = 0; n < EXTRA_COPIES; n++) cards.push({ kind: 'extra', id: `x:${extraId}:${n}`, extraId });
  for (const c of deck.custom.map(cleanCustom)) {
    if (!c.title || !c.text) continue;
    for (let n = 0; n < c.count; n++) cards.push({ kind: 'custom', id: `c:${c.id}:${n}`, customId: c.id });
  }
  return cards;
}

export const deckSize = (deck: DeckConfig) => buildDeck(deck).length;

export function createGame(setup: KcSetup, deck: DeckConfig, rng: Rng): KcGame {
  const players = setup.players.map((p) => ({ ...p, name: normName(p.name) }));
  validatePlayers(players);
  return {
    version: 1,
    players,
    aceMode: setup.aceMode,
    ring: shuffle(buildDeck(deck), rng),
    drawn: [],
    turn: 0,
    current: null,
    cardUi: null,
    buddies: [],
    usedContent: {},
    over: false,
    customs: deck.custom.map(cleanCustom).map(({ id, title, text }) => ({ id, title, text })),
    prev: null,
  };
}

/** Gleiche Personen und Einstellungen, neues Deck */
export function newRound(game: KcGame, deck: DeckConfig, rng: Rng): KcGame {
  return createGame({ players: game.players, aceMode: game.aceMode }, deck, rng);
}

// ---------------------------------------------------------------------------------------------
// Züge

const snapshot = (g: KcGame): Omit<KcGame, 'prev'> => {
  const { prev: _prev, ...rest } = g;
  void _prev;
  return rest;
};

export const isDrawn = (game: KcGame, slot: number) => game.drawn.some((d) => d.slot === slot);
export const freeSlots = (game: KcGame) => game.ring.map((_, i) => i).filter((i) => !isDrawn(game, i));
export const currentPlayer = (game: KcGame) => game.players[game.turn];
export const nextIndex = (game: KcGame, from = game.turn) => (from + 1) % game.players.length;
export const nextPlayer = (game: KcGame) => game.players[nextIndex(game)];
export const playerById = (game: KcGame, id: string) => game.players.find((p) => p.id === id);
export const nameOf = (game: KcGame, id: string) => playerById(game, id)?.name ?? '–';

export function draw(game: KcGame, slot: number): KcGame {
  if (game.over) throw new Error('Das Spiel ist vorbei');
  if (game.current !== null) throw new Error('Erst die offene Karte abschließen');
  if (!Number.isInteger(slot) || slot < 0 || slot >= game.ring.length) throw new Error('Diesen Platz gibt es nicht');
  if (isDrawn(game, slot)) throw new Error('Diese Karte ist schon gezogen');
  return {
    ...game,
    prev: snapshot(game),
    cardUi: {},
    current: slot,
    drawn: [...game.drawn, { slot, card: game.ring[slot], by: currentPlayer(game).id }],
  };
}

/** Zufällige noch verdeckte Karte ziehen („Karte ziehen“) */
export function drawRandom(game: KcGame, rng: Rng): KcGame {
  const free = freeSlots(game);
  if (!free.length) throw new Error('Keine Karten mehr im Ring');
  return draw(game, free[Math.floor(rng() * free.length)]);
}

export interface FinishInput {
  ruleText?: string;
  picked?: string[];
}

/** Offene Karte abschließen: Eingaben speichern, Zug weitergeben, beim vierten Ass Spielende */
export function finish(game: KcGame, input: FinishInput = {}): KcGame {
  if (game.current === null) throw new Error('Keine Karte offen');
  const drawn = [...game.drawn];
  const last = { ...drawn[drawn.length - 1] };
  const card = last.card;
  const picked = (input.picked ?? []).filter((id) => id !== last.by && playerById(game, id));
  if (picked.length) last.picked = [...new Set(picked)];
  const isAce = card.kind === 'std' && card.rank === 'A';
  const aceNo = countRank(drawn, 'A');
  if (isAce && aceNo < ACES_TO_END) {
    const text = (input.ruleText ?? '').trim().slice(0, 140);
    if (text) last.ruleText = text;
  }
  drawn[drawn.length - 1] = last;
  let buddies = game.buddies;
  if (card.kind === 'std' && card.rank === '8' && last.picked?.[0]) {
    const pair: [string, string] = [last.by, last.picked[0]];
    if (!buddies.some(([a, b]) => a === pair[0] && b === pair[1])) buddies = [...buddies, pair];
  }
  const over = isAce && aceNo >= ACES_TO_END;
  return { ...game, drawn, buddies, current: null, cardUi: null, over, turn: over ? game.turn : nextIndex(game) };
}

/** Werkzeug-Zustand der offenen Karte ändern (ohne offene Karte: unverändert) */
export function patchCardUi(game: KcGame, patch: CardUi): KcGame {
  if (game.current === null) return game;
  return { ...game, cardUi: { ...(game.cardUi ?? {}), ...patch } };
}

/** Nächsten Vorschlag ziehen und als Werkzeug-Zustand ablegen */
export function suggestInto(game: KcGame, key: string, type: string, length: number, rng: Rng): KcGame {
  const [g, idx] = nextSuggestion(game, type, length, rng);
  return patchCardUi(g, { [key]: idx });
}

/** Letzten Zug komplett rückgängig machen (ein Schritt) */
export function undo(game: KcGame): KcGame {
  if (!game.prev) throw new Error('Nichts zum Zurücklegen');
  return { ...game.prev, prev: null };
}
export const canUndo = (game: KcGame) => !!game.prev;

/** Verbleibende Karten neu auf die freien Plätze verteilen */
export function reshuffle(game: KcGame, rng: Rng): KcGame {
  if (game.current !== null) throw new Error('Erst die offene Karte abschließen');
  const free = freeSlots(game);
  const cards = shuffle(
    free.map((i) => game.ring[i]),
    rng,
  );
  const ring = [...game.ring];
  free.forEach((slot, k) => (ring[slot] = cards[k]));
  return { ...game, ring, prev: null };
}

/** Personen während des Spiels ändern. Wer dran war, bleibt dran; sonst rückt die nächste Person nach. */
export function setPlayers(game: KcGame, players: KcPlayer[]): KcGame {
  const list = players.map((p) => ({ ...p, name: normName(p.name) }));
  validatePlayers(list);
  const ids = new Set(list.map((p) => p.id));
  const old = game.players;
  let turn = 0;
  for (let k = 0; k < old.length; k++) {
    const cand = old[(game.turn + k) % old.length];
    if (ids.has(cand.id)) {
      turn = list.findIndex((p) => p.id === cand.id);
      break;
    }
  }
  return { ...game, players: list, turn, buddies: game.buddies.filter(([a, b]) => ids.has(a) && ids.has(b)), prev: null };
}

// ---------------------------------------------------------------------------------------------
// Auswertung

function countRank(drawn: KcDraw[], rank: Rank) {
  return drawn.filter((d) => d.card.kind === 'std' && d.card.rank === rank).length;
}

/** Alle Regeln aus Assen; im Modus „bis zum nächsten Ass“ sind ältere abgelöst */
export function allRules(game: KcGame): KcRule[] {
  const rules: KcRule[] = [];
  let ace = 0;
  let lastAce = 0;
  for (const d of game.drawn) {
    if (d.card.kind !== 'std' || d.card.rank !== 'A') continue;
    ace++;
    lastAce = ace;
    if (d.ruleText) rules.push({ ace, by: d.by, text: d.ruleText });
  }
  if (game.aceMode === 'next') for (const r of rules) r.superseded = r.ace !== lastAce;
  return rules;
}

export function counts(game: KcGame) {
  const aces = countRank(game.drawn, 'A');
  const kings = countRank(game.drawn, 'K');
  return { aces, kings, left: game.ring.length - game.drawn.length, activeRules: allRules(game).filter((r) => !r.superseded) };
}

export function glassLevel(game: KcGame): 0 | 1 | 2 | 3 | 'drunk' {
  const k = countRank(game.drawn, 'K');
  return k >= KINGS_TO_EMPTY ? 'drunk' : (k as 0 | 1 | 2 | 3);
}

/** Wer trinkt mit, wenn diese Person trinkt (Buddies, auch über Ketten) */
export function drinksWith(game: KcGame, id: string): string[] {
  const seen = new Set([id]);
  const out: string[] = [];
  const queue = [id];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const [a, b] of game.buddies)
      if (a === cur && !seen.has(b)) {
        seen.add(b);
        out.push(b);
        queue.push(b);
      }
  }
  return out;
}

/** Trinkbuddy-Ketten als Listen von Personen-IDs; Kreise enden, bevor jemand doppelt käme */
export function buddyChains(game: KcGame): string[][] {
  const edges = game.buddies;
  if (!edges.length) return [];
  const outs = (id: string) => edges.filter(([a]) => a === id).map(([, b]) => b);
  const hasIn = new Set(edges.map(([, b]) => b));
  const covered = new Set<string>();
  const chains: string[][] = [];
  const walk = (path: string[]) => {
    const tail = path[path.length - 1];
    const next = outs(tail).filter((n) => !path.includes(n));
    for (let i = 1; i < path.length; i++) covered.add(`${path[i - 1]}>${path[i]}`);
    // Kante zurück in den Pfad (Kreis) zählt als abgedeckt
    for (const n of outs(tail)) if (path.includes(n)) covered.add(`${tail}>${n}`);
    if (!next.length) {
      if (path.length > 1) chains.push(path);
      return;
    }
    for (const n of next) walk([...path, n]);
  };
  const starts = [...new Set(edges.map(([a]) => a))].filter((a) => !hasIn.has(a));
  for (const s of starts) walk([s]);
  // Reine Kreise haben keinen Anfang: bei der ältesten noch offenen Kante beginnen
  for (const [a, b] of edges) if (!covered.has(`${a}>${b}`)) walk([a]);
  // Teilketten entfernen, die in einer längeren enthalten sind
  const key = (c: string[]) => `|${c.join('|')}|`;
  return chains.filter((c, i) => !chains.some((o, j) => j !== i && o.length > c.length && key(o).includes(key(c))));
}

/** Nächster Vorschlag ohne Wiederholung, solange der Vorrat reicht */
export function nextSuggestion(game: KcGame, type: string, contentLength: number, rng: Rng): [KcGame, number] {
  if (contentLength <= 0) throw new Error('Kein Inhalt');
  let used = (game.usedContent[type] ?? []).filter((i) => i < contentLength);
  if (used.length >= contentLength) used = [];
  const open: number[] = [];
  for (let i = 0; i < contentLength; i++) if (!used.includes(i)) open.push(i);
  const idx = open[Math.floor(rng() * open.length)];
  return [{ ...game, usedContent: { ...game.usedContent, [type]: [...used, idx] } }, idx];
}

/** Texte zur Karte im Spielzusammenhang */
export function cardInfo(game: KcGame, d: KcDraw): CardInfo {
  const c = d.card;
  if (c.kind === 'extra') {
    const x = extraById(c.extraId);
    return { kicker: 'Extra', title: x?.title ?? 'Extra', text: x?.text ?? '', tool: x?.tool ?? null, label: 'Extra' };
  }
  if (c.kind === 'custom') {
    const x = game.customs.find((k) => k.id === c.customId);
    return { kicker: 'Eigene Karte', title: x?.title ?? 'Eigene Karte', text: x?.text ?? '', tool: null, label: 'Eigene' };
  }
  const idx = game.drawn.indexOf(d);
  const upTo = idx >= 0 ? game.drawn.slice(0, idx + 1) : [...game.drawn, d];
  return stdInfo(c.rank, {
    aceNo: countRank(upTo, 'A'),
    kingNo: countRank(upTo, 'K'),
    aceMode: game.aceMode,
    jackNames: game.players.filter((p) => p.drinksOn === 'J').map((p) => p.name),
    queenNames: game.players.filter((p) => p.drinksOn === 'Q').map((p) => p.name),
  });
}

/** Zahlen für den Endscreen */
export function summary(game: KcGame) {
  const by = (rank: Rank) => {
    const m = new Map<string, number>();
    for (const d of game.drawn) if (d.card.kind === 'std' && d.card.rank === rank) m.set(d.by, (m.get(d.by) ?? 0) + 1);
    let best: { id: string; n: number } | null = null;
    for (const [id, n] of m) if (!best || n > best.n) best = { id, n };
    return best;
  };
  const kings = game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'K');
  const aces = game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'A');
  const chains = buddyChains(game);
  const longest = chains.reduce<string[] | null>((a, c) => (!a || c.length > a.length ? c : a), null);
  return {
    drawnCount: game.drawn.length,
    lastAceBy: aces.length >= ACES_TO_END ? aces[ACES_TO_END - 1].by : null,
    aceCards: aces.map((d) => d.card),
    glassBy: kings.length >= KINGS_TO_EMPTY ? kings[KINGS_TO_EMPTY - 1].by : null,
    mostAces: by('A'),
    mostKings: by('K'),
    longestChain: longest,
  };
}

/** Prüft geladenen Speicher grob; kaputtes wird verworfen */
export function parseGame(raw: unknown): KcGame | null {
  const g = raw as KcGame;
  if (!g || typeof g !== 'object' || g.version !== 1) return null;
  if (!Array.isArray(g.players) || !Array.isArray(g.ring) || !Array.isArray(g.drawn) || !Array.isArray(g.buddies)) return null;
  if (g.players.length < MIN_PLAYERS || typeof g.turn !== 'number' || g.turn < 0 || g.turn >= g.players.length) return null;
  if (g.current !== null && (typeof g.current !== 'number' || !isDrawn(g, g.current))) return null;
  if (g.aceMode !== 'end' && g.aceMode !== 'next') return null;
  return { ...g, usedContent: g.usedContent ?? {}, customs: g.customs ?? [], prev: g.prev ?? null, cardUi: g.current === null ? null : (g.cardUi ?? {}) };
}
