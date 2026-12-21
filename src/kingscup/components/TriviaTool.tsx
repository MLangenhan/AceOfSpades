import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TRIVIA } from '../content/trivia';
import type { KcPlayer } from '../engine';
import type { Suggest } from './PromptTool';

/** Trivia: jede Person bekommt reihum eine Frage, beginnend bei der ziehenden, einmal herum */
export function TriviaTool({ players, start, suggest }: { players: KcPlayer[]; start: number; suggest: Suggest }) {
  const order = players.map((_, i) => players[(start + i) % players.length]);
  const [step, setStep] = useState(0);
  const [q, setQ] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [res, setRes] = useState<Record<string, 'ok' | 'drink'>>({});
  useEffect(() => {
    if (step < order.length) {
      setQ(suggest('trivia', TRIVIA.length));
      setShown(false);
    }
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (r: 'ok' | 'drink') => {
    setRes((m) => ({ ...m, [order[step].id]: r }));
    setStep((s) => s + 1);
  };
  const doneAll = step >= order.length;
  const drinkers = order.filter((p) => res[p.id] === 'drink').map((p) => p.name);

  return (
    <div className="space-y-3">
      {!doneAll && q !== null && (
        <div className="kc-panel px-4 py-3">
          <div className="kc-label text-kc-gold">
            {order[step].name} · Frage {step + 1} von {order.length}
          </div>
          <div className="mt-1.5 text-[19px] leading-snug font-semibold text-kc-cream">{TRIVIA[q].q}</div>
          {shown ? (
            <>
              <div className="mt-2 text-[16px] text-kc-gold-light">{TRIVIA[q].a}</div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => answer('ok')} className="kc-btn-secondary h-12">
                  <Check size={18} aria-hidden /> Richtig
                </button>
                <button type="button" onClick={() => answer('drink')} className="kc-btn-secondary h-12 border-kc-drink/50 text-kc-drink">
                  <X size={18} aria-hidden /> Falsch · trinkt
                </button>
              </div>
            </>
          ) : (
            <button type="button" onClick={() => setShown(true)} className="kc-btn-secondary mt-3 h-12">
              Antwort zeigen
            </button>
          )}
        </div>
      )}
      {doneAll && <div className="kc-panel px-4 py-3 text-[16px] text-kc-cream">Alle sind durch.</div>}
      <div className="flex flex-wrap gap-1.5" aria-label="Fortschritt">
        {order.map((p, i) => {
          const r = res[p.id];
          const now = i === step;
          return (
            <span
              key={p.id}
              className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] ${
                r === 'ok'
                  ? 'border-kc-gold/40 text-kc-gold'
                  : r === 'drink'
                    ? 'border-kc-drink/50 text-kc-drink'
                    : now
                      ? 'border-kc-cream bg-kc-cream text-kc-900'
                      : 'border-white/15 text-kc-dim'
              }`}
            >
              {r === 'ok' && <Check size={12} aria-label="richtig" />}
              {r === 'drink' && <X size={12} aria-label="falsch" />}
              {p.name}
            </span>
          );
        })}
      </div>
      {drinkers.length > 0 && (
        <div className="text-[15px] text-kc-drink">
          <span className="kc-label mr-1.5 text-kc-drink">Trinken:</span>
          {drinkers.join(', ')}
        </div>
      )}
    </div>
  );
}
