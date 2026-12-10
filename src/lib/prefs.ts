import { useCallback, useSyncExternalStore } from 'react';
import { sfxAll, type SfxKey } from './sfx';

// Persönliche Anzeige-Einstellungen. Liegen nur im Browser (localStorage), nicht am Tisch.

/** Einzeln schaltbare Effekte */
export type FxKey = 'scene' | 'atmosphere' | 'cursor' | 'tilt' | 'impact' | 'moments' | 'confetti' | 'reveal' | 'cats';

export const FX_LABELS: Record<FxKey, { label: string; hint: string }> = {
  cats: { label: 'Katzen für Bots', hint: 'GIFs von GIPHY, die aufs Spiel reagieren.' },
  cursor: { label: 'Farbzeichen-Zeiger', hint: 'Der Mauszeiger wird zum ♠ und nimmt über Karten deren Farbe an.' },
  tilt: { label: 'Karten neigen', hint: 'Karten in der Hand kippen zur Maus und glänzen.' },
  impact: { label: 'Trumpf-Einschlag', hint: 'Dulle, Kreuz-Dame und Schweinchen lassen den Tisch beben.' },
  moments: { label: 'Große Momente', hint: 'Ansagen, Soli, Fuchs, Doppelkopf und Karlchen erscheinen groß in der Mitte.' },
  reveal: { label: 'Spannende Auswertung', hint: 'Die Augen zählen am Ende hoch.' },
  confetti: { label: 'Konfetti', hint: '' },
  atmosphere: { label: 'Atmosphäre', hint: '' },
  scene: { label: '3D-Karten', hint: 'Schwebende 3D-Karten auf der Anmelde- und Startseite.' },
};

/** Reihenfolge der Karten in der Hand */
export type HandSort = 'trumpFirst' | 'trumpLast' | 'suits' | 'custom';

export const HAND_SORT_LABELS: Record<HandSort, string> = {
  trumpFirst: 'Trumpf zuerst',
  trumpLast: 'Trumpf zuletzt',
  suits: 'Nach Farben',
  custom: 'Eigene Reihenfolge',
};

export interface Prefs {
  /** Spielbare Karten hervorheben, nicht spielbare abdunkeln. Aus = "schwarz spielen" ohne Hilfe. */
  highlightPlayable: boolean;
  /** Spickzettel mit Trumpf-Reihenfolge und Augen rechts zwischen den Kameras */
  cardGuide: boolean;
  /** Spiel erklären: bei jedem Stich, warum welche Karten erlaubt sind */
  explain: boolean;
  /** Zuschauer: zu Rundenbeginn fragen, ob man Doppelkopf lernen möchte ('off' = abgelehnt, nicht mehr fragen) */
  spectatorLearn: 'ask' | 'off';
  /** Lernstufe 1–4 (Grundlagen, Rangfolge, Spielarten & Ansagen, Punkte) – wandert mit dem Konto */
  learnLevel: number;
  /** Hinweis „Hovern hält den Timer an“ schon gesehen */
  learnHoverHintSeen: boolean;
  /** Lautstärke des Soundboards 0–1 (0 = stumm) */
  soundboardVolume: number;
  /** Tasten 1–9, 0 → Sound (Index im Soundboard) oder null; belegt ersetzt die Reaktion auf 1–4 */
  soundHotkeys: (number | null)[];
  /** Nur für dich: Kartenrücken, Filzfarbe, Konfetti (durch Erfolge freigeschaltet) */
  cardBack: string;
  felt: string;
  confetti: string;
  /** Einzelne Effekte */
  fx: Record<FxKey, boolean>;
  /** Kartenreihenfolge in der Hand */
  handSort: HandSort;
  /** Soundeffekte (Karten, Ansagen, du bist dran …) */
  sound: boolean;
  /** Lautstärke 0–1 */
  volume: number;
  /** Einzelne Soundeffekte */
  sfx: Record<SfxKey, boolean>;
  /** Hintergrundmusik im Hauptmenü */
  music: boolean;
  /** Lautstärke der Musik 0–1 */
  musicVolume: number;
  /** Eigene Tastenbelegung (Aktion → Tasten-Codes); fehlt eine Aktion, gilt die Standardbelegung */
  keys: Record<string, string[]>;
  /** Ansagen vorlesen ("Re!", "Keine 90!") */
  voice: boolean;
  /** Gewählte Stimme der Sprachausgabe (Name aus dem Browser), leer = automatisch die beste deutsche */
  voiceName: string;
  /** Kamera beim Betreten eines Tisches einschalten */
  camera: boolean;
  /** Blackjack: Strategie-Trainer zeigt den besten Zug laut Basisstrategie */
  bjTrainer: boolean;
  /** Blackjack: Trainer begründet den Zug mit Wahrscheinlichkeiten und Erwartungswerten */
  bjExplain: boolean;
  /** Poker: Trainer zeigt Handstärke, Gewinnchance, Pot Odds und eine Empfehlung */
  pkTrainer: boolean;
}

const ALL_FX = Object.keys(FX_LABELS) as FxKey[];
const fxAll = (on: boolean) => Object.fromEntries(ALL_FX.map((k) => [k, on])) as Record<FxKey, boolean>;

const DEFAULTS: Prefs = {
  highlightPlayable: true,
  cardGuide: false,
  explain: false,
  spectatorLearn: 'ask',
  learnLevel: 1,
  learnHoverHintSeen: false,
  soundboardVolume: 0.6,
  soundHotkeys: [null, null, null, null, null, null, null, null, null, null],
  cardBack: 'blue',
  felt: 'green',
  confetti: 'classic',
  fx: fxAll(true),
  handSort: 'trumpFirst',
  sound: true,
  volume: 0.6,
  sfx: sfxAll(true),
  music: true,
  musicVolume: 0.35,
  keys: {},
  voice: true,
  voiceName: '',
  camera: true,
  bjTrainer: false,
  bjExplain: false,
  pkTrainer: true,
};
const KEY = 'doko:prefs';

const listeners = new Set<() => void>();
let cache: Prefs | null = null;

function read(): Prefs {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const stored = (raw ? JSON.parse(raw) : {}) as Partial<Prefs> & { effects?: boolean; uiSounds?: boolean };
    // Früher gab es nur einen Schalter für alle Effekte
    const fx = { ...fxAll(stored.effects !== false), ...stored.fx };
    // Früher gab es nur einen Schalter für Klick-, Hover- und Schaltertöne
    const ui = stored.uiSounds !== false;
    const sfx = { ...sfxAll(true), click: ui, hover: ui, toggle: ui, ...stored.sfx };
    delete stored.uiSounds;
    cache = { ...DEFAULTS, ...stored, fx, sfx };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

function write(next: Prefs) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Ohne Speicher gilt die Einstellung nur bis zum Neuladen
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePrefs() {
  const prefs = useSyncExternalStore(subscribe, read, () => DEFAULTS);
  const set = useCallback(<K extends keyof Prefs>(key: K, value: Prefs[K]) => write({ ...read(), [key]: value }), []);
  return [prefs, set] as const;
}

export function setFx(key: FxKey, on: boolean) {
  const p = read();
  write({ ...p, fx: { ...p.fx, [key]: on } });
}

export function setAllFx(on: boolean) {
  write({ ...read(), fx: fxAll(on) });
}

/** Für Code außerhalb von React (z. B. Kamera-Wunsch) */
export function getPrefs(): Prefs {
  return read();
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  write({ ...read(), [key]: value });
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const weakDevice = () => {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
};

/**
 * Ob ein Effekt laufen soll: Einstellung an und keine reduzierte Bewegung im System.
 * Die schweren Effekte (3D, Partikel) bleiben auf sehr schwachen Geräten zusätzlich aus.
 */
export function useFx(key: FxKey): boolean {
  const [prefs] = usePrefs();
  if (!prefs.fx[key] || typeof window === 'undefined' || reducedMotion()) return false;
  if ((key === 'scene' || key === 'atmosphere') && weakDevice()) return false;
  return true;
}
