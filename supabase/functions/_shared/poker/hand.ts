// Poker: Karten und Handbewertung (Texas Hold'em, beste 5 aus 7).
// Karten wie bei den anderen Spielen als "<Farbe>-<Wert>-0", z. B. "H-A-0".

import { type Rng, secureRandom, shuffle, SUITS, type Suit } from '../engine/cards.ts';

export type PkCard = string;
export type PkRank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export const PK_RANKS: PkRank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
/** Verdeckte Karte in öffentlichen Ansichten */
export const HIDDEN = 'X';

export const pkSuit = (c: PkCard) => c.split('-')[0] as Suit;
export const pkRank = (c: PkCard) => c.split('-')[1] as PkRank;
/** 2 … 14 (Ass) */
export const rankValue = (c: PkCard) => PK_RANKS.indexOf(pkRank(c)) + 2;

export function createDeck(rng: Rng = secureRandom): PkCard[] {
  const deck: PkCard[] = [];
  for (const s of SUITS) for (const r of PK_RANKS) deck.push(`${s}-${r}-0`);
  return shuffle(deck, rng);
}

export type HandCategory =
  | 'high'
  | 'pair'
  | 'twoPair'
  | 'trips'
  | 'straight'
  | 'flush'
  | 'fullHouse'
  | 'quads'
  | 'straightFlush'
  | 'royal';

export const CATEGORY_ORDER: HandCategory[] = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush', 'royal'];

export const CATEGORY_LABEL: Record<HandCategory, string> = {
  high: 'Höchste Karte',
  pair: 'Paar',
  twoPair: 'Zwei Paare',
  trips: 'Drilling',
  straight: 'Straße',
  flush: 'Flush',
  fullHouse: 'Full House',
  quads: 'Vierling',
  straightFlush: 'Straight Flush',
  royal: 'Royal Flush',
};

export interface HandValue {
  /** Größer ist besser; gleich = Split */
  score: number;
  category: HandCategory;
  /** Die fünf Karten, die zählen */
  best: PkCard[];
}

const RANK_NAME: Record<number, string> = {
  2: 'Zweien', 3: 'Dreien', 4: 'Vieren', 5: 'Fünfen', 6: 'Sechsen', 7: 'Siebenen', 8: 'Achten',
  9: 'Neunen', 10: 'Zehnen', 11: 'Buben', 12: 'Damen', 13: 'Könige', 14: 'Asse',
};
const RANK_SHORT: Record<number, string> = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' };
const short = (v: number) => RANK_SHORT[v] ?? String(v);

/** Bewertet genau fünf Karten */
function eval5(cards: PkCard[]): { score: number; category: HandCategory } {
  const vals = cards.map(rankValue).sort((a, b) => b - a);
  const flush = cards.every((c) => pkSuit(c) === pkSuit(cards[0]));
  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5; // A-2-3-4-5
  }
  // Gruppen nach Anzahl, dann Wert
  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const kick = (rs: number[]) => rs.reduce((acc, r) => acc * 15 + r, 0);
  const at = (cat: HandCategory, rest: number) => CATEGORY_ORDER.indexOf(cat) * 15 ** 5 + rest;

  if (straightHigh && flush) return { score: at(straightHigh === 14 ? 'royal' : 'straightFlush', straightHigh), category: straightHigh === 14 ? 'royal' : 'straightFlush' };
  if (groups[0][1] === 4) return { score: at('quads', kick([groups[0][0], groups[1][0]])), category: 'quads' };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { score: at('fullHouse', kick([groups[0][0], groups[1][0]])), category: 'fullHouse' };
  if (flush) return { score: at('flush', kick(vals)), category: 'flush' };
  if (straightHigh) return { score: at('straight', straightHigh), category: 'straight' };
  if (groups[0][1] === 3) return { score: at('trips', kick(groups.map((g) => g[0]))), category: 'trips' };
  if (groups[0][1] === 2 && groups[1][1] === 2) return { score: at('twoPair', kick(groups.map((g) => g[0]))), category: 'twoPair' };
  if (groups[0][1] === 2) return { score: at('pair', kick(groups.map((g) => g[0]))), category: 'pair' };
  return { score: at('high', kick(vals)), category: 'high' };
}

/** Beste Hand aus 5–7 Karten */
export function evaluate(cards: PkCard[]): HandValue {
  const known = cards.filter((c) => c !== HIDDEN);
  if (known.length < 5) {
    // Vor dem Flop: nur Paar oder höchste Karte
    const vals = known.map(rankValue).sort((a, b) => b - a);
    const pair = vals.length === 2 && vals[0] === vals[1];
    return { score: (pair ? 1 : 0) * 15 ** 5 + vals.reduce((a, v) => a * 15 + v, 0), category: pair ? 'pair' : 'high', best: known };
  }
  let best: HandValue | null = null;
  const n = known.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const five = [known[a], known[b], known[c], known[d], known[e]];
            const v = eval5(five);
            if (!best || v.score > best.score) best = { ...v, best: five };
          }
  return best!;
}

/** Schneller Vergleichswert ohne die besten Karten (für Simulationen) */
export function scoreOf(cards: PkCard[]): number {
  let best = -1;
  const n = cards.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const s = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]).score;
            if (s > best) best = s;
          }
  return best;
}

/** Ausführlicher Name, z. B. "Full House, Könige über Siebenen" */
export function describe(h: HandValue): string {
  const vals = h.best.map(rankValue);
  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]).map((g) => g[0]);
  const high = Math.max(...vals);
  switch (h.category) {
    case 'royal':
      return 'Royal Flush';
    case 'straightFlush':
    case 'straight': {
      const top = vals.includes(14) && vals.includes(5) && !vals.includes(13) ? 5 : high;
      return `${CATEGORY_LABEL[h.category]} bis ${short(top)}`;
    }
    case 'quads':
      return `Vierling ${RANK_NAME[groups[0]]}`;
    case 'fullHouse':
      return `Full House, ${RANK_NAME[groups[0]]} über ${RANK_NAME[groups[1]]}`;
    case 'flush':
      return `Flush, ${short(high)} hoch`;
    case 'trips':
      return `Drilling ${RANK_NAME[groups[0]]}`;
    case 'twoPair':
      return `Zwei Paare, ${RANK_NAME[groups[0]]} und ${RANK_NAME[groups[1]]}`;
    case 'pair':
      return `Paar ${RANK_NAME[groups[0]]}`;
    default:
      return `${short(high)} hoch`;
  }
}

/** Kurzschreibweise der Starthand, z. B. "AKs", "77", "T9o" */
export function startingHand(cards: PkCard[]): string {
  const [a, b] = [...cards].sort((x, y) => rankValue(y) - rankValue(x));
  const n = (c: PkCard) => (pkRank(c) === '10' ? 'T' : pkRank(c));
  if (pkRank(a) === pkRank(b)) return n(a) + n(b);
  return n(a) + n(b) + (pkSuit(a) === pkSuit(b) ? 's' : 'o');
}

/**
 * Stärke der Starthand 0–1 (Chen-Formel, normiert). Grobe, bewährte Faustregel für Bots und Trainer.
 */
export function preflopStrength(cards: PkCard[]): number {
  const [a, b] = [...cards].map(rankValue).sort((x, y) => y - x);
  const base = (v: number) => (v === 14 ? 10 : v === 13 ? 8 : v === 12 ? 7 : v === 11 ? 6 : v / 2);
  let pts = base(a);
  if (a === b) pts = Math.max(5, pts * 2);
  else {
    if (pkSuit(cards[0]) === pkSuit(cards[1])) pts += 2;
    const gap = a - b - 1;
    pts -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
    if (gap <= 1 && a < 12) pts += 1;
  }
  return Math.max(0, Math.min(1, (pts + 1) / 21));
}
