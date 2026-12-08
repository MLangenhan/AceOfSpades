import type { ReactNode } from 'react';
import { Crown } from 'lucide-react';
import { type FrameKey, frameLook } from '../lib/cosmetics';
import { GAME_LABEL, type SeasonGame } from '../lib/seasons';
import { BadgeRow, TitleTag } from './Showcase';

/** Namensschild: Name, darunter der Titel, rechts die Badges – auf Wunsch mit Rahmen */
export function Nametag({
  name,
  title,
  badges,
  frame,
  crown,
  compact,
  before,
  after,
  className = '',
}: {
  name: string;
  title?: string | null;
  badges?: string[];
  frame?: FrameKey | null;
  /** Spiele, in denen die Person die letzte Season gewonnen hat */
  crown?: string[] | null;
  compact?: boolean;
  /** z. B. Online-Punkt */
  before?: ReactNode;
  /** z. B. Partei */
  after?: ReactNode;
  className?: string;
}) {
  const inner = (
    <div className={`flex min-w-0 items-center rounded-md bg-felt-950/80 ${compact ? 'gap-1 px-1 py-0.5' : 'gap-2 px-2 py-1'}`}>
      {before}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className={`flex min-w-0 items-center gap-1 font-medium ${compact ? 'text-[11px]' : 'text-sm'}`}>
          {crown && crown.length > 0 && (
            <Crown
              className={`shrink-0 fill-gold-400/40 text-gold-300 drop-shadow-[0_0_4px_rgba(232,205,133,0.7)] ${compact ? 'size-3' : 'size-3.5'}`}
              aria-label={`Champion der letzten Season (${crown.map((g) => GAME_LABEL[g as SeasonGame] ?? g).join(', ')})`}
            />
          )}
          <span className="truncate">{name}</span>
        </span>
        {!compact && <TitleTag titleKey={title} />}
      </span>
      {!compact && <BadgeRow keys={badges} size={20} />}
      {after}
    </div>
  );
  const look = frameLook(frame);
  if (!look) return <div className={`max-w-full ${className}`}>{inner}</div>;
  return (
    <div className={`max-w-full rounded-lg p-[1.5px] ${look.className} ${className}`} style={look.style}>
      {inner}
    </div>
  );
}
