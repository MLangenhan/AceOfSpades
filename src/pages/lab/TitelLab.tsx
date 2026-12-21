import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MODES, type Mode } from './modes';

// Vorschau B „Titelsequenz“: grafischer Filmvorspann in der Art der 50er/60er (Scherenschnitt,
// flache Farben, Papier). Vier schräg geschnittene Felder, jedes ein Spiel; Drüberfahren
// lässt die Formen im Feld spielen. Komplett ohne Bilder – nur Vektorformen und Schrift.

export const PAPER = '#efe6d2';
export const INK = '#1b1712';
const RED = '#c8341f';
const MUSTARD = '#e0a526';

export const PANEL: Record<Mode['key'], { bg: string; fg: string; accent: string }> = {
  doppelkopf: { bg: RED, fg: PAPER, accent: INK },
  blackjack: { bg: INK, fg: PAPER, accent: RED },
  poker: { bg: MUSTARD, fg: INK, accent: RED },
  quizpoker: { bg: PAPER, fg: INK, accent: RED },
  kingscup: { bg: '#0e1733', fg: PAPER, accent: MUSTARD },
};

export function Motif({ k, on, c }: { k: Mode['key']; on: boolean; c: { bg: string; fg: string; accent: string } }) {
  const ease = 'transform 0.7s cubic-bezier(.2,1.4,.3,1)';
  if (k === 'doppelkopf') {
    const rot = on ? [-48, -24, 0, 24, 48] : [-24, -12, 0, 12, 24];
    return (
      <g filter="url(#cut)">
        {rot.map((r, i) => (
          <g key={i} style={{ transform: `rotate(${r}deg)`, transformOrigin: '100px 250px', transition: ease, transitionDelay: `${i * 40}ms` }}>
            <rect x="68" y="80" width="64" height="96" rx="4" fill={i === 2 ? c.accent : c.fg} />
            <text x="100" y="140" textAnchor="middle" fontSize="40" fill={i === 2 ? c.fg : c.bg}>
              {i % 2 ? '♥' : '♣'}
            </text>
          </g>
        ))}
        <circle cx="100" cy="250" r="16" fill={c.accent} />
      </g>
    );
  }
  if (k === 'blackjack') {
    return (
      <g filter="url(#cut)">
        <text x="100" y="170" textAnchor="middle" fontSize="150" fontWeight="900" fontFamily='"Big Shoulders Display", sans-serif' fill={c.fg}>
          21
        </text>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} style={{ transform: `translateY(${on ? -i * 14 : 30 - i * 2}px)`, transition: ease, transitionDelay: `${i * 60}ms` }}>
            <ellipse cx="100" cy="250" rx="40" ry="12" fill={c.accent} />
            <ellipse cx="100" cy="250" rx="40" ry="12" fill="none" stroke={c.fg} strokeWidth="5" strokeDasharray="10 12" />
          </g>
        ))}
      </g>
    );
  }
  if (k === 'kingscup') {
    // Kleiner Kartenring um ein Glas: bei Hover dreht sich der Ring und das Glas füllt sich
    return (
      <g filter="url(#cut)">
        <g style={{ transform: `rotate(${on ? 72 : 0}deg)`, transformOrigin: '100px 165px', transition: 'transform 1.2s cubic-bezier(.2,.9,.2,1)' }}>
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
            const x = 100 + Math.cos(a) * 68;
            const y = 165 + Math.sin(a) * 68;
            return <rect key={i} x={x - 9} y={y - 13} width="18" height="26" rx="2" fill={i % 3 === 0 ? c.accent : c.fg} transform={`rotate(${(a * 180) / Math.PI + 90} ${x} ${y})`} />;
          })}
        </g>
        <clipPath id="kc-motif-glass">
          <path d="M76 128L124 128L118 196Q117 202 111 202L89 202Q83 202 82 196Z" />
        </clipPath>
        <g clipPath="url(#kc-motif-glass)">
          <rect x="70" width="60" height="80" y="122" fill={c.accent} style={{ transform: `translateY(${on ? 12 : 62}px)`, transition: 'transform 0.9s cubic-bezier(.3,.8,.3,1)' }} />
        </g>
        <path d="M76 128L124 128L118 196Q117 202 111 202L89 202Q83 202 82 196Z" fill="none" stroke={c.fg} strokeWidth="5" strokeLinejoin="round" />
      </g>
    );
  }
  if (k === 'poker') {
    return (
      <g filter="url(#cut)">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect
            key={i}
            x="-40"
            y={70 + i * 32}
            width="280"
            height="12"
            fill={i % 2 ? c.accent : c.fg}
            style={{ transform: `translateX(${on ? (i % 2 ? 120 : -120) : 0}px)`, transition: ease, transitionDelay: `${i * 50}ms` }}
          />
        ))}
        <g style={{ transform: `rotate(${on ? -12 : 0}deg) scale(${on ? 1.12 : 1})`, transformOrigin: '100px 160px', transition: ease }}>
          <path d="M100 70 C 60 120, 30 140, 40 180 C 48 210, 85 210, 95 185 C 92 210, 85 228, 70 240 L 130 240 C 115 228, 108 210, 105 185 C 115 210, 152 210, 160 180 C 170 140, 140 120, 100 70 Z" fill={c.fg} />
        </g>
      </g>
    );
  }
  return (
    <g filter="url(#cut)">
      <g style={{ transform: `rotate(${on ? 200 : 0}deg)`, transformOrigin: '100px 160px', transition: 'transform 1.4s cubic-bezier(.2,.9,.2,1)' }}>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return <rect key={i} x={100 + Math.cos(a) * 80 - 12} y={160 + Math.sin(a) * 80 - 17} width="24" height="34" rx="2" fill={i % 2 ? c.accent : c.fg} transform={`rotate(${(a * 180) / Math.PI + 90} ${100 + Math.cos(a) * 80} ${160 + Math.sin(a) * 80})`} />;
        })}
      </g>
      <text x="100" y="205" textAnchor="middle" fontSize="150" fontWeight="900" fontFamily="Georgia, serif" fill={c.fg} style={{ transform: `scale(${on ? 1.1 : 1})`, transformOrigin: '100px 160px', transition: ease }}>
        ?
      </text>
    </g>
  );
}

export function TitelLab() {
  const [hover, setHover] = useState<number | null>(null);
  const navigate = useNavigate();
  // Feldgrenzen in % und Schräge
  const b = [0, 25, 50, 75, 100];
  const s = 4;
  return (
    <div className="relative h-full w-full overflow-hidden select-none" style={{ background: INK }}>
      <svg width="0" height="0" className="absolute">
        <filter id="cut">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </svg>
      {MODES.map((m, i) => {
        const c = PANEL[m.key];
        const l0 = i === 0 ? -10 : b[i];
        const r0 = i === 3 ? 110 : b[i + 1];
        const on = hover === i;
        return (
          <button
            key={m.key}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onClick={() => m.live && navigate('/')}
            className="absolute inset-0 outline-none"
            style={{
              background: c.bg,
              clipPath: `polygon(${l0 + s}% 0, ${r0 + s}% 0, ${r0 - s}% 100%, ${l0 - s}% 100%)`,
              animation: `cutIn 0.5s steps(4) ${i * 0.18}s both`,
            }}
          >
            {/* Motiv in der Feldmitte */}
            <svg viewBox="0 0 200 300" className="absolute top-[12%] h-[56%]" style={{ left: `${i === 0 ? 13 : (b[i] + b[i + 1]) / 2}%`, transform: 'translateX(-50%)', overflow: 'visible' }}>
              <Motif k={m.key} on={on} c={c} />
            </svg>
            <div className="absolute bottom-[9%] text-center" style={{ left: `${i === 0 ? 11 : (b[i] + b[i + 1]) / 2 - 3}%`, transform: 'translateX(-50%)', color: c.fg }}>
              <div className="tag text-[10px] tracking-[0.4em] opacity-70">{m.live ? 'JETZT SPIELEN' : 'DEMNÄCHST'}</div>
              <div
                className="mt-1 leading-[0.85] transition-transform duration-300"
                style={{ fontFamily: '"Big Shoulders Display", sans-serif', fontWeight: 800, fontSize: 'clamp(2rem,4vw,4.6rem)', textTransform: 'uppercase', transform: on ? 'scale(1.08) rotate(-2deg)' : 'none' }}
              >
                {m.title}
              </div>
              <div className="tag mt-2 text-[10px] tracking-[0.3em] opacity-60">{m.players.toUpperCase()}</div>
            </div>
          </button>
        );
      })}
      {/* Vorspann-Zeile oben */}
      <div className="pointer-events-none absolute inset-x-0 top-5 text-center" style={{ color: PAPER, mixBlendMode: 'difference' }}>
        <span className="tag text-[11px] tracking-[0.6em]">KARTENHAUS PRÄSENTIERT</span>
      </div>
      {/* Papierstruktur */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25 mix-blend-multiply"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='p'><feTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.45  0 0 0 0 0.4  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23p)'/></svg>\")",
        }}
      />
      <span className="tag absolute right-4 bottom-2 text-[9px]" style={{ color: PAPER, opacity: 0.5, mixBlendMode: 'difference' }}>
        Vorschau
      </span>
      <style>{'@keyframes cutIn{from{opacity:0;transform:translateY(6%)}to{opacity:1;transform:none}}'}</style>
    </div>
  );
}
