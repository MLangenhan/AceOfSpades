// King's Cup: Speicher im Browser (localStorage). Kaputter Speicher wird still verworfen.

import { useCallback, useEffect, useState } from 'react';
import { type DeckConfig, DEFAULT_DECK, type KcGame, type KcSetup, parseGame, cleanCustom } from './engine';
import { DEFAULT_ACE_MODE, RANKS } from './rules';

const SETUP = 'kc:setup:v1';
const DECK = 'kc:deck:v1';
const GAME = 'kc:game:v1';
const HINT = 'kc:homehint:v1';

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ohne Speicher geht es trotzdem
  }
}

export function loadSetup(): KcSetup {
  const s = read(SETUP) as KcSetup | null;
  if (s && Array.isArray(s.players) && (s.aceMode === 'end' || s.aceMode === 'next'))
    return {
      aceMode: s.aceMode,
      players: s.players
        .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
        .map((p) => ({ id: p.id, name: p.name, drinksOn: p.drinksOn === 'J' || p.drinksOn === 'Q' ? p.drinksOn : null })),
    };
  return { players: [], aceMode: DEFAULT_ACE_MODE };
}
export const saveSetup = (s: KcSetup) => write(SETUP, s);

export function loadDeck(): DeckConfig {
  const d = read(DECK) as DeckConfig | null;
  if (!d || typeof d !== 'object') return DEFAULT_DECK;
  return {
    disabledRanks: Array.isArray(d.disabledRanks) ? d.disabledRanks.filter((r) => RANKS.includes(r)) : [],
    extras: d.extras && typeof d.extras === 'object' ? d.extras : {},
    custom: Array.isArray(d.custom) ? d.custom.filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.text === 'string').map(cleanCustom) : [],
  };
}
export const saveDeck = (d: DeckConfig) => write(DECK, d);

export const loadGame = (): KcGame | null => parseGame(read(GAME));
export const saveGame = (g: KcGame | null) => write(GAME, g);

export const hintHidden = () => read(HINT) === true;
export const hideHint = () => write(HINT, true);

/** Zustand mit localStorage im Rücken */
function usePersisted<T>(load: () => T, save: (v: T) => void) {
  const [value, setValue] = useState(load);
  useEffect(() => save(value), [value, save]);
  return [value, setValue] as const;
}
export const useSetup = () => usePersisted(loadSetup, saveSetup);
export const useDeck = () => usePersisted(loadDeck, saveDeck);
export function useGame() {
  const [game, setGame] = usePersisted<KcGame | null>(loadGame, saveGame);
  const reload = useCallback(() => setGame(loadGame()), [setGame]);
  return [game, setGame, reload] as const;
}

export const newId = () => Math.random().toString(36).slice(2, 10);
