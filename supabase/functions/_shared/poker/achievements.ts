// Poker-Erfolge und -Titel. Vergeben in der Edge Function "poker" nach jeder Hand (nur Online-Spiele).
// Die Punkte gelten nur für Poker: Titel aus diesem Katalog kosten Poker-Punkte.
// Preise der Titel stehen auch in der Datenbank-Funktion title_cost (Migration) – beide gleich halten.
// Hand-Erfolge zählen auch mit Bots am Tisch; Turniersiege nur ohne Bots oder gegen schwere Bots.

import type { AchievementDef, Rarity, TitleDef } from '../engine/achievements.ts';
import type { PkHandRecord, PkSettings, PkState } from './engine.ts';
import { pkRank, pkSuit } from './hand.ts';

const def = (key: string, rarity: Rarity, name: string, description: string, extra: Partial<AchievementDef> = {}): AchievementDef => ({
  key,
  rarity,
  name,
  description,
  game: 'poker',
  ...extra,
});

export const PK_ACHIEVEMENTS: AchievementDef[] = [
  // Gewöhnlich
  def('pk_ersteHand', 'common', 'Erste Hand', 'Eine Hand Poker online gespielt'),
  def('pk_pot', 'common', 'Erster Pot', 'Einen Pot gewonnen'),
  def('pk_showdown', 'common', 'Karten auf den Tisch', 'Einen Showdown gewonnen'),
  def('pk_allin', 'common', 'Alles drin', 'All-in gegangen und überlebt'),
  def('pk_gesellig', 'common', 'Pokerrunde', 'Mit anderen Menschen an einem Tisch gespielt'),
  def('pk_strasse', 'common', 'Auf der Straße', 'Mit einer Straße gewonnen'),
  // Selten
  def('pk_flush', 'rare', 'Farbenfroh', 'Mit einem Flush gewonnen'),
  def('pk_fullHouse', 'rare', 'Volles Haus', 'Mit einem Full House gewonnen'),
  def('pk_bluff', 'rare', 'Pokerface', 'Am River gesetzt und mit nichts in der Hand den Pot geholt'),
  def('pk_suckout', 'rare', 'Glück des Tüchtigen', 'Ein All-in mit unter 30 % Gewinnchance gewonnen'),
  def('pk_sieg', 'rare', 'Sit & Go gewonnen', 'Ein Sit & Go gewonnen (ohne Bots oder gegen schwere Bots)'),
  def('pk_raeumer', 'rare', 'Abräumer', 'In einer Hand zwei Gegner rausgeworfen'),
  // Episch
  def('pk_vierling', 'epic', 'Vierling', 'Mit einem Vierling gewonnen'),
  def('pk_comeback', 'epic', 'Comeback', 'Ein Sit & Go gewonnen, nachdem du unter 10 % deiner Startchips warst'),
  def('pk_grosserTisch', 'epic', 'Großer Tisch', 'Ein Sit & Go mit mindestens sechs Spielern gewonnen'),
  def('pk_stammspieler', 'epic', 'Stammspieler', '500 Hände gespielt', { target: 500 }),
  def('pk_dreiSiege', 'epic', 'Hattrick', 'Drei Sit & Gos gewonnen', { target: 3 }),
  // Legendär
  def('pk_straightFlush', 'legendary', 'Straight Flush', 'Mit einem Straight Flush gewonnen'),
  def('pk_deadMansHand', 'legendary', 'Dead Man’s Hand', 'Mit zwei Paaren Asse und Achten einen Showdown gewonnen', { secret: true }),
  def('pk_zehnSiege', 'legendary', 'Turnierlegende', 'Zehn Sit & Gos gewonnen', { target: 10 }),
  // Mythisch
  def('pk_royal', 'mythic', 'Royal Flush', 'Einen Royal Flush gespielt', { secret: true }),
  def('pk_siebenZwei', 'mythic', 'Sieben-Zwei', 'Mit Sieben-Zwei offsuit – der schlechtesten Starthand – einen Showdown gewonnen', { secret: true }),
];

export const PK_TITLES: TitleDef[] = [
  { key: 'pk_fisch', name: 'Fisch', cost: 20, game: 'poker' },
  { key: 'pk_callingStation', name: 'Calling Station', cost: 30, game: 'poker' },
  { key: 'pk_grinder', name: 'Grinder', cost: 50, nameF: 'Grinderin', game: 'poker' },
  { key: 'pk_riverratte', name: 'River-Ratte', cost: 60, game: 'poker' },
  { key: 'pk_pokerhai', name: 'Pokerhai', cost: 80, game: 'poker' },
  { key: 'pk_bluffer', name: 'Bluffkönig', cost: 100, nameF: 'Bluffkönigin', game: 'poker' },
  { key: 'pk_pokerface', name: 'Pokerface', cost: 120, game: 'poker' },
  { key: 'pk_allinLegende', name: 'All-in-Legende', cost: 200, rare: true, game: 'poker' },
  { key: 'pk_weltmeister', name: 'Weltmeister am Filz', cost: 350, rare: true, nameF: 'Weltmeisterin am Filz', game: 'poker' },
];

/** Laufende Zähler je Spieler (user_counters, Schlüssel mit „pk_“) */
export interface PkCounters {
  pk_hands: number;
  pk_wins: number;
}

export const PK_COUNTER_KEYS: (keyof PkCounters)[] = ['pk_hands', 'pk_wins'];

/** Zählt ein Turniersieg? Ohne Bots oder gegen schwere Bots */
export const winCounts = (s: PkState) => !s.seats.some((x) => x.bot) || s.settings.botLevel === 'hard';

export function nextPkCounters(c: PkCounters, r: PkHandRecord, uid: string, wonTournament: boolean): PkCounters {
  const played = r.seats.some((x) => x.uid === uid);
  return { pk_hands: c.pk_hands + (played ? 1 : 0), pk_wins: c.pk_wins + (wonTournament ? 1 : 0) };
}

const face = (c: string) => `${pkRank(c)}${pkSuit(c)}`;

/** Erfolge aus einer Hand (und dem Turnierende) für einen Spieler */
export function pkHandAchievements(
  s: PkState,
  r: PkHandRecord,
  uid: string,
  c: PkCounters,
  opts: { humans: number; settings: PkSettings; place?: number; wonTournament: boolean },
): string[] {
  const out = new Set<string>();
  const me = r.seats.find((x) => x.uid === uid);
  if (me) {
    out.add('pk_ersteHand');
    const wonPot = me.won > 0;
    if (wonPot) out.add('pk_pot');
    if (me.wonShowdown) {
      out.add('pk_showdown');
      if (me.hand === 'straight') out.add('pk_strasse');
      if (me.hand === 'flush') out.add('pk_flush');
      if (me.hand === 'fullHouse') out.add('pk_fullHouse');
      if (me.hand === 'quads') out.add('pk_vierling');
      if (me.hand === 'straightFlush') out.add('pk_straightFlush');
      if (me.hand === 'royal') out.add('pk_royal');
      const ranks = me.cards.map(pkRank).sort().join();
      if (ranks === '2,7' && pkSuit(me.cards[0]) !== pkSuit(me.cards[1])) out.add('pk_siebenZwei');
      if (me.hand === 'twoPair' && me.handName === 'Zwei Paare, Asse und Achten') out.add('pk_deadMansHand');
    }
    if (me.hand === 'royal') out.add('pk_royal');
    if (me.allIn && me.chipsAfter > 0) out.add('pk_allin');
    if (me.allIn && wonPot && me.allInEquity !== null && me.allInEquity < 0.3) out.add('pk_suckout');
    // Bluff: am River gesetzt, alle anderen gefoldet, ohne Paar
    if (!r.showdown && wonPot && r.board.length === 5 && r.aggressor === uid) {
      const riverFolds = r.seats.filter((x) => x.uid !== uid && x.foldedOn === 'river').length;
      const pairish = new Set([...me.cards, ...r.board].map((k) => face(k)[0])).size < 7;
      if (riverFolds > 0 && !pairish) out.add('pk_bluff');
    }
    if (wonPot && r.busted.length >= 2) out.add('pk_raeumer');
  }
  if (opts.humans >= 2) out.add('pk_gesellig');
  if (c.pk_hands >= 500) out.add('pk_stammspieler');
  if (opts.wonTournament) {
    out.add('pk_sieg');
    const seat = s.seats.find((x) => x.uid === uid);
    if (seat && seat.low <= opts.settings.startChips * 0.1) out.add('pk_comeback');
    if (s.seats.length >= 6) out.add('pk_grosserTisch');
  }
  if (c.pk_wins >= 3) out.add('pk_dreiSiege');
  if (c.pk_wins >= 10) out.add('pk_zehnSiege');
  return [...out];
}
