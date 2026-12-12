// Quiz-Poker: reine Spiellogik, im Browser und in Deno nutzbar.
// Jede Runde ist eine Schätzfrage. Alle tippen verdeckt eine Zahl, dann wird wie beim Poker gesetzt.
// Nach jeder Setzrunde kommt mehr ans Licht: Hinweis 1, Hinweis 2, die richtige Antwort.
// Nach der letzten Setzrunde werden die Tipps aufgedeckt – wer am nächsten dran ist, gewinnt den Pot.

import { type Rng, secureRandom } from '../engine/cards.ts';
import type { QpQuestion } from './questions.ts';

export type QpEnd = 'knockout' | 'questions';
export type QpSpeed = 'langsam' | 'normal' | 'turbo';
export type QpSource = 'katalog' | 'eigene' | 'gemischt';

export interface QpSettings {
  startCoins: number;
  /** Bis einer alles hat oder nach einer festen Zahl Fragen */
  end: QpEnd;
  questions: number;
  /** Wie schnell die Blinds steigen */
  speed: QpSpeed;
  /** Sekunden zum Tippen */
  guessSeconds: number;
  source: QpSource;
}

export const START_COINS = [5000, 10000, 20000] as const;
export const QUESTION_COUNTS = [10, 15, 20, 30] as const;
export const GUESS_SECONDS = [30, 45, 60, 90] as const;
export const DEFAULT_QP_SETTINGS: QpSettings = { startCoins: 10000, end: 'knockout', questions: 15, speed: 'normal', guessSeconds: 45, source: 'katalog' };
export const MAX_SEATS = 8;
export const SPEED_LABEL: Record<QpSpeed, string> = { langsam: 'Gemütlich', normal: 'Normal', turbo: 'Turbo' };
export const SOURCE_LABEL: Record<QpSource, string> = { katalog: 'Katalog', eigene: 'Eigene Fragen', gemischt: 'Gemischt' };
/** Fragen pro Blindstufe */
export const ROUNDS_PER_LEVEL: Record<QpSpeed, number> = { langsam: 5, normal: 3, turbo: 2 };
/** Faktoren auf den ersten Big Blind (Startcoins / 50) */
const LEVEL_FACTOR = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];

export const TURN_MS = 30_000;
/** Pause nach dem Aufdecken, bevor die nächste Frage kommt */
export const NEXT_ROUND_MS = 9_000;
export const NEXT_ROUND_FOLD_MS = 5_000;

export function normalizeQpSettings(raw: unknown): QpSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<QpSettings>;
  const pick = <T extends number>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);
  return {
    startCoins: pick(START_COINS, r.startCoins, 10000),
    end: r.end === 'questions' ? 'questions' : 'knockout',
    questions: pick(QUESTION_COUNTS, r.questions, 15),
    speed: r.speed === 'langsam' || r.speed === 'turbo' ? r.speed : 'normal',
    guessSeconds: pick(GUESS_SECONDS, r.guessSeconds, 45),
    source: r.source === 'eigene' || r.source === 'gemischt' ? r.source : 'katalog',
  };
}

/** Small / Big Blind einer Stufe, auf glatte Beträge gerundet */
export function blindsAt(level: number, startCoins: number): [number, number] {
  const base = startCoins / 50;
  const f = level < LEVEL_FACTOR.length ? LEVEL_FACTOR[level] : LEVEL_FACTOR[LEVEL_FACTOR.length - 1] * 2 ** (level - LEVEL_FACTOR.length + 1);
  const step = base >= 200 ? 50 : 10;
  const bb = Math.max(step * 2, Math.round((base * f) / (step * 2)) * step * 2);
  return [bb / 2, bb];
}

/** Stufen einer Runde: 0 = nur die Frage, 1 und 2 = Hinweise, 3 = Antwort bekannt */
export type QpStage = 0 | 1 | 2 | 3;
export const STAGE_LABEL = ['Frage', 'Hinweis 1', 'Hinweis 2', 'Antwort'] as const;
/** reveal: Setzrunde vorbei, der Gastgeber deckt den nächsten Hinweis bzw. die Antwort auf */
export type QpPhase = 'lobby' | 'guess' | 'bet' | 'reveal' | 'done' | 'over';
export type QpActionKind = 'fold' | 'check' | 'call' | 'raise' | 'allin' | 'sb' | 'bb';
export type QpAction = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number };

export interface QpSeat {
  uid: string;
  chips: number;
  bet: number;
  committed: number;
  folded: boolean;
  foldedOn: QpStage | null;
  allIn: boolean;
  /** In welcher Stufe All-in gegangen (für Erfolge) */
  allInStage: QpStage | null;
  acted: boolean;
  out: boolean;
  place: number | null;
  away: boolean;
  /** Eigener Tipp (im öffentlichen Stand nur "guessed") */
  guess: number | null;
  guessed: boolean;
  startChips: number;
  low: number;
  last: { kind: QpActionKind; amount: number } | null;
}

/** Was alle über die laufende Frage sehen */
export interface QpPublicQuestion {
  id: string;
  text: string;
  unit: string;
  category: string;
  hints: string[];
  answer: number | null;
  source?: string;
}

export interface QpPot {
  amount: number;
  winners: string[];
}

export interface QpSeatRecord {
  uid: string;
  startChips: number;
  chipsAfter: number;
  committed: number;
  won: number;
  delta: number;
  folded: boolean;
  foldedOn: QpStage | null;
  allIn: boolean;
  allInStage: QpStage | null;
  /** Tipp; öffentlich nur, wenn aufgedeckt */
  guess: number | null;
  shown: boolean;
  /** Abweichung relativ zur Antwort (0 = exakt), nur mit Tipp */
  error: number | null;
  /** Bester Tipp aller, die getippt haben (auch Gefoldete) */
  best: boolean;
  wonShowdown: boolean;
}

export interface QpRoundRecord {
  round: number;
  level: number;
  sb: number;
  bb: number;
  question: { id: string; text: string; answer: number; unit: string; category: string };
  pots: QpPot[];
  showdown: boolean;
  /** Bis zu welcher Stufe gesetzt wurde */
  stage: QpStage;
  aggressor: string | null;
  busted: { uid: string; place: number }[];
  seats: QpSeatRecord[];
  at: number;
}

export interface QpState {
  settings: QpSettings;
  version: number;
  phase: QpPhase;
  stage: QpStage;
  round: number;
  level: number;
  seats: QpSeat[];
  button: number;
  turn: number | null;
  turnSince: number;
  guessSince: number;
  currentBet: number;
  minRaise: number;
  /** Laufende Frage komplett (geheim) */
  current: QpQuestion | null;
  /** Öffentliche Sicht auf die laufende Frage */
  question: QpPublicQuestion | null;
  /** Nächste Fragen (geheim) */
  deck: QpQuestion[];
  /** Schon gestellte Fragen (IDs), damit keine doppelt kommt */
  used: string[];
  roundEndedAt: number;
  history: QpRoundRecord[];
  aggressor: string | null;
}

export class QpError extends Error {}

function newSeat(uid: string, chips: number): QpSeat {
  return {
    uid,
    chips,
    bet: 0,
    committed: 0,
    folded: false,
    foldedOn: null,
    allIn: false,
    allInStage: null,
    acted: false,
    out: false,
    place: null,
    away: false,
    guess: null,
    guessed: false,
    startChips: chips,
    low: chips,
    last: null,
  };
}

export function createTable(players: string[], settings: Partial<QpSettings> = {}): QpState {
  const st = normalizeQpSettings({ ...DEFAULT_QP_SETTINGS, ...settings });
  return {
    settings: st,
    version: 0,
    phase: 'lobby',
    stage: 0,
    round: 0,
    level: 0,
    seats: players.slice(0, MAX_SEATS).map((u) => newSeat(u, st.startCoins)),
    button: 0,
    turn: null,
    turnSince: 0,
    guessSince: 0,
    currentBet: 0,
    minRaise: 0,
    current: null,
    question: null,
    deck: [],
    used: [],
    roundEndedAt: 0,
    history: [],
    aggressor: null,
  };
}

/** Plätze abgleichen: in der Lobby frei, im Spiel werden Gegangene nur als "away" markiert */
export function syncSeats(s: QpState, players: string[]): QpState {
  if (s.phase === 'lobby') {
    const want = players.slice(0, MAX_SEATS);
    if (want.length === s.seats.length && want.every((u, i) => s.seats[i].uid === u)) return s;
    return { ...s, seats: want.map((u) => newSeat(u, s.settings.startCoins)), version: s.version + 1 };
  }
  let changed = false;
  const seats = s.seats.map((x) => {
    const away = !players.includes(x.uid);
    if (away === x.away) return x;
    changed = true;
    return { ...x, away };
  });
  return changed ? { ...s, seats, version: s.version + 1 } : s;
}

export function updateSettings(s: QpState, players: string[], settings: QpSettings): QpState {
  if (s.phase !== 'lobby') throw new QpError('Das Spiel läuft schon.');
  return { ...createTable(players, settings), version: s.version + 1 };
}

const canAct = (x: QpSeat) => !x.out && !x.folded && !x.allIn;
const inHand = (x: QpSeat) => !x.out && !x.folded;
export const potSize = (s: QpState) => s.seats.reduce((n, x) => n + x.committed, 0);

function shuffle<T>(list: T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Fragen für das Spiel mischen: eigene zuerst gemischt mit dem Katalog, je nach Einstellung */
export function buildDeck(settings: QpSettings, catalog: QpQuestion[], custom: QpQuestion[], rng: Rng = secureRandom): QpQuestion[] {
  if (settings.source === 'eigene') return shuffle(custom, rng);
  if (settings.source === 'gemischt') return shuffle([...custom, ...catalog], rng);
  return shuffle(catalog, rng);
}

/** Spiel starten (Gastgeber, aus der Lobby) */
export function startGame(s: QpState, deck: QpQuestion[], rng: Rng = secureRandom, now = Date.now()): QpState {
  if (s.phase !== 'lobby') throw new QpError('Das Spiel läuft schon.');
  if (s.seats.length < 2) throw new QpError('Es braucht mindestens zwei Spieler.');
  if (!deck.length) throw new QpError('Es gibt keine Fragen – trag eigene Fragen ein oder nimm den Katalog.');
  const button = Math.floor(rng() * s.seats.length);
  return startRound({ ...s, deck, button: (button - 1 + s.seats.length) % s.seats.length }, rng, now);
}

function pay(x: QpSeat, amount: number, stage: QpStage = 0): QpSeat {
  const a = Math.min(amount, x.chips);
  const chips = x.chips - a;
  return { ...x, chips, bet: x.bet + a, committed: x.committed + a, allIn: chips === 0, allInStage: chips === 0 ? (x.allInStage ?? stage) : null };
}

function nextLiveIn(seats: QpSeat[], from: number) {
  for (let k = 1; k <= seats.length; k++) {
    const i = (from + k) % seats.length;
    if (!seats[i].out) return i;
  }
  return from;
}

function publicQuestion(q: QpQuestion, stage: QpStage, reveal: boolean): QpPublicQuestion {
  return {
    id: q.id,
    text: q.text,
    unit: q.unit ?? '',
    category: q.category ?? '',
    hints: q.hints.slice(0, reveal ? 2 : Math.min(stage, 2)),
    answer: reveal || stage >= 3 ? q.answer : null,
    source: reveal || stage >= 3 ? q.source : undefined,
  };
}

/** Nächste Frage: Blinds zahlen, alle tippen */
export function startRound(prev: QpState, _rng: Rng = secureRandom, now = Date.now()): QpState {
  const alive = prev.seats.filter((x) => !x.out).length;
  if (alive < 2 || (prev.settings.end === 'questions' && prev.round >= prev.settings.questions)) return finishGame(prev, now);
  let deck = prev.deck;
  let used = prev.used;
  // Keine Fragen mehr (z. B. nur wenige eigene): Spiel endet
  if (!deck.length) return finishGame(prev, now);
  const [current, ...rest] = deck;
  deck = rest;
  used = [...used, current.id];
  const round = prev.round + 1;
  const level = Math.floor((round - 1) / ROUNDS_PER_LEVEL[prev.settings.speed]);
  const [sbAmt, bbAmt] = blindsAt(level, prev.settings.startCoins);
  const button = nextLiveIn(prev.seats, prev.button);
  let seats: QpSeat[] = prev.seats.map((x): QpSeat =>
    x.out
      ? { ...x, bet: 0, committed: 0, folded: true, allIn: false, acted: false, guess: null, guessed: false, last: null }
      : { ...x, bet: 0, committed: 0, folded: false, foldedOn: null, allIn: false, allInStage: null, acted: false, guess: null, guessed: false, startChips: x.chips, last: null },
  );
  const sbSeat = alive === 2 ? button : nextLiveIn(seats, button);
  const bbSeat = nextLiveIn(seats, sbSeat);
  seats = [...seats];
  seats[sbSeat] = { ...pay(seats[sbSeat], sbAmt), last: { kind: 'sb', amount: Math.min(sbAmt, seats[sbSeat].chips) } };
  seats[bbSeat] = { ...pay(seats[bbSeat], bbAmt), last: { kind: 'bb', amount: Math.min(bbAmt, seats[bbSeat].chips) } };
  return {
    ...prev,
    seats,
    deck,
    used,
    current,
    question: publicQuestion(current, 0, false),
    round,
    level,
    button,
    phase: 'guess',
    stage: 0,
    turn: bbSeat,
    turnSince: now,
    guessSince: now,
    currentBet: bbAmt,
    minRaise: bbAmt,
    aggressor: null,
    version: prev.version + 1,
  };
}

/** Eine Zahl tippen (solange die Tipp-Phase läuft, darf man den Tipp noch ändern) */
export function guess(prev: QpState, seat: number, value: number, rng: Rng = secureRandom, now = Date.now()): QpState {
  if (prev.phase !== 'guess') throw new QpError('Gerade wird nicht getippt.');
  const x = prev.seats[seat];
  if (!x || x.out) throw new QpError('Du spielst in dieser Runde nicht mit.');
  if (!Number.isFinite(value)) throw new QpError('Bitte eine Zahl eingeben.');
  const seats = [...prev.seats];
  seats[seat] = { ...x, guess: value, guessed: true };
  const s = { ...prev, seats, version: prev.version + 1 };
  return allGuessed(s) ? beginBetting(s, rng, now) : s;
}

const allGuessed = (s: QpState) => s.seats.every((x) => x.out || x.guessed);

/** Tippen vorbei: wer keinen Tipp hat, ist raus aus der Runde; dann die erste Setzrunde */
function beginBetting(prev: QpState, rng: Rng, now: number): QpState {
  const seats = prev.seats.map((x) => (!x.out && !x.guessed ? { ...x, folded: true, foldedOn: 0 as QpStage, last: { kind: 'fold' as const, amount: 0 } } : x));
  const s: QpState = { ...prev, seats, phase: 'bet', stage: 0 };
  // Erster nach dem Big Blind (heads-up: der Button bzw. Small Blind)
  return advance(s, prev.turn ?? prev.button, rng, now);
}

export interface QpLegal {
  canCheck: boolean;
  toCall: number;
  canRaise: boolean;
  minTo: number;
  maxTo: number;
}

export function legalOf(s: QpState, seat: number): QpLegal | null {
  if (s.turn !== seat || s.phase !== 'bet') return null;
  const x = s.seats[seat];
  const toCall = Math.min(s.currentBet - x.bet, x.chips);
  const maxTo = x.bet + x.chips;
  const [, bb] = blindsAt(s.level, s.settings.startCoins);
  const minTo = Math.min(maxTo, Math.max(s.currentBet + s.minRaise, bb));
  const others = s.seats.filter((y, i) => i !== seat && canAct(y)).length;
  return { canCheck: toCall === 0, toCall, canRaise: x.chips > toCall && others > 0, minTo, maxTo };
}

export function act(prev: QpState, seat: number, action: QpAction, rng: Rng = secureRandom, now = Date.now()): QpState {
  const legal = legalOf(prev, seat);
  if (!legal) throw new QpError('Du bist gerade nicht dran.');
  const seats = [...prev.seats];
  let x = seats[seat];
  let { currentBet, minRaise, aggressor } = prev;
  switch (action.type) {
    case 'fold':
      x = { ...x, folded: true, foldedOn: prev.stage, last: { kind: 'fold', amount: 0 } };
      break;
    case 'check':
      if (!legal.canCheck) throw new QpError('Schieben geht nicht – es liegt ein Einsatz.');
      x = { ...x, last: { kind: 'check', amount: 0 } };
      break;
    case 'call':
      if (legal.toCall === 0) {
        x = { ...x, last: { kind: 'check', amount: 0 } };
        break;
      }
      x = pay(x, legal.toCall, prev.stage);
      x = { ...x, last: { kind: x.allIn ? 'allin' : 'call', amount: x.bet } };
      break;
    case 'raise': {
      if (!legal.canRaise) throw new QpError('Erhöhen geht hier nicht mehr.');
      const to = Math.min(Math.round(action.to), legal.maxTo);
      if (to < legal.minTo && to < legal.maxTo) throw new QpError(`Mindestens auf ${legal.minTo} erhöhen.`);
      if (to <= currentBet) throw new QpError('Das ist keine Erhöhung.');
      x = pay(x, to - x.bet, prev.stage);
      const raiseBy = to - currentBet;
      if (raiseBy >= minRaise) minRaise = raiseBy;
      currentBet = to;
      x = { ...x, last: { kind: x.allIn ? 'allin' : 'raise', amount: to } };
      aggressor = x.uid;
      for (let i = 0; i < seats.length; i++) if (i !== seat && canAct(seats[i])) seats[i] = { ...seats[i], acted: false };
      break;
    }
  }
  seats[seat] = { ...x, acted: true };
  return advance({ ...prev, seats, currentBet, minRaise, aggressor, version: prev.version + 1 }, seat, rng, now);
}

function advance(s: QpState, from: number, rng: Rng, now: number): QpState {
  if (s.seats.filter(inHand).length <= 1) return finishRound(s, now);
  for (let k = 1; k <= s.seats.length; k++) {
    const i = (from + k) % s.seats.length;
    const x = s.seats[i];
    if (canAct(x) && (!x.acted || x.bet < s.currentBet)) {
      const othersCanAct = s.seats.some((y, j) => j !== i && canAct(y));
      if (!othersCanAct && x.bet >= s.currentBet) break;
      return { ...s, turn: i, turnSince: now };
    }
  }
  return nextStage(s, rng, now);
}

/** Setzrunde fertig: nach der letzten der Showdown, sonst wartet der Tisch auf den Gastgeber */
function nextStage(s: QpState, _rng: Rng, now: number): QpState {
  const seats = s.seats.map((x) => ({ ...x, bet: 0, acted: false }));
  if (s.stage >= 3) return finishRound({ ...s, seats }, now);
  const [, bb] = blindsAt(s.level, s.settings.startCoins);
  return { ...s, seats, phase: 'reveal', currentBet: 0, minRaise: bb, turn: null, turnSince: now };
}

/** Gastgeber deckt auf: Hinweis 1, Hinweis 2 bzw. die Antwort; danach wird wieder gesetzt */
export function reveal(prev: QpState, _rng: Rng = secureRandom, now = Date.now()): QpState {
  if (prev.phase !== 'reveal') throw new QpError('Gerade gibt es nichts aufzudecken.');
  const stage = Math.min(3, prev.stage + 1) as QpStage;
  const next: QpState = { ...prev, stage, phase: 'bet', question: publicQuestion(prev.current!, stage, false), turn: null, version: prev.version + 1 };
  // Alle bis auf höchstens einen sind All-in: nicht mehr setzen, nur noch aufdecken
  if (next.seats.filter(canAct).length > 1) {
    for (let k = 1; k <= next.seats.length; k++) {
      const i = (prev.button + k) % next.seats.length;
      if (canAct(next.seats[i])) return { ...next, turn: i, turnSince: now };
    }
  }
  return stage >= 3 ? finishRound(next, now) : { ...next, phase: 'reveal', turnSince: now };
}

/** Gastgeber startet die nächste Frage */
export function nextQuestion(prev: QpState, rng: Rng = secureRandom, now = Date.now()): QpState {
  if (prev.phase !== 'done') throw new QpError('Die Frage läuft noch.');
  return startRound(prev, rng, now);
}

/** Abstand eines Tipps zur Antwort */
export const distance = (g: number, answer: number) => Math.abs(g - answer);
export const relError = (g: number, answer: number) => (answer === 0 ? Math.abs(g) : Math.abs(g - answer) / Math.abs(answer));

function finishRound(s: QpState, now: number): QpState {
  const q = s.current!;
  const contenders = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => inHand(x));
  const showdown = contenders.length > 1;
  const dist = (i: number) => distance(s.seats[i].guess ?? Number.POSITIVE_INFINITY, q.answer);

  const levels = [...new Set(s.seats.filter((x) => x.committed > 0).map((x) => x.committed))].sort((a, b) => a - b);
  const won = s.seats.map(() => 0);
  const pots: QpPot[] = [];
  let prevLevel = 0;
  // Niemand mehr im Spiel (keiner hat getippt): jeder bekommt seinen Einsatz zurück
  if (!contenders.length) s.seats.forEach((x, i) => (won[i] = x.committed));
  else for (const lvl of levels) {
    const payers = s.seats.filter((x) => x.committed >= lvl).length;
    const amount = (lvl - prevLevel) * payers;
    const eligible = contenders.filter(({ x }) => x.committed >= lvl).map(({ i }) => i);
    prevLevel = lvl;
    if (amount <= 0) continue;
    if (!eligible.length) {
      const top = [...contenders].sort((a, b) => b.x.committed - a.x.committed)[0];
      if (top) won[top.i] += amount;
      continue;
    }
    let winners = eligible;
    if (eligible.length > 1) {
      const best = Math.min(...eligible.map(dist));
      winners = eligible.filter((i) => dist(i) === best);
    }
    const share = Math.floor(amount / winners.length);
    let rest = amount - share * winners.length;
    const ordered = [...winners].sort((a, b) => ((a - s.button + s.seats.length) % s.seats.length) - ((b - s.button + s.seats.length) % s.seats.length));
    for (const w of ordered) {
      won[w] += share + (rest > 0 ? 1 : 0);
      if (rest > 0) rest--;
    }
    const key = winners.map((i) => s.seats[i].uid);
    const last = pots[pots.length - 1];
    if (last && last.winners.join() === key.join()) last.amount += amount;
    else pots.push({ amount, winners: key });
  }

  let seats = s.seats.map((x, i) => ({ ...x, chips: x.chips + won[i], bet: 0, committed: 0, low: x.out ? x.low : Math.min(x.low, x.chips + won[i]) }));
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

  // Bester Tipp unter allen, die getippt haben (auch wer ausgestiegen ist)
  const guessers = s.seats.filter((x) => !x.out && x.guess !== null);
  const bestDist = guessers.length ? Math.min(...guessers.map((x) => distance(x.guess!, q.answer))) : null;
  const sdBest = showdown ? Math.min(...contenders.map(({ i }) => dist(i))) : null;
  const [sb, bb] = blindsAt(s.level, s.settings.startCoins);
  const record: QpRoundRecord = {
    round: s.round,
    level: s.level,
    sb,
    bb,
    question: { id: q.id, text: q.text, answer: q.answer, unit: q.unit ?? '', category: q.category ?? '' },
    pots,
    showdown,
    stage: s.stage,
    aggressor: s.aggressor,
    busted: bustedRec,
    at: now,
    seats: s.seats
      .map((x, i) => ({ x, i }))
      .filter(({ x }) => !x.out)
      .map(({ x, i }) => ({
        uid: x.uid,
        startChips: x.startChips,
        chipsAfter: seats[i].chips,
        committed: x.committed,
        won: won[i],
        delta: won[i] - x.committed,
        folded: x.folded,
        foldedOn: x.foldedOn,
        allIn: x.allIn,
        allInStage: x.allInStage,
        guess: x.guess,
        shown: showdown && inHand(x),
        error: x.guess === null ? null : relError(x.guess, q.answer),
        best: x.guess !== null && bestDist !== null && distance(x.guess, q.answer) === bestDist,
        wonShowdown: showdown && inHand(x) && dist(i) === sdBest,
      })),
  };
  const next: QpState = {
    ...s,
    seats,
    phase: 'done',
    stage: 3,
    question: publicQuestion(q, 3, true),
    turn: null,
    currentBet: 0,
    roundEndedAt: now,
    history: [...s.history, record],
    version: s.version + 1,
  };
  const alive = seats.filter((x) => !x.out);
  if (alive.length <= 1 || (s.settings.end === 'questions' && s.round >= s.settings.questions)) return finishGame(next, now);
  return next;
}

/** Spielende: Plätze für alle, die noch dabei sind, nach Coins */
function finishGame(s: QpState, now: number): QpState {
  const alive = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => !x.out);
  alive.sort((a, b) => b.x.chips - a.x.chips || b.x.startChips - a.x.startChips);
  const seats = [...s.seats];
  alive.forEach(({ i }, k) => (seats[i] = { ...seats[i], place: k + 1 }));
  return { ...s, seats, phase: 'over', turn: null, roundEndedAt: s.roundEndedAt || now, version: s.version + 1 };
}

/** Zeitüberschreitung, Abwesende, die Pause zwischen den Runden */
export function nudge(s: QpState, rng: Rng = secureRandom, now = Date.now()): QpState {
  if (s.phase === 'done') throw new QpError('Der Gastgeber startet die nächste Frage.');
  if (s.phase === 'reveal') throw new QpError('Der Gastgeber deckt als Nächstes auf.');
  if (s.phase === 'guess') {
    const missing = s.seats.filter((x) => !x.out && !x.guessed);
    const timeUp = now - s.guessSince >= s.settings.guessSeconds * 1000;
    if (!timeUp && !missing.every((x) => x.away)) throw new QpError('Es wird noch getippt.');
    return beginBetting({ ...s, version: s.version + 1 }, rng, now);
  }
  if (s.phase !== 'bet' || s.turn === null) throw new QpError('Gerade ist niemand dran.');
  const x = s.seats[s.turn];
  if (!x.away && now - s.turnSince < TURN_MS) throw new QpError('Die Zeit läuft noch.');
  const legal = legalOf(s, s.turn)!;
  return act(s, s.turn, legal.canCheck ? { type: 'check' } : { type: 'fold' }, rng, now);
}

/** Öffentliche Ansicht: Tipps verdeckt (bis zum Showdown), Fragen-Stapel und Antwort geheim */
export function publicQp(s: QpState): QpState {
  return {
    ...s,
    current: null,
    deck: [],
    seats: s.seats.map((x) => ({ ...x, guess: null })),
    history: s.history.map((h) => ({ ...h, seats: h.seats.map((x) => (x.shown ? x : { ...x, guess: null, error: null, best: false })) })),
  };
}

/** Endstand */
export function standings(s: QpState): { uid: string; place: number }[] {
  return s.seats
    .map((x) => ({ uid: x.uid, place: x.place ?? 0 }))
    .filter((x) => x.place > 0)
    .sort((a, b) => a.place - b.place);
}

/** Zahl hübsch formatieren (deutsch, mit Einheit) */
export function fmtAnswer(n: number, unit = ''): string {
  const s = Number.isInteger(n) ? n.toLocaleString('de-DE') : n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return unit ? `${s} ${unit}` : s;
}
