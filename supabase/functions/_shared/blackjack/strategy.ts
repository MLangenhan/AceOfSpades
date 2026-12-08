// Basisstrategie für Blackjack (mehrere Decks, Verdoppeln nach Teilen erlaubt).
// Liefert den mathematisch besten Zug ohne Kartenzählen – für den Trainer und die Statistik ("Strategie-Treue").
// Unterschiede zwischen "Bank steht auf Soft 17" (S17) und "Bank zieht auf Soft 17" (H17) sind berücksichtigt.

import type { BjAction, BjCard, BjRules } from './engine.ts';

type Code = 'H' | 'S' | 'D' | 'Ds' | 'P' | 'Ph' | 'Rh' | 'Rs' | 'Rp';

const rankOf = (c: BjCard) => c.split('-')[1];
const valueOf = (c: BjCard) => {
  const r = rankOf(c);
  return r === 'A' ? 11 : r === 'J' || r === 'Q' || r === 'K' ? 10 : Number(r);
};

function total(cards: BjCard[]) {
  let t = 0;
  let aces = 0;
  for (const c of cards) {
    t += valueOf(c);
    if (rankOf(c) === 'A') aces++;
  }
  while (t > 21 && aces) {
    t -= 10;
    aces--;
  }
  return { t, soft: aces > 0 };
}

/** Bankkarte 2–11 (Ass = 11) */
const inRange = (up: number, from: number, to: number) => up >= from && up <= to;

function pairCode(v: number, up: number, h17: boolean): Code | null {
  switch (v) {
    case 11:
      return 'P';
    case 10:
      return null;
    case 9:
      return up === 7 || up >= 10 ? 'S' : 'P';
    case 8:
      return h17 && up === 11 ? 'Rp' : 'P';
    case 7:
      return up <= 7 ? 'P' : null;
    case 6:
      return up === 2 ? 'Ph' : up <= 6 ? 'P' : null;
    case 5:
      return null;
    case 4:
      return up === 5 || up === 6 ? 'Ph' : null;
    default: // 2er und 3er
      return up <= 3 ? 'Ph' : up <= 7 ? 'P' : null;
  }
}

function surrenderCode(t: number, up: number, h17: boolean): Code | null {
  if (t === 16 && up >= 9) return 'Rh';
  if (t === 15 && (up === 10 || (h17 && up === 11))) return 'Rh';
  if (t === 17 && h17 && up === 11) return 'Rs';
  return null;
}

function softCode(t: number, up: number, h17: boolean): Code {
  if (t >= 20) return 'S';
  if (t === 19) return h17 && up === 6 ? 'Ds' : 'S';
  if (t === 18) {
    if (inRange(up, 3, 6) || (h17 && up === 2)) return 'Ds';
    return up <= 8 ? 'S' : 'H';
  }
  if (t === 17) return inRange(up, 3, 6) ? 'D' : 'H';
  if (t >= 15) return inRange(up, 4, 6) ? 'D' : 'H';
  return inRange(up, 5, 6) ? 'D' : 'H';
}

function hardCode(t: number, up: number, h17: boolean): Code {
  if (t >= 17) return 'S';
  if (t >= 13) return up <= 6 ? 'S' : 'H';
  if (t === 12) return inRange(up, 4, 6) ? 'S' : 'H';
  if (t === 11) return up <= 10 || h17 ? 'D' : 'H';
  if (t === 10) return up <= 9 ? 'D' : 'H';
  if (t === 9) return inRange(up, 3, 6) ? 'D' : 'H';
  return 'H';
}

/** Bester Zug laut Basisstrategie, nur aus den erlaubten Zügen */
export function recommend(cards: BjCard[], upcard: BjCard, rules: BjRules, legal: BjAction[]): BjAction {
  const up = valueOf(upcard);
  const h17 = rules.dealerHitsSoft17;
  const can = (a: BjAction) => legal.includes(a);
  const { t, soft } = total(cards);

  const resolve = (code: Code | null): BjAction | null => {
    switch (code) {
      case null:
        return null;
      case 'H':
        return can('hit') ? 'hit' : 'stand';
      case 'S':
        return 'stand';
      case 'D':
        return can('double') ? 'double' : can('hit') ? 'hit' : 'stand';
      case 'Ds':
        return can('double') ? 'double' : 'stand';
      case 'P':
        return can('split') ? 'split' : null;
      case 'Ph':
        return can('split') && rules.doubleAfterSplit ? 'split' : null;
      case 'Rh':
        return can('surrender') ? 'surrender' : null;
      case 'Rs':
        return can('surrender') ? 'surrender' : 'stand';
      case 'Rp':
        return can('surrender') ? 'surrender' : can('split') ? 'split' : null;
    }
  };

  if (cards.length === 2 && valueOf(cards[0]) === valueOf(cards[1]) && can('split')) {
    const a = resolve(pairCode(valueOf(cards[0]), up, h17));
    if (a) return a;
  }
  if (!soft && can('surrender')) {
    const a = resolve(surrenderCode(t, up, h17));
    if (a) return a;
  }
  if (!can('hit')) return 'stand';
  return resolve(soft ? softCode(t, up, h17) : hardCode(t, up, h17))!;
}

export const ACTION_NAME: Record<BjAction, string> = {
  hit: 'Karte',
  stand: 'Halten',
  double: 'Verdoppeln',
  split: 'Teilen',
  surrender: 'Aufgeben',
};
