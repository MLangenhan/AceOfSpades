import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KcCard } from '../engine';
import { Glass } from './Glass';
import { CardView } from './ui';

// Maße wie im Mockup (bei 390 px Breite), werden mit der Fläche skaliert
const AREA_W = 350;
const AREA_H = 360;
const R = 140;
const CW = 34;
const CH = 48;

export interface Flying {
  slot: number;
  card: KcCard;
  info: { title: string; label?: 'Extra' | 'Eigene' };
}

const angleOf = (i: number, n: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;

/**
 * Ring verdeckter Karten ums Glas. Der ganze Ring (Radius ± 40) ist Tippfläche: aus Winkel des Fingers
 * wird die nächste noch nicht gezogene Karte bestimmt. Gezogene Plätze bleiben leer.
 */
export function Ring({
  size,
  drawn,
  glass,
  kings,
  onDraw,
  disabled,
  flying,
}: {
  size: number;
  drawn: Set<number>;
  glass: 0 | 1 | 2 | 3 | 'drunk';
  kings: number;
  onDraw: (slot: number) => void;
  disabled?: boolean;
  flying: Flying | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: AREA_W, h: AREA_H });
  const [press, setPress] = useState<number | null>(null);
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (disabled) setPress(null);
  }, [disabled]);

  const k = Math.max(0.5, Math.min(box.w / AREA_W, box.h / AREA_H));
  const cx = box.w / 2;
  const cy = box.h / 2;
  const r = R * k;
  const w = CW * k;
  const h = CH * k;

  const pickAt = (e: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    const x = e.clientX - rect.left - cx;
    const y = e.clientY - rect.top - cy;
    const dist = Math.hypot(x, y);
    if (Math.abs(dist - r) > 40 * Math.max(1, k)) return null;
    const a = Math.atan2(y, x);
    let best: number | null = null;
    let bestD = Infinity;
    for (let i = 0; i < size; i++) {
      if (drawn.has(i)) continue;
      const d = Math.abs(Math.atan2(Math.sin(a - angleOf(i, size)), Math.cos(a - angleOf(i, size))));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };

  return (
    <div
      ref={ref}
      className="kc-touch relative h-full w-full touch-none select-none"
      onPointerDown={(e) => {
        if (disabled) return;
        const s = pickAt(e);
        setPress(s);
        if (s !== null) (e.target as Element).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (press === null) return;
        // Wegziehen auf eine andere Karte bricht ab
        if (pickAt(e) !== press) setPress(-1);
      }}
      onPointerUp={(e) => {
        const s = press;
        setPress(null);
        if (s !== null && s >= 0 && pickAt(e) === s && !disabled) onDraw(s);
      }}
      onPointerCancel={() => setPress(null)}
    >
      {/* Tischscheibe und feiner Ring */}
      <div
        className="pointer-events-none absolute rounded-full"
        style={{ width: 340 * k, height: 340 * k, left: cx - 170 * k, top: cy - 170 * k, background: 'radial-gradient(circle, #19234c 0%, #111939 56%, transparent 72%)' }}
      />
      <div className="pointer-events-none absolute rounded-full border border-kc-gold/[0.16]" style={{ width: 252 * k, height: 252 * k, left: cx - 126 * k, top: cy - 126 * k }} />
      {/* Karten */}
      {Array.from({ length: size }, (_, i) => {
        if (drawn.has(i)) return null;
        const a = angleOf(i, size);
        const lift = press === i ? 8 * k : 0;
        const x = cx + (r + lift) * Math.cos(a) - w / 2;
        const y = cy + (r + lift) * Math.sin(a) - h / 2;
        return (
          <div
            key={i}
            className="pointer-events-none absolute"
            style={{
              left: x,
              top: y,
              width: w,
              height: h,
              transform: `rotate(${(a * 180) / Math.PI + 90}deg)`,
              transition: 'left .12s, top .12s',
              filter: press === i ? 'drop-shadow(0 0 6px rgba(226,194,117,.7))' : 'drop-shadow(0 2px 3px rgba(0,0,0,.45))',
            }}
          >
            <CardView back width={w} />
          </div>
        );
      })}
      {/* Glas und Königszähler */}
      <div className="pointer-events-none absolute flex flex-col items-center" style={{ left: cx, top: cy, transform: 'translate(-50%, -46%)' }}>
        <Glass level={glass} width={84 * k} />
        <div className="kc-label mt-1.5 text-[10px] text-kc-muted">
          Könige <span className="text-kc-gold">{Math.min(kings, 4)}/4</span>
        </div>
      </div>
      {/* Gezogene Karte fliegt zur Mitte und dreht sich um */}
      {flying && <FlyCard key={flying.slot} flying={flying} from={{ x: cx + r * Math.cos(angleOf(flying.slot, size)), y: cy + r * Math.sin(angleOf(flying.slot, size)) }} to={{ x: cx, y: cy }} angle={angleOf(flying.slot, size)} k={k} reduce={!!reduce} />}
    </div>
  );
}

function FlyCard({ flying, from, to, angle, k, reduce }: { flying: Flying; from: { x: number; y: number }; to: { x: number; y: number }; angle: number; k: number; reduce: boolean }) {
  const W = 96 * k;
  const H = (W * 336) / 240;
  const startScale = (CW * k) / W;
  if (reduce)
    return (
      <motion.div className="pointer-events-none absolute" style={{ left: to.x - W / 2, top: to.y - H / 2 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
        <CardView card={flying.card} info={flying.info} width={W} />
      </motion.div>
    );
  return (
    <motion.div
      className="pointer-events-none absolute"
      style={{ left: to.x - W / 2, top: to.y - H / 2, width: W, height: H, perspective: 800 }}
      initial={{ x: from.x - to.x, y: from.y - to.y, scale: startScale, rotate: (angle * 180) / Math.PI + 90 }}
      animate={{ x: 0, y: 0, scale: 1, rotate: -2.5 }}
      transition={{ duration: 0.45, ease: [0.3, 0.7, 0.2, 1] }}
    >
      <motion.div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }} initial={{ rotateY: 0 }} animate={{ rotateY: 180 }} transition={{ duration: 0.45, ease: 'easeInOut' }}>
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
          <CardView back width={W} />
        </div>
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
          <CardView card={flying.card} info={flying.info} width={W} style={{ boxShadow: '0 0 40px rgba(226,194,117,.35)' }} />
        </div>
      </motion.div>
    </motion.div>
  );
}
