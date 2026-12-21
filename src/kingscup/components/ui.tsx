// King's Cup: kleine Bausteine (Krone, Chips, Segmentschalter, Schalter, Karten, Würfel)

import type { CSSProperties, ReactNode } from 'react';
import type { KcCard } from '../engine';
import { BACK_URL, cardUrl } from '../cards';

export function Crown({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="-34 -30 68 58" width={size} height={size * (58 / 68)} className={className} aria-hidden>
      <path d="M-26 14L-31 -14L-13 1L0 -22L13 1L31 -14L26 14Z" fill="currentColor" />
      <rect x="-26" y="18" width="52" height="7" rx="2" fill="currentColor" />
      <circle cx="0" cy="-26" r="3.2" fill="currentColor" />
      <circle cx="-33" cy="-17" r="2.6" fill="currentColor" />
      <circle cx="33" cy="-17" r="2.6" fill="currentColor" />
    </svg>
  );
}

/** Kopfzeile mit Krone und „KING'S CUP“ */
export function Brand() {
  return (
    <div className="flex items-center gap-2 text-kc-gold">
      <Crown size={18} />
      <span className="kc-label text-kc-gold">King's Cup</span>
    </div>
  );
}

export function Chip({ n, label, onClick }: { n: number; label: string; onClick?: () => void }) {
  const cls = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-kc-gold/20 bg-white/[0.04] px-3 text-[13px] text-kc-body';
  const inner = (
    <>
      <span className="font-semibold text-kc-gold">{n}</span>
      {label}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:bg-white/[0.07]`}>
      {inner}
    </button>
  ) : (
    <span className={cls}>{inner}</span>
  );
}

export function Segment<T extends string>({
  value,
  options,
  onChange,
  small,
  label,
}: {
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  small?: boolean;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex rounded-xl bg-white/[0.04] p-0.5 ${small ? 'h-9' : 'h-11'}`}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`flex-1 rounded-[10px] px-2.5 font-medium transition-colors ${small ? 'text-[12px]' : 'text-[14px]'} ${on ? 'bg-kc-gold text-kc-900' : 'text-kc-muted hover:text-kc-cream'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-[46px] shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-kc-gold' : 'bg-white/[0.14]'}`}
    >
      <span className={`absolute top-1 size-5 rounded-full transition-all ${on ? 'left-[22px] bg-kc-900' : 'left-1 bg-kc-cream'}`} />
    </button>
  );
}

/** Goldener Stern für Extra- und eigene Karten */
export function Star({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="-12 -12 24 24" width={size} height={size} aria-hidden>
      <path d="M0 -11L3.2 -3.4L11 -3.4L4.8 1.6L7 10L0 5.2L-7 10L-4.8 1.6L-11 -3.4L-3.2 -3.4Z" fill="#e2c275" />
    </svg>
  );
}

/** Vorderseite einer Extra- oder eigenen Karte (React statt Bild), gut von 132 bis 216 px Breite */
export function CardFace({ title, label, width }: { title: string; label: 'Extra' | 'Eigene'; width: number }) {
  const s = width / 216;
  return (
    <div className="h-full w-full bg-kc-cream" style={{ padding: Math.max(5, 10 * s), borderRadius: Math.max(6, 12 * s) }}>
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-[6%] border-kc-gold-dark bg-kc-850 text-center"
        style={{ borderWidth: Math.max(1, 2 * s), borderRadius: Math.max(4, 7 * s), padding: `0 ${8 * s}px` }}
      >
        <Star size={Math.max(16, 46 * s)} />
        <div
          className="font-display leading-[0.9] font-black break-words text-kc-cream uppercase"
          style={{ fontSize: Math.max(11, Math.min(34, (title.length > 14 ? 26 : 34) * s)), hyphens: 'auto' }}
          lang="de"
        >
          {title || 'Titel'}
        </div>
        <div className="font-mono font-medium tracking-[0.14em] text-kc-gold uppercase" style={{ fontSize: Math.max(7, 11 * s) }}>
          {label}
        </div>
      </div>
    </div>
  );
}

/** Eine Karte als Bild: Standardkarte, Extra/eigene Vorderseite oder Rückseite */
export function CardView({
  card,
  info,
  back,
  width,
  style,
  className = '',
}: {
  card?: KcCard | null;
  info?: { title: string; label?: 'Extra' | 'Eigene' };
  back?: boolean;
  width: number;
  style?: CSSProperties;
  className?: string;
}) {
  const h = Math.round((width * 336) / 240);
  const radius = Math.max(3, width * 0.05);
  let inner: ReactNode;
  if (back || !card) inner = <img src={BACK_URL} alt="" draggable={false} className="h-full w-full" />;
  else if (card.kind === 'std') inner = <img src={cardUrl(card)!} alt="" draggable={false} className="h-full w-full object-cover" />;
  else inner = <CardFace title={info?.title ?? ''} label={info?.label ?? 'Extra'} width={width} />;
  return (
    <div className={`overflow-hidden ${className}`} style={{ width, height: h, borderRadius: radius, ...style }}>
      {inner}
    </div>
  );
}

/** Würfel als SVG (kein Emoji) */
export function Die({ value, size = 40 }: { value: number; size?: number }) {
  const pips: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  return (
    <svg viewBox="-12 -12 24 24" width={size} height={size} aria-label={`Würfel ${value}`} role="img">
      <rect x="-11" y="-11" width="22" height="22" rx="4" fill="#f4ecd8" stroke="#c9a24a" strokeWidth="1" />
      {(pips[value] ?? []).map(([x, y], i) => (
        <circle key={i} cx={x * 5.5} cy={y * 5.5} r="2" fill="#0a0f24" />
      ))}
    </svg>
  );
}
