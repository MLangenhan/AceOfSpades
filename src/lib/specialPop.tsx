import { SPECIAL_ACHIEVEMENTS } from '@engine';
import { useCallback, useEffect, useState } from 'react';
import { AchievementBanner } from '../components/AchievementBanner';
import type { AchievementEvent } from './achievementFeed';
import { useAuth } from './auth';
import { supabase } from './supabase';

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
    const keys = SPECIAL_ACHIEVEMENTS.map((a) => a.key);
    void supabase
      .from('user_achievements')
      .select('key')
      .eq('user_id', uid)
      .in('key', keys)
      .then(({ data }) => {
        const already = seen(uid);
        const fresh = (data ?? []).map((r) => r.key as string).filter((k) => !already.includes(k));
        // Kurz warten, bis die Seite steht – dann wirkt der Auftritt
        if (fresh.length) setTimeout(() => setQueue(fresh.map((key, i) => ({ id: 900000 + i, userId: uid, key }))), 1200);
      });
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
