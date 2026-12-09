// Quiz-Poker-Erfolge und -Titel. Vergeben in der Edge Function "quizpoker" nach jeder Frage.
// Die Punkte gelten nur für Quiz-Poker: Titel aus diesem Katalog kosten Quiz-Poker-Punkte.
// Preise der Titel stehen auch in der Datenbank-Funktion title_cost (Migration) – beide gleich halten.

import type { AchievementDef, Rarity, TitleDef } from '../engine/achievements.ts';
import type { QpRoundRecord, QpState } from './engine.ts';

const def = (key: string, rarity: Rarity, name: string, description: string, extra: Partial<AchievementDef> = {}): AchievementDef => ({
  key,
  rarity,
  name,
  description,
  game: 'quizpoker',
  ...extra,
});

export const QP_ACHIEVEMENTS: AchievementDef[] = [
  // Gewöhnlich
  def('qp_ersteFrage', 'common', 'Erste Frage', 'Eine Runde Quiz-Poker gespielt'),
  def('qp_pot', 'common', 'Erster Pot', 'Einen Pot gewonnen'),
  def('qp_besterTipp', 'common', 'Am nächsten dran', 'Den besten Tipp der Runde abgegeben'),
  def('qp_allin', 'common', 'Alles auf eine Zahl', 'All-in gegangen und überlebt'),
  def('qp_runde', 'common', 'Quizrunde', 'Mit mindestens drei Menschen gespielt'),
  // Selten
  def('qp_bluff', 'rare', 'Bluff', 'Einen Pot gewonnen, obwohl ein anderer näher dran war'),
  def('qp_nahDran', 'rare', 'Haarscharf', 'Höchstens 1 % neben der richtigen Antwort gelegen'),
  def('qp_sieg', 'rare', 'Quizkönig', 'Ein Spiel Quiz-Poker gewonnen'),
  def('qp_raeumer', 'rare', 'Abräumer', 'In einer Runde zwei Mitspieler rausgeworfen'),
  def('qp_ohneHinweis', 'rare', 'Brauch keine Hinweise', 'Vor dem ersten Hinweis All-in gegangen und den Showdown gewonnen'),
  // Episch
  def('qp_exakt', 'epic', 'Volltreffer', 'Die Antwort exakt getroffen'),
  def('qp_comeback', 'epic', 'Comeback', 'Ein Spiel gewonnen, nachdem du unter 10 % deiner Startcoins warst'),
  def('qp_serie', 'epic', 'Lauf', 'Fünf Runden in Folge den besten Tipp abgegeben', { target: 5 }),
  def('qp_stammspieler', 'epic', 'Stammgast', '250 Fragen gespielt', { target: 250 }),
  def('qp_dreiSiege', 'epic', 'Hattrick', 'Drei Spiele gewonnen', { target: 3 }),
  // Legendär
  def('qp_grosseRunde', 'legendary', 'Vor großem Publikum', 'Ein Spiel mit mindestens sechs Menschen gewonnen'),
  def('qp_zehnSiege', 'legendary', 'Quizlegende', 'Zehn Spiele gewonnen', { target: 10 }),
  def('qp_daneben', 'legendary', 'Meilenweit daneben', 'Mit dem schlechtesten Tipp am Tisch trotzdem den Pot geholt', { secret: true }),
  // Mythisch
  def('qp_orakel', 'mythic', 'Orakel', 'Exakt getroffen und dabei All-in gewonnen', { secret: true }),
];

export const QP_TITLES: TitleDef[] = [
  { key: 'qp_schaetzer', name: 'Schätzer', nameF: 'Schätzerin', cost: 20, game: 'quizpoker' },
  { key: 'qp_bauchgefuehl', name: 'Bauchgefühl', cost: 40, game: 'quizpoker' },
  { key: 'qp_besserwisser', name: 'Besserwisser', nameF: 'Besserwisserin', cost: 60, game: 'quizpoker' },
  { key: 'qp_zahlenmensch', name: 'Zahlenmensch', cost: 80, game: 'quizpoker' },
  { key: 'qp_hellseher', name: 'Hellseher', nameF: 'Hellseherin', cost: 120, game: 'quizpoker' },
  { key: 'qp_quizmaster', name: 'Quizmaster', nameF: 'Quizmasterin', cost: 200, rare: true, game: 'quizpoker' },
  { key: 'qp_lexikon', name: 'Wandelndes Lexikon', cost: 350, rare: true, game: 'quizpoker' },
];

export interface QpCounters {
  qp_rounds: number;
  qp_wins: number;
  qp_streak: number;
}

export const QP_COUNTER_KEYS: (keyof QpCounters)[] = ['qp_rounds', 'qp_wins', 'qp_streak'];

export function nextQpCounters(c: QpCounters, r: QpRoundRecord, uid: string, wonGame: boolean): QpCounters {
  const me = r.seats.find((x) => x.uid === uid);
  return {
    qp_rounds: c.qp_rounds + (me ? 1 : 0),
    qp_wins: c.qp_wins + (wonGame ? 1 : 0),
    qp_streak: me ? (me.best ? c.qp_streak + 1 : 0) : c.qp_streak,
  };
}

/** Erfolge aus einer Runde (und dem Spielende) für einen Spieler */
export function qpRoundAchievements(s: QpState, r: QpRoundRecord, uid: string, c: QpCounters, opts: { humans: number; wonGame: boolean }): string[] {
  const out = new Set<string>();
  const me = r.seats.find((x) => x.uid === uid);
  if (me) {
    out.add('qp_ersteFrage');
    const wonPot = me.won > 0;
    if (wonPot) out.add('qp_pot');
    if (me.best) out.add('qp_besterTipp');
    if (me.allIn && me.chipsAfter > 0) out.add('qp_allin');
    if (me.error !== null && me.error <= 0.01) out.add('qp_nahDran');
    if (me.guess !== null && me.guess === r.question.answer) {
      out.add('qp_exakt');
      if (me.allIn && wonPot) out.add('qp_orakel');
    }
    // Bluff: Pot geholt, aber jemand anderes hatte den besseren Tipp
    const better = r.seats.some((x) => x.uid !== uid && x.error !== null && me.error !== null && x.error < me.error);
    if (wonPot && me.delta > 0 && better) out.add('qp_bluff');
    const guessers = r.seats.filter((x) => x.error !== null);
    if (wonPot && me.delta > 0 && me.error !== null && guessers.length >= 3 && guessers.every((x) => x.uid === uid || x.error! < me.error!)) out.add('qp_daneben');
    if (wonPot && r.busted.length >= 2) out.add('qp_raeumer');
    if (me.allIn && me.allInStage === 0 && me.wonShowdown) out.add('qp_ohneHinweis');
  }
  if (opts.humans >= 3) out.add('qp_runde');
  if (c.qp_rounds >= 250) out.add('qp_stammspieler');
  if (c.qp_streak >= 5) out.add('qp_serie');
  if (opts.wonGame) {
    out.add('qp_sieg');
    const seat = s.seats.find((x) => x.uid === uid);
    if (seat && seat.low <= s.settings.startCoins * 0.1) out.add('qp_comeback');
    if (s.seats.length >= 6) out.add('qp_grosseRunde');
  }
  if (c.qp_wins >= 3) out.add('qp_dreiSiege');
  if (c.qp_wins >= 10) out.add('qp_zehnSiege');
  return [...out];
}
