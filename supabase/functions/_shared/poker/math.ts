// Poker-Mathematik für Trainer und Bots: Gewinnchance (Monte Carlo), Pot Odds, Outs, Empfehlung.

import { type Rng, secureRandom } from '../engine/cards.ts';
import { CATEGORY_ORDER, createDeck, evaluate, HIDDEN, type PkCard, scoreOf } from './hand.ts';

export interface Equity {
  /** Gewinnchance inkl. anteiliger Splits, 0–1 */
  win: number;
  tie: number;
  sims: number;
}

/**
 * Gewinnchance der eigenen Hand gegen `opponents` zufällige Hände bei gegebenem Board.
 * Unbekannte Karten (eigene Hand ausgenommen) werden zufällig gezogen.
 */
export function equity(hole: PkCard[], board: PkCard[], opponents: number, sims = 800, rng: Rng = secureRandom, dead: PkCard[] = []): Equity {
  const known = new Set([...hole, ...board, ...dead].filter((c) => c !== HIDDEN));
  const pool = createDeck(() => 0.5).filter((c) => !known.has(c));
  const need = 5 - board.length;
  let win = 0;
  let tie = 0;
  opponents = Math.max(1, Math.min(7, opponents));
  for (let n = 0; n < sims; n++) {
    // Teilweises Mischen: nur so viele Karten, wie gebraucht werden
    const take = need + opponents * 2;
    const a = pool.slice();
    for (let i = 0; i < take; i++) {
      const j = i + Math.floor(rng() * (a.length - i));
      [a[i], a[j]] = [a[j], a[i]];
    }
    const full = [...board, ...a.slice(0, need)];
    const mine = scoreOf([...hole, ...full]);
    let best = 0;
    let ties = 0;
    let beaten = false;
    for (let o = 0; o < opponents; o++) {
      const sc = scoreOf([a[need + o * 2], a[need + o * 2 + 1], ...full]);
      if (sc > mine) {
        beaten = true;
        break;
      }
      if (sc === mine) ties++;
      if (sc > best) best = sc;
    }
    if (beaten) continue;
    if (ties) {
      win += 1 / (ties + 1);
      tie++;
    } else win++;
  }
  return { win: win / sims, tie: tie / sims, sims };
}

/** Pot Odds: Anteil, den man zum Mitgehen am Ende im Pot hat */
export const potOdds = (toCall: number, pot: number) => (toCall <= 0 ? 0 : toCall / (pot + toCall));

/**
 * Outs: Karten, die die eigene Handkategorie mit der nächsten Karte verbessern (grob, ohne Gegner).
 * Nur auf Flop und Turn sinnvoll.
 */
export function outs(hole: PkCard[], board: PkCard[]): number {
  if (board.length < 3 || board.length > 4) return 0;
  const cat = (cs: PkCard[]) => CATEGORY_ORDER.indexOf(evaluate(cs).category);
  const known = new Set([...hole, ...board]);
  const now = cat([...hole, ...board]);
  let n = 0;
  for (const c of createDeck(() => 0.5)) {
    if (known.has(c)) continue;
    const after = cat([...hole, ...board, c]);
    // Zählt nur, wenn die Verbesserung von der eigenen Hand kommt, nicht nur vom Board
    const boardAfter = board.length + 1 >= 5 ? cat([...board, c]) : -1;
    if (after > now && after > boardAfter) n++;
  }
  return n;
}

export type Advice = 'fold' | 'check' | 'call' | 'raise';

export interface PkAdvice {
  advice: Advice;
  equity: number;
  potOdds: number;
  /** Erwartungswert fürs Mitgehen in Chips (vereinfacht: Gewinnchance × Pot nach dem Call − Call) */
  evCall: number;
  outs: number;
  reason: string;
}

/** Trainer-Empfehlung aus Gewinnchance und Pot Odds */
export function advise(eq: number, toCall: number, pot: number, opponents: number, outsCount = 0): PkAdvice {
  const odds = potOdds(toCall, pot);
  const evCall = eq * (pot + toCall) - toCall;
  // Gegen mehrere Gegner braucht eine "starke" Hand weniger Gewinnchance
  const strong = Math.min(0.7, 0.5 / Math.max(1, opponents) + 0.25);
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  let advice: Advice;
  let reason: string;
  if (toCall === 0) {
    advice = eq >= strong ? 'raise' : 'check';
    reason = eq >= strong ? `Mit ${pct(eq)} Gewinnchance bist du vorn – Wert holen.` : `Gratis weiter: ${pct(eq)} Gewinnchance reichen nicht für einen Einsatz.`;
  } else if (eq >= strong && eq > odds + 0.1) {
    advice = 'raise';
    reason = `${pct(eq)} Gewinnchance, du brauchst nur ${pct(odds)}: erhöhen.`;
  } else if (eq >= odds) {
    advice = 'call';
    reason = `Du brauchst ${pct(odds)} (Pot Odds), hast ${pct(eq)}: Mitgehen lohnt sich.`;
  } else {
    advice = 'fold';
    reason = `Du brauchst ${pct(odds)}, hast nur ${pct(eq)}: auf Dauer verlierst du hier.`;
  }
  return { advice, equity: eq, potOdds: odds, evCall, outs: outsCount, reason };
}
