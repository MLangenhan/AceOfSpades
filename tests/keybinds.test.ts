import { describe, expect, it, beforeEach } from 'vitest';
import { assignKey, bindingOf, keyLabel, matches, padEvents, resetKeys } from '../src/lib/keybinds';

const ev = (code: string) => ({ code }) as KeyboardEvent;

describe('Tastenbelegung', () => {
  beforeEach(() => resetKeys());

  it('nutzt die Standardbelegung', () => {
    expect(matches(ev('KeyH'), 'bj.hit')).toBe(true);
    expect(matches(ev('NumpadEnter'), 'bj.bet')).toBe(true);
    expect(matches(ev('Numpad2'), 'react.2')).toBe(true);
    expect(matches(ev('ArrowUp'), 'dk.play')).toBe(true);
  });

  it('legt eine Taste um und nimmt sie der anderen Aktion im selben Spiel weg', () => {
    assignKey('bj.hit', 0, 'KeyS');
    expect(bindingOf('bj.hit')).toEqual(['KeyS']);
    expect(bindingOf('bj.stand')).toEqual([]);
    // Doppelkopf behält S für die Sortierung
    expect(bindingOf('dk.sort')).toEqual(['KeyS']);
  });

  it('zweiter Platz, löschen, zurücksetzen', () => {
    assignKey('dk.sort', 1, 'KeyO');
    expect(bindingOf('dk.sort')).toEqual(['KeyS', 'KeyO']);
    assignKey('dk.sort', 0, null);
    expect(bindingOf('dk.sort')).toEqual(['KeyO']);
    resetKeys('doppelkopf');
    expect(bindingOf('dk.sort')).toEqual(['KeyS']);
  });

  it('Reaktionen gelten in beiden Spielen', () => {
    assignKey('react.1', 0, 'KeyH');
    expect(bindingOf('bj.hit')).toEqual([]);
  });

  it('Controller nutzt immer die Standardbelegung', () => {
    assignKey('dk.action', 0, 'KeyX');
    const e = ev('Space');
    padEvents.add(e);
    expect(matches(e, 'dk.action')).toBe(true);
    expect(matches(ev('Space'), 'dk.action')).toBe(false);
  });

  it('zeigt deutsche Tastennamen', () => {
    expect(keyLabel('KeyZ')).toBe('Y');
    expect(keyLabel('Space')).toBe('Leertaste');
    expect(keyLabel('Digit7')).toBe('7');
  });
});
