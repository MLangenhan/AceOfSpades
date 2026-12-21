import { BookOpen, Link2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { counts, drinksWith, type KcGame, nameOf } from '../engine';
import { CardView } from './ui';

const TOKEN = 34;
const GAP = 8;
const STEP = TOKEN + GAP;

const initials = (name: string) => {
  const parts = name.split(/[\s-]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
};

/** Bogen von Person a zu Person b (Pfeil zeigt auf die, die mittrinkt) */
function arcPath(a: number, b: number, h: number, base: number) {
  const x1 = a * STEP + TOKEN / 2 + (b > a ? 5 : -5);
  const x2 = b * STEP + TOKEN / 2 + (b > a ? -5 : 5);
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${base} Q ${mx} ${base - 2 * h} ${x2} ${base}`;
}

/**
 * Sitzrunde unter dem Ring: alle Personen in Zugreihenfolge, wer dran ist leuchtet,
 * Trinkbuddies als Bögen. Tippen auf eine Person zeigt, wer mit ihr trinkt.
 */
export function SeatBar({ game }: { game: KcGame }) {
  const [focus, setFocus] = useState<string | null>(null);
  const idx = new Map(game.players.map((p, i) => [p.id, i]));
  const edges = game.buddies.filter(([a, b]) => idx.has(a) && idx.has(b));
  const chain = focus ? new Set([focus, ...drinksWith(game, focus)]) : null;
  const maxDist = Math.max(1, ...edges.map(([a, b]) => Math.abs(idx.get(a)! - idx.get(b)!)));
  const arcH = edges.length ? Math.min(20, 8 + maxDist * 3) : 0;
  const width = game.players.length * STEP - GAP;
  const along = focus ? drinksWith(game, focus) : [];
  const scroller = useRef<HTMLDivElement>(null);
  // Bei vielen Leuten: wer dran ist, bleibt sichtbar
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const x = game.turn * STEP + TOKEN / 2 + 16 - el.clientWidth / 2;
    el.scrollTo({ left: Math.max(0, x), behavior: 'smooth' });
  }, [game.turn]);

  return (
    <div className="shrink-0">
      <div ref={scroller} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]" role="list" aria-label="Sitzrunde">
        <div className="relative mx-auto" style={{ width, height: TOKEN + arcH + 2 }}>
          {edges.length > 0 && (
            <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={width} height={arcH + 6} aria-hidden>
              <defs>
                <marker id="kc-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L8 4 L0 8 z" fill="#ee8a6b" />
                </marker>
              </defs>
              {edges.map(([a, b], i) => {
                const ia = idx.get(a)!;
                const ib = idx.get(b)!;
                const dist = Math.abs(ia - ib);
                const lit = !chain || (chain.has(a) && chain.has(b));
                return (
                  <path
                    key={`${a}>${b}:${i}`}
                    d={arcPath(ia, ib, Math.min(arcH - 2, 5 + dist * 3) / 1, arcH + 4)}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={lit && chain ? 2.5 : 2}
                    strokeLinecap="round"
                    markerEnd="url(#kc-arrow)"
                    className="text-kc-drink"
                    opacity={lit ? 1 : 0.22}
                  />
                );
              })}
            </svg>
          )}
          {game.players.map((p, i) => {
            const turn = i === game.turn && !game.over;
            const lit = !chain || chain.has(p.id);
            const buddy = edges.some(([a, b]) => a === p.id || b === p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="listitem"
                onClick={() => setFocus((f) => (f === p.id ? null : p.id))}
                aria-pressed={focus === p.id}
                aria-label={`${p.name}${turn ? ', am Zug' : ''}${p.drinksOn ? `, trinkt bei ${p.drinksOn === 'J' ? 'Bube' : 'Dame'}` : ''}`}
                title={p.name}
                className={`absolute flex items-center justify-center rounded-full text-[12px] font-bold transition-[opacity,box-shadow] ${
                  turn ? 'bg-kc-gold text-kc-900 shadow-[0_0_0_3px_rgba(226,194,117,.25)]' : buddy ? 'border-2 border-kc-drink/70 bg-kc-800 text-kc-cream' : 'border border-kc-gold/25 bg-kc-800 text-kc-body'
                } ${focus === p.id ? 'ring-2 ring-kc-cream ring-offset-2 ring-offset-kc-900' : ''} ${lit ? '' : 'opacity-35'}`}
                style={{ left: i * STEP, top: arcH + 2, width: TOKEN, height: TOKEN }}
              >
                {initials(p.name)}
                {p.drinksOn && (
                  <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full border border-kc-900 bg-kc-cream text-[9px] leading-none font-black text-kc-900">
                    {p.drinksOn === 'J' ? 'B' : 'D'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-1 h-[18px] truncate text-center text-[12.5px] text-kc-muted" aria-live="polite">
        {focus ? (
          along.length ? (
            <>
              <Link2 size={12} className="mr-1 inline -translate-y-px text-kc-drink" aria-hidden />
              Trinkt {nameOf(game, focus)}, trinken mit: <span className="text-kc-cream">{along.map((id) => nameOf(game, id)).join(', ')}</span>
            </>
          ) : (
            <>{nameOf(game, focus)} hat keine Trinkbuddies</>
          )
        ) : edges.length ? (
          <>Tippe auf eine Person: wer trinkt mit?</>
        ) : null}
      </p>
    </div>
  );
}

/** Alle aktiven Regeln als wischbare Leiste; Tippen öffnet die Übersicht */
export function RulesStrip({ game, onOpen }: { game: KcGame; onOpen: () => void }) {
  const c = counts(game);
  const aceCards = game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'A').map((d) => d.card);
  const rules = [...c.activeRules].reverse();
  return (
    <div className="-mx-4 flex shrink-0 gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
      {rules.map((r) => (
        <button
          key={r.ace}
          type="button"
          onClick={onOpen}
          className="kc-panel flex max-w-[78%] min-w-[58%] shrink-0 items-center gap-2.5 px-2.5 py-1.5 text-left"
          style={rules.length === 1 ? { maxWidth: 'none', flex: 1 } : undefined}
        >
          <CardView card={aceCards[r.ace - 1]} width={22} />
          <span className="min-w-0">
            <span className="kc-label block text-[9.5px] text-kc-gold">
              Regel · Ass {r.ace} · {nameOf(game, r.by)}
            </span>
            <span className="line-clamp-2 text-[13.5px] leading-tight text-kc-cream">{r.text}</span>
          </span>
        </button>
      ))}
      <button
        type="button"
        onClick={onOpen}
        className={`inline-flex shrink-0 items-center gap-2 rounded-2xl border border-kc-gold/20 bg-white/[0.04] px-3.5 text-[13px] text-kc-body hover:bg-white/[0.07] ${rules.length ? 'flex-col justify-center gap-0.5 px-3 text-[11.5px]' : 'h-10 flex-1 justify-center'}`}
      >
        <BookOpen size={rules.length ? 16 : 15} className="text-kc-gold" aria-hidden />
        {rules.length ? 'Alle Karten' : 'Noch keine Regel · alle Karten ansehen'}
      </button>
    </div>
  );
}

/** Buddy-Netz für das Regel-Sheet: alle im Kreis, Pfeile zu denen, die mittrinken */
export function BuddyNet({ game }: { game: KcGame }) {
  const n = game.players.length;
  const size = 300;
  const r = n > 10 ? 96 : 88;
  const tok = n > 10 ? 30 : 34;
  const lr = r + tok / 2 + 13;
  const pos = game.players.map((_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [size / 2 + r * Math.cos(a), size / 2 + r * Math.sin(a)] as const;
  });
  const idx = new Map(game.players.map((p, i) => [p.id, i]));
  const edges = game.buddies.filter(([a, b]) => idx.has(a) && idx.has(b));
  const cut = tok / 2 + 4;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 text-kc-drink" aria-hidden>
        <defs>
          <marker id="kc-arrow-net" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0 0 L8 4 L0 8 z" fill="#ee8a6b" />
          </marker>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(226,194,117,.12)" strokeDasharray="3 5" />
        {edges.map(([a, b], i) => {
          const [x1, y1] = pos[idx.get(a)!];
          const [x2, y2] = pos[idx.get(b)!];
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len = Math.hypot(dx, dy) || 1;
          // leicht gebogen, damit Hin- und Rückweg nicht übereinander liegen
          const mx = (x1 + x2) / 2 - (dy / len) * 18;
          const my = (y1 + y2) / 2 + (dx / len) * 18;
          const s = [x1 + ((mx - x1) / Math.hypot(mx - x1, my - y1)) * cut, y1 + ((my - y1) / Math.hypot(mx - x1, my - y1)) * cut];
          const e = [x2 + ((mx - x2) / Math.hypot(mx - x2, my - y2)) * cut, y2 + ((my - y2) / Math.hypot(mx - x2, my - y2)) * cut];
          return <path key={i} d={`M ${s[0]} ${s[1]} Q ${mx} ${my} ${e[0]} ${e[1]}`} fill="none" stroke="currentColor" strokeWidth={2} markerEnd="url(#kc-arrow-net)" />;
        })}
      </svg>
      {game.players.map((p, i) => {
        const buddy = edges.some(([a, b]) => a === p.id || b === p.id);
        return (
          <div key={p.id}>
            <div
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[12px] font-bold ${buddy ? 'border-2 border-kc-drink bg-kc-800 text-kc-cream' : 'border border-kc-gold/25 bg-kc-800 text-kc-dim'}`}
              style={{ width: tok, height: tok, left: pos[i][0], top: pos[i][1] }}
            >
              {initials(p.name)}
            </div>
            <div
              className={`absolute max-w-[64px] -translate-x-1/2 -translate-y-1/2 truncate text-center text-[11px] ${buddy ? 'text-kc-cream' : 'text-kc-dim'}`}
              style={{ left: size / 2 + lr * Math.cos((i / n) * Math.PI * 2 - Math.PI / 2), top: size / 2 + lr * Math.sin((i / n) * Math.PI * 2 - Math.PI / 2) }}
            >
              {p.name}
            </div>
          </div>
        );
      })}
    </div>
  );
}
