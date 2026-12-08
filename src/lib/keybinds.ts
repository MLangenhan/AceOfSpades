import { getPrefs, setPref, usePrefs } from './prefs';

// Anpassbare Tastenbelegung. Gespeichert werden KeyboardEvent.code-Werte (unabhängig vom Tastaturlayout),
// pro Aktion bis zu zwei Tasten. Controller-Eingaben (gamepad.ts) gelten immer mit der Standardbelegung.

export type BindGroup = 'doppelkopf' | 'blackjack' | 'poker' | 'beide';

export const BINDINGS = {
  'dk.left': { group: 'doppelkopf', label: 'Karte links wählen', def: ['ArrowLeft'] },
  'dk.right': { group: 'doppelkopf', label: 'Karte rechts wählen', def: ['ArrowRight'] },
  'dk.action': { group: 'doppelkopf', label: 'Ausspielen, Stich nehmen, weiter', def: ['Space'] },
  'dk.play': { group: 'doppelkopf', label: 'Gewählte Karte ausspielen', def: ['Enter', 'ArrowUp'] },
  'dk.cancel': { group: 'doppelkopf', label: 'Auswahl aufheben', def: ['Escape', 'ArrowDown'] },
  'dk.sort': { group: 'doppelkopf', label: 'Sortierung der Hand wechseln', def: ['KeyS'] },
  'dk.sidebar': { group: 'doppelkopf', label: 'Punkte und Regeln', def: ['KeyP'] },
  'bj.hit': { group: 'blackjack', label: 'Karte', def: ['KeyH'] },
  'bj.stand': { group: 'blackjack', label: 'Halten', def: ['KeyS'] },
  'bj.double': { group: 'blackjack', label: 'Verdoppeln', def: ['KeyD'] },
  'bj.split': { group: 'blackjack', label: 'Teilen', def: ['KeyT'] },
  'bj.surrender': { group: 'blackjack', label: 'Aufgeben', def: ['KeyA'] },
  'bj.bet': { group: 'blackjack', label: 'Einsatz setzen bzw. austeilen', def: ['Enter'] },
  'pk.fold': { group: 'poker', label: 'Aussteigen (Fold)', def: ['KeyF'] },
  'pk.call': { group: 'poker', label: 'Schieben bzw. Mitgehen', def: ['KeyC', 'Space'] },
  'pk.raise': { group: 'poker', label: 'Setzen bzw. Erhöhen', def: ['KeyR', 'Enter'] },
  'pk.allin': { group: 'poker', label: 'All-in (Erhöhungsbetrag auf alles)', def: ['KeyA'] },
  'react.1': { group: 'beide', label: 'Reaktion: Applaus', def: ['Digit1'] },
  'react.2': { group: 'beide', label: 'Reaktion: Autsch', def: ['Digit2'] },
  'react.3': { group: 'beide', label: 'Reaktion: Glück gehabt', def: ['Digit3'] },
  'react.4': { group: 'beide', label: 'Reaktion: Hmm', def: ['Digit4'] },
} as const satisfies Record<string, { group: BindGroup; label: string; def: readonly string[] }>;

export type BindAction = keyof typeof BINDINGS;
export const BIND_ACTIONS = Object.keys(BINDINGS) as BindAction[];
export const REACT_ACTIONS: BindAction[] = ['react.1', 'react.2', 'react.3', 'react.4'];

/** Tasten, die nicht belegt werden können (Navigation, Modifikatoren) */
export const RESERVED_CODES = new Set(['Tab', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock', 'ContextMenu']);

/** Vom Controller erzeugte Tastendrücke */
export const padEvents = new WeakSet<Event>();

function codesOf(keys: Record<string, string[]>, a: BindAction): readonly string[] {
  return keys[a] ?? BINDINGS[a].def;
}

export function bindingOf(a: BindAction): readonly string[] {
  return codesOf(getPrefs().keys, a);
}

function same(binding: string, code: string) {
  return (
    binding === code ||
    (binding === 'Enter' && code === 'NumpadEnter') ||
    (binding.startsWith('Digit') && code === `Numpad${binding.slice(5)}`)
  );
}

/** Passt der Tastendruck zur Aktion? */
export function matches(e: KeyboardEvent, a: BindAction): boolean {
  const codes = padEvents.has(e) ? BINDINGS[a].def : bindingOf(a);
  return codes.some((c) => same(c, e.code));
}

/** Gruppen, die sich gegenseitig stören können (beide Spiele teilen sich die Reaktionen) */
const overlaps = (x: BindGroup, y: BindGroup) => x === y || x === 'beide' || y === 'beide';

/**
 * Taste auf einen Platz (0 oder 1) einer Aktion legen. Hatte eine andere Aktion im selben Spiel
 * diese Taste, verliert sie sie dort – so gibt es keine doppelt belegten Tasten.
 */
export function assignKey(a: BindAction, slot: number, code: string | null) {
  const keys = { ...getPrefs().keys };
  if (code) {
    for (const other of BIND_ACTIONS) {
      if (other === a || !overlaps(BINDINGS[other].group, BINDINGS[a].group)) continue;
      const cur = codesOf(keys, other);
      if (cur.includes(code)) keys[other] = cur.filter((c) => c !== code);
    }
  }
  const next = [...codesOf(keys, a)];
  if (code) {
    const dup = next.indexOf(code);
    if (dup >= 0) next.splice(dup, 1);
    if (slot < next.length) next[slot] = code;
    else next.push(code);
  } else next.splice(slot, 1);
  keys[a] = next.slice(0, 2);
  setPref('keys', keys);
}

export function resetKeys(group?: BindGroup) {
  if (!group) return setPref('keys', {});
  const keys = { ...getPrefs().keys };
  for (const a of BIND_ACTIONS) if (BINDINGS[a].group === group) delete keys[a];
  setPref('keys', keys);
}

/** Aktuelle Belegung als React-State */
export function useKeys() {
  const [prefs] = usePrefs();
  return (a: BindAction) => codesOf(prefs.keys, a);
}

const NAMES: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: 'Leertaste',
  Escape: 'Esc',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: '⌫',
  Delete: 'Entf',
  Minus: '-',
  Equal: '=',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Semicolon: 'Ö',
  Quote: 'Ä',
  BracketLeft: 'Ü',
  BracketRight: '+',
  Backquote: '^',
  IntlBackslash: '<',
  PageUp: 'Bild ↑',
  PageDown: 'Bild ↓',
  Home: 'Pos1',
  End: 'Ende',
  Insert: 'Einfg',
};

/** Lesbarer Name einer Taste (deutsche Tastatur) */
export function keyLabel(code: string): string {
  if (NAMES[code]) return NAMES[code];
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1] === 'Y' ? 'Z' : m[1] === 'Z' ? 'Y' : m[1];
  m = /^Digit(\d)$/.exec(code);
  if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code);
  if (m) return `Num ${m[1]}`;
  return code;
}
