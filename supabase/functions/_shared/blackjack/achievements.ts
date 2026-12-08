// Blackjack-Erfolge und -Titel. Vergeben in der Edge Function "blackjack" nach jeder Runde (nur Online-Spiele).
// Die Punkte gelten nur für Blackjack: Titel aus diesem Katalog kosten Blackjack-Punkte.
// Preise der Titel stehen auch in der Datenbank-Funktion title_cost (Migration) – beide gleich halten.

import type { AchievementDef, Rarity, TitleDef } from '../engine/achievements.ts';
import type { BjRoundRecord, BjSettings, BjState } from './engine.ts';

const def = (key: string, rarity: Rarity, name: string, description: string, extra: Partial<AchievementDef> = {}): AchievementDef => ({
  key,
  rarity,
  name,
  description,
  game: 'blackjack',
  ...extra,
});

export const BJ_ACHIEVEMENTS: AchievementDef[] = [
  // Gewöhnlich
  def('bj_ersteRunde', 'common', 'Erste Runde', 'Eine Runde Blackjack online gespielt'),
  def('bj_blackjack', 'common', 'Blackjack!', 'Einen Blackjack bekommen'),
  def('bj_verdoppelt', 'common', 'Mut zur Verdopplung', 'Verdoppelt und gewonnen'),
  def('bj_geteilt', 'common', 'Geteilte Freude', 'Ein Paar geteilt und alle Hände gewonnen'),
  def('bj_bankPleite', 'common', 'Bank überkauft', 'Gewonnen, weil sich die Bank überkauft hat'),
  def('bj_gesellig', 'common', 'Gesellige Runde', 'Mit anderen an einem Tisch gespielt'),
  def('bj_weisseFahne', 'common', 'Weiße Fahne', 'Eine Hand aufgegeben'),
  // Selten
  def('bj_fuenfKarten', 'rare', 'Kartenstapel', 'Mit fünf Karten gewonnen'),
  def('bj_charlie', 'rare', 'Charlie', 'Mit sechs Karten ohne Überkaufen automatisch gewonnen'),
  def('bj_lauf', 'rare', 'Lauf', '5 Hände in Folge gewonnen', { target: 5 }),
  def('bj_doppelschlag', 'rare', 'Doppelschlag', 'Zwei Runden in Folge einen Blackjack bekommen', { target: 2 }),
  def('bj_lehrbuch', 'rare', 'Lehrbuch', '50 Entscheidungen in Folge genau nach Basisstrategie', { target: 50 }),
  def('bj_turniersieg', 'rare', 'Turniersieg', 'Ein Turnier gewonnen'),
  def('bj_duellant', 'rare', 'Duellant', 'Ein Duell gewonnen'),
  def('bj_bankier', 'rare', 'Bankier', 'Im Duell als Bank eine Runde mit 100 Chips Gewinn abgeschlossen'),
  // Episch
  def('bj_vierling', 'epic', 'Vierling', 'Auf vier Hände geteilt'),
  def('bj_tausender', 'epic', 'Tausender', 'An einem Abend 2.000 Chips erreicht'),
  def('bj_stammspieler', 'epic', 'Stammspieler', '250 Runden gespielt', { target: 250 }),
  def('bj_heisserTisch', 'epic', 'Heißer Tisch', '10 Hände in Folge gewonnen', { target: 10 }),
  def('bj_wandelndesLehrbuch', 'epic', 'Wandelndes Lehrbuch', '200 Entscheidungen in Folge genau nach Basisstrategie', { target: 200 }),
  // Legendär
  def('bj_fuenfstellig', 'legendary', 'Fünfstellig', 'An einem Abend 10.000 Chips erreicht'),
  def('bj_dreifaltigkeit', 'legendary', 'Dreifaltigkeit', 'Drei Runden in Folge einen Blackjack bekommen', { target: 3 }),
  def('bj_aceOfSpades', 'legendary', 'Ace of Spades', 'Blackjack aus Pik-Ass und Pik-Bube', { secret: true }),
  // Mythisch
  def('bj_tripleSeven', 'mythic', 'Triple Seven', '21 aus drei Siebenen', { secret: true }),
  def('bj_casinoKoenig', 'mythic', 'Casino-König', 'Ein Casino-Turnier mit mindestens 3.000 Chips gewonnen'),
];

export const BJ_TITLES: TitleDef[] = [
  { key: 'bj_glueckspilz', name: 'Glückspilz', cost: 20, game: 'blackjack' },
  { key: 'bj_kartenzaehler', name: 'Kartenzähler', cost: 30, nameF: 'Kartenzählerin', game: 'blackjack' },
  { key: 'bj_highroller', name: 'High Roller', cost: 50, game: 'blackjack' },
  { key: 'bj_croupier', name: 'Croupier', cost: 60, nameF: 'Croupière', game: 'blackjack' },
  { key: 'bj_kartenhai', name: 'Kartenhai', cost: 80, game: 'blackjack' },
  { key: 'bj_mister21', name: 'Mister 21', cost: 100, nameF: 'Miss 21', game: 'blackjack' },
  { key: 'bj_bankraeuber', name: 'Bankräuber', cost: 120, nameF: 'Bankräuberin', game: 'blackjack' },
  { key: 'bj_vegas', name: 'König von Las Vegas', cost: 200, rare: true, nameF: 'Königin von Las Vegas', game: 'blackjack' },
  { key: 'bj_assImAermel', name: 'Ass im Ärmel', cost: 300, rare: true, game: 'blackjack' },
  { key: 'bj_legende', name: 'Legende des grünen Tisches', cost: 350, rare: true, game: 'blackjack' },
];

/** Laufende Zähler je Spieler (user_counters, Schlüssel mit „bj_“) */
export interface BjCounters {
  /** Gewonnene Hände in Folge */
  bj_streak: number;
  /** Runden mit Blackjack in Folge */
  bj_bjStreak: number;
  /** Entscheidungen nach Basisstrategie in Folge */
  bj_book: number;
  bj_rounds: number;
}

export const BJ_COUNTER_KEYS: (keyof BjCounters)[] = ['bj_streak', 'bj_bjStreak', 'bj_book', 'bj_rounds'];

/** Zähler nach einer Runde fortschreiben */
export function nextCounters(c: BjCounters, r: BjRoundRecord, uid: string): BjCounters {
  const me = r.seats.find((x) => x.uid === uid);
  if (!me) return c;
  let streak = c.bj_streak;
  for (const h of me.hands) {
    if (h.result === 'win' || h.result === 'blackjack') streak++;
    else if (h.result !== 'push') streak = 0;
  }
  const bj = me.hands.some((h) => h.result === 'blackjack');
  return {
    bj_streak: streak,
    bj_bjStreak: bj ? c.bj_bjStreak + 1 : 0,
    // Reihenfolge innerhalb der Runde ist unbekannt: ein Fehler setzt die Serie zurück
    bj_book: me.mistakes ? 0 : c.bj_book + me.decisions,
    bj_rounds: c.bj_rounds + 1,
  };
}

const face = (c: string) => c.split('-').slice(0, 2).join('-');

/** Erfolge aus einer Runde (und dem Stand danach) für einen Spieler */
export function bjRoundAchievements(
  s: BjState,
  r: BjRoundRecord,
  uid: string,
  c: BjCounters,
  opts: { players: number; settings: BjSettings; final?: { rank: number; chips: number } },
): string[] {
  const out = new Set<string>();
  const me = r.seats.find((x) => x.uid === uid);
  if (me) {
    out.add('bj_ersteRunde');
    const won = (res: string) => res === 'win' || res === 'blackjack';
    for (const h of me.hands) {
      if (h.result === 'blackjack') {
        out.add('bj_blackjack');
        const f = h.cards.map(face).sort();
        if (f.includes('S-A') && f.includes('S-J')) out.add('bj_aceOfSpades');
      }
      if (h.doubled && won(h.result)) out.add('bj_verdoppelt');
      if (won(h.result) && r.dealer.total > 21) out.add('bj_bankPleite');
      if (h.result === 'surrender') out.add('bj_weisseFahne');
      if (won(h.result) && h.cards.length >= 5) out.add('bj_fuenfKarten');
      if (won(h.result) && s.rules.charlie > 0 && h.cards.length >= s.rules.charlie && r.dealer.total <= 21) out.add('bj_charlie');
      if (h.total === 21 && h.cards.length === 3 && h.cards.every((x) => x.split('-')[1] === '7')) out.add('bj_tripleSeven');
    }
    const split = me.hands.filter((h) => h.split);
    if (split.length >= 2 && split.every((h) => won(h.result))) out.add('bj_geteilt');
    if (split.length >= 4) out.add('bj_vierling');
    if (me.chipsAfter >= 2000) out.add('bj_tausender');
    if (me.chipsAfter >= 10000) out.add('bj_fuenfstellig');
  }
  if (r.banker === uid && (r.bankerDelta ?? 0) >= 100) out.add('bj_bankier');
  if (opts.players >= 2) out.add('bj_gesellig');
  if (c.bj_streak >= 5) out.add('bj_lauf');
  if (c.bj_streak >= 10) out.add('bj_heisserTisch');
  if (c.bj_bjStreak >= 2) out.add('bj_doppelschlag');
  if (c.bj_bjStreak >= 3) out.add('bj_dreifaltigkeit');
  if (c.bj_book >= 50) out.add('bj_lehrbuch');
  if (c.bj_book >= 200) out.add('bj_wandelndesLehrbuch');
  if (c.bj_rounds >= 250) out.add('bj_stammspieler');
  if (opts.final && opts.final.rank === 1) {
    if (opts.settings.mode === 'tournament' && opts.players >= 2) {
      out.add('bj_turniersieg');
      if (opts.settings.ruleset === 'casino' && opts.final.chips >= 3000) out.add('bj_casinoKoenig');
    }
    if (opts.settings.mode === 'duel') out.add('bj_duellant');
  }
  return [...out];
}
