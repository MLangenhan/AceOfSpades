// King's Cup: Bild-URLs der Karten und Vorladen

import type { KcCard, Rank, Suit } from './engine';
import { RANKS, SUITS } from './rules';

const BASE = `${import.meta.env.BASE_URL}cards/`;
const FILE: Record<Rank, string> = { '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '10': 'T', J: 'J', Q: 'Q', K: 'K', A: 'A' };
const FACES = new Set<Rank>(['J', 'Q', 'K']);

/** Bildkarten sind JPG-Scans, der Rest SVG (wie in PlayingCard) */
export const stdUrl = (rank: Rank, suit: Suit) => `${BASE}${FILE[rank]}${suit}.${FACES.has(rank) ? 'jpg' : 'svg'}`;
export const BACK_URL = `${BASE}back-kc.svg`;
export const cardUrl = (c: KcCard) => (c.kind === 'std' ? stdUrl(c.rank, c.suit) : null);

let done = false;
/** Alle 52 Bilder und die Rückseite vorladen, damit beim Umdrehen nichts nachlädt */
export function preloadKcCards() {
  if (done || typeof Image === 'undefined') return;
  done = true;
  for (const r of RANKS) for (const s of SUITS) new Image().src = stdUrl(r, s);
  new Image().src = BACK_URL;
}
