import { ChevronLeft, Lock, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CardFace, Switch } from '../components/ui';
import { useKcHead } from '../device';
import { activeExtras, cleanCustom, type CustomCard, deckSize } from '../engine';
import { CUSTOM_COUNT_MAX, CUSTOM_TEXT_MAX, CUSTOM_TITLE_MAX, EXTRAS, LOCKED_RANKS, RANK_LABEL, RANKS } from '../rules';
import { newId, useDeck } from '../store';

const field =
  'w-full rounded-xl border border-kc-gold/25 bg-white/[0.04] px-3 text-[16px] text-kc-cream placeholder:text-kc-dim focus:border-kc-gold focus:outline-none';

/** A4 Deck-Baukasten */
export function KingsCupDeck() {
  useKcHead("King's Cup · Ace of Spades");
  const navigate = useNavigate();
  const [deck, setDeck] = useDeck();
  const [draft, setDraft] = useState<CustomCard>({ id: '', title: '', text: '', count: 1 });

  const save = () => {
    const c = cleanCustom({ ...draft, id: draft.id || newId() });
    if (!c.title || !c.text) return;
    setDeck((d) => ({ ...d, custom: d.custom.some((x) => x.id === c.id) ? d.custom.map((x) => (x.id === c.id ? c : x)) : [...d.custom, c] }));
    setDraft({ id: '', title: '', text: '', count: 1 });
  };
  const extrasOn = activeExtras(deck).length;

  return (
    <div className="kc-bg-lobby kc-screen h-full overflow-y-auto text-kc-cream">
      <div className="mx-auto w-full max-w-[480px] pb-6">
        <header className="flex h-11 items-center gap-2">
          <button type="button" onClick={() => navigate('/kingscup')} aria-label="Zurück" className="kc-icon-btn">
            <ChevronLeft size={20} />
          </button>
          <h1 className="flex-1 truncate font-display text-[29px] leading-none font-black uppercase">Deck-Baukasten</h1>
          <span className="shrink-0 text-[13px] text-kc-muted">
            <span className="font-semibold text-kc-gold">{deckSize(deck)}</span> Karten
          </span>
        </header>

        <section className="mt-6">
          <h2 className="kc-label mb-3 text-kc-gold">{draft.id ? 'Eigene Karte bearbeiten' : 'Eigene Karte bauen'}</h2>
          <div className="flex gap-4">
            <div className="shrink-0 pt-1" style={{ width: 132, height: 185, transform: 'rotate(-2deg)' }}>
              <div className="h-full w-full overflow-hidden rounded-[8px] shadow-[0_10px_24px_rgba(0,0,0,.5)]">
                <CardFace title={draft.title} label="Eigene" width={132} />
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-2.5">
              <label className="block">
                <span className="kc-label text-[10px] text-kc-muted">Titel</span>
                <input value={draft.title} maxLength={CUSTOM_TITLE_MAX} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="z. B. Hut-Runde" className={`${field} mt-1 h-11`} />
              </label>
              <label className="block">
                <span className="kc-label text-[10px] text-kc-muted">Aufgabe</span>
                <textarea
                  value={draft.text}
                  maxLength={CUSTOM_TEXT_MAX}
                  rows={3}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                  placeholder="Was soll passieren?"
                  className={`${field} mt-1 resize-none py-2 leading-snug`}
                />
              </label>
              <div>
                <span className="kc-label text-[10px] text-kc-muted">Wie oft im Deck</span>
                <div className="mt-1 flex items-center gap-2">
                  <button type="button" aria-label="Weniger" className="kc-icon-btn" disabled={draft.count <= 1} onClick={() => setDraft({ ...draft, count: draft.count - 1 })}>
                    <Minus size={16} />
                  </button>
                  <span className="w-6 text-center font-display text-[24px] font-extrabold" aria-live="polite">
                    {draft.count}
                  </span>
                  <button type="button" aria-label="Mehr" className="kc-icon-btn" disabled={draft.count >= CUSTOM_COUNT_MAX} onClick={() => setDraft({ ...draft, count: draft.count + 1 })}>
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
          <button type="button" className="kc-btn-primary mt-4" onClick={save} disabled={!draft.title.trim() || !draft.text.trim()}>
            {draft.id ? 'Speichern' : 'Ins Deck legen'}
          </button>
          {draft.id && (
            <button type="button" className="mx-auto mt-1 block h-11 px-3 text-[13px] text-kc-muted" onClick={() => setDraft({ id: '', title: '', text: '', count: 1 })}>
              Abbrechen
            </button>
          )}
        </section>

        {deck.custom.length > 0 && (
          <section className="mt-8">
            <h2 className="kc-label mb-2 text-kc-gold">Eigene Karten</h2>
            <ul className="space-y-1.5">
              {deck.custom.map((c) => (
                <li key={c.id} className="flex min-h-14 items-center gap-2 rounded-xl border border-kc-gold/15 bg-white/[0.03] pl-3.5">
                  <div className="min-w-0 flex-1 py-2">
                    <div className="truncate text-[15px] font-semibold">
                      {c.title} <span className="font-normal text-kc-muted">· {c.count}×</span>
                    </div>
                    <div className="truncate text-[13px] text-kc-muted">{c.text}</div>
                  </div>
                  <button type="button" aria-label={`${c.title} bearbeiten`} onClick={() => setDraft(c)} className="grid size-11 place-items-center text-kc-muted hover:text-kc-gold">
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${c.title} löschen`}
                    onClick={() => setDeck((d) => ({ ...d, custom: d.custom.filter((x) => x.id !== c.id) }))}
                    className="grid size-11 place-items-center text-kc-muted hover:text-kc-drink"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="kc-label mb-2 text-kc-gold">
            Extra-Karten · {extrasOn} von {EXTRAS.length} aktiv
          </h2>
          <ul className="divide-y divide-white/[0.06] rounded-2xl border border-kc-gold/15 bg-white/[0.03]">
            {EXTRAS.map((x) => {
              const on = deck.extras[x.id] !== false;
              return (
                <li key={x.id} className="flex min-h-[54px] items-center gap-3 px-3.5">
                  <div className="min-w-0 flex-1 py-1.5">
                    <div className="text-[15px] font-semibold">{x.title}</div>
                    <div className="truncate text-[12px] text-kc-muted">{x.text}</div>
                  </div>
                  <Switch on={on} label={x.title} onChange={(v) => setDeck((d) => ({ ...d, extras: { ...d.extras, [x.id]: v } }))} />
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-8">
          <h2 className="kc-label mb-2 text-kc-gold">Standardkarten</h2>
          <ul className="grid grid-cols-1 divide-y divide-white/[0.06] rounded-2xl border border-kc-gold/15 bg-white/[0.03]">
            {RANKS.map((r) => {
              const locked = LOCKED_RANKS.includes(r);
              const on = locked || !deck.disabledRanks.includes(r);
              return (
                <li key={r} className="flex h-12 items-center gap-3 px-3.5">
                  <span className="w-7 font-display text-[20px] font-extrabold text-kc-gold">{r === 'J' ? 'B' : r === 'Q' ? 'D' : r}</span>
                  <span className="flex-1 text-[15px]">
                    {RANK_LABEL[r]} <span className="text-kc-muted">· 4 Karten</span>
                  </span>
                  {locked && <Lock size={14} className="text-kc-dim" aria-hidden />}
                  <Switch
                    on={on}
                    disabled={locked}
                    label={RANK_LABEL[r]}
                    onChange={(v) => setDeck((d) => ({ ...d, disabledRanks: v ? d.disabledRanks.filter((x) => x !== r) : [...d.disabledRanks, r] }))}
                  />
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[12px] text-kc-dim">Ass und König braucht das Spiel.</p>
        </section>
      </div>
    </div>
  );
}
