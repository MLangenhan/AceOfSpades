import { RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { CATEGORIES } from '../content/categories';
import { NEVER_HAVE_I_EVER } from '../content/neverHaveIEver';
import { RHYMES } from '../content/rhymes';
import { SONGS } from '../content/songs';
import { DARE, TRUTH } from '../content/truthOrDare';
import { type KcGame, nextSuggestion, patchCardUi } from '../engine';
import { useCardUi, useInitSuggestion, useUiValue } from './cardUi';
import { Segment } from './ui';

const PROMPTS = {
  never: { list: NEVER_HAVE_I_EVER, label: 'Vorschlag', again: 'Neuer Vorschlag' },
  rhymes: { list: RHYMES, label: 'Startwort', again: 'Neues Wort' },
  categories: { list: CATEGORIES, label: 'Kategorie', again: 'Neue Kategorie' },
};

function AgainButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-11 items-center gap-2 rounded-xl px-2 text-[14px] font-medium text-kc-gold hover:text-kc-gold-light">
      <RefreshCw size={15} aria-hidden />
      {children}
    </button>
  );
}

export function PromptTool({ content }: { content: keyof typeof PROMPTS }) {
  const p = PROMPTS[content];
  const [idx, next] = useInitSuggestion(content, content, p.list.length);
  return (
    <div className="kc-panel px-4 py-3">
      <div className="kc-label text-kc-muted">{p.label}</div>
      <div className={`mt-1 text-kc-cream ${content === 'never' ? 'text-[17px] leading-snug' : 'font-display text-[30px] leading-none font-extrabold uppercase'}`}>
        {idx === undefined ? '…' : p.list[idx]}
      </div>
      <AgainButton onClick={next}>{p.again}</AgainButton>
    </div>
  );
}

/** Drei Lieder ohne Wiederholung */
const threeSongs = (g: KcGame): KcGame => {
  let x = g;
  const songs: number[] = [];
  for (let i = 0; i < 3; i++) {
    const [n, idx] = nextSuggestion(x, 'songs', SONGS.length, Math.random);
    x = n;
    songs.push(idx);
  }
  return patchCardUi(x, { songs });
};

export function SongTool() {
  const { ui, update, actor } = useCardUi();
  const songs = (ui.songs as number[] | undefined) ?? [];
  const missing = ui.songs === undefined;
  useEffect(() => {
    if (actor && missing) update((g) => (g.cardUi?.songs !== undefined ? g : threeSongs(g)));
  }, [actor, missing]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="kc-panel px-4 py-3">
      <div className="kc-label text-kc-muted">Lied-Vorschläge</div>
      <ul className="mt-1.5 space-y-1.5">
        {songs.map((i) => (
          <li key={i} className="leading-tight">
            <span className="text-[16px] font-semibold text-kc-cream">{SONGS[i].title}</span>
            <span className="text-[14px] text-kc-muted"> · {SONGS[i].artist}</span>
          </li>
        ))}
      </ul>
      <AgainButton onClick={() => update(threeSongs)}>Andere Vorschläge</AgainButton>
    </div>
  );
}

export function TruthTool() {
  const [mode, setMode] = useUiValue<'truth' | 'dare'>('truthMode', 'truth');
  const [truth, nextTruth] = useInitSuggestion('truth', 'truth', TRUTH.length);
  const { ui, update } = useCardUi();
  const dare = ui.dare as number | undefined;
  const nextDare = () => update((g) => {
    const [n, idx] = nextSuggestion(g, 'dare', DARE.length, Math.random);
    return patchCardUi(n, { dare: idx, truthMode: 'dare' });
  });
  const idx = mode === 'truth' ? truth : dare;
  const list = mode === 'truth' ? TRUTH : DARE;
  return (
    <div className="kc-panel space-y-2 px-4 py-3">
      <Segment
        value={mode}
        label="Wahrheit oder Pflicht"
        options={[
          { value: 'truth', label: 'Wahrheit' },
          { value: 'dare', label: 'Pflicht' },
        ]}
        onChange={(m) => (m === 'dare' && dare === undefined ? nextDare() : setMode(m))}
      />
      <div className="text-[17px] leading-snug text-kc-cream">{idx === undefined ? '…' : list[idx]}</div>
      <AgainButton onClick={() => (mode === 'truth' ? nextTruth() : nextDare())}>Neuer Vorschlag</AgainButton>
    </div>
  );
}
