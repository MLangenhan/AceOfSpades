import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/cormorant-garamond/600.css';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FakeFilm, FilmGrain } from './FakeFilm';
import { BRAND, JEWEL, MODES, type Mode } from './modes';

// Vorschau C „Holo-Karten vor Filmkulisse“: vier große Sammelkarten über die ganze Höhe,
// dahinter eine unscharfe Filmeinstellung, die zum Spiel unter der Maus überblendet.

function HoloCard({ m, i, active, onEnter, onLeave }: { m: Mode; i: number; active: boolean; onEnter: () => void; onLeave: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const jewel = JEWEL[m.key];
  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const s = ref.current!.style;
    s.setProperty('--mx', `${x * 100}%`);
    s.setProperty('--my', `${y * 100}%`);
    s.setProperty('--rx', `${(0.5 - y) * 16}deg`);
    s.setProperty('--ry', `${(x - 0.5) * 20}deg`);
    s.setProperty('--hyp', `${Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 2)}`);
  };
  const reset = () => {
    const s = ref.current!.style;
    s.setProperty('--rx', '0deg');
    s.setProperty('--ry', '0deg');
    onLeave();
  };
  return (
    <button
      ref={ref}
      onPointerEnter={onEnter}
      onPointerMove={move}
      onPointerLeave={reset}
      onFocus={onEnter}
      onClick={() => m.live && navigate('/')}
      className="holo relative aspect-[5/7] w-[min(19vw,calc(70vh*5/7))] shrink-0 rounded-[3%/2.2%] outline-none"
      style={
        {
          '--glow': jewel,
          transform: `perspective(900px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg)) translateY(${active ? '-2.5%' : '0'}) scale(${active ? 1.05 : 1})`,
          transition: 'transform 0.25s ease-out, filter 0.5s',
          filter: active ? 'none' : 'brightness(0.8)',
          animation: `float 6s ease-in-out ${i * -1.5}s infinite`,
        } as React.CSSProperties
      }
    >
      {/* Kartenkörper */}
      <div className="absolute inset-0 overflow-hidden rounded-[inherit] bg-[radial-gradient(120%_80%_at_30%_15%,#221c14,#060505)] shadow-[0_30px_80px_rgba(0,0,0,0.7)]">
        <div className="absolute inset-[4%] rounded-[2%] border-2" style={{ borderColor: '#c9a24f' }} />
        <div className="absolute inset-[6%] rounded-[1.5%] border" style={{ borderColor: 'rgba(201,162,79,0.45)' }} />
        <span className="absolute top-[7%] left-[10%] text-[clamp(1rem,2vw,2rem)]" style={{ fontFamily: '"Cormorant Garamond", serif', color: '#e3c27a' }}>
          {m.glyph}
        </span>
        <span className="absolute right-[10%] bottom-[7%] rotate-180 text-[clamp(1rem,2vw,2rem)]" style={{ fontFamily: '"Cormorant Garamond", serif', color: '#e3c27a' }}>
          {m.glyph}
        </span>
        <div className="absolute inset-x-0 top-[22%] text-center leading-none" style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, fontSize: m.glyph.length > 1 ? 'clamp(4rem,9vw,9rem)' : 'clamp(5rem,12vw,12rem)', color: jewel, textShadow: `0 0 40px ${jewel}` }}>
          {m.glyph}
        </div>
        <div className="absolute inset-x-0 bottom-[17%] text-center">
          <div className="text-[clamp(1.6rem,2.8vw,3rem)] leading-none" style={{ fontFamily: '"Cormorant Garamond", serif', fontStyle: 'italic', color: '#f3dfa2' }}>
            {m.title}
          </div>
          <div className="tag mt-2 text-[9px] tracking-[0.35em] text-[#e3c27a]/70">{m.live ? 'JETZT SPIELEN' : 'BALD'}</div>
        </div>
        {/* Holo-Schimmer: Regenbogenfolie + Glanzpunkt, folgen der Maus */}
        <div className="holo-foil absolute inset-0" />
        <div className="holo-glare absolute inset-0" />
      </div>
    </button>
  );
}

export function HoloLab() {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? 0;
  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-[#f3ead6] select-none">
      {/* Filmkulisse: alle vier liegen übereinander und blenden über */}
      {MODES.map((m, i) => (
        <div key={m.key} className="absolute inset-0 scale-110 transition-opacity duration-1000" style={{ opacity: shown === i ? 1 : 0 }}>
          <FakeFilm game={m.key} speed={0.7} />
        </div>
      ))}
      <div className="absolute inset-0 bg-black/25" />
      <FilmGrain opacity={0.14} />

      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-10 py-7">
        <span className="text-3xl tracking-[0.1em]" style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 600 }}>
          {BRAND}
        </span>
        <span className="tag text-[10px] tracking-[0.4em] text-white/45">WÄHL DEIN SPIEL</span>
      </header>

      <div className="absolute inset-x-0 top-[13vh] bottom-[8vh] z-10 flex items-center justify-center gap-[2.5vw] px-[4vw]">
        {MODES.map((m, i) => (
          <HoloCard key={m.key} m={m} i={i} active={hover === i} onEnter={() => setHover(i)} onLeave={() => setHover(null)} />
        ))}
      </div>
      <p className="absolute inset-x-0 bottom-[3vh] z-10 text-center text-sm text-white/60 transition-opacity" style={{ opacity: hover === null ? 0.6 : 1 }}>
        {MODES[shown].tagline}
      </p>
      <span className="tag absolute right-6 bottom-3 z-30 text-[9px] text-white/35">Vorschau · Filmkulisse ist noch Platzhalter</span>

      <style>{`
        @keyframes float { 0%,100% { translate: 0 0 } 50% { translate: 0 -1.2% } }
        .holo { --mx: 50%; --my: 50%; --hyp: 0; }
        .holo-foil {
          border-radius: inherit;
          background:
            repeating-linear-gradient(115deg, #ff7a7a 0%, #ffd36b 6%, #7dffb1 12%, #6bc6ff 18%, #c58bff 24%, #ff7a7a 30%),
            repeating-linear-gradient(45deg, rgba(0,0,0,.25) 0 2px, transparent 2px 6px);
          background-size: 300% 300%, 100% 100%;
          background-position: calc(var(--mx) * 1.5) calc(var(--my) * 1.5), 0 0;
          mix-blend-mode: color-dodge;
          opacity: calc(0.08 + var(--hyp) * 0.25);
          filter: saturate(1.2) contrast(1.1);
          transition: opacity .3s;
        }
        .holo:not(:hover) .holo-foil { opacity: 0.1; }
        .holo-glare {
          border-radius: inherit;
          background: radial-gradient(circle at var(--mx) var(--my), rgba(255,255,255,.55), rgba(255,255,255,.08) 25%, transparent 55%);
          mix-blend-mode: overlay;
          opacity: 0; transition: opacity .3s;
        }
        .holo:hover .holo-glare { opacity: 1; }
        .holo:hover { box-shadow: 0 0 60px -10px var(--glow); }
      `}</style>
    </div>
  );
}
