import { describe, expect, it } from 'vitest';
import { RULESETS } from '../supabase/functions/_shared/blackjack/index';
import { bjMath, explainMove } from '../src/lib/bjMath';

const all = ['hit', 'stand', 'double', 'split', 'surrender'] as const;
const r = RULESETS.freundlich;

describe('Trainer-Mathematik', () => {
  it('bekannte Erwartungswerte (unendliches Deck, S17)', () => {
    const m = bjMath(['S-10-0', 'H-6-0'], 'C-10-0', r, ['hit', 'stand']);
    expect(m.ev.stand!).toBeCloseTo(-0.54, 1);
    expect(m.ev.hit!).toBeCloseTo(-0.54, 1);
    const d = bjMath(['S-5-0', 'H-6-0'], 'C-6-0', r, ['hit', 'stand', 'double']);
    expect(d.best).toBe('double');
    expect(d.ev.double!).toBeGreaterThan(0.6);
    expect(d.ev.double!).toBeLessThan(0.75);
    expect(d.playerBust).toBe(0);
  });
  it('Bank überkauft sich mit 6 öfter als mit Ass', () => {
    const six = bjMath(['S-10-0', 'H-2-0'], 'C-6-0', r, ['stand']);
    const ace = bjMath(['S-10-0', 'H-2-0'], 'C-A-0', r, ['stand']);
    expect(six.dealerBust).toBeGreaterThan(40);
    expect(ace.dealerBust).toBeLessThan(20);
  });
  it('Asse teilen ist besser als 12 spielen', () => {
    const m = bjMath(['S-A-0', 'H-A-0'], 'C-6-0', r, [...all]);
    expect(m.best).toBe('split');
    expect(explainMove('split', m, ['S-A-0', 'H-A-0'])).toMatch(/Asse/);
  });
  it('liefert für jede Empfehlung einen Text', () => {
    for (const tip of all) expect(explainMove(tip, bjMath(['S-10-0', 'H-6-0'], 'C-10-0', r, [...all]), ['S-10-0', 'H-6-0']).length).toBeGreaterThan(20);
  });
});
