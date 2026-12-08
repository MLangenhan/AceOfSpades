import { ACTION_NAME, type BjAction, type BjCard, type BjRules, cardValue, handValue } from '@blackjack';

// Die Mathematik hinter dem Strategie-Trainer: Erwartungswerte je Zug.
// Näherung mit unendlich vielen Kartenspielen (jede Karte gleich wahrscheinlich, Zehner 4/13).
// Die Bank hat bereits nachgesehen: Zeigt sie Ass oder Zehn, hat sie keinen Blackjack.

/** Gezogener Wert (Ass = 11) und seine Wahrscheinlichkeit */
const DRAWS: [number, number][] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((v) => [v, v === 10 ? 4 / 13 : 1 / 13]);

/** Endstände der Bank: Index 0–4 = 17–21, 5 = überkauft */
type Dist = number[];

function add(t: number, soft: boolean, v: number): { t: number; soft: boolean } {
  if (v === 11) return t + 11 <= 21 ? { t: t + 11, soft: true } : { t: t + 1, soft };
  let n = t + v;
  if (n > 21 && soft) return { t: n - 10, soft: false };
  return { t: n, soft };
}

function dealerDist(upcard: number, h17: boolean): Dist {
  const memo = new Map<string, Dist>();
  const from = (t: number, soft: boolean): Dist => {
    if (t > 21) return [0, 0, 0, 0, 0, 1];
    if (t >= 17 && !(t === 17 && soft && h17)) {
      const d = [0, 0, 0, 0, 0, 0];
      d[t - 17] = 1;
      return d;
    }
    const key = `${t}${soft ? 's' : 'h'}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const d = [0, 0, 0, 0, 0, 0];
    for (const [v, p] of DRAWS) {
      const n = add(t, soft, v);
      const sub = from(n.t, n.soft);
      for (let i = 0; i < 6; i++) d[i] += p * sub[i];
    }
    memo.set(key, d);
    return d;
  };
  // Verdeckte Karte: kein Blackjack möglich (die Bank hat nachgesehen)
  const start = upcard === 11 ? { t: 11, soft: true } : { t: upcard, soft: false };
  const holes = DRAWS.filter(([v]) => !((upcard === 10 && v === 11) || (upcard === 11 && v === 10)));
  const norm = holes.reduce((a, [, p]) => a + p, 0);
  const d = [0, 0, 0, 0, 0, 0];
  for (const [v, p] of holes) {
    const n = add(start.t, start.soft, v);
    const sub = from(n.t, n.soft);
    for (let i = 0; i < 6; i++) d[i] += (p / norm) * sub[i];
  }
  return d;
}

export interface BjMath {
  /** Erwartung je Zug in Einsätzen (−1 = Einsatz verloren, +1 = Einsatz gewonnen) */
  ev: Partial<Record<BjAction, number>>;
  best: BjAction;
  /** Bank überkauft sich (in %) */
  dealerBust: number;
  /** Bank kommt auf 17 oder mehr */
  dealerMade: number;
  /** Eine Karte mehr überkauft dich */
  playerBust: number;
  total: number;
  soft: boolean;
  upcard: number;
}

export function bjMath(cards: BjCard[], upcard: BjCard, rules: BjRules, legal: BjAction[]): BjMath {
  const up = cardValue(upcard);
  const D = dealerDist(up, rules.dealerHitsSoft17);
  const stand = (t: number) => {
    if (t > 21) return -1;
    let win = D[5];
    let lose = 0;
    for (let i = 0; i < 5; i++) {
      if (17 + i < t) win += D[i];
      else if (17 + i > t) lose += D[i];
    }
    return win - lose;
  };
  const memo = new Map<string, number>();
  // Erwartung, wenn man jetzt eine Karte nimmt und danach bestmöglich weiterspielt
  const hit = (t: number, soft: boolean): number => {
    const key = `${t}${soft ? 's' : 'h'}`;
    const m = memo.get(key);
    if (m !== undefined) return m;
    let ev = 0;
    for (const [v, p] of DRAWS) {
      const n = add(t, soft, v);
      ev += p * (n.t > 21 ? -1 : Math.max(stand(n.t), hit(n.t, n.soft)));
    }
    memo.set(key, ev);
    return ev;
  };
  const double = (t: number, soft: boolean) => {
    let ev = 0;
    for (const [v, p] of DRAWS) {
      const n = add(t, soft, v);
      ev += p * (n.t > 21 ? -1 : stand(n.t));
    }
    return 2 * ev;
  };
  const { total, soft } = handValue(cards);

  const ev: Partial<Record<BjAction, number>> = {};
  if (legal.includes('stand')) ev.stand = stand(total);
  if (legal.includes('hit')) ev.hit = hit(total, soft);
  if (legal.includes('double')) ev.double = double(total, soft);
  if (legal.includes('surrender')) ev.surrender = -0.5;
  if (legal.includes('split')) {
    // Jede Hand startet mit einer Karte des Paars; ohne erneutes Teilen
    const c = cardValue(cards[0]);
    let one = 0;
    for (const [v, p] of DRAWS) {
      const n = add(c === 11 ? 11 : c, c === 11, v);
      if (c === 11) one += p * stand(n.t);
      else one += p * Math.max(stand(n.t), hit(n.t, n.soft), rules.doubleAfterSplit ? double(n.t, n.soft) : -Infinity);
    }
    ev.split = 2 * one;
  }
  const best = (Object.entries(ev) as [BjAction, number][]).sort((a, b) => b[1] - a[1])[0][0];
  const playerBust = DRAWS.reduce((a, [v, p]) => a + (add(total, soft, v).t > 21 ? p : 0), 0);
  return { ev, best, dealerBust: D[5] * 100, dealerMade: (1 - D[5]) * 100, playerBust: playerBust * 100, total, soft, upcard: up };
}

export const fmtEv = (x: number) => `${x > 0.0005 ? '+' : x < -0.0005 ? '−' : '±'}${Math.abs(x).toFixed(2).replace('.', ',')}`;
const pct = (x: number) => `${Math.round(x)} %`;
const upName = (v: number) => (v === 11 ? 'Ass' : String(v));

/** Begründung in Worten für den empfohlenen Zug */
export function explainMove(tip: BjAction, m: BjMath, cards: BjCard[]): string {
  const { total: t, soft, upcard: up } = m;
  const weak = up >= 2 && up <= 6;
  const bank = `Die Bank zeigt ${upName(up)} und überkauft sich in ${pct(m.dealerBust)} der Fälle.`;
  switch (tip) {
    case 'surrender':
      return `Egal wie du spielst, du verlierst hier im Schnitt mehr als den halben Einsatz (bester anderer Zug ${fmtEv(Math.max(...Object.entries(m.ev).filter(([k]) => k !== 'surrender').map(([, v]) => v!)))}). Aufgeben kostet genau die Hälfte: −0,50.`;
    case 'split': {
      const c = cardValue(cards[0]);
      if (c === 11) return `Zwei Asse zählen zusammen nur 12 (weich). Getrennt startet jede Hand mit 11 – jede Zehnerkarte macht 21.`;
      if (c === 8) return `16 ist die schlechteste Summe im Spiel. Zwei Hände, die mit 8 starten, verlieren zusammen deutlich weniger als eine 16.`;
      return `Zwei Hände, die jeweils mit ${c} starten, sind mehr wert als eine ${t}. ${weak ? `Gegen die schwache ${upName(up)} der Bank lohnt sich der doppelte Einsatz.` : ''}`.trim();
    }
    case 'double':
      return (m.ev.hit ?? 0) > 0
        ? `Hier bist du im Vorteil: Schon mit einer Karte mehr gewinnst du im Schnitt. Verdoppeln setzt dann doppelt so viel – dass du nur noch genau eine Karte bekommst, kostet weniger, als der doppelte Einsatz bringt. ${bank}`
        : `Die Bank ist schwach (${pct(m.dealerBust)} Überkaufen) und eine Karte verbessert dich fast immer. Mit doppeltem Einsatz holst du hier am meisten heraus.`;
    case 'stand':
      if (soft) return `Weiche ${t} ist gegen ${upName(up)} gut genug – ziehen bringt im Schnitt nichts mehr.`;
      if (t >= 17) return `${t} ist stark: Jede Karte über ${21 - t} überkauft dich (${pct(m.playerBust)}). ${bank}`;
      if (weak) return `${bank} Ziehst du mit ${t}, überkaufst du dich selbst in ${pct(m.playerBust)}. Lass die Bank das Risiko tragen.`;
      return `${bank} Halten ist hier knapp besser als ziehen.`;
    case 'hit':
      if (!soft && t <= 11) return `Mit ${t} kann dich keine Karte überkaufen – ziehen kostet nichts.`;
      if (soft) return `Weiche ${t}: Das Ass zählt notfalls als 1, also kannst du ohne Risiko ziehen und dich verbessern.`;
      if (!weak) return `Mit ${upName(up)} kommt die Bank in ${pct(m.dealerMade)} auf 17 oder mehr. Hältst du bei ${t}, gewinnst du nur, wenn sie sich überkauft (${pct(m.dealerBust)}). Ziehen riskiert ${pct(m.playerBust)} Überkaufen, verliert im Schnitt aber weniger.`;
      return `${bank} Trotzdem ist ${t} zu schwach zum Halten – mit einer Karte mehr verlierst du im Schnitt weniger (Überkaufen nur ${pct(m.playerBust)}).`;
  }
}

export { ACTION_NAME };
