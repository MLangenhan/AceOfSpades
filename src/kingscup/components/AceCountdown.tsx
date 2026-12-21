import type { KcCard } from '../engine';
import { ACES_TO_END } from '../rules';
import { CardView } from './ui';

/** Vier Plätze für die Asse: gezogene zeigen das Bild, offene einen gestrichelten Rahmen */
export function AceCountdown({ aces }: { aces: KcCard[] }) {
  const left = ACES_TO_END - aces.length;
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-1.5">
        {Array.from({ length: ACES_TO_END }, (_, i) =>
          aces[i] ? (
            <CardView key={i} card={aces[i]} width={30} className="shadow-[0_2px_6px_rgba(0,0,0,.5)]" />
          ) : (
            <div key={i} className="grid h-[42px] w-[30px] place-items-center rounded-[4px] border border-dashed border-kc-gold/60 font-display text-[15px] font-extrabold text-kc-gold/70">
              A
            </div>
          ),
        )}
      </div>
      <div className="kc-label text-[10px] text-kc-muted">{left > 0 ? `Noch ${left} ${left === 1 ? 'Ass' : 'Asse'} bis Spielende` : 'Spielende'}</div>
    </div>
  );
}
