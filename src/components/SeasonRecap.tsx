import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/auth';
import { seasonHue } from '../lib/cosmetics';
import { openProfile } from '../lib/profileDialog';
import { refreshSeasons, seasonTitleKey, type SeasonReward, TIER_LABEL, UNIT, useMyRewards, useSeasons } from '../lib/seasons';
import { sound } from '../lib/sound';
import { Confetti } from './Moments';
import { Nametag } from './Nametag';
import { SeasonCoin } from './SeasonBoard';
import { TitleTag } from './Showcase';

// Siegerehrung nach einer Season: einmal pro Season beim nächsten Besuch, egal auf welcher Seite.
const SEEN_KEY = 'aos:seasonRecap';

function seenSeason(uid: string): number {
  try {
    return (JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>)[uid] ?? 0;
  } catch {
    return 0;
  }
}
function markSeen(uid: string, season: number) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
    all[uid] = Math.max(all[uid] ?? 0, season);
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // ohne Speicher kommt sie beim nächsten Laden eben nochmal
  }
}

export function SeasonRecap() {
  const { session, profile } = useAuth();
  const uid = session?.user.id ?? null;
  const { all } = useSeasons();
  const rewards = useMyRewards(uid);
  const [closedFor, setClosedFor] = useState<number | null>(null);

  // Läuft eine Season ab, während die Seite offen ist: beim Zurückkehren in den Tab und alle 5 Minuten nachsehen
  const current = all?.find((s) => !s.closed_at);
  useEffect(() => {
    if (!uid || !current) return;
    const check = () => {
      if (document.visibilityState === 'visible' && new Date(current.ends_at).getTime() <= Date.now()) refreshSeasons();
    };
    const t = setInterval(check, 5 * 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [uid, current]);

  // Die zuletzt abgeschlossene Season mit eigener Platzierung, die man noch nicht gesehen hat
  const show = useMemo(() => {
    if (!uid || !all || !rewards) return null;
    const last = Math.max(0, ...all.filter((s) => s.closed_at).map((s) => s.id));
    if (!last || seenSeason(uid) >= last || closedFor === last) return null;
    const mine = rewards.filter((r) => r.season === last);
    return mine.length ? { season: last, rewards: mine.sort((a, b) => a.rank - b.rank) } : null;
  }, [uid, all, rewards, closedFor]);

  const close = () => {
    if (!uid || !show) return;
    markSeen(uid, show.season);
    setClosedFor(show.season);
  };

  return (
    <AnimatePresence>
      {show && (
        <Recap key={show.season} season={show.season} rewards={show.rewards} name={profile?.display_name ?? 'Du'} onClose={close} />
      )}
    </AnimatePresence>
  );
}

function Recap({ season, rewards, name, onClose }: { season: number; rewards: SeasonReward[]; name: string; onClose: () => void }) {
  const h = seasonHue(season);
  const best = rewards[0];
  const podium = rewards.some((r) => r.rank <= 3);
  const champion = rewards.filter((r) => r.tier === 'champion');
  const [boom, setBoom] = useState(false);

  useEffect(() => {
    // Erst der Titel, dann dreht die Münze ein – dann der Knall
    const t = setTimeout(() => {
      setBoom(podium);
      sound.achievement(best.tier === 'champion' ? 'mythic' : best.tier === 'podium' ? 'legendary' : best.tier === 'top10' ? 'epic' : 'rare');
    }, 1700);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [best.tier, podium, onClose]);

  const perks = [
    ...rewards.map((r) => ({ k: `badge-${r.game}`, label: `Abzeichen „${TIER_LABEL[r.tier]}“ · ${r.game === 'blackjack' ? 'Blackjack' : 'Doppelkopf'}`, node: <SeasonCoin season={season} tier={r.tier} size={26} /> })),
    ...(podium
      ? [{ k: 'frame', label: `Season-${season}-Rahmen – gibt es nie wieder`, node: <Nametag name={name} frame={`season:${season}`} compact className="w-28" /> }]
      : []),
    ...champion.map((r) => ({
      k: `title-${r.game}`,
      label: `Titel „${r.game === 'blackjack' ? 'Blackjack' : 'Doko'}-Champion S${season}“`,
      node: <TitleTag titleKey={seasonTitleKey(r.game, season)} />,
    })),
    ...(champion.length ? [{ k: 'crown', label: `Krone am Namen bis Ende der Season ${season + 1}`, node: <Nametag name={name} crown={champion.map((r) => r.game)} compact className="w-28" /> }] : []),
  ];

  return (
    <motion.div
      className="fixed inset-0 z-[96] grid place-items-center overflow-y-auto bg-black/90 p-4 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      role="dialog"
      aria-modal="true"
      aria-label={`Season ${season} – deine Platzierung`}
    >
      {/* Lichtkegel in der Farbe der Season */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 50% 35%, hsl(${h} 90% 55% / 0.28), transparent 70%)` }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.6, ease: 'easeOut' }}
      />
      <Confetti active={boom} colors={[`hsl(${h} 90% 65%)`, `hsl(${(h + 45) % 360} 85% 55%)`, '#e8cd85', '#ffffff']} />

      <div className="relative flex w-full max-w-xl flex-col items-center text-center text-white">
        <motion.p className="tag text-[11px] tracking-[0.4em] text-white/55" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          SEASON {season} IST VORBEI
        </motion.p>
        <motion.h2
          className="display mt-2 text-7xl leading-none uppercase sm:text-8xl"
          style={{ color: `hsl(${h} 85% 72%)`, textShadow: `0 0 40px hsl(${h} 90% 55% / 0.6)` }}
          initial={{ opacity: 0, scale: 1.6, filter: 'blur(12px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ delay: 0.35, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
        >
          Season {season}
        </motion.h2>

        {/* Die Münze dreht ein */}
        <motion.div
          className="mt-8"
          style={{ perspective: 800 }}
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.5 }}
        >
          <motion.div
            initial={{ rotateY: 900, scale: 0.4 }}
            animate={{ rotateY: 0, scale: 1 }}
            transition={{ delay: 0.9, duration: 1.1, ease: [0.15, 0.9, 0.3, 1] }}
            style={{ filter: `drop-shadow(0 0 28px hsl(${h} 90% 60% / 0.8))` }}
          >
            <SeasonCoin season={season} tier={best.tier} size={132} />
          </motion.div>
        </motion.div>

        {/* Platzierungen */}
        <div className="mt-6 flex flex-wrap justify-center gap-x-10 gap-y-3">
          {rewards.map((r, i) => (
            <motion.div key={r.game} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.8 + i * 0.25 }}>
              <div className="tag text-[10px] text-white/50">{r.game === 'blackjack' ? 'Blackjack' : 'Doppelkopf'}</div>
              <div className="display text-5xl uppercase">Platz {r.rank}</div>
              <div className="tag text-[10px] text-white/55 tabular-nums">
                {TIER_LABEL[r.tier]} · {r.points > 0 ? '+' : ''}
                {r.points.toLocaleString('de-DE')} {UNIT[r.game].points} · {r.played} {UNIT[r.game].played}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Belohnungen eine nach der anderen */}
        <ul className="mt-8 w-full space-y-2 text-left">
          {perks.map((p, i) => (
            <motion.li
              key={p.k}
              className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-2 ring-1 ring-white/10"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 2.4 + i * 0.3, type: 'spring', stiffness: 260, damping: 22 }}
            >
              <span className="flex w-28 shrink-0 justify-center">{p.node}</span>
              <span className="text-sm text-white/85">{p.label}</span>
            </motion.li>
          ))}
        </ul>

        <motion.div className="mt-8 flex gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.6 + perks.length * 0.3 }}>
          <button
            className="btn-secondary"
            onClick={() => {
              onClose();
              openProfile();
            }}
          >
            Ins Profil
          </button>
          <button className="btn-primary" onClick={onClose} autoFocus>
            Weiter zu Season {season + 1}
          </button>
        </motion.div>
      </div>
    </motion.div>
  );
}
