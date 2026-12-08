import { ACHIEVEMENTS } from '@engine';
import { BJ_ACHIEVEMENTS } from '@blackjack';
import { PK_ACHIEVEMENTS } from '@poker';
import { QP_ACHIEVEMENTS } from '@quizpoker';
import { useCallback, useEffect, useState } from 'react';
import { AchievementBanner } from '../components/AchievementBanner';
import type { AchievementEvent } from './achievementFeed';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { loadSpecials } from './specials';

let nextId = 800000;

// Sonderabzeichen (von Hand vergeben) poppen beim nächsten Laden der Seite einmal auf – egal wo man gerade ist
const SEEN_KEY = 'doko:seenSpecial';

function seen(uid: string): string[] {
  try {
    return (JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, string[]>)[uid] ?? [];
  } catch {
    return [];
  }
}
function markSeen(uid: string, key: string) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, string[]>;
    all[uid] = [...new Set([...(all[uid] ?? []), key])];
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // ohne Speicher kommt es beim nächsten Laden eben nochmal
  }
}

export function SpecialAchievementPop() {
  const { session, profile } = useAuth();
  const uid = session?.user.id ?? null;
  const [queue, setQueue] = useState<AchievementEvent[]>([]);

  useEffect(() => {
    if (!uid) return;
    // Sonderabzeichen = alles, was nicht im normalen Erfolgs-Katalog steht
    // Season-Abzeichen zeigt die Season-Siegerehrung (SeasonRecap), Blackjack-Erfolge das Banner am Tisch
    const catalog = new Set([...ACHIEVEMENTS, ...BJ_ACHIEVEMENTS, ...PK_ACHIEVEMENTS, ...QP_ACHIEVEMENTS].map((a) => a.key));
    const isSeason = (k: string) => k.startsWith('season_');
    const enqueue = (keys: string[]) =>
      setQueue((q) => [...q, ...keys.filter((k) => !q.some((e) => e.key === k)).map((key) => ({ id: nextId++, userId: uid, key }))]);
    // Beim Laden: alles, was noch nicht gezeigt wurde
    void supabase
      .from('user_achievements')
      .select('key')
      .eq('user_id', uid)
      .then(({ data }) => {
        const already = seen(uid);
        const fresh = (data ?? []).map((r) => r.key as string).filter((k) => !catalog.has(k) && !isSeason(k) && !already.includes(k));
        // Kurz warten, bis die Seite steht – dann wirkt der Auftritt
        if (fresh.length) setTimeout(() => void loadSpecials().then(() => enqueue(fresh)), 1200);
      });
    // Live: neu verliehen, während man auf der Seite ist
    const ch = supabase
      .channel(`special-pop:${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'user_achievements', filter: `user_id=eq.${uid}` }, (p) => {
        const key = (p.new as { key?: string }).key;
        if (key && !catalog.has(key) && !isSeason(key)) void loadSpecials().then(() => enqueue([key]));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [uid]);

  const done = useCallback(
    (id: number) =>
      setQueue((q) => {
        const e = q.find((x) => x.id === id);
        if (e && uid) markSeen(uid, e.key);
        return q.filter((x) => x.id !== id);
      }),
    [uid],
  );

  return <AchievementBanner event={queue[0] ?? null} name={() => profile?.display_name ?? 'Du'} onDone={done} />;
}
