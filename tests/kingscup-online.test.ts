import { describe, expect, it } from 'vitest';
import { createGame, DEFAULT_DECK, draw, finish, freeSlots, mulberry32, patchCardUi, suggestInto, type KcGame } from '../src/kingscup/engine';
import { addGuest, emptyOnline, parseOnline, removeGuest, seating, startOnline } from '../src/kingscup/online';

const M = (names: string[]) => names.map((n, i) => ({ user_id: `u${i}`, display_name: n }));

describe('King\'s Cup online: Sitzplan', () => {
  it('nimmt gespeicherte Reihenfolge, dann neue Leute, dann Gäste', () => {
    const s = { ...emptyOnline(), order: ['u1', 'g:x', 'weg'], guests: [{ id: 'g:x', name: 'Xaver' }, { id: 'g:y', name: 'Yvonne' }] };
    expect(seating(s, M(['Anna', 'Ben', 'Cem'])).map((x) => x.id)).toEqual(['u1', 'g:x', 'u0', 'u2', 'g:y']);
  });
  it('macht doppelte Namen eindeutig und kappt bei 16', () => {
    const seats = seating(emptyOnline(), M(Array.from({ length: 20 }, () => 'Max')));
    expect(seats).toHaveLength(16);
    expect(new Set(seats.map((x) => x.name)).size).toBe(16);
    expect(seats[1].name).toBe('Max 2');
  });
  it('Gäste: doppelter Name wird abgelehnt, Entfernen räumt Reihenfolge und Markierung auf', () => {
    const members = M(['Anna']);
    let s = addGuest(emptyOnline(), members, ' Bea ', 'g:1');
    expect(s.guests).toEqual([{ id: 'g:1', name: 'Bea' }]);
    expect(() => addGuest(s, members, 'anna', 'g:2')).toThrow();
    expect(() => addGuest(s, members, '  ', 'g:2')).toThrow();
    s = { ...s, order: ['u0', 'g:1'], marks: { 'g:1': 'Q' } };
    s = removeGuest(s, 'g:1');
    expect(s.guests).toEqual([]);
    expect(s.order).toEqual(['u0']);
    expect(s.marks).toEqual({});
  });
  it('startOnline übernimmt Sitzplan, Markierungen und Ass-Modus', () => {
    const s = { ...emptyOnline(), aceMode: 'next' as const, marks: { u1: 'J' as const }, guests: [{ id: 'g:1', name: 'Gast' }] };
    const out = startOnline(s, M(['Anna', 'Ben']), DEFAULT_DECK, mulberry32(3));
    expect(out.order).toEqual(['u0', 'u1', 'g:1']);
    expect(out.game?.players.map((p) => [p.id, p.drinksOn])).toEqual([['u0', null], ['u1', 'J'], ['g:1', null]]);
    expect(out.game?.aceMode).toBe('next');
  });
  it('parseOnline ist robust und hält das Spiel', () => {
    expect(parseOnline(null)).toEqual(emptyOnline());
    expect(parseOnline({ order: [1, 'a'], guests: [{ id: 3 }], aceMode: 'x' })).toMatchObject({ order: ['a'], guests: [], aceMode: 'end' });
    const s = startOnline(emptyOnline(), M(['A', 'B']), DEFAULT_DECK, mulberry32(1));
    expect(parseOnline(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe('King\'s Cup: gemeinsamer Karten-Zustand', () => {
  const g0 = (): KcGame => createGame({ players: [{ id: 'a', name: 'A', drinksOn: null }, { id: 'b', name: 'B', drinksOn: null }], aceMode: 'end' }, DEFAULT_DECK, mulberry32(5));
  it('draw setzt {}, patch merged, finish räumt auf', () => {
    let g = g0();
    expect(patchCardUi(g, { x: 1 })).toBe(g);
    g = draw(g, freeSlots(g)[0]);
    expect(g.cardUi).toEqual({});
    g = patchCardUi(patchCardUi(g, { a: 1 }), { b: 2 });
    expect(g.cardUi).toEqual({ a: 1, b: 2 });
    g = finish(g);
    expect(g.cardUi).toBeNull();
  });
  it('suggestInto legt einen Index ab', () => {
    let g = draw(g0(), 0);
    g = suggestInto(g, 'never', 'never', 10, mulberry32(2));
    const idx = g.cardUi?.never as number;
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(10);
  });
});
