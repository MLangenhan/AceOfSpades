import { describe, expect, it } from 'vitest';
import {
  BJ_ACHIEVEMENTS,
  BJ_TITLES,
  bjRoundAchievements,
  createTable,
  DEFAULT_SETTINGS,
  nextCounters,
  type BjCounters,
  type BjRoundRecord,
} from '../supabase/functions/_shared/blackjack/index';
import { achievementPoints, achievementsOf, gameOfAchievement, titlesOf } from '../supabase/functions/_shared/engine/achievements';
import { readFileSync } from 'node:fs';

const zero: BjCounters = { bj_streak: 0, bj_bjStreak: 0, bj_book: 0, bj_rounds: 0 };
const hand = (cards: string[], total: number, result: string, extra: Partial<{ doubled: boolean; split: boolean }> = {}) => ({
  cards,
  total,
  result: result as never,
  doubled: false,
  split: false,
  ...extra,
});
const record = (hands: ReturnType<typeof hand>[], dealer = 18, more: Partial<BjRoundRecord> = {}): BjRoundRecord => ({
  round: 1,
  dealer: { cards: ['H-10-0', 'H-8-0'], total: dealer },
  seats: [{ uid: 'a', staked: 10, delta: 10, chipsAfter: 1010, hands, decisions: 2, mistakes: 0 }],
  ...more,
});
const rng = () => 0.42;
const state = createTable([{ uid: 'a' }] as never, DEFAULT_SETTINGS, rng);

describe('Blackjack-Erfolge', () => {
  it('alle vergebenen Schlüssel sind definiert und gehören zu Blackjack', () => {
    const keys = new Set(BJ_ACHIEVEMENTS.map((x) => x.key));
    const src = readFileSync('supabase/functions/_shared/blackjack/achievements.ts', 'utf8');
    for (const [, k] of src.matchAll(/out\.add\('([a-zA-Z_]+)'\)/g)) expect(keys.has(k), k).toBe(true);
    for (const k of keys) {
      expect(k.startsWith('bj_')).toBe(true);
      expect(gameOfAchievement(k)).toBe('blackjack');
    }
    expect(achievementsOf('blackjack').length).toBe(BJ_ACHIEVEMENTS.length);
    expect(achievementsOf('doppelkopf').some((x) => x.key.startsWith('bj_'))).toBe(false);
    expect(titlesOf('blackjack').length).toBe(BJ_TITLES.length);
  });

  it('Punkte zählen nur für das eigene Spiel', () => {
    const doko = achievementsOf('doppelkopf')[0].key;
    const keys = [doko, 'bj_ersteRunde'];
    expect(achievementPoints(keys, 'blackjack')).toBe(achievementPoints(['bj_ersteRunde'], 'blackjack'));
    expect(achievementPoints(keys, 'doppelkopf')).toBe(achievementPoints([doko], 'doppelkopf'));
  });

  it('Serienzähler', () => {
    let c = nextCounters(zero, record([hand(['S-A-0', 'H-K-0'], 21, 'blackjack')]), 'a');
    expect(c).toEqual({ bj_streak: 1, bj_bjStreak: 1, bj_book: 2, bj_rounds: 1 });
    c = nextCounters(c, record([hand(['S-9-0', 'H-K-0'], 19, 'push')]), 'a');
    expect(c.bj_streak).toBe(1);
    expect(c.bj_bjStreak).toBe(0);
    const miss = record([hand(['S-9-0', 'H-K-0', 'C-5-0'], 24, 'bust')]);
    miss.seats[0].mistakes = 1;
    c = nextCounters(c, miss, 'a');
    expect(c.bj_streak).toBe(0);
    expect(c.bj_book).toBe(0);
    expect(nextCounters(c, record([]), 'nobody')).toBe(c);
  });

  it('Einzelrunde: Pik-Ass-Blackjack, Triple Seven, Bank pleite', () => {
    const got = bjRoundAchievements(state, record([hand(['S-A-0', 'S-J-1'], 21, 'blackjack')], 23), 'a', zero, { players: 1, settings: DEFAULT_SETTINGS });
    expect(got).toEqual(expect.arrayContaining(['bj_ersteRunde', 'bj_blackjack', 'bj_aceOfSpades', 'bj_bankPleite']));
    const sevens = bjRoundAchievements(state, record([hand(['S-7-0', 'H-7-0', 'C-7-0'], 21, 'win')]), 'a', zero, { players: 2, settings: DEFAULT_SETTINGS });
    expect(sevens).toEqual(expect.arrayContaining(['bj_tripleSeven', 'bj_gesellig']));
    expect(sevens).not.toContain('bj_aceOfSpades');
  });

  it('Turniersieg nur mit Gegnern', () => {
    const settings = { ...DEFAULT_SETTINGS, mode: 'tournament' as const };
    const r = record([hand(['S-9-0', 'H-K-0'], 19, 'win')]);
    expect(bjRoundAchievements(state, r, 'a', zero, { players: 1, settings, final: { rank: 1, chips: 1500 } })).not.toContain('bj_turniersieg');
    expect(bjRoundAchievements(state, r, 'a', zero, { players: 3, settings, final: { rank: 1, chips: 1500 } })).toContain('bj_turniersieg');
  });
});
