import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/cormorant-garamond/600.css';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FakeFilm, FilmGrain } from './FakeFilm';
import { BRAND, JEWEL, MODES } from './modes';

// Vorschau A „Vier Leinwände“: vier hohe Streifen, jeder eine Filmeinstellung des Spiels.
// Drüberfahren öffnet den Streifen, die anderen treten ins Dunkel zurück. Ein Klick wählt.

export function LeinwandLab() {
  const [hover, setHover] = useState<number | null>(null);
  const navigate = useNavigate();
  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-[#f3ead6] select-none">
      {/* Kino-Balken */}
      <div className="absolute inset-x-0 top-0 z-20 flex h-[9vh] items-center justify-between bg-black px-10">
        <span className="text-2xl tracking-[0.12em]" style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 600 }}>
          {BRAND}
        </span>
        <span className="tag text-[10px] tracking-[0.4em] text-white/40">VIER SPIELE · EIN ABEND</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-20 h-[9vh] bg-black" />

      <div className="absolute inset-x-0 top-[9vh] bottom-[9vh] flex">
        {MODES.map((m, i) => {
          const open = hover === i;
          const dim = hover !== null && !open;
          return (
            <button
              key={m.key}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onClick={() => m.live && navigate('/')}
              className="group relative h-full overflow-hidden border-r border-black/80 text-left outline-none last:border-r-0"
              style={{ flexGrow: open ? 2.4 : 1, flexBasis: 0, transition: 'flex-grow 0.7s cubic-bezier(.2,.8,.2,1)' }}
            >
              <div className="absolute inset-0 transition-[filter,transform] duration-700" style={{ filter: dim ? 'brightness(0.35) blur(2px) saturate(0.6)' : 'none', transform: open ? 'scale(1.06)' : 'scale(1)' }}>
                <FakeFilm game={m.key} speed={open ? 1 : 0.5} />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/30" />
              {/* Nummer wie ein Akt */}
              <span className="tag absolute top-6 left-6 text-[10px] tracking-[0.4em] text-white/50">
                {String(i + 1).padStart(2, '0')} / 04
              </span>
              <div className="absolute inset-x-6 bottom-8">
                <span className="tag block text-[10px] tracking-[0.35em] transition-opacity duration-500" style={{ color: JEWEL[m.key], opacity: open ? 1 : 0.7 }}>
                  {m.players.toUpperCase()} · {m.live ? 'JETZT SPIELEN' : 'BALD'}
                </span>
                <h2
                  className="mt-2 leading-[0.9] whitespace-nowrap transition-all duration-700"
                  style={{ fontFamily: '"Cormorant Garamond", serif', fontStyle: 'italic', fontWeight: 500, fontSize: open ? 'clamp(3rem,7vw,7rem)' : 'clamp(2rem,3.4vw,3.4rem)' }}
                >
                  {m.title}
                </h2>
                <p className="mt-3 max-w-sm text-sm text-white/70 transition-all duration-500" style={{ opacity: open ? 1 : 0, transform: open ? 'none' : 'translateY(8px)' }}>
                  {m.tagline}
                </p>
              </div>
            </button>
          );
        })}
      </div>
      <FilmGrain />
      <span className="tag absolute right-6 bottom-[calc(9vh+8px)] z-30 text-[9px] text-white/35">Vorschau · Filmclips sind noch Platzhalter</span>
    </div>
  );
}
