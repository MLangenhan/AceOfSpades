import { DEFAULT_PK_SETTINGS, PK_BOT_LEVEL_LABEL, type PkSettings, SPEED_LABEL } from '@poker';
import { ArrowRight, Bot, Users } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KinoHero } from '../components/KinoHero';
import { SeasonBoard } from '../components/SeasonBoard';
import { arrowLink, SectionLabel } from '../components/SectionLabel';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { pkApi } from '../lib/pk';
import { useFx } from '../lib/prefs';
import { supabase, type TableRow } from '../lib/supabase';

export interface PkLeaderRow {
  user_id: string;
  display_name: string;
  points: number;
  tournaments: number;
  wins: number;
  avg_place_ratio: number | null;
  hands: number;
  vpip: number | null;
  pots_won: number;
  biggest_pot: number;
}

const MODES: { key: 'local' | 'online'; title: string; icon: ReactNode; text: string; online: boolean }[] = [
  { key: 'local', title: 'Gegen Bots üben', icon: <Bot className="size-5" />, text: 'Sit & Go gegen 1–7 Bots in drei Stufen, im Browser. Ohne Anmeldung, zählt nicht für Statistik.', online: false },
  {
    key: 'online',
    title: 'Sit & Go online',
    icon: <Users className="size-5" />,
    text: 'Bis zu acht Plätze mit Freunden und Kamera. Freie Plätze füllst du mit Bots auf. Zählt für Statistik, Erfolge und Rangliste.',
    online: true,
  },
];

/** Poker-Startseite im Kino-Look: Spielmodi, Beitreten, Rangliste, Regeln */
export function PokerHome() {
  const { session, profile } = useAuth();
  const effects = useFx('scene');
  const navigate = useNavigate();
  const location = useLocation();
  const [kino] = useState(() => Boolean((location.state as { kino?: boolean } | null)?.kino));
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [leaders, setLeaders] = useState<PkLeaderRow[] | null>(null);
  const [recent, setRecent] = useState<TableRow[] | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Poker · Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const [{ data: top }, { data: mine }] = await Promise.all([
        supabase.from('pk_leaderboard').select('*').gt('tournaments', 0).order('points', { ascending: false }).limit(10),
        supabase.from('table_players').select('table_id').eq('user_id', session.user.id),
      ]);
      setLeaders((top ?? []) as PkLeaderRow[]);
      const ids = (mine ?? []).map((m) => m.table_id as string);
      if (!ids.length) return setRecent([]);
      const { data: tables } = await supabase.from('tables').select('*').in('id', ids).eq('game', 'poker').order('last_played_at', { ascending: false }).limit(6);
      setRecent((tables ?? []) as TableRow[]);
    })();
  }, [session]);

  async function start(key: 'local' | 'online') {
    if (key === 'local') return navigate('/poker/lokal');
    if (!session) return navigate('/login', { state: { from: '/poker' } });
    setBusy(true);
    try {
      const t = await pkApi.createTable({ ...DEFAULT_PK_SETTINGS, bots: 0 });
      navigate(`/pk/${t.code}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function join(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const fromLink = c.match(/\/PK\/([A-Z0-9]+)/)?.[1];
    if (!session) return navigate('/login', { state: { from: '/poker' } });
    if (fromLink || c) navigate(`/pk/${fromLink ?? c}`);
  }

  return (
    <div className="kino-page min-h-full">
      <KinoHero kino={kino} effects={effects} mode="poker" topBar={<TopBar game="poker" />}>
        <h1 className="display text-[clamp(4.5rem,13vw,10rem)] leading-[0.8] uppercase drop-shadow-[2px_8px_6px_rgba(0,0,0,0.25)]">Poker</h1>
        <p className="display mt-4 text-3xl sm:text-4xl">{profile ? `Hallo ${profile.display_name}` : "Texas Hold'em"}</p>
        <p className="tag mt-2 max-w-md text-[11px] opacity-70">Bluff, Nerven, All-in. Sit &amp; Go bis einer alle Chips hat.</p>
      </KinoHero>

      <main className="mx-auto max-w-5xl px-4 pb-20">
        {/* ---------- Spielen ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel n="01">Spielen</SectionLabel>
          <p className="-mt-2 mb-5 text-sm text-white/55">
            Sit &amp; Go: Alle starten mit gleich vielen Chips, die Blinds steigen alle paar Hände. Wer keine Chips mehr hat, scheidet aus – am Ende gewinnt, wer alles hat.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => (
              <li key={m.key}>
                <button
                  onClick={() => void start(m.key)}
                  disabled={busy}
                  className="group flex h-full w-full flex-col gap-2 rounded-xl bg-white/[0.04] p-4 text-left ring-1 ring-white/[0.07] transition hover:bg-white/[0.07] hover:ring-gold-400/40 disabled:opacity-50"
                >
                  <span className="flex items-center gap-2.5 text-gold-300">
                    {m.icon}
                    <span className="display text-2xl text-white uppercase">{m.title}</span>
                    <ArrowRight className="ml-auto size-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                  <span className="text-sm text-white/60">{m.text}</span>
                  <span className="tag mt-auto text-[9px] text-white/35">{m.online ? (session ? 'Online · eröffnet einen Tisch' : 'Online · Anmeldung nötig') : 'Offline'}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Beitreten und eigene Tische ---------- */}
        <section className="grid gap-12 border-t border-white/[0.08] py-10 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <form onSubmit={join}>
            <SectionLabel n="02">Beitreten</SectionLabel>
            <div className="flex items-end gap-3 border-b border-white/15 transition-colors focus-within:border-gold-400">
              <input
                className="tag min-w-0 flex-1 bg-transparent py-3 text-2xl tracking-[0.3em] text-white outline-none placeholder:text-white/25"
                placeholder="CODE"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                aria-label="Tisch-Code oder Einladungslink"
              />
              <button className="btn-ghost mb-2 p-2" disabled={!code.trim()} aria-label="Beitreten">
                <ArrowRight className="size-5" />
              </button>
            </div>
          </form>
          <div>
            <SectionLabel n="03">Deine Tische</SectionLabel>
            {!session ? (
              <p className="text-white/50">Melde dich an, um online zu spielen.</p>
            ) : recent === null ? (
              <p className="tag text-[11px] text-white/40">Lädt …</p>
            ) : recent.length === 0 ? (
              <p className="text-white/50">Noch keine Pokertische.</p>
            ) : (
              <ul className="border-t border-white/[0.08]">
                {recent.map((t) => {
                  const s = { ...DEFAULT_PK_SETTINGS, ...(t.settings as unknown as Partial<PkSettings>) };
                  return (
                    <li key={t.id}>
                      <Link
                        to={`/pk/${t.code}`}
                        className="group grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-4 border-b border-white/[0.08] py-3 transition-colors hover:bg-white/[0.03]"
                      >
                        <span className="tag text-[11px] text-white/40">{new Date(t.last_played_at ?? t.created_at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
                        <span className="truncate font-medium transition-colors group-hover:text-gold-300">
                          {t.name ?? 'Pokerrunde'} · {SPEED_LABEL[s.speed]}
                          {s.bots ? ` · ${s.bots} Bots (${PK_BOT_LEVEL_LABEL[s.botLevel]})` : ''}
                        </span>
                        <span className="tag text-[11px] text-white/35">{t.code}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* ---------- Rangliste ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel
            n="04"
            action={
              <span className="flex gap-4">
                <Link to="/poker/statistik" className={`${arrowLink} inline-flex items-center gap-2`}>
                  Statistik <ArrowRight className="size-3.5" />
                </Link>
                <Link to="/poker/erfolge" className={`${arrowLink} inline-flex items-center gap-2`}>
                  Erfolge <ArrowRight className="size-3.5" />
                </Link>
              </span>
            }
          >
            Rangliste
          </SectionLabel>
          <SeasonBoard game="poker" me={session?.user.id ?? null} />
          <h3 className="tag mt-10 mb-3 text-[11px] text-white/55">Allzeit · Turnierpunkte</h3>
          {!session ? (
            <p className="text-white/50">Die Rangliste sehen angemeldete Spieler.</p>
          ) : leaders === null ? (
            <p className="tag text-[11px] text-white/40">Lädt …</p>
          ) : leaders.length === 0 ? (
            <p className="text-white/50">Noch niemand hat ein Sit &amp; Go beendet. Sei die erste Zeile.</p>
          ) : (
            <PkLeaderboard rows={leaders} me={session.user.id} />
          )}
        </section>

        {/* ---------- Regeln ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel n="05">So geht Texas Hold'em</SectionLabel>
          <PkRules />
        </section>
      </main>
    </div>
  );
}

export function PkLeaderboard({ rows, me, onPick, selected }: { rows: PkLeaderRow[]; me: string; onPick?: (uid: string) => void; selected?: string }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="border-b border-white/15 text-white/55">
          <th className="w-8 py-2 text-left font-medium">#</th>
          <th className="py-2 text-left font-medium">Spieler</th>
          <th className="px-2 py-2 text-right font-medium">Punkte</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Turniere</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Hände</th>
          <th className="py-2 text-right font-medium">Siege</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr
            key={r.user_id}
            onClick={onPick ? () => onPick(r.user_id) : undefined}
            title={onPick ? 'Statistik ansehen' : undefined}
            className={`border-b border-white/5 ${r.user_id === me ? 'text-gold-300' : ''} ${onPick ? 'cursor-pointer transition-colors hover:bg-white/[0.04]' : ''} ${selected === r.user_id ? 'bg-white/[0.06]' : ''}`}
          >
            <td className="py-2 text-white/45">{i + 1}</td>
            <td className="truncate py-2">{r.display_name}</td>
            <td className="px-2 py-2 text-right font-semibold">{r.points.toLocaleString('de-DE')}</td>
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.tournaments}</td>
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.hands.toLocaleString('de-DE')}</td>
            <td className="py-2 text-right text-white/70">{r.wins}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Die Regeln kurz und knapp, mit Rangfolge der Blätter */
export function PkRules() {
  const items: [string, string][] = [
    ['Ziel', 'Alle Chips gewinnen. In jeder Hand geht es um den Pot: Wer am Ende das beste Blatt zeigt – oder als Letzter übrig bleibt, weil alle anderen aussteigen – bekommt ihn.'],
    ['Karten', 'Jeder bekommt zwei verdeckte Karten. In die Mitte kommen fünf offene Gemeinschaftskarten: erst drei (Flop), dann eine (Turn), dann noch eine (River). Dein Blatt sind die besten fünf aus deinen sieben Karten.'],
    ['Blinds', 'Die zwei Spieler links vom Dealer-Button zahlen Pflichteinsätze: Small und Big Blind. Sie steigen im Sit & Go alle paar Hände, damit das Turnier ein Ende findet.'],
    ['Setzrunden', 'Vor dem Flop und nach jeder neuen Karte wird gesetzt. Wer dran ist: Fold (aussteigen), Check (schieben, wenn niemand gesetzt hat), Call (mitgehen) oder Raise (erhöhen).'],
    ['All-in', 'Du setzt alles, was du hast. Haben andere mehr, entsteht ein Nebenpot, den du nicht gewinnen kannst.'],
    ['Showdown', 'Sind nach dem River noch mehrere dabei, werden die Karten aufgedeckt. Gleich gute Blätter teilen den Pot.'],
    ['Trainer', 'Zeigt dein Blatt, die Gewinnchance (simuliert), Pot Odds und Outs und empfiehlt einen Zug. Ein- und ausschaltbar in den Einstellungen.'],
  ];
  const ranks: [string, string][] = [
    ['Royal Flush', 'A K D B 10 in einer Farbe'],
    ['Straight Flush', 'Fünf in Folge, eine Farbe'],
    ['Vierling', 'Vier gleiche Werte'],
    ['Full House', 'Drilling und Paar'],
    ['Flush', 'Fünf einer Farbe'],
    ['Straße', 'Fünf in Folge (A-2-3-4-5 zählt auch)'],
    ['Drilling', 'Drei gleiche Werte'],
    ['Zwei Paare', 'Zweimal je zwei gleiche'],
    ['Paar', 'Zwei gleiche Werte'],
    ['Höchste Karte', 'Nichts davon'],
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <dl className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {items.map(([k, v]) => (
          <div key={k}>
            <dt className="tag text-[11px] text-gold-300">{k}</dt>
            <dd className="mt-1 text-sm text-white/70">{v}</dd>
          </div>
        ))}
      </dl>
      <ol className="space-y-1.5 text-sm">
        <li className="tag mb-2 text-[11px] text-gold-300">Rangfolge der Blätter</li>
        {ranks.map(([k, v], i) => (
          <li key={k} className="flex items-baseline gap-3">
            <span className="w-5 text-right text-white/35 tabular-nums">{i + 1}</span>
            <span className="font-medium text-white">{k}</span>
            <span className="truncate text-xs text-white/45">{v}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
