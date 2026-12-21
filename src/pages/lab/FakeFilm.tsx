import { useEffect, useRef } from 'react';
import type { Mode } from './modes';

// Platzhalter für echte Filmaufnahmen: eine weiche, unscharfe „Kameraeinstellung“ pro Spiel,
// in geringer Auflösung gerendert und hochskaliert (wirkt wie Schärfentiefe eines Teleobjektivs).
// Später ersetzt durch Videoclips (z. B. von Pexels), die Komposition bleibt gleich.

type Key = Mode['key'];

const LOOK: Record<Key, { bg: [string, string]; light: string; motif: 'cards' | 'chips' | 'fan' | 'quiz' }> = {
  doppelkopf: { bg: ['#0e2a1d', '#040805'], light: 'rgba(255,214,150,', motif: 'cards' },
  blackjack: { bg: ['#3a0d12', '#080304'], light: 'rgba(255,190,140,', motif: 'chips' },
  poker: { bg: ['#0c1a2a', '#030508'], light: 'rgba(190,215,255,', motif: 'fan' },
  quizpoker: { bg: ['#24123a', '#06030a'], light: 'rgba(225,200,255,', motif: 'quiz' },
  kingscup: { bg: ['#0e1733', '#03050c'], light: 'rgba(243,226,179,', motif: 'cards' },
};

interface Item {
  x: number;
  y: number;
  z: number;
  r: number;
  vr: number;
  vy: number;
  k: number;
}

export function FakeFilm({ game, className = '', speed = 1 }: { game: Key; className?: string; speed?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const look = LOOK[game];
    const W = 320;
    const H = 200;
    c.width = W;
    c.height = H;
    const items: Item[] = Array.from({ length: 26 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      z: 0.3 + Math.random() * 1.2,
      r: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.6,
      vy: 4 + Math.random() * 10,
      k: i,
    }));
    const bokeh = Array.from({ length: 22 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 6 + Math.random() * 22, p: Math.random() * 6 }));
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * speed;
      last = now;
      const t = ((now - t0) / 1000) * speed;
      // Grund + Lichtkegel, der langsam wandert
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, look.bg[0]);
      bg.addColorStop(1, look.bg[1]);
      g.filter = 'none';
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      const lx = W * (0.5 + Math.sin(t * 0.15) * 0.2);
      const beam = g.createRadialGradient(lx, H * 0.25, 4, lx, H * 0.45, H * 0.9);
      beam.addColorStop(0, look.light + '0.55)');
      beam.addColorStop(1, look.light + '0)');
      g.fillStyle = beam;
      g.fillRect(0, 0, W, H);
      // Bokeh im Hintergrund
      g.filter = 'blur(3px)';
      for (const b of bokeh) {
        const a = 0.15 + Math.sin(t * 0.8 + b.p) * 0.08;
        g.fillStyle = look.light + a + ')';
        g.beginPath();
        g.arc((b.x + t * 3) % (W + 40) - 20, b.y, b.s * 0.5, 0, Math.PI * 2);
        g.fill();
      }
      // Motiv: unscharf je nach Tiefe (z)
      for (const it of items) {
        it.y += it.vy * it.z * dt * (look.motif === 'quiz' ? -0.6 : 1);
        it.r += it.vr * dt;
        if (it.y > H + 30) it.y = -30;
        if (it.y < -30) it.y = H + 30;
        const focus = Math.abs(it.z - 0.9);
        g.filter = `blur(${(focus * 5).toFixed(1)}px)`;
        g.save();
        g.translate(it.x + Math.sin(t * 0.3 + it.k) * 6, it.y);
        g.rotate(it.r);
        const s = 10 * it.z;
        if (look.motif === 'cards' || look.motif === 'fan') {
          g.fillStyle = 'rgba(240,232,215,0.9)';
          g.fillRect(-s * 0.7, -s, s * 1.4, s * 2);
          g.fillStyle = it.k % 2 ? '#b02a2a' : '#151515';
          g.font = `${s}px serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(look.motif === 'cards' ? (it.k % 2 ? '♥' : '♣') : '♠', 0, 0);
        } else if (look.motif === 'chips') {
          const cols = ['#a3202c', '#141414', '#e8dcc0', '#1f3f73'];
          g.fillStyle = cols[it.k % 4];
          g.beginPath();
          g.ellipse(0, 0, s * 1.1, s * 1.1 * Math.abs(Math.cos(it.r)) + s * 0.15, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.6)';
          g.setLineDash([s * 0.4, s * 0.4]);
          g.lineWidth = s * 0.25;
          g.stroke();
          g.setLineDash([]);
        } else {
          g.fillStyle = 'rgba(240,228,200,0.85)';
          g.font = `600 ${s * 2.2}px Georgia, serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('?', 0, 0);
        }
        g.restore();
      }
      // Rauch
      g.filter = 'blur(14px)';
      for (let i = 0; i < 4; i++) {
        g.fillStyle = 'rgba(220,210,190,0.06)';
        g.beginPath();
        g.ellipse(((t * 6 + i * 90) % (W + 120)) - 60, H * (0.3 + i * 0.15), 70, 22, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.filter = 'none';
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [game, speed]);
  return <canvas ref={ref} className={`h-full w-full object-cover ${className}`} />;
}

/** Filmkorn und Vignette als Overlay (SVG-Rauschen, flackert leicht) */
export function FilmGrain({ opacity = 0.18 }: { opacity?: number }) {
  return (
    <>
      <div
        className="pointer-events-none absolute inset-[-6%] animate-[grain_0.6s_steps(3)_infinite]"
        style={{
          opacity,
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
          mixBlendMode: 'overlay',
          willChange: 'transform',
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.8)_100%)]" />
      <style>{'@keyframes grain{0%{transform:translate(0,0)}33%{transform:translate(-3%,2%)}66%{transform:translate(2%,-3%)}100%{transform:translate(0,0)}}'}</style>
    </>
  );
}
