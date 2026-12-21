import { useUiValue } from './cardUi';
import { Die } from './ui';

type Roll = [number, number];
const roll = (): Roll => [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];

/** Duell: zwei Würfel je Person, höhere Augensumme gewinnt, Gleichstand heißt nochmal */
export function DiceTool({ me, other }: { me: string; other: string | null }) {
  const [rolls, setRolls] = useUiValue<{ a: Roll; b: Roll } | null>('dice', null);
  const sum = (r: Roll) => r[0] + r[1];
  const result = !rolls || !other ? null : sum(rolls.a) === sum(rolls.b) ? 'Gleichstand – nochmal würfeln!' : `${sum(rolls.a) < sum(rolls.b) ? me : other} trinkt!`;
  return (
    <div className="kc-panel px-4 py-3">
      <div className="grid grid-cols-2 gap-3">
        {[
          { name: me, r: rolls?.a },
          { name: other ?? 'Gegner:in wählen', r: rolls?.b },
        ].map((s, i) => (
          <div key={i} className="min-w-0 text-center">
            <div className="truncate text-[14px] font-semibold text-kc-cream">{s.name}</div>
            <div className="mt-1.5 flex justify-center gap-1.5">
              <Die value={s.r?.[0] ?? 1} size={36} />
              <Die value={s.r?.[1] ?? 1} size={36} />
            </div>
            <div className="mt-1 font-display text-[22px] font-extrabold text-kc-gold">{s.r ? sum(s.r) : '–'}</div>
          </div>
        ))}
      </div>
      {result && <div className="mt-1 text-center text-[15px] font-semibold text-kc-drink">{result}</div>}
      <button type="button" disabled={!other} onClick={() => setRolls({ a: roll(), b: roll() })} className="kc-btn-secondary mt-2 h-11 disabled:opacity-40">
        Würfeln
      </button>
    </div>
  );
}
