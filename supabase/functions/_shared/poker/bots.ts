// Poker-Bots in drei Stufen. Entscheiden nach Gewinnchance (Monte Carlo), Pot Odds, Stack-Tiefe und etwas Zufall.
//   Leicht:  spielt viele Hände, geht oft mit, erhöht selten und berechenbar
//   Mittel:  solide nach Gewinnchance und Pot Odds, gelegentlich ein Bluff
//   Schwer:  genauer gerechnet, aggressiver, achtet auf Position und Stack (Push/Fold bei kurzem Stack)

import { type Rng, secureRandom } from '../engine/cards.ts';
import { blindsAt, legalOf, type PkAction, type PkBotLevel, type PkState, potSize } from './engine.ts';
import { preflopStrength } from './hand.ts';
import { equity } from './math.ts';

interface Style {
  sims: number;
  /** Zufälliges Rauschen auf die eigene Einschätzung */
  noise: number;
  /** Wie gern erhöht wird (0–1) */
  aggression: number;
  /** Bluff-Häufigkeit, wenn niemand gesetzt hat */
  bluff: number;
  /** Bereitschaft, trotz schlechter Pot Odds mitzugehen */
  loose: number;
}

const STYLE: Record<PkBotLevel, Style> = {
  easy: { sims: 120, noise: 0.14, aggression: 0.25, bluff: 0.03, loose: 0.12 },
  medium: { sims: 300, noise: 0.06, aggression: 0.5, bluff: 0.07, loose: 0.03 },
  hard: { sims: 600, noise: 0.025, aggression: 0.7, bluff: 0.11, loose: 0 },
};

const roundTo = (x: number, step: number) => Math.max(step, Math.round(x / step) * step);

export function botDecision(s: PkState, seat: number, level: PkBotLevel = s.settings.botLevel, rng: Rng = secureRandom): PkAction {
  const legal = legalOf(s, seat);
  if (!legal) throw new Error('Bot ist nicht dran');
  const st = STYLE[level];
  const me = s.seats[seat];
  const [, bb] = blindsAt(s.level);
  const opponents = s.seats.filter((x, i) => i !== seat && !x.out && !x.folded).length;
  const pot = potSize(s);
  const stackBB = (me.chips + me.bet) / bb;

  // Einschätzung der eigenen Hand
  let eq: number;
  if (s.phase === 'preflop' && level === 'easy') {
    // Leichte Bots rechnen nicht: Faustregel nach Starthand
    eq = 0.25 + preflopStrength(me.cards) * 0.6 - (opponents - 1) * 0.04;
  } else {
    eq = equity(me.cards, s.board, opponents, st.sims, rng).win;
  }
  eq = Math.max(0, Math.min(1, eq + (rng() * 2 - 1) * st.noise));
  // Faire Gewinnchance gegen n Gegner wäre 1/(n+1): Stärke relativ dazu
  const fair = 1 / (opponents + 1);
  const rel = eq / fair;

  const odds = legal.toCall > 0 ? legal.toCall / (pot + legal.toCall) : 0;
  const raiseTo = (target: number): PkAction => {
    const to = Math.max(legal.minTo, Math.min(legal.maxTo, roundTo(target, Math.max(1, Math.round(bb / 2)))));
    return legal.canRaise ? { type: 'raise', to } : legal.toCall > 0 ? { type: 'call' } : { type: 'check' };
  };

  // Kurzer Stack (Schwer, teils Mittel): alles oder nichts
  if (level !== 'easy' && stackBB <= 10 && s.phase === 'preflop') {
    const pushAt = level === 'hard' ? 1.25 : 1.4;
    if (rel >= pushAt) return raiseTo(legal.maxTo);
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }

  const wantsRaise = rel >= 1.6 - st.aggression * 0.4 && rng() < 0.45 + st.aggression * 0.5;
  // Einsatzgröße: preflop 2,5–3 BB (plus Limper), danach halber bis ganzer Pot
  const sizing = s.phase === 'preflop' ? s.currentBet + bb * (2 + rng()) : s.currentBet + pot * (0.5 + rng() * 0.4 * st.aggression);
  const monster = rel >= 2.6;

  if (legal.toCall === 0) {
    if (wantsRaise || (monster && rng() < 0.8)) return raiseTo(sizing);
    if (rng() < st.bluff && s.phase !== 'preflop') return raiseTo(s.currentBet + pot * 0.6);
    return { type: 'check' };
  }

  // Es liegt ein Einsatz
  const allInCall = legal.toCall >= me.chips;
  const needed = odds + (allInCall ? 0.05 : 0) - st.loose;
  if (eq < needed) {
    // Leichte Bots gehen manchmal trotzdem mit
    if (level === 'easy' && legal.toCall <= bb * 2 && rng() < 0.35) return { type: 'call' };
    return { type: 'fold' };
  }
  if ((wantsRaise && rel >= 1.4) || (monster && rng() < 0.6)) return raiseTo(Math.max(sizing, s.currentBet * 2.5));
  return { type: 'call' };
}
