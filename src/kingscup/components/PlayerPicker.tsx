import type { KcPlayer } from '../engine';

/** Chips mit allen Namen außer der ziehenden Person; Mehrfachwahl auf die nötige Zahl begrenzt */
export function PlayerPicker({
  players,
  exclude,
  max,
  value,
  onChange,
  label,
}: {
  players: KcPlayer[];
  exclude: string;
  max: number;
  value: string[];
  onChange: (ids: string[]) => void;
  label: string;
}) {
  const list = players.filter((p) => p.id !== exclude);
  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((v) => v !== id));
    else if (max === 1) onChange([id]);
    else if (value.length < max) onChange([...value, id]);
    else onChange([...value.slice(1), id]);
  };
  return (
    <div>
      <div className="kc-label mb-2 text-kc-muted">
        {label}
        {max > 1 && (
          <span className="ml-1.5 text-kc-gold">
            {value.length}/{max}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {list.map((p) => {
          const on = value.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p.id)}
              className={`h-11 max-w-full truncate rounded-full border px-4 text-[15px] font-medium transition-colors ${
                on ? 'border-kc-gold bg-kc-gold text-kc-900' : 'border-kc-gold/25 bg-white/[0.04] text-kc-cream hover:bg-white/[0.08]'
              }`}
            >
              {p.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
