// Poker-Spiellogik (No-Limit Texas Hold'em, Sit & Go): reine Funktionen, im Browser und in Deno nutzbar.
// Alle starten mit gleich vielen Chips, die Blinds steigen alle paar Hände, gespielt wird, bis einer alles hat.
// Bots sitzen als "bot-1" … "bot-7" mit am Tisch (siehe bots.ts).

import { type Rng, secureRandom } from '../engine/cards.ts';
import { createDeck, describe, evaluate, type HandCategory, HIDDEN, type PkCard } from './hand.ts';

export type PkMode = 'local' | 'sng';
export type BlindSpeed = 'langsam' | 'normal' | 'turbo';
export type PkBotLevel = 'easy' | 'medium' | 'hard';

export interface PkSettings {
  mode: PkMode;
  startChips: number;
  speed: BlindSpeed;
  botLevel: PkBotLevel;
  /** So viele Bots füllen den Tisch auf */
  bots: number;
}

export const DEFAULT_PK_SETTINGS: PkSettings = { mode: 'sng', startChips: 1500, speed: 'normal', botLevel: 'medium', bots: 0 };
export const MAX_SEATS = 8;
export const START_CHIPS = [1000, 1500, 3000] as const;

export const SPEED_LABEL: Record<BlindSpeed, string> = { langsam: 'Gemütlich', normal: 'Normal', turbo: 'Turbo' };
/** Hände pro Blindstufe */
export const HANDS_PER_LEVEL: Record<BlindSpeed, number> = { langsam: 12, normal: 8, turbo: 5 };
export const PK_BOT_LEVEL_LABEL: Record<PkBotLevel, string> = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' };

/** Small / Big Blind je Stufe; danach verdoppeln */
export const BLINDS: [number, number][] = [
  [10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400],
  [300, 600], [400, 800], [500, 1000], [700, 1400], [1000, 2000], [1500, 3000], [2000, 4000],
];

export function blindsAt(level: number): [number, number] {
  if (level < BLINDS.length) return BLINDS[level];
  const [sb, bb] = BLINDS[BLINDS.length - 1];
  const f = 2 ** (level - BLINDS.length + 1);
  return [sb * f, bb * f];
}

export function normalizePkSettings(raw: unknown): PkSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PkSettings>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return {
    mode: r.mode === 'local' ? 'local' : 'sng',
    startChips: (START_CHIPS as readonly number[]).includes(num(r.startChips, 0)) ? num(r.startChips, 1500) : DEFAULT_PK_SETTINGS.startChips,
    speed: r.speed === 'langsam' || r.speed === 'turbo' ? r.speed : 'normal',
    botLevel: r.botLevel === 'easy' || r.botLevel === 'hard' ? r.botLevel : 'medium',
    bots: Math.max(0, Math.min(MAX_SEATS - 1, Math.round(num(r.bots, 0)))),
  };
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type PkPhase = 'lobby' | Street | 'done' | 'over';
export const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river'];
export const STREET_LABEL: Record<Street, string> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' };

export interface PkSeat {
  uid: string;
  bot: boolean;
  chips: number;
  /** Hole Cards (öffentlich verdeckt als "X") */
  cards: PkCard[];
  /** Einsatz in der laufenden Setzrunde */
  bet: number;
  /** Insgesamt in dieser Hand eingezahlt */
  committed: number;
  folded: boolean;
  foldedOn: Street | null;
  allIn: boolean;
  /** Hat in dieser Setzrunde schon gehandelt */
  acted: boolean;
  /** Ausgeschieden */
  out: boolean;
  /** Endplatz (1 = Sieger), sobald feststeht */
  place: number | null;
  /** Hat den Tisch verlassen: wird automatisch geschoben bzw. gefoldet */
  away: boolean;
  /** Freiwillig Geld in den Pot gesteckt / vor dem Flop erhöht (diese Hand) */
  vpip: boolean;
  pfr: boolean;
  /** Chips zu Beginn der Hand */
  startChips: number;
  /** Wenigste Chips im ganzen Turnier (für „Comeback“) */
  low: number;
  /** Letzte Aktion für die Anzeige */
  last: { kind: PkActionKind; amount: number } | null;
}

export type PkActionKind = 'fold' | 'check' | 'call' | 'raise' | 'allin' | 'sb' | 'bb';
export type PkAction = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number };

export interface PkPot {
  amount: number;
  winners: string[];
}

export interface PkSeatRecord {
  uid: string;
  bot: boolean;
  startChips: number;
  chipsAfter: number;
  committed: number;
  won: number;
  delta: number;
  folded: boolean;
  foldedOn: Street | null;
  allIn: boolean;
  /** Eigene Karten (im öffentlichen Stand nur, wenn beim Showdown gezeigt) */
  cards: PkCard[];
  shown: boolean;
  hand: HandCategory | null;
  handName: string | null;
  vpip: boolean;
  pfr: boolean;
  sawFlop: boolean;
  showdown: boolean;
  wonShowdown: boolean;
  /** Bei einem All-in: Gewinnchance, als das Geld drin war (für "Suckout"-Erfolge) */
  allInEquity: number | null;
}

export interface PkHandRecord {
  hand: number;
  level: number;
  sb: number;
  bb: number;
  board: PkCard[];
  button: string;
  pots: PkPot[];
  seats: PkSeatRecord[];
  showdown: boolean;
  /** Wer zuletzt gesetzt bzw. erhöht hat */
  aggressor: string | null;
  /** Wer ist in dieser Hand ausgeschieden (uid → Platz) */
  busted: { uid: string; place: number }[];
  at: number;
}

export interface PkState {
  settings: PkSettings;
  version: number;
  deck: PkCard[];
  hand: number;
  level: number;
  phase: PkPhase;
  seats: PkSeat[];
  button: number;
  turn: number | null;
  turnSince: number;
  currentBet: number;
  minRaise: number;
  board: PkCard[];
  /** Ende der letzten Hand (ms), danach startet die nächste */
  handEndedAt: number;
  history: PkHandRecord[];
  /** Gewinnchancen, wenn ein All-in vor dem River ausgespielt wird (uid → Chance) */
  allInEquity: Record<string, number> | null;
  /** Wer in dieser Hand zuletzt gesetzt bzw. erhöht hat */
  aggressor: string | null;
}

export class PkError extends Error {}

export const BOT_PREFIX = 'bot-';
export const isPkBot = (uid: string) => uid.startsWith(BOT_PREFIX);
export const PK_BOT_NAMES = ['Lucky Luke', 'Fräulein Flush', 'Der Graf', 'Kalte Sofie', 'Onkel Otto', 'Bluff-Bernd', 'Madame River'];
export const pkBotName = (uid: string) => PK_BOT_NAMES[(Number(uid.slice(BOT_PREFIX.length)) - 1) % PK_BOT_NAMES.length] ?? 'Bot';

/** Zugzeit, danach wird automatisch geschoben bzw. gefoldet */
export const TURN_MS = 30_000;
/** Pause nach einer Hand (länger nach einem Showdown) */
export const NEXT_HAND_MS = 3_500;
export const NEXT_HAND_SHOWDOWN_MS = 6_000;

const newSeat = (uid: string, chips: number): PkSeat => ({
  uid,
  bot: isPkBot(uid),
  chips,
  cards: [],
  bet: 0,
  committed: 0,
  folded: false,
  foldedOn: null,
  allIn: false,
  acted: false,
  out: false,
  place: null,
  away: false,
  vpip: false,
  pfr: false,
  startChips: chips,
  low: chips,
  last: null,
});

const botIds = (n: number) => Array.from({ length: n }, (_, i) => `${BOT_PREFIX}${i + 1}`);

/** Neuer Tisch in der Lobby: Menschen plus Bots */
export function createTable(players: string[], settings: Partial<PkSettings> = {}): PkState {
  const st = normalizePkSettings({ ...DEFAULT_PK_SETTINGS, ...settings });
  const humans = players.slice(0, MAX_SEATS);
  const bots = botIds(Math.min(st.bots, MAX_SEATS - humans.length));
  return {
    settings: st,
    version: 0,
    deck: [],
    hand: 0,
    level: 0,
    phase: 'lobby',
    seats: [...humans, ...bots].map((u) => newSeat(u, st.startChips)),
    button: 0,
    turn: null,
    turnSince: 0,
    currentBet: 0,
    minRaise: 0,
    board: [],
    handEndedAt: 0,
    history: [],
    allInEquity: null,
    aggressor: null,
  };
}

/** Plätze abgleichen: in der Lobby frei, im Spiel werden Gegangene nur als "away" markiert */
export function syncSeats(s: PkState, players: string[]): PkState {
  if (s.phase === 'lobby') {
    const humans = players.slice(0, MAX_SEATS);
    const bots = botIds(Math.min(s.settings.bots, MAX_SEATS - humans.length));
    const want = [...humans, ...bots];
    if (want.length === s.seats.length && want.every((u, i) => s.seats[i].uid === u)) return s;
    return { ...s, seats: want.map((u) => newSeat(u, s.settings.startChips)), version: s.version + 1 };
  }
  let changed = false;
  const seats = s.seats.map((x) => {
    const away = !x.bot && !players.includes(x.uid);
    if (away === x.away) return x;
    changed = true;
    return { ...x, away };
  });
  return changed ? { ...s, seats, version: s.version + 1 } : s;
}

/** Einstellungen in der Lobby ändern (Gastgeber) */
export function updateSettings(s: PkState, players: string[], settings: PkSettings): PkState {
  if (s.phase !== 'lobby') throw new PkError('Das Turnier läuft schon.');
  return { ...createTable(players, settings), version: s.version + 1 };
}

const live = (s: PkState) => s.seats.map((x, i) => (x.out ? -1 : i)).filter((i) => i >= 0);
const nextLive = (s: PkState, from: number) => {
  for (let k = 1; k <= s.seats.length; k++) {
    const i = (from + k) % s.seats.length;
    if (!s.seats[i].out) return i;
  }
  return from;
};
const canAct = (x: PkSeat) => !x.out && !x.folded && !x.allIn;
const inHand = (x: PkSeat) => !x.out && !x.folded;

export const potSize = (s: PkState) => s.seats.reduce((n, x) => n + x.committed, 0);

/** Turnier starten (Gastgeber, aus der Lobby) */
export function startTournament(s: PkState, rng: Rng = secureRandom, now = Date.now()): PkState {
  if (s.phase !== 'lobby') throw new PkError('Das Turnier läuft schon.');
  if (s.seats.length < 2) throw new PkError('Es braucht mindestens zwei Spieler oder Bots.');
  // Zufälliger Button für die erste Hand (startHand rückt ihn eins weiter)
  const button = Math.floor(rng() * s.seats.length);
  return startHand({ ...s, button: (button - 1 + s.seats.length) % s.seats.length }, rng, now);
}

function pay(x: PkSeat, amount: number): PkSeat {
  const a = Math.min(amount, x.chips);
  const chips = x.chips - a;
  return { ...x, chips, bet: x.bet + a, committed: x.committed + a, allIn: chips === 0 };
}

/** Nächste Hand austeilen */
export function startHand(prev: PkState, rng: Rng = secureRandom, now = Date.now()): PkState {
  const alive = live(prev);
  if (alive.length < 2) return { ...prev, phase: 'over', turn: null, version: prev.version + 1 };
  const hand = prev.hand + 1;
  const level = Math.floor((hand - 1) / HANDS_PER_LEVEL[prev.settings.speed]);
  const [sbAmt, bbAmt] = blindsAt(level);
  const deck = createDeck(rng);
  const button = nextLive(prev, prev.button);
  let seats: PkSeat[] = prev.seats.map((x): PkSeat =>
    x.out
      ? { ...x, cards: [], bet: 0, committed: 0, folded: true, allIn: false, acted: false, last: null }
      : { ...x, cards: [], bet: 0, committed: 0, folded: false, foldedOn: null, allIn: false, acted: false, vpip: false, pfr: false, startChips: x.chips, last: null },
  );
  // Zwei Karten pro Spieler, im Kreis ab links vom Button
  let d = 0;
  for (let round = 0; round < 2; round++) {
    let i = button;
    for (let k = 0; k < alive.length; k++) {
      i = nextLiveIn(seats, i);
      seats[i] = { ...seats[i], cards: [...seats[i].cards, deck[d++]] };
    }
  }
  const s0: PkState = { ...prev, seats, deck: deck.slice(d), hand, level, button, board: [], phase: 'preflop', allInEquity: null, aggressor: null };
  // Heads-up: der Button ist Small Blind
  const sbSeat = alive.length === 2 ? button : nextLive(s0, button);
  const bbSeat = nextLive(s0, sbSeat);
  seats = s0.seats;
  seats[sbSeat] = { ...pay(seats[sbSeat], sbAmt), last: { kind: 'sb', amount: Math.min(sbAmt, seats[sbSeat].chips) } };
  seats[bbSeat] = { ...pay(seats[bbSeat], bbAmt), last: { kind: 'bb', amount: Math.min(bbAmt, seats[bbSeat].chips) } };
  const s: PkState = { ...s0, seats, currentBet: bbAmt, minRaise: bbAmt, turn: bbSeat, turnSince: now, version: prev.version + 1 };
  return advance(s, bbSeat, rng, now);
}

function nextLiveIn(seats: PkSeat[], from: number) {
  for (let k = 1; k <= seats.length; k++) {
    const i = (from + k) % seats.length;
    if (!seats[i].out) return i;
  }
  return from;
}

export interface PkLegal {
  canCheck: boolean;
  /** Zu zahlen fürs Mitgehen (0 = schieben) */
  toCall: number;
  canRaise: boolean;
  /** Mindest- und Höchstbetrag für "Erhöhen auf" (Gesamteinsatz dieser Runde) */
  minTo: number;
  maxTo: number;
}

export function legalOf(s: PkState, seat: number): PkLegal | null {
  if (s.turn !== seat || !STREETS.includes(s.phase as Street)) return null;
  const x = s.seats[seat];
  const toCall = Math.min(s.currentBet - x.bet, x.chips);
  const maxTo = x.bet + x.chips;
  const [, bb] = blindsAt(s.level);
  const minTo = Math.min(maxTo, Math.max(s.currentBet + s.minRaise, bb));
  // Haben alle anderen schon All-in gespielt, kann man nur noch mitgehen
  const others = s.seats.filter((y, i) => i !== seat && canAct(y)).length;
  return { canCheck: toCall === 0, toCall, canRaise: x.chips > toCall && others > 0, minTo, maxTo };
}

export function act(prev: PkState, seat: number, action: PkAction, rng: Rng = secureRandom, now = Date.now()): PkState {
  const legal = legalOf(prev, seat);
  if (!legal) throw new PkError('Du bist gerade nicht dran.');
  const seats = [...prev.seats];
  let x = seats[seat];
  let { currentBet, minRaise, aggressor } = prev;
  const pre = prev.phase === 'preflop';
  switch (action.type) {
    case 'fold':
      x = { ...x, folded: true, foldedOn: prev.phase as Street, last: { kind: 'fold', amount: 0 } };
      break;
    case 'check':
      if (!legal.canCheck) throw new PkError('Schieben geht nicht – es liegt ein Einsatz.');
      x = { ...x, last: { kind: 'check', amount: 0 } };
      break;
    case 'call': {
      if (legal.toCall === 0) {
        x = { ...x, last: { kind: 'check', amount: 0 } };
        break;
      }
      x = pay(x, legal.toCall);
      x = { ...x, vpip: x.vpip || pre, last: { kind: x.allIn ? 'allin' : 'call', amount: x.bet } };
      break;
    }
    case 'raise': {
      if (!legal.canRaise) throw new PkError('Erhöhen geht hier nicht mehr.');
      const to = Math.min(Math.round(action.to), legal.maxTo);
      if (to < legal.minTo && to < legal.maxTo) throw new PkError(`Mindestens auf ${legal.minTo} erhöhen.`);
      if (to <= currentBet) throw new PkError('Das ist keine Erhöhung.');
      x = pay(x, to - x.bet);
      const raiseBy = to - currentBet;
      if (raiseBy >= minRaise) minRaise = raiseBy;
      currentBet = to;
      x = { ...x, vpip: x.vpip || pre, pfr: x.pfr || pre, last: { kind: x.allIn ? 'allin' : 'raise', amount: to } };
      aggressor = x.uid;
      // Wer schon gehandelt hat, muss neu entscheiden
      for (let i = 0; i < seats.length; i++) if (i !== seat && canAct(seats[i])) seats[i] = { ...seats[i], acted: false };
      break;
    }
  }
  seats[seat] = { ...x, acted: true };
  return advance({ ...prev, seats, currentBet, minRaise, aggressor, version: prev.version + 1 }, seat, rng, now);
}

/** Wer ist als Nächstes dran, ist die Setzrunde fertig, ist die Hand vorbei? */
function advance(s: PkState, from: number, rng: Rng, now: number): PkState {
  const remaining = s.seats.filter(inHand);
  if (remaining.length === 1) return finishHand(s, now);
  for (let k = 1; k <= s.seats.length; k++) {
    const i = (from + k) % s.seats.length;
    const x = s.seats[i];
    if (canAct(x) && (!x.acted || x.bet < s.currentBet)) {
      // Einzige, die noch handeln könnte, und nichts zu bezahlen: nichts mehr zu entscheiden
      const othersCanAct = s.seats.some((y, j) => j !== i && canAct(y));
      if (!othersCanAct && x.bet >= s.currentBet) break;
      return { ...s, turn: i, turnSince: now };
    }
  }
  return nextStreet(s, rng, now);
}

function nextStreet(s: PkState, rng: Rng, now: number): PkState {
  const order: PkPhase[] = ['preflop', 'flop', 'turn', 'river'];
  const idx = order.indexOf(s.phase);
  const seats = s.seats.map((x) => ({ ...x, bet: 0, acted: false }));
  if (idx === 3) return finishHand({ ...s, seats }, now);
  const deal = idx === 0 ? 3 : 1;
  const board = [...s.board, ...s.deck.slice(0, deal)];
  const phase = order[idx + 1];
  const [, bb] = blindsAt(s.level);
  let next: PkState = { ...s, seats, board, deck: s.deck.slice(deal), phase, currentBet: 0, minRaise: bb, turn: null };
  // Alle (bis auf höchstens einen) sind All-in: Karten bis zum River aufdecken
  const actors = seats.filter(canAct).length;
  if (actors <= 1) {
    if (!next.allInEquity) next = { ...next, allInEquity: allInOdds(s) };
    return nextStreet({ ...next, turn: null }, rng, now);
  }
  // Erster nach dem Button
  for (let k = 1; k <= seats.length; k++) {
    const i = (s.button + k) % seats.length;
    if (canAct(seats[i])) return { ...next, turn: i, turnSince: now };
  }
  return nextStreet(next, rng, now);
}

/** Gewinnchancen beim All-in (exakt über alle restlichen Boards, wenn wenige; sonst simuliert) */
function allInOdds(s: PkState): Record<string, number> {
  const players = s.seats.filter(inHand);
  const missing = 5 - s.board.length;
  const deck = s.deck;
  const wins = new Map<string, number>(players.map((p) => [p.uid, 0]));
  let total = 0;
  const run = (extra: PkCard[]) => {
    const board = [...s.board, ...extra];
    const scores = players.map((p) => evaluate([...p.cards, ...board]).score);
    const best = Math.max(...scores);
    const winners = players.filter((_, i) => scores[i] === best);
    for (const w of winners) wins.set(w.uid, wins.get(w.uid)! + 1 / winners.length);
    total++;
  };
  if (missing === 0) run([]);
  else if (missing === 1) for (const c of deck) run([c]);
  else if (missing === 2 && deck.length <= 50) for (let a = 0; a < deck.length; a++) for (let b = a + 1; b < deck.length; b++) run([deck[a], deck[b]]);
  else {
    // Preflop: 600 zufällige Boards (deterministisch über die Restkarten verteilt)
    let seed = 12345;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 600; n++) {
      const pool = [...deck];
      const pick: PkCard[] = [];
      for (let k = 0; k < missing; k++) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
      run(pick);
    }
  }
  return Object.fromEntries([...wins.entries()].map(([u, w]) => [u, total ? w / total : 0]));
}

/** Pots verteilen, Ausgeschiedene platzieren, Hand protokollieren */
function finishHand(s: PkState, now: number): PkState {
  const contenders = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => inHand(x));
  const showdown = contenders.length > 1;
  // Board für die Bewertung vollständig, auch wenn früher gefoldet wurde, nicht nötig
  const values = new Map<number, ReturnType<typeof evaluate>>();
  if (showdown) for (const { x, i } of contenders) values.set(i, evaluate([...x.cards, ...s.board]));

  // Side-Pots über die eingezahlten Beträge
  const levels = [...new Set(s.seats.filter((x) => x.committed > 0).map((x) => x.committed))].sort((a, b) => a - b);
  const won = s.seats.map(() => 0);
  const pots: PkPot[] = [];
  let prevLevel = 0;
  for (const lvl of levels) {
    const payers = s.seats.filter((x) => x.committed >= lvl).length;
    const amount = (lvl - prevLevel) * payers;
    const eligible = contenders.filter(({ x }) => x.committed >= lvl).map(({ i }) => i);
    prevLevel = lvl;
    if (amount <= 0) continue;
    if (!eligible.length) {
      // Nur Gefoldete haben so viel eingezahlt: geht an den, der am meisten im Pot hat
      const top = contenders.sort((a, b) => b.x.committed - a.x.committed)[0];
      won[top.i] += amount;
      continue;
    }
    let winners = eligible;
    if (showdown && eligible.length > 1) {
      const best = Math.max(...eligible.map((i) => values.get(i)!.score));
      winners = eligible.filter((i) => values.get(i)!.score === best);
    }
    // Rest-Chips beim Split an den ersten Gewinner links vom Button
    const share = Math.floor(amount / winners.length);
    let rest = amount - share * winners.length;
    const ordered = [...winners].sort((a, b) => ((a - s.button + s.seats.length) % s.seats.length) - ((b - s.button + s.seats.length) % s.seats.length));
    for (const w of ordered) {
      won[w] += share + (rest > 0 ? 1 : 0);
      if (rest > 0) rest--;
    }
    // Gleich große Pots zusammenfassen, wenn die Gewinner dieselben sind
    const key = winners.map((i) => s.seats[i].uid);
    const last = pots[pots.length - 1];
    if (last && last.winners.join() === key.join()) last.amount += amount;
    else pots.push({ amount, winners: key });
  }

  let seats = s.seats.map((x, i) => ({ ...x, chips: x.chips + won[i], bet: 0, committed: 0, low: x.out ? x.low : Math.min(x.low, x.chips + won[i]) }));
  // Ausgeschiedene: wer mit mehr Chips in die Hand ging, landet weiter vorn
  const remainingBefore = s.seats.filter((x) => !x.out).length;
  const busted = seats
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => !x.out && x.chips === 0)
    .sort((a, b) => b.x.startChips - a.x.startChips);
  const bustedRec: { uid: string; place: number }[] = [];
  let place = remainingBefore;
  for (const { i } of [...busted].reverse()) {
    seats[i] = { ...seats[i], out: true, place };
    bustedRec.push({ uid: seats[i].uid, place });
    place--;
  }
  const alive = seats.filter((x) => !x.out);
  const over = alive.length <= 1;
  if (over && alive[0]) seats = seats.map((x) => (x === alive[0] ? { ...x, place: 1 } : x));

  const [sb, bb] = blindsAt(s.level);
  const record: PkHandRecord = {
    hand: s.hand,
    level: s.level,
    sb,
    bb,
    board: s.board,
    button: s.seats[s.button].uid,
    pots,
    showdown,
    aggressor: s.aggressor,
    busted: bustedRec,
    at: now,
    seats: s.seats
      .map((x, i) => ({ x, i }))
      .filter(({ x }) => !x.out)
      .map(({ x, i }) => {
        const v = values.get(i);
        const topScore = showdown ? Math.max(...[...values.values()].map((h) => h.score)) : 0;
        return {
          uid: x.uid,
          bot: x.bot,
          startChips: x.startChips,
          chipsAfter: seats[i].chips,
          committed: x.committed,
          won: won[i],
          delta: won[i] - x.committed,
          folded: x.folded,
          foldedOn: x.foldedOn,
          allIn: x.allIn,
          cards: x.cards,
          shown: !!v,
          hand: v?.category ?? null,
          handName: v ? describe(v) : null,
          vpip: x.vpip,
          pfr: x.pfr,
          sawFlop: s.board.length >= 3 && (!x.folded || x.foldedOn !== 'preflop'),
          showdown: !!v,
          wonShowdown: !!v && v.score === topScore,
          allInEquity: s.allInEquity?.[x.uid] ?? null,
        };
      }),
  };
  return {
    ...s,
    seats,
    phase: over ? 'over' : 'done',
    turn: null,
    currentBet: 0,
    handEndedAt: now,
    history: [...s.history, record],
    version: s.version + 1,
  };
}

/** Zeitüberschreitung, Abwesende und die Pause zwischen den Händen */
export function nudge(s: PkState, rng: Rng = secureRandom, now = Date.now()): PkState {
  if (s.phase === 'done') {
    const last = s.history[s.history.length - 1];
    const wait = last?.showdown ? NEXT_HAND_SHOWDOWN_MS : NEXT_HAND_MS;
    if (now - s.handEndedAt < wait) throw new PkError('Die nächste Hand kommt gleich.');
    return startHand(s, rng, now);
  }
  if (s.turn === null) throw new PkError('Gerade ist niemand dran.');
  const x = s.seats[s.turn];
  if (!x.away && !x.bot && now - s.turnSince < TURN_MS) throw new PkError('Die Zeit läuft noch.');
  if (x.bot && !x.away) throw new PkError('Ein Bot ist dran.');
  const legal = legalOf(s, s.turn)!;
  return act(s, s.turn, legal.canCheck ? { type: 'check' } : { type: 'fold' }, rng, now);
}

/** Öffentliche Ansicht: Deck leer, Hole Cards verdeckt, im Protokoll nur gezeigte Karten */
export function publicPk(s: PkState): PkState {
  return {
    ...s,
    deck: [],
    seats: s.seats.map((x) => ({ ...x, cards: x.cards.map(() => HIDDEN) })),
    history: s.history.map((h) => ({ ...h, seats: h.seats.map((x) => (x.shown ? x : { ...x, cards: [] })) })),
  };
}

/** Endstand: Plätze aller Sitze */
export function standings(s: PkState): { uid: string; place: number; bot: boolean }[] {
  return s.seats
    .map((x) => ({ uid: x.uid, bot: x.bot, place: x.place ?? 0 }))
    .filter((x) => x.place > 0)
    .sort((a, b) => a.place - b.place);
}
