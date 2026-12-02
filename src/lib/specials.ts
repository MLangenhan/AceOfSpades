import { ACHIEVEMENT_BY_KEY, type AchievementDef } from '@engine';
import {
  Beer,
  Bot,
  Cake,
  Crown,
  Flame,
  Ghost,
  HeartCrack,
  type LucideIcon,
  Medal,
  PartyPopper,
  Rocket,
  Skull,
  Snail,
  Sparkles,
  Star,
  ThumbsDown,
  Trophy,
  Zap,
} from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';

/** Icons, aus denen man beim Verleihen wählt */
export const SPECIAL_ICONS: Record<string, LucideIcon> = {
  Star,
  Trophy,
  Medal,
  Crown,
  Sparkles,
  PartyPopper,
  Flame,
  Zap,
  Rocket,
  Beer,
  Cake,
  Ghost,
  Skull,
  Snail,
  Bot,
  ThumbsDown,
  HeartCrack,
};

export interface SpecialDef {
  key: string;
  name: string;
  description: string;
  icon: string;
  hue: number;
}

// Gemeinsamer Stand für alle Komponenten, live aktualisiert
let specials = new Map<string, SpecialDef>();
const listeners = new Set<() => void>();
let started = false;

function set(list: SpecialDef[]) {
  specials = new Map(list.map((s) => [s.key, s]));
  listeners.forEach((l) => l());
}

export async function loadSpecials() {
  const { data } = await supabase.from('special_achievements').select('key, name, description, icon, hue');
  if (data) set(data as SpecialDef[]);
}

function start() {
  if (started) return;
  started = true;
  void loadSpecials();
  supabase
    .channel('special_achievements')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'special_achievements' }, () => void loadSpecials())
    .subscribe();
}

export function useSpecials() {
  useEffect(start, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => specials,
    () => specials,
  );
}

export const specialOf = (key: string) => specials.get(key) ?? null;

/** Erfolg oder Sonderabzeichen – Sonderabzeichen als Erfolg ohne Punkte */
export function achievementDef(key: string): AchievementDef | null {
  const s = specials.get(key);
  if (s) return { key: s.key, name: s.name, description: s.description, rarity: 'legendary', special: true };
  return ACHIEVEMENT_BY_KEY.get(key) ?? null;
}
