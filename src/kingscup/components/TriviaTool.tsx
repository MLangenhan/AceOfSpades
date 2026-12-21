import { Check, X } from 'lucide-react';
import { useEffect } from 'react';
import { TRIVIA } from '../content/trivia';
import { type KcGame, type KcPlayer, nextSuggestion, patchCardUi } from '../engine';
import { useCardUi } from './cardUi';

interface TriviaUi {
  step: number;
  q: number;
  shown: boolean;
  res: Record<string, 'ok' | 'drink'>;
}

const newQuestion = (g: KcGame, base: Omit<TriviaUi, 'q' | 'shown'>): KcGame => {
  const [n, q] = nextSuggestion(g, 'trivia', TRIVIA.length, Math.random);
  return patchCardUi(n, { trivia: { ...base, q, shown: false } });
};

/** Trivia: jede Person bekommt reihum eine Frage, beginnend bei der ziehenden, einmal herum */
export function TriviaTool({ players, start }: { players: KcPlayer[]; start: number }) {
  const { ui, update, actor } = useCardUi();
  const order = players.map((_, i) => players[(start + i) % players.length]);
  const t = ui.trivia as TriviaUi | undefined;
  const missing = !t;
  useEffect(() => {
    if (actor && missing) update((g) => (g.cardUi?.trivia ? g : newQuestion(g, { step: 0, res: {} })));
  }, [actor, missing]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (r: 'ok' | 'drink') =>
    update((g) => {
      const cur = g.cardUi?.trivia as TriviaUi | undefined;
      if (!cur || cur.step >= order.length) return g;
      const res = { ...cur.res, [order[cur.step].id]: r };
      const step = cur.step + 1;
      return step < order.length ? newQuestion(g, { step, res }) : patchCardUi(g, { trivia: { ...cur, step, res } });
    });
  const show = () => update((g) => patchCardUi(g, { trivia: { ...(g.cardUi?.trivia as TriviaUi), shown: true } }));

  const step = t?.step ?? 0;
  const res = t?.res ?? {};
  const doneAll = step >= order.length;
  const drinkers = order.filter((p) => res[p.id] === 'drink').map((p) => p.name);

  return (
    <div className="space-y-3">
      {!doneAll && t && (
        <div className="kc-panel px-4 py-3">
          <div className="kc-label text-kc-gold">
            {order[step].name} · Frage {step + 1} von {order.length}
          </div>
          <div className="mt-1.5 text-[19px] leading-snug font-semibold text-kc-cream">{TRIVIA[t.q].q}</div>
          {t.shown ? (
            <>
              <div className="mt-2 text-[16px] text-kc-gold-light">{TRIVIA[t.q].a}</div>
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
            <button type="button" onClick={show} className="kc-btn-secondary mt-3 h-12">
              Antwort zeigen
            </button>
          )}
        </div>
      )}
      {!t && !actor && (
        <button type="button" onClick={() => update((g) => (g.cardUi?.trivia ? g : newQuestion(g, { step: 0, res: {} })))} className="kc-btn-secondary h-12">
          Erste Frage zeigen
        </button>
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
