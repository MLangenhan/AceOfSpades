import { motion } from 'motion/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { FilmGrain } from '../pages/lab/FakeFilm';
import { Motif, PANEL } from '../pages/lab/TitelLab';

// Kopfbereich der Spielseiten im Look der Startseite (Ace of Spades): das rote Scherenschnitt-Feld,
// angeleuchtet, mit Staub im Licht. Kommt man von der Startseite (state.kino), füllt das Feld
// erst den ganzen Bildschirm – so wie es dort beim Klick aufgezogen wurde – und zieht sich dann
// nach oben zurück.

/** Staub, der in einem Lichtkegel von oben aufleuchtet (cx: Mitte des Kegels, 0..1) */
export function Dust({ cx = 0.78 }: { cx?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext('2d')!;
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const sg = sprite.getContext('2d')!;
    const gr = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,236,205,1)');
    gr.addColorStop(0.3, 'rgba(255,236,205,0.5)');
    gr.addColorStop(1, 'rgba(255,236,205,0)');
    sg.fillStyle = gr;
    sg.fillRect(0, 0, 32, 32);
    const motes = Array.from({ length: 110 }, () => ({
      x: Math.random(), y: Math.random(), z: Math.random(), ph: Math.random() * 6.28,
      vx: (Math.random() - 0.5) * 0.004, vy: (Math.random() - 0.5) * 0.004,
    }));
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const W = (cv.width = cv.clientWidth);
      const H = (cv.height = cv.clientHeight);
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (const m of motes) {
        m.ph += dt * (0.5 + m.z);
        m.x += (m.vx + Math.sin(m.ph) * 0.002) * dt;
        m.y += (m.vy - 0.003) * dt;
        if (m.x < -0.02) m.x = 1.02; else if (m.x > 1.02) m.x = -0.02;
        if (m.y < -0.02) m.y = 1.02; else if (m.y > 1.02) m.y = -0.02;
        // Lichtkegel von oben rechts über das Motiv
        const axis = cx - 0.06 * m.y;
        const lit = Math.max(0, 1 - Math.abs(m.x - axis) / (0.1 + 0.14 * m.y));
        const a = (0.05 + lit * 0.8) * (0.6 + 0.4 * Math.sin(m.ph * 3));
        const s = 1.2 + m.z * 4;
        g.globalAlpha = a;
        g.drawImage(sprite, m.x * W - s, m.y * H - s, s * 2, s * 2);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [cx]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full mix-blend-screen" />;
}

export function KinoHero({
  kino,
  effects,
  topBar,
  children,
  mode = 'doppelkopf',
}: {
  kino: boolean;
  effects: boolean;
  topBar: ReactNode;
  children: ReactNode;
  /** Welches Spiel: Farbe und Motiv wie auf der Startseite */
  mode?: 'doppelkopf' | 'blackjack' | 'poker' | 'quizpoker';
}) {
  const c = PANEL[mode];
  // Zielhöhe in px, damit die Höhe vom vollen Bildschirm aus weich animiert
  const [target] = useState(() => Math.round(Math.min(Math.max(340, window.innerHeight * 0.56), 560)));
  const full = typeof window !== 'undefined' ? window.innerHeight : target;
  const rest = 'polygon(0 0, 100% 0, 100% 84%, 0 100%)';
  return (
    <motion.section
      className="relative isolate overflow-hidden"
      style={{ background: c.bg, color: c.fg }}
      initial={kino ? { height: full, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)' } : false}
      animate={{ height: target, clipPath: rest }}
      transition={{ duration: 0.9, ease: [0.7, 0, 0.2, 1], delay: kino ? 0.15 : 0 }}
    >
      <svg width="0" height="0" className="absolute">
        <filter id="cut">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </svg>
      {/* Licht von oben rechts auf das Motiv, links unten Schatten */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_90%_at_78%_-10%,rgba(255,214,160,0.45),transparent_70%)] mix-blend-screen" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_120%_at_10%_110%,rgba(20,8,6,0.55),transparent_70%)]" />

      <motion.svg
        viewBox="0 0 200 300"
        className="absolute right-[6%] bottom-[14%] h-[78%] max-sm:top-[9%] max-sm:right-[-6%] max-sm:bottom-auto max-sm:h-[38%]"
        style={{ overflow: 'visible', filter: 'drop-shadow(6px 20px 14px rgba(0,0,0,.5))' }}
        initial={kino ? { opacity: 0, y: 40, scale: 0.92 } : { opacity: 0 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, delay: kino ? 0.55 : 0.1, ease: [0.2, 1, 0.3, 1] }}
      >
        <g style={effects ? { animation: 'heroBob 5.5s ease-in-out infinite', transformBox: 'fill-box', transformOrigin: 'center' } : undefined}>
          <Motif k={mode} on c={c} />
        </g>
      </motion.svg>

      {effects && <Dust />}
      <FilmGrain opacity={0.14} />

      <div className="relative z-10 flex h-full flex-col">
        {topBar}
        <motion.div
          className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pb-[8%]"
          initial={kino ? { opacity: 0, y: 24 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: kino ? 0.45 : 0 }}
        >
          {children}
        </motion.div>
      </div>
      <style>{'@keyframes heroBob { 0%, 100% { transform: translateY(0) rotate(0deg) } 50% { transform: translateY(-7px) rotate(-1.2deg) } }'}</style>
    </motion.section>
  );
}
