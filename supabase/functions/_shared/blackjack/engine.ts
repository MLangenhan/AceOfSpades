// Blackjack-Spiellogik: reine Funktionen ohne Seiteneffekte, im Browser und in Deno nutzbar.
// Erster Spielmodus: eine Person gegen die Bank. Die Funktionen geben immer einen neuen Zustand zurück.
//
// Regeln (Standard, über BjRules anpassbar):
// - 6 Decks im Schuh, neu gemischt, sobald drei Viertel verbraucht sind
// - Bank steht auf allen 17 (auch Soft 17), schaut bei Ass oder Zehn offen nach Blackjack
// - Blackjack zahlt 3:2, Gewinn 1:1, Gleichstand gibt den Einsatz zurück
// - Verdoppeln auf den ersten zwei Karten, auch nach dem Teilen
// - Teilen bei zwei gleichwertigen Karten, einmal pro Runde; geteilte Asse bekommen je nur eine Karte
// - Keine Versicherung, kein Aufgeben

import { type Rng, secureRandom, shuffle, type Suit, SUITS } from '../engine/cards.ts';

/** Karte als "<Farbe>-<Wert>-<Deck>", z. B. "S-7-3" – gleiches Schema wie bei Doppelkopf */
export type BjCard = string;
export type BjRank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export const BJ_RANKS: BjRank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export interface BjRules {
  decks: number;
  /** Bank zieht auf Soft 17 (H17) statt zu stehen (S17) */
  dealerHitsSoft17: boolean;
  /** Auszahlung für Blackjack, 1.5 = 3:2 */
  blackjackPays: number;
  doubleAfterSplit: boolean;
  /** Wie oft pro Runde geteilt werden darf */
  maxSplits: number;
  /** Anteil des Schuhs, nach dem neu gemischt wird */
  penetration: number;
  startChips: number;
  minBet: number;
  maxBet: number;
}

export const DEFAULT_BJ_RULES: BjRules = {
  decks: 6,
  dealerHitsSoft17: false,
  blackjackPays: 1.5,
  doubleAfterSplit: true,
  maxSplits: 1,
  penetration: 0.75,
  startChips: 1000,
  minBet: 10,
  maxBet: 500,
};

export type HandResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';

export interface BjHand {
  cards: BjCard[];
  bet: number;
  doubled: boolean;
  done: boolean;
  fromSplit: boolean;
  result?: HandResult;
  /** Was nach der Runde zurückkommt (Einsatz eingeschlossen) */
  payout?: number;
}

export interface BjRoundRecord {
  round: number;
  /** Gesamter Einsatz dieser Runde (mit Verdoppeln und Teilen) */
  staked: number;
  /** Gewinn oder Verlust der Runde */
  delta: number;
  chipsAfter: number;
  hands: { cards: BjCard[]; total: number; result: HandResult; doubled: boolean }[];
  dealer: { cards: BjCard[]; total: number };
}

export type BjPhase = 'betting' | 'player' | 'done';

export interface BjState {
  rules: BjRules;
  shoe: BjCard[];
  shoeSize: number;
  /** Wurde vor dieser Runde neu gemischt? */
  reshuffled: boolean;
  chips: number;
  round: number;
  phase: BjPhase;
  hands: BjHand[];
  active: number;
  dealer: BjCard[];
  /** Ist die verdeckte Karte der Bank aufgedeckt? */
  holeRevealed: boolean;
  splits: number;
  history: BjRoundRecord[];
}

export type BjAction = 'hit' | 'stand' | 'double' | 'split';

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

// ---------- Spielablauf ----------

export function createBjGame(rules: Partial<BjRules> = {}, rng: Rng = secureRandom): BjState {
  const r = { ...DEFAULT_BJ_RULES, ...rules };
  const shoe = createShoe(r.decks, rng);
  return {
    rules: r,
    shoe,
    shoeSize: shoe.length,
    reshuffled: false,
    chips: r.startChips,
    round: 0,
    phase: 'betting',
    hands: [],
    active: 0,
    dealer: [],
    holeRevealed: false,
    splits: 0,
    history: [],
  };
}

export function canBet(s: BjState, bet: number): boolean {
  return (s.phase === 'betting' || s.phase === 'done') && Number.isInteger(bet) && bet >= s.rules.minBet && bet <= s.rules.maxBet && bet <= s.chips;
}

/** Einsatz setzen und austeilen: Spieler, Bank (offen), Spieler, Bank (verdeckt) */
export function startRound(s: BjState, bet: number, rng: Rng = secureRandom): BjState {
  if (!canBet(s, bet)) throw new Error('Ungültiger Einsatz');
  let shoe = s.shoe;
  let reshuffled = false;
  if (shoe.length < s.shoeSize * (1 - s.rules.penetration)) {
    shoe = createShoe(s.rules.decks, rng);
    reshuffled = true;
  }
  shoe = [...shoe];
  const draw = () => shoe.pop()!;
  const p1 = draw();
  const d1 = draw();
  const p2 = draw();
  const d2 = draw();
  const next: BjState = {
    ...s,
    shoe,
    shoeSize: reshuffled ? shoe.length + 4 : s.shoeSize,
    reshuffled,
    chips: s.chips - bet,
    round: s.round + 1,
    phase: 'player',
    hands: [{ cards: [p1, p2], bet, doubled: false, done: false, fromSplit: false }],
    active: 0,
    dealer: [d1, d2],
    holeRevealed: false,
    splits: 0,
  };
  // Blackjack auf einer Seite beendet die Runde sofort (die Bank schaut bei Ass/Zehn nach)
  if (isNatural(next.dealer) || isNatural(next.hands[0].cards)) return settle({ ...next, hands: [{ ...next.hands[0], done: true }] });
  return next;
}

export function legalActions(s: BjState): BjAction[] {
  if (s.phase !== 'player') return [];
  const h = s.hands[s.active];
  if (!h || h.done) return [];
  const acts: BjAction[] = ['hit', 'stand'];
  const two = h.cards.length === 2;
  const splitAces = h.fromSplit && bjRank(h.cards[0]) === 'A';
  if (splitAces) return ['stand'];
  if (two && s.chips >= h.bet && (!h.fromSplit || s.rules.doubleAfterSplit)) acts.push('double');
  if (two && s.chips >= h.bet && s.splits < s.rules.maxSplits && cardValue(h.cards[0]) === cardValue(h.cards[1])) acts.push('split');
  return acts;
}

export function act(s: BjState, action: BjAction): BjState {
  if (!legalActions(s).includes(action)) throw new Error(`Aktion nicht erlaubt: ${action}`);
  const shoe = [...s.shoe];
  const hands = s.hands.map((h) => ({ ...h, cards: [...h.cards] }));
  const h = hands[s.active];
  let chips = s.chips;
  let splits = s.splits;

  if (action === 'hit') {
    h.cards.push(shoe.pop()!);
    const { total } = handValue(h.cards);
    if (total >= 21) h.done = true;
  } else if (action === 'stand') {
    h.done = true;
  } else if (action === 'double') {
    chips -= h.bet;
    h.bet *= 2;
    h.doubled = true;
    h.cards.push(shoe.pop()!);
    h.done = true;
  } else if (action === 'split') {
    chips -= h.bet;
    splits++;
    const aces = bjRank(h.cards[0]) === 'A';
    const a: BjHand = { cards: [h.cards[0], shoe.pop()!], bet: h.bet, doubled: false, done: aces, fromSplit: true };
    const b: BjHand = { cards: [h.cards[1], shoe.pop()!], bet: h.bet, doubled: false, done: aces, fromSplit: true };
    if (!aces && handValue(a.cards).total === 21) a.done = true;
    if (!aces && handValue(b.cards).total === 21) b.done = true;
    hands.splice(s.active, 1, a, b);
  }

  const next: BjState = { ...s, shoe, hands, chips, splits };
  const open = hands.findIndex((x) => !x.done);
  if (open >= 0) return { ...next, active: open };
  return finishRound(next);
}

/** Bank spielt ihre Hand aus (nur wenn noch eine Spielerhand im Rennen ist), dann wird abgerechnet */
function finishRound(s: BjState): BjState {
  const shoe = [...s.shoe];
  const dealer = [...s.dealer];
  const alive = s.hands.some((h) => !isBust(h.cards));
  if (alive) {
    for (;;) {
      const { total, soft } = handValue(dealer);
      if (total < 17 || (total === 17 && soft && s.rules.dealerHitsSoft17)) dealer.push(shoe.pop()!);
      else break;
    }
  }
  return settle({ ...s, shoe, dealer });
}

function settle(s: BjState): BjState {
  const dealerTotal = handValue(s.dealer).total;
  const dealerBJ = isNatural(s.dealer);
  let chips = s.chips;
  const hands = s.hands.map((h) => {
    const total = handValue(h.cards).total;
    const natural = !h.fromSplit && isNatural(h.cards);
    let result: HandResult;
    let payout: number;
    if (total > 21) [result, payout] = ['bust', 0];
    else if (natural && dealerBJ) [result, payout] = ['push', h.bet];
    else if (natural) [result, payout] = ['blackjack', h.bet + Math.floor(h.bet * s.rules.blackjackPays)];
    else if (dealerBJ) [result, payout] = ['lose', 0];
    else if (dealerTotal > 21 || total > dealerTotal) [result, payout] = ['win', h.bet * 2];
    else if (total === dealerTotal) [result, payout] = ['push', h.bet];
    else [result, payout] = ['lose', 0];
    chips += payout;
    return { ...h, done: true, result, payout };
  });
  const staked = hands.reduce((n, h) => n + h.bet, 0);
  const won = hands.reduce((n, h) => n + (h.payout ?? 0), 0);
  const record: BjRoundRecord = {
    round: s.round,
    staked,
    delta: won - staked,
    chipsAfter: chips,
    hands: hands.map((h) => ({ cards: h.cards, total: handValue(h.cards).total, result: h.result!, doubled: h.doubled })),
    dealer: { cards: s.dealer, total: dealerTotal },
  };
  return { ...s, hands, chips, phase: 'done', holeRevealed: true, history: [...s.history, record] };
}

/** Pleite: kein Mindesteinsatz mehr möglich */
export const isBroke = (s: BjState) => s.phase !== 'player' && s.chips < s.rules.minBet;

// ---------- Auswertung für die Punkteliste ----------

export interface BjStats {
  rounds: number;
  wins: number;
  losses: number;
  pushes: number;
  blackjacks: number;
  biggestWin: number;
  peak: number;
}

export function bjStats(s: BjState): BjStats {
  const st: BjStats = { rounds: s.history.length, wins: 0, losses: 0, pushes: 0, blackjacks: 0, biggestWin: 0, peak: s.rules.startChips };
  for (const r of s.history) {
    for (const h of r.hands) {
      if (h.result === 'win' || h.result === 'blackjack') st.wins++;
      else if (h.result === 'push') st.pushes++;
      else st.losses++;
      if (h.result === 'blackjack') st.blackjacks++;
    }
    st.biggestWin = Math.max(st.biggestWin, r.delta);
    st.peak = Math.max(st.peak, r.chipsAfter);
  }
  return st;
}
