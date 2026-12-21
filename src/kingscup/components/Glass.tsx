import { motion } from 'motion/react';

/** Glas in der Mitte: füllt sich mit jedem König, beim vierten läuft es leer */
export function Glass({ level, width = 84 }: { level: 0 | 1 | 2 | 3 | 'drunk'; width?: number }) {
  const fill = level === 'drunk' ? 0 : (level / 3) * 106;
  const top = 124 - fill;
  const t = { duration: 0.6, ease: [0.4, 0, 0.2, 1] as const };
  return (
    <div className="relative" style={{ width, height: (width * 130) / 100 }}>
      <svg viewBox="0 0 100 130" width="100%" height="100%" aria-label={level === 'drunk' ? 'Glas geext' : `Glas ${level} von 3 gefüllt`} role="img">
        <defs>
          <clipPath id="kc-glass-in">
            <path d="M13 7L87 7L78 119Q77 124 71 124L29 124Q23 124 22 119Z" />
          </clipPath>
        </defs>
        <path d="M10 4L90 4L80 120Q79 127 71 127L29 127Q21 127 20 120Z" fill="rgba(244,236,216,.06)" />
        <g clipPath="url(#kc-glass-in)">
          <motion.rect x="0" width="100" fill="#d9a843" initial={false} animate={{ y: top, height: fill + 2 }} transition={t} />
          <motion.rect x="0" width="100" height="4" fill="#f3e2b3" initial={false} animate={{ y: top, opacity: fill > 0 ? 1 : 0 }} transition={t} />
        </g>
        <path d="M10 4L90 4L80 120Q79 127 71 127L29 127Q21 127 20 120Z" fill="none" stroke="#e2c275" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M22 16L28 104" stroke="rgba(255,255,255,.28)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {level === 'drunk' && (
        <motion.div
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5 }}
          className="absolute inset-0 grid place-items-center font-display text-[22px] font-black text-kc-gold"
          style={{ fontSize: width * 0.26 }}
        >
          GEEXT!
        </motion.div>
      )}
    </div>
  );
}
