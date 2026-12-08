import { describe, expect, it } from 'vitest';
import { titleOf } from '../supabase/functions/_shared/engine/achievements';
import { frameLook, seasonHue, seasonOfFrame } from '../src/lib/cosmetics';
import { seasonBadgeKey, seasonTitleKey, tierOf } from '../src/lib/seasons';

describe('Seasons', () => {
  it('Stufen nach Platz', () => {
    expect([1, 2, 3, 4, 10, 11].map(tierOf)).toEqual(['champion', 'podium', 'podium', 'top10', 'top10', 'teilnahme']);
  });
  it('Champion-Titel je Spiel und Season', () => {
    expect(titleOf(seasonTitleKey('doppelkopf', 1))?.name).toBe('Doko-Champion S1');
    expect(titleOf(seasonTitleKey('blackjack', 12))?.def.rare).toBe(true);
    expect(titleOf('season_champion_xx_1')).toBeNull();
  });
  it('Schlüssel passen zur Datenbank', () => {
    expect(seasonBadgeKey('blackjack', 1, 'champion')).toBe('season_bj_1_champion');
    expect(seasonTitleKey('doppelkopf', 3)).toBe('season_champion_dk_3');
  });
  it('Season-Rahmen hat je Season eine eigene Farbe', () => {
    expect(seasonOfFrame('season:4')).toBe(4);
    expect(seasonOfFrame('gold')).toBeNull();
    expect(frameLook('season:2')?.className).toBe('frame-season');
    expect(frameLook('gold')?.className).toContain('yellow');
    expect(frameLook(null)).toBeNull();
    const hues = new Set(Array.from({ length: 12 }, (_, i) => seasonHue(i + 1)));
    expect(hues.size).toBe(12);
  });
});
