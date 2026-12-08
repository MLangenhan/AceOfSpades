// Blackjack-Spiellogik: reine Funktionen ohne Seiteneffekte, im Browser und in Deno nutzbar.
// Ein Tisch hat 1–4 Plätze gegen die Bank. Die Funktionen geben immer einen neuen Zustand zurück.
//
// Modi: lokal (Browser), Solo online, gemeinsamer Tisch, Turnier (feste Rundenzahl), Duell (ein Spieler ist die Bank).
// Zwei Regelsätze, siehe RULESETS. Die Bank trifft keine Entscheidungen: Sie zieht bis 16 und hält ab 17
// (im Casino-Regelsatz zieht sie auch auf Soft 17).

import { type Rng, secureRandom, shuffle, type Suit, SUITS } from '../engine/cards.ts';
import { recommend } from './strategy.ts';

/** Karte als "<Farbe>-<Wert>-<Deck>", z. B. "S-7-3" – gleiches Schema wie bei Doppelkopf */
export type BjCard = string;
export type BjRank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export const BJ_RANKS: BjRank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
/** Verdeckte Karte in der öffentlichen Ansicht */
export const HIDDEN = 'X';

export type RuleSet = 'freundlich' | 'casino';

export interface BjRules {
  decks: number;
  /** Bank zieht auf Soft 17 (H17) statt zu stehen (S17) */
  dealerHitsSoft17: boolean;
  /** Auszahlung für Blackjack, 1.5 = 3:2 */
  blackjackPays: number;
  doubleAfterSplit: boolean;
  /** Höchstzahl Hände nach dem Teilen */
  maxHands: number;
  /** Asse dürfen nochmal geteilt werden */
  resplitAces: boolean;
  /** Aufgeben nach dem Blackjack-Check der Bank: halber Einsatz zurück */
  surrender: boolean;
  /** So viele Karten ohne Überkaufen gewinnen sofort (0 = aus) */
  charlie: number;
  /** Anteil des Schuhs, nach dem neu gemischt wird */
  penetration: number;
  minBet: number;
  maxBet: number;
}

/**
 * Freundlich: nah an echten Regeln, aber mit perfekter Basisstrategie leicht zugunsten der Spieler.
 * Casino: strenge Standardregeln wie in den meisten Spielbanken, die Bank hat ihren üblichen kleinen Vorteil.
 */
export const RULESETS: Record<RuleSet, BjRules> = {
  freundlich: {
    decks: 1,
    dealerHitsSoft17: false,
    blackjackPays: 1.5,
    doubleAfterSplit: true,
    maxHands: 4,
    resplitAces: true,
    surrender: true,
    charlie: 6,
    penetration: 0.7,
    minBet: 10,
    maxBet: 500,
  },
  casino: {
    decks: 6,
    dealerHitsSoft17: true,
    blackjackPays: 1.5,
    doubleAfterSplit: true,
    maxHands: 4,
    resplitAces: false,
    surrender: false,
    charlie: 0,
    penetration: 0.75,
    minBet: 10,
    maxBet: 500,
  },
};

export const RULESET_LABEL: Record<RuleSet, string> = { freundlich: 'Freundlich', casino: 'Casino' };

export type BjMode = 'local' | 'solo' | 'table' | 'tournament' | 'duel';
export const MODE_LABEL: Record<BjMode, string> = {
  local: 'Lokal',
  solo: 'Solo',
  table: 'Gemeinsamer Tisch',
  tournament: 'Turnier',
  duel: 'Duell',
};

export interface BjSettings {
  mode: BjMode;
  ruleset: RuleSet;
  startChips: number;
  /** Turnier und Duell: nach so vielen Runden ist Schluss (0 = offen) */
  rounds: number;
}

export const DEFAULT_SETTINGS: BjSettings = { mode: 'local', ruleset: 'freundlich', startChips: 1000, rounds: 0 };

export function normalizeBjSettings(raw: unknown): BjSettings {
  const r = (raw ?? {}) as Partial<BjSettings>;
  const mode: BjMode = ['local', 'solo', 'table', 'tournament', 'duel'].includes(r.mode as string) ? (r.mode as BjMode) : 'table';
  const ruleset: RuleSet = r.ruleset === 'casino' ? 'casino' : 'freundlich';
  const rounds = mode === 'tournament' ? clampInt(r.rounds, 5, 50, 15) : mode === 'duel' ? clampInt(r.rounds, 0, 50, 20) : 0;
  return { mode, ruleset, startChips: 1000, rounds };
}

function clampInt(v: unknown, min: number, max: number, fallback: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export type HandResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export interface BjHand {
  cards: BjCard[];
  bet: number;
  doubled: boolean;
  done: boolean;
  fromSplit: boolean;
  surrendered?: boolean;
  result?: HandResult;
  /** Was nach der Runde zurückkommt (Einsatz eingeschlossen) */
  payout?: number;
}

export interface BjSeat {
  uid: string;
  chips: number;
  /** null = hat noch nicht gesetzt, 0 = setzt diese Runde aus */
  bet: number | null;
  hands: BjHand[];
  /** Entscheidungen dieser Runde und wie viele davon von der Basisstrategie abwichen */
  decisions: number;
  mistakes: number;
}

export interface BjSeatRecord {
  uid: string;
  staked: number;
  delta: number;
  chipsAfter: number;
  hands: { cards: BjCard[]; total: number; result: HandResult; doubled: boolean; split: boolean }[];
  decisions: number;
  mistakes: number;
}

export interface BjRoundRecord {
  round: number;
  dealer: { cards: BjCard[]; total: number };
  seats: BjSeatRecord[];
  /** Duell: wer die Bank war */
  banker?: string;
  bankerDelta?: number;
}

export type BjPhase = 'betting' | 'playing' | 'done' | 'over';

export interface BjState {
  rules: BjRules;
  settings: BjSettings;
  version: number;
  shoe: BjCard[];
  /** Karten im Schuh (in der öffentlichen Ansicht ist shoe leer) */
  shoeLeft: number;
  shoeSize: number;
  /** Wurde vor dieser Runde neu gemischt? */
  reshuffled: boolean;
  round: number;
  phase: BjPhase;
  seats: BjSeat[];
  turn: { seat: number; hand: number } | null;
  /** Seit wann der aktuelle Platz dran ist (ms) */
  turnSince: number;
  dealer: BjCard[];
  holeRevealed: boolean;
  /** Duell: Index des Platzes, der diese Runde die Bank ist */
  banker: number | null;
  history: BjRoundRecord[];
}

export type BjAction = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export class BjError extends Error {}

// ---------- Karten und Werte ----------

export const bjSuit = (c: BjCard) => c.split('-')[0] as Suit;
export const bjRank = (c: BjCard) => c.split('-')[1] as BjRank;

export function cardValue(c: BjCard): number {
  const r = bjRank(c);
  if (r === 'A') return 11;
  if (r === 'J' || r === 'Q' || r === 'K') return 10;
  return Number(r);
}

/** Summe einer Hand; soft = ein Ass zählt noch als 11 */
export function handValue(cards: BjCard[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c === HIDDEN) continue;
    total += cardValue(c);
    if (bjRank(c) === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export const isBust = (cards: BjCard[]) => handValue(cards).total > 21;
export const isNatural = (cards: BjCard[]) => cards.length === 2 && handValue(cards).total === 21;

export function createShoe(decks: number, rng: Rng = secureRandom): BjCard[] {
  const cards: BjCard[] = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of BJ_RANKS) cards.push(`${s}-${r}-${d}`);
  return shuffle(cards, rng);
}

// ---------- Tisch ----------

const newSeat = (uid: string, chips: number): BjSeat => ({ uid, chips, bet: null, hands: [], decisions: 0, mistakes: 0 });

export function createTable(players: string[], settings: Partial<BjSettings> = {}, rng: Rng = secureRandom): BjState {
  const st = { ...DEFAULT_SETTINGS, ...settings };
  const rules = RULESETS[st.ruleset];
  const shoe = createShoe(rules.decks, rng);
  if (!players.length || players.length > 4) throw new BjError('Ein Tisch hat 1 bis 4 Plätze.');
  if (st.mode === 'duel' && players.length !== 2) throw new BjError('Ein Duell braucht genau zwei Spieler.');
  return {
    rules,
    settings: st,
    version: 0,
    shoe,
    shoeLeft: shoe.length,
    shoeSize: shoe.length,
    reshuffled: false,
    round: 0,
    phase: 'betting',
    seats: players.map((u) => newSeat(u, st.startChips)),
    turn: null,
    turnSince: 0,
    dealer: [],
    holeRevealed: false,
    banker: st.mode === 'duel' ? 0 : null,
    history: [],
  };
}

/** Wer am Tisch sitzt, hat sich geändert: zwischen den Runden Plätze ergänzen oder streichen */
export function syncSeats(s: BjState, players: string[]): BjState {
  if (s.phase === 'playing') return s;
  if (s.settings.mode === 'duel' || (s.settings.mode === 'tournament' && s.round > 0)) return s;
  const keep = s.seats.filter((x) => players.includes(x.uid));
  const add = players.filter((u) => !s.seats.some((x) => x.uid === u)).map((u) => newSeat(u, s.settings.startChips));
  const seats = [...keep, ...add].slice(0, 4);
  if (seats.length === s.seats.length && seats.every((x, i) => x === s.seats[i])) return s;
  return { ...s, seats, version: s.version + 1 };
}

/** Größter erlaubter Einsatz für einen Platz */
export function maxBetOf(s: BjState, seat: number): number {
  let max = Math.min(s.rules.maxBet, s.seats[seat].chips);
  // Duell: die Bank muss den Gewinn auch zahlen können (Blackjack 3:2)
  if (s.banker !== null) max = Math.min(max, Math.floor(s.seats[s.banker].chips / 1.5));
  return max;
}

export function canBet(s: BjState, seat: number, bet: number): boolean {
  if (s.phase !== 'betting' && s.phase !== 'done') return false;
  if (s.phase === 'betting' && s.banker === seat) return false;
  if (bet === 0) return s.settings.mode === 'table' || s.settings.mode === 'tournament';
  // Nach einer Runde: im Duell wechselt die Bank – dann setzt der andere Platz
  const banker = s.phase === 'done' && s.settings.mode === 'duel' ? s.round % 2 : s.banker;
  if (banker === seat) return false;
  const probe = banker === s.banker ? s : { ...s, banker };
  return Number.isInteger(bet) && bet >= s.rules.minBet && bet <= maxBetOf(probe, seat);
}

/** Neue Runde vorbereiten: Karten vom Tisch, Einsätze offen, im Duell wechselt die Bank */
function openBetting(s: BjState): BjState {
  const banker = s.settings.mode === 'duel' ? s.round % 2 : null;
  return {
    ...s,
    phase: 'betting',
    dealer: [],
    holeRevealed: false,
    turn: null,
    banker,
    seats: s.seats.map((x) => ({ ...x, bet: null, hands: [], decisions: 0, mistakes: 0 })),
  };
}

/** Wer kann diese Runde überhaupt setzen? */
const canPlay = (s: BjState, i: number) => s.banker !== i && s.seats[i].chips >= s.rules.minBet && maxBetOf(s, i) >= s.rules.minBet;

/** Wer muss in dieser Setzrunde noch setzen? */
export function waitingFor(s: BjState): number[] {
  if (s.phase !== 'betting') return [];
  return s.seats.map((_, i) => i).filter((i) => s.seats[i].bet === null && canPlay(s, i));
}

/** Einsatz setzen (0 = aussetzen). Haben alle gesetzt, wird ausgeteilt. */
export function placeBet(s: BjState, seat: number, bet: number, rng: Rng = secureRandom, now = Date.now()): BjState {
  if (!s.seats[seat]) throw new BjError('Du sitzt nicht an diesem Tisch.');
  if (s.phase === 'over') throw new BjError('Das Spiel ist vorbei.');
  if (!canBet(s, seat, bet)) throw new BjError('Ungültiger Einsatz.');
  let next = s.phase === 'done' ? openBetting(s) : s;
  next = { ...next, seats: next.seats.map((x, i) => (i === seat ? { ...x, bet } : x)), version: s.version + 1 };
  if (waitingFor(next).length) return next;
  if (!next.seats.some((x) => (x.bet ?? 0) > 0)) return next;
  return deal(next, rng, now);
}

/** Austeilen, auch wenn nicht alle gesetzt haben (die übrigen setzen aus) */
export function forceDeal(s: BjState, rng: Rng = secureRandom, now = Date.now()): BjState {
  if (s.phase !== 'betting') throw new BjError('Gerade wird nicht gesetzt.');
  return deal({ ...s, version: s.version + 1 }, rng, now);
}

function deal(s: BjState, rng: Rng, now: number): BjState {
  const players = s.seats.map((_, i) => i).filter((i) => (s.seats[i].bet ?? 0) > 0);
  if (!players.length) throw new BjError('Niemand hat gesetzt.');
  let shoe = s.shoe;
  let reshuffled = false;
  let shoeSize = s.shoeSize;
  if (shoe.length < s.shoeSize * (1 - s.rules.penetration) || shoe.length < 10 + players.length * 12) {
    shoe = createShoe(s.rules.decks, rng);
    shoeSize = shoe.length;
    reshuffled = true;
  }
  shoe = [...shoe];
  const draw = () => shoe.pop()!;
  const first = players.map(() => draw());
  const up = draw();
  const second = players.map(() => draw());
  const hole = draw();
  const seats = s.seats.map((x, i) => {
    const k = players.indexOf(i);
    if (k < 0) return { ...x, bet: x.bet ?? 0, hands: [] };
    const cards = [first[k], second[k]];
    return {
      ...x,
      chips: x.chips - x.bet!,
      hands: [{ cards, bet: x.bet!, doubled: false, done: isNatural(cards), fromSplit: false }],
      decisions: 0,
      mistakes: 0,
    };
  });
  const next: BjState = {
    ...s,
    shoe,
    shoeLeft: shoe.length,
    shoeSize,
    reshuffled,
    round: s.round + 1,
    phase: 'playing',
    seats,
    dealer: [up, hole],
    holeRevealed: false,
    turn: null,
  };
  // Die Bank schaut bei Ass oder Zehn nach: Blackjack beendet die Runde sofort
  if (isNatural(next.dealer)) return settle({ ...next, seats: next.seats.map((x) => ({ ...x, hands: x.hands.map((h) => ({ ...h, done: true })) })) });
  return advance(next, now);
}

/** Nächste offene Hand suchen; gibt es keine mehr, spielt die Bank */
function advance(s: BjState, now: number): BjState {
  const start = s.turn ? s.turn.seat : 0;
  for (let i = start; i < s.seats.length; i++) {
    const h = s.seats[i].hands.findIndex((x) => !x.done);
    if (h >= 0) {
      const same = s.turn && s.turn.seat === i;
      return { ...s, turn: { seat: i, hand: h }, turnSince: same ? s.turnSince : now };
    }
  }
  return finishRound({ ...s, turn: null });
}

export function legalActions(s: BjState, seat: number): BjAction[] {
  if (s.phase !== 'playing' || !s.turn || s.turn.seat !== seat) return [];
  const x = s.seats[seat];
  const h = x.hands[s.turn.hand];
  if (!h || h.done) return [];
  const r = s.rules;
  const two = h.cards.length === 2;
  const aces = h.fromSplit && bjRank(h.cards[0]) === 'A';
  const acts: BjAction[] = [];
  if (!aces) acts.push('hit');
  acts.push('stand');
  if (two && !aces && x.chips >= h.bet && (!h.fromSplit || r.doubleAfterSplit)) acts.push('double');
  const pair = two && cardValue(h.cards[0]) === cardValue(h.cards[1]);
  if (pair && x.chips >= h.bet && x.hands.length < r.maxHands && (!aces || r.resplitAces)) acts.push('split');
  if (two && !h.fromSplit && r.surrender) acts.push('surrender');
  return acts;
}

export function act(s: BjState, seat: number, action: BjAction, now = Date.now()): BjState {
  const legal = legalActions(s, seat);
  if (!legal.includes(action)) throw new BjError('Dieser Zug ist gerade nicht erlaubt.');
  const shoe = [...s.shoe];
  const t = s.turn!;
  const x = { ...s.seats[seat], hands: s.seats[seat].hands.map((h) => ({ ...h, cards: [...h.cards] })) };
  const h = x.hands[t.hand];

  // Bewertung gegen die Basisstrategie (für Statistik und Trainer)
  const best = recommend(h.cards, s.dealer[0], s.rules, legal);
  x.decisions++;
  if (best !== action) x.mistakes++;

  const charlie = (cards: BjCard[]) => s.rules.charlie > 0 && cards.length >= s.rules.charlie && !isBust(cards);
  if (action === 'hit') {
    h.cards.push(shoe.pop()!);
    if (handValue(h.cards).total >= 21 || charlie(h.cards)) h.done = true;
  } else if (action === 'stand') {
    h.done = true;
  } else if (action === 'surrender') {
    h.surrendered = true;
    h.done = true;
  } else if (action === 'double') {
    x.chips -= h.bet;
    h.bet *= 2;
    h.doubled = true;
    h.cards.push(shoe.pop()!);
    h.done = true;
  } else if (action === 'split') {
    x.chips -= h.bet;
    const aces = bjRank(h.cards[0]) === 'A';
    const mk = (c: BjCard): BjHand => {
      const cards = [c, shoe.pop()!];
      // Geteilte Asse: nur eine Karte – außer es kommt wieder ein Ass und nochmal Teilen ist erlaubt
      const again = aces && s.rules.resplitAces && bjRank(cards[1]) === 'A';
      return { cards, bet: h.bet, doubled: false, fromSplit: true, done: (aces && !again) || handValue(cards).total === 21 };
    };
    x.hands.splice(t.hand, 1, mk(h.cards[0]), mk(h.cards[1]));
  }

  const seats = s.seats.map((y, i) => (i === seat ? x : y));
  const next: BjState = { ...s, shoe, shoeLeft: shoe.length, seats, version: s.version + 1 };
  return advance(next, now);
}

/** Wer zu lange überlegt, hält automatisch (darf jeder am Tisch anstoßen) */
export const NUDGE_MS = 30_000;
export function nudge(s: BjState, now = Date.now()): BjState {
  if (s.phase !== 'playing' || !s.turn) throw new BjError('Gerade ist niemand dran.');
  if (now - s.turnSince < NUDGE_MS) throw new BjError('Noch etwas Geduld.');
  const seat = s.turn.seat;
  const x = { ...s.seats[seat], hands: s.seats[seat].hands.map((h) => ({ ...h, done: true })) };
  return advance({ ...s, seats: s.seats.map((y, i) => (i === seat ? x : y)), version: s.version + 1 }, now);
}

/** Ist diese Hand schon entschieden, ohne dass die Bank ziehen muss? */
const resolved = (h: BjHand, charlie: number) =>
  isBust(h.cards) || !!h.surrendered || (!h.fromSplit && isNatural(h.cards)) || (charlie > 0 && h.cards.length >= charlie);

/** Bank spielt ihre Hand aus (nur wenn noch eine Spielerhand im Rennen ist), dann wird abgerechnet */
function finishRound(s: BjState): BjState {
  const shoe = [...s.shoe];
  const dealer = [...s.dealer];
  const alive = s.seats.some((x) => x.hands.some((h) => !resolved(h, s.rules.charlie)));
  if (alive) {
    for (;;) {
      const { total, soft } = handValue(dealer);
      if (total < 17 || (total === 17 && soft && s.rules.dealerHitsSoft17)) dealer.push(shoe.pop()!);
      else break;
    }
  }
  return settle({ ...s, shoe, shoeLeft: shoe.length, dealer });
}

function settle(s: BjState): BjState {
  const dealerTotal = handValue(s.dealer).total;
  const dealerBJ = isNatural(s.dealer);
  const records: BjSeatRecord[] = [];
  let bankerDelta = 0;
  const seats = s.seats.map((x) => {
    if (!x.hands.length) return x;
    const hands = x.hands.map((h) => {
      const total = handValue(h.cards).total;
      const natural = !h.fromSplit && isNatural(h.cards);
      const charlie = s.rules.charlie > 0 && h.cards.length >= s.rules.charlie && total <= 21;
      let result: HandResult;
      let payout: number;
      if (h.surrendered) [result, payout] = ['surrender', Math.floor(h.bet / 2)];
      else if (total > 21) [result, payout] = ['bust', 0];
      else if (natural && dealerBJ) [result, payout] = ['push', h.bet];
      else if (natural) [result, payout] = ['blackjack', h.bet + Math.floor(h.bet * s.rules.blackjackPays)];
      else if (dealerBJ) [result, payout] = ['lose', 0];
      else if (charlie || dealerTotal > 21 || total > dealerTotal) [result, payout] = ['win', h.bet * 2];
      else if (total === dealerTotal) [result, payout] = ['push', h.bet];
      else [result, payout] = ['lose', 0];
      return { ...h, done: true, result, payout };
    });
    const staked = hands.reduce((n, h) => n + h.bet, 0);
    let won = hands.reduce((n, h) => n + (h.payout ?? 0), 0);
    // Duell: Die Bank zahlt höchstens, was sie hat
    if (s.banker !== null) {
      const bank = s.seats[s.banker].chips + bankerDelta;
      if (won - staked > bank) won = staked + bank;
      bankerDelta -= won - staked;
    }
    const chips = x.chips + won;
    records.push({
      uid: x.uid,
      staked,
      delta: won - staked,
      chipsAfter: chips,
      hands: hands.map((h) => ({ cards: h.cards, total: handValue(h.cards).total, result: h.result!, doubled: h.doubled, split: h.fromSplit })),
      decisions: x.decisions,
      mistakes: x.mistakes,
    });
    return { ...x, chips, hands };
  });
  if (s.banker !== null) {
    const b = s.banker;
    seats[b] = { ...seats[b], chips: seats[b].chips + bankerDelta };
  }
  const record: BjRoundRecord = {
    round: s.round,
    dealer: { cards: s.dealer, total: dealerTotal },
    seats: records,
    ...(s.banker !== null ? { banker: s.seats[s.banker].uid, bankerDelta } : {}),
  };
  const next: BjState = { ...s, seats, phase: 'done', turn: null, holeRevealed: true, history: [...s.history, record] };
  return isOver(next) ? { ...next, phase: 'over' } : next;
}

function isOver(s: BjState): boolean {
  const { mode, rounds } = s.settings;
  if ((mode === 'tournament' || mode === 'duel') && rounds > 0 && s.round >= rounds) return true;
  if (mode === 'tournament') return s.seats.every((x) => x.chips < s.rules.minBet);
  if (mode === 'duel') return s.seats.some((x) => x.chips < s.rules.minBet);
  return false;
}

/** Pleite: kein Mindesteinsatz mehr möglich */
export const isBroke = (s: BjState, seat: number) => s.phase !== 'playing' && s.seats[seat].chips < s.rules.minBet;

/** Neuer Abend am selben Tisch: alle wieder mit Startchips */
export function resetTable(s: BjState, players: string[], settings: BjSettings = s.settings, rng: Rng = secureRandom): BjState {
  const fresh = createTable(players, settings, rng);
  return { ...fresh, version: s.version + 1 };
}

/** Was alle sehen dürfen: ohne Schuh und ohne verdeckte Bankkarte */
export function publicBj(s: BjState): BjState {
  return {
    ...s,
    shoe: [],
    dealer: s.holeRevealed || s.dealer.length < 2 ? s.dealer : [s.dealer[0], HIDDEN, ...s.dealer.slice(2)],
  };
}

/** Rangfolge am Ende von Turnier oder Duell */
export function standings(s: BjState): { uid: string; chips: number; rank: number }[] {
  const sorted = [...s.seats].sort((a, b) => b.chips - a.chips);
  return sorted.map((x) => ({ uid: x.uid, chips: x.chips, rank: sorted.findIndex((y) => y.chips === x.chips) + 1 }));
}

// ---------- Auswertung für die Punkteliste ----------

export interface BjStats {
  rounds: number;
  hands: number;
  wins: number;
  losses: number;
  pushes: number;
  blackjacks: number;
  biggestWin: number;
  peak: number;
  decisions: number;
  mistakes: number;
}

export function bjStats(history: BjRoundRecord[], uid: string, startChips: number): BjStats {
  const st: BjStats = { rounds: 0, hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, biggestWin: 0, peak: startChips, decisions: 0, mistakes: 0 };
  for (const r of history) {
    const me = r.seats.find((x) => x.uid === uid);
    if (!me) continue;
    st.rounds++;
    for (const h of me.hands) {
      st.hands++;
      if (h.result === 'win' || h.result === 'blackjack') st.wins++;
      else if (h.result === 'push') st.pushes++;
      else st.losses++;
      if (h.result === 'blackjack') st.blackjacks++;
    }
    st.biggestWin = Math.max(st.biggestWin, me.delta);
    st.peak = Math.max(st.peak, me.chipsAfter);
    st.decisions += me.decisions;
    st.mistakes += me.mistakes;
  }
  return st;
}
