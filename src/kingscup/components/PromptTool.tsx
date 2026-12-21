import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORIES } from '../content/categories';
import { NEVER_HAVE_I_EVER } from '../content/neverHaveIEver';
import { RHYMES } from '../content/rhymes';
import { SONGS } from '../content/songs';
import { DARE, TRUTH } from '../content/truthOrDare';
import { Segment } from './ui';

/** Liefert den nächsten Vorschlag ohne Wiederholung im Spiel */
export type Suggest = (type: string, length: number) => number;

const PROMPTS = {
  never: { list: NEVER_HAVE_I_EVER, label: 'Vorschlag', again: 'Neuer Vorschlag' },
  rhymes: { list: RHYMES, label: 'Startwort', again: 'Neues Wort' },
  categories: { list: CATEGORIES, label: 'Kategorie', again: 'Neue Kategorie' },
};

/** Eine Vorschlagszahl, die beim Öffnen einmal gezogen wird */
function useSuggestion(suggest: Suggest, type: string, length: number) {
  const [idx, setIdx] = useState<number | null>(null);
  useEffect(() => {
    setIdx(suggest(type, length));
    // nur beim Öffnen
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [idx, () => setIdx(suggest(type, length))] as const;
}

function AgainButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-11 items-center gap-2 rounded-xl px-2 text-[14px] font-medium text-kc-gold hover:text-kc-gold-light">
      <RefreshCw size={15} aria-hidden />
      {children}
    </button>
  );
}

export function PromptTool({ content, suggest }: { content: keyof typeof PROMPTS; suggest: Suggest }) {
  const p = PROMPTS[content];
  const [idx, next] = useSuggestion(suggest, content, p.list.length);
  return (
    <div className="kc-panel px-4 py-3">
      <div className="kc-label text-kc-muted">{p.label}</div>
      <div className={`mt-1 text-kc-cream ${content === 'never' ? 'text-[17px] leading-snug' : 'font-display text-[30px] leading-none font-extrabold uppercase'}`}>{idx === null ? '…' : p.list[idx]}</div>
      <AgainButton onClick={next}>{p.again}</AgainButton>
    </div>
  );
}

export function SongTool({ suggest }: { suggest: Suggest }) {
  const [songs, setSongs] = useState<number[]>([]);
  const fill = () => setSongs([0, 1, 2].map(() => suggest('songs', SONGS.length)));
  useEffect(fill, []); // eslint-disable-line react-hooks/exhaustive-deps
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
      <AgainButton onClick={fill}>Andere Vorschläge</AgainButton>
    </div>
  );
}

export function TruthTool({ suggest }: { suggest: Suggest }) {
  const [mode, setMode] = useState<'truth' | 'dare'>('truth');
  const [pick, setPick] = useState<{ truth: number | null; dare: number | null }>({ truth: null, dare: null });
  const list = mode === 'truth' ? TRUTH : DARE;
  const next = (m = mode) => {
    const idx = suggest(m, m === 'truth' ? TRUTH.length : DARE.length);
    setPick((p) => ({ ...p, [m]: idx }));
  };
  useEffect(() => {
    if (pick[mode] === null) next(mode);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const idx = pick[mode];
  return (
    <div className="kc-panel space-y-2 px-4 py-3">
      <Segment
        value={mode}
        label="Wahrheit oder Pflicht"
        options={[
          { value: 'truth', label: 'Wahrheit' },
          { value: 'dare', label: 'Pflicht' },
        ]}
        onChange={setMode}
      />
      <div className="text-[17px] leading-snug text-kc-cream">{idx === null ? '…' : list[idx]}</div>
      <AgainButton onClick={() => next()}>Neuer Vorschlag</AgainButton>
    </div>
  );
}
