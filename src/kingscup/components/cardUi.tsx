// Werkzeug-Zustand der offenen Karte. Er liegt im Spielstand (game.cardUi), damit online alle Handys
// dasselbe sehen: gewählte Personen, Trivia-Fortschritt, Vorschläge, Würfel.

import { createContext, useContext, useEffect } from 'react';
import { type CardUi, type KcGame, patchCardUi, suggestInto } from '../engine';

export interface CardUiApi {
  ui: CardUi;
  /** Spielstand ändern (offline sofort, online über den Server) */
  update: (fn: (g: KcGame) => KcGame) => void;
  /** Dieses Handy hat die Karte gezogen und legt die ersten Vorschläge fest */
  actor: boolean;
}

const Ctx = createContext<CardUiApi | null>(null);
export const CardUiProvider = Ctx.Provider;

export function useCardUi() {
  const api = useContext(Ctx);
  if (!api) throw new Error('CardUiProvider fehlt');
  return api;
}

/** Ein Wert im Werkzeug-Zustand mit Setter */
export function useUiValue<T>(key: string, fallback: T): [T, (v: T) => void] {
  const { ui, update } = useCardUi();
  const value = (ui[key] as T | undefined) ?? fallback;
  return [value, (v: T) => update((g) => patchCardUi(g, { [key]: v }))];
}

/** Ersten Vorschlag ziehen, falls noch keiner da ist (nur auf dem ziehenden Handy) */
export function useInitSuggestion(key: string, type: string, length: number) {
  const { ui, update, actor } = useCardUi();
  const missing = ui[key] === undefined;
  useEffect(() => {
    if (!actor || !missing) return;
    update((g) => (g.cardUi?.[key] !== undefined ? g : suggestInto(g, key, type, length, Math.random)));
  }, [actor, missing]); // eslint-disable-line react-hooks/exhaustive-deps
  return [ui[key] as number | undefined, () => update((g) => suggestInto(g, key, type, length, Math.random))] as const;
}
