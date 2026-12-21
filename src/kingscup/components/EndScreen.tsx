import { motion } from 'motion/react';
import { type KcGame, nameOf, summary } from '../engine';
import { CardView } from './ui';

function Sparkles() {
  const stars = [
    [40, 30, 10],
    [92, 12, 6],
    [150, 40, 14],
    [210, 14, 7],
    [262, 34, 11],
    [318, 16, 6],
    [120, 70, 5],
    [236, 66, 5],
  ];
  return (
    <svg viewBox="0 0 360 84" className="pointer-events-none h-[64px] w-full max-w-[360px]" aria-hidden>
      {stars.map(([x, y, s], i) => (
        <motion.path
          key={i}
          d={`M${x} ${y - s}L${x + s * 0.28} ${y - s * 0.28}L${x + s} ${y}L${x + s * 0.28} ${y + s * 0.28}L${x} ${y + s}L${x - s * 0.28} ${y + s * 0.28}L${x - s} ${y}L${x - s * 0.28} ${y - s * 0.28}Z`}
          fill="#e2c275"
          initial={{ opacity: 0, scale: 0.3 }}
          animate={{ opacity: [0, 1, 0.6], scale: 1 }}
          transition={{ delay: 0.15 + i * 0.08, duration: 0.6 }}
          style={{ transformOrigin: `${x}px ${y}px` }}
        />
      ))}
    </svg>
  );
}

/** Spielende nach dem vierten Ass */
export function EndScreen({ game, onLobby, onAgain }: { game: KcGame; onLobby: () => void; onAgain: () => void }) {
  const s = summary(game);
  const titles: { label: string; value: string }[] = [];
  if (s.mostAces && s.mostAces.n > 1) titles.push({ label: 'Regel-Diktator:in', value: `${nameOf(game, s.mostAces.id)} · ${s.mostAces.n} Asse` });
  if (s.mostKings && s.mostKings.n > 1) titles.push({ label: 'Königsmacher:in', value: `${nameOf(game, s.mostKings.id)} · ${s.mostKings.n} Könige` });
  if (s.longestChain && s.longestChain.length > 1) titles.push({ label: 'Längste Buddy-Kette', value: s.longestChain.map((id) => nameOf(game, id)).join(' → ') });
  const fan = [-18, -6, 6, 18];
  return (
    <div className="kc-bg-lobby kc-screen h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col items-center text-center">
        <Sparkles />
        <div className="kc-label text-kc-gold">Viertes Ass · Spielende</div>
        <motion.h1
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 16 }}
          className="font-display leading-[0.9] font-black text-kc-cream"
          style={{ fontSize: 'clamp(80px, 28vw, 112px)' }}
        >
          PROST!
        </motion.h1>
        {s.lastAceBy && <p className="mt-1 text-[16px] text-kc-body">{nameOf(game, s.lastAceBy)} hat das letzte Ass gezogen.</p>}
        <div className="relative mt-6 h-[136px] w-[230px] shrink-0">
          {s.aceCards.slice(0, 4).map((c, i) => (
            <motion.div
              key={c.id}
              className="absolute top-0 left-1/2"
              style={{ marginLeft: -42, transformOrigin: '50% 110%' }}
              initial={{ rotate: 0, opacity: 0 }}
              animate={{ rotate: fan[i], opacity: 1, x: (i - 1.5) * 26 }}
              transition={{ delay: 0.3 + i * 0.08 }}
            >
              <CardView card={c} width={84} className="shadow-[0_8px_20px_rgba(0,0,0,.5)]" />
            </motion.div>
          ))}
        </div>
        <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
          <div className="kc-panel px-3 py-3">
            <div className="kc-label text-[10px] text-kc-muted">{s.glassBy ? 'Glas geext' : 'Glas'}</div>
            <div className="mt-1 truncate text-[17px] font-semibold text-kc-cream">{s.glassBy ? nameOf(game, s.glassBy) : 'nicht geext'}</div>
          </div>
          <div className="kc-panel px-3 py-3">
            <div className="kc-label text-[10px] text-kc-muted">Gezogen</div>
            <div className="mt-1 text-[17px] font-semibold text-kc-cream">{s.drawnCount} Karten</div>
          </div>
        </div>
        {titles.length > 0 && (
          <div className="mt-5 w-full text-left">
            <div className="kc-label mb-2 text-kc-gold">Titel des Abends</div>
            <ul className="space-y-2">
              {titles.map((t) => (
                <li key={t.label} className="kc-panel px-4 py-2.5">
                  <div className="kc-label text-[10px] text-kc-muted">{t.label}</div>
                  <div className="text-[16px] text-kc-cream">{t.value}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto grid w-full grid-cols-2 gap-2.5 pt-6">
          <button type="button" onClick={onLobby} className="kc-btn-secondary whitespace-nowrap">
            Spieler ändern
          </button>
          <button type="button" onClick={onAgain} className="kc-btn-primary">
            Neue Runde
          </button>
        </div>
      </div>
    </div>
  );
}
