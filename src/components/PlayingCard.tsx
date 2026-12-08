import { type Card, cardName, rankOf, suitOf } from '@engine';
import { motion, type HTMLMotionProps } from 'motion/react';
import { forwardRef } from 'react';
import { cardBackSvg } from '../lib/cosmetics';
import { usePrefs } from '../lib/prefs';

const backs = new Map<string, string>();
/** Eigener Kartenrücken (nur für dich sichtbar) */
const backUrl = (key: string) => {
  if (key === 'blue') return cardUrl(null);
  if (!backs.has(key)) backs.set(key, cardBackSvg(key));
  return backs.get(key)!;
};

const BASE = `${import.meta.env.BASE_URL}cards/`;
// 2–8 gibt es nur für Blackjack; Doppelkopf nutzt 9 bis Ass
const RANK_FILE: Record<string, string> = { '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '10': 'T', J: 'J', Q: 'Q', K: 'K', A: 'A' };
const DOKO_RANKS = ['9', '10', 'J', 'Q', 'K', 'A'];

/** Höhe / Breite einer Karte */
export const CARD_RATIO = 336 / 240;
/** Eckenradius passend zu den Kartenbildern (12 von 240 × 336) */
export const CARD_RADIUS = 'rounded-[5%/3.57%]';

// Bildkarten sind Scans im Berliner Bild (JPG), Zahlenkarten und Rückseite Vektorgrafiken
const FACES = new Set(['J', 'Q', 'K']);
const fileOf = (rank: string, suit: string) => `${BASE}${rank}${suit}.${FACES.has(rank) ? 'jpg' : 'svg'}`;

/** Bild-URL einer Karte; ohne Karte die Rückseite */
export function cardUrl(card: Card | null): string {
  return card ? fileOf(RANK_FILE[rankOf(card)], suitOf(card)) : `${BASE}back.svg`;
}

let preloaded = false;
/** Alle Kartenbilder vorab laden, damit beim ersten Austeilen nichts nachblitzt. */
export function preloadCards() {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;
  const faces = DOKO_RANKS.flatMap((r) => ['C', 'S', 'H', 'D'].map((s) => fileOf(RANK_FILE[r], s)));
  for (const src of [...faces, `${BASE}back.svg`]) new Image().src = src;
}

type Props = {
  card?: Card | null;
  /** Rückseite zeigen */
  back?: boolean;
  width?: number;
  className?: string;
} & HTMLMotionProps<'div'>;

/** Eine Spielkarte (französisches Bild). Breite in Pixeln, Höhe ergibt sich aus dem Seitenverhältnis. */
export const PlayingCard = forwardRef<HTMLDivElement, Props>(function PlayingCard(
  { card, back, width = 96, className = '', style, ...rest },
  ref,
) {
  const showBack = back || !card;
  const [prefs] = usePrefs();
  return (
    <motion.div
      ref={ref}
      className={`relative shrink-0 select-none overflow-hidden ${CARD_RADIUS} bg-white shadow-card ${className}`}
      style={{ width, height: width * CARD_RATIO, ...style }}
      aria-label={showBack ? 'Verdeckte Karte' : cardName(card!)}
      role="img"
      {...rest}
    >
      <img
        src={showBack ? backUrl(prefs.cardBack) : cardUrl(card!)}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </motion.div>
  );
});
