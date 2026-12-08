import { type BjMode, MODE_LABEL, type RuleSet, RULESET_LABEL } from '@blackjack';
import { ArrowRight, Crown, Landmark, Swords, User, Users } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KinoHero } from '../components/KinoHero';
import { SeasonBoard } from '../components/SeasonBoard';
import { arrowLink, SectionLabel } from '../components/SectionLabel';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { bjApi } from '../lib/bj';
import { useFx } from '../lib/prefs';
import { supabase, type TableRow } from '../lib/supabase';

export interface LeaderRow {
  user_id: string;
  display_name: string;
  net: number;
  rounds: number;
  decisions: number;
  mistakes: number;
  tournaments_won: number;
}

const MODES: { mode: BjMode | 'local'; icon: ReactNode; text: string; online: boolean }[] = [
  { mode: 'local', icon: <Landmark className="size-5" />, text: 'Allein gegen die Bank, im Browser. Ohne Anmeldung, zählt nicht für Statistik.', online: false },
  { mode: 'solo', icon: <User className="size-5" />, text: 'Allein gegen die Bank – zählt für Statistik, Erfolge und Rangliste.', online: true },
  { mode: 'table', icon: <Users className="size-5" />, text: 'Bis zu vier Spieler, jeder für sich gegen dieselbe Bank. Mit Kamera.', online: true },
  { mode: 'tournament', icon: <Crown className="size-5" />, text: 'Alle starten mit 1.000 Chips. Nach der letzten Runde gewinnt, wer am meisten hat.', online: true },
  { mode: 'duel', icon: <Swords className="size-5" />, text: 'Zu zweit: Einer ist die Bank, die Rolle wechselt jede Runde.', online: true },
];

/** Blackjack-Startseite im Kino-Look wie Doppelkopf: Spielmodi, Beitreten, Rangliste, Regeln */
export function BlackjackHome() {
  const { session, profile } = useAuth();
  const effects = useFx('scene');
  const navigate = useNavigate();
  const location = useLocation();
  const [kino] = useState(() => Boolean((location.state as { kino?: boolean } | null)?.kino));
  const toast = useToast();
  const [ruleset, setRuleset] = useState<RuleSet>(() => {
    try {
      return localStorage.getItem('bj:ruleset') === 'casino' ? 'casino' : 'freundlich';
    } catch {
      return 'freundlich';
    }
  });
  const [rounds, setRounds] = useState(15);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [board, setBoard] = useState<'season' | 'allzeit'>('season');
  const [leaders, setLeaders] = useState<LeaderRow[] | null>(null);
  const [recent, setRecent] = useState<TableRow[] | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Blackjack · Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const [{ data: top }, { data: mine }] = await Promise.all([
        supabase.from('bj_leaderboard').select('*').order('net', { ascending: false }).limit(10),
        supabase.from('table_players').select('table_id').eq('user_id', session.user.id),
      ]);
      setLeaders((top ?? []) as LeaderRow[]);
      const ids = (mine ?? []).map((m) => m.table_id as string);
      if (!ids.length) return setRecent([]);
      const { data: tables } = await supabase.from('tables').select('*').in('id', ids).eq('game', 'blackjack').order('created_at', { ascending: false }).limit(6);
      setRecent((tables ?? []) as TableRow[]);
    })();
  }, [session]);

  const chooseRuleset = (r: RuleSet) => {
    setRuleset(r);
    try {
      localStorage.setItem('bj:ruleset', r);
    } catch {
      // egal
    }
  };

  async function start(mode: BjMode | 'local') {
    if (mode === 'local') return navigate('/blackjack/lokal');
    if (!session) return navigate('/login', { state: { from: '/blackjack' } });
    setBusy(true);
    try {
      const t = await bjApi.createTable({ mode, ruleset, rounds: mode === 'tournament' ? rounds : mode === 'duel' ? 20 : 0 });
      navigate(`/bj/${t.code}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function join(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const fromLink = c.match(/\/BJ\/([A-Z0-9]+)/)?.[1];
    if (!session) return navigate('/login', { state: { from: '/blackjack' } });
    if (fromLink || c) navigate(`/bj/${fromLink ?? c}`);
  }

  return (
    <div className="kino-page min-h-full">
      <KinoHero kino={kino} effects={effects} mode="blackjack" topBar={<TopBar game="blackjack" />}>
        <h1 className="display text-[clamp(4.5rem,13vw,10rem)] leading-[0.8] uppercase drop-shadow-[2px_8px_6px_rgba(0,0,0,0.35)]">Blackjack</h1>
        <p className="display mt-4 text-3xl sm:text-4xl">{profile ? `Hallo ${profile.display_name}` : 'Zieh bis 21'}</p>
        <p className="tag mt-2 max-w-md text-[11px] opacity-70">Aber keinen Punkt drüber. Allein, am Tisch, im Turnier oder im Duell.</p>
      </KinoHero>

      <main className="mx-auto max-w-5xl px-4 pb-20">
        {/* ---------- Spielen ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel
            n="01"
            action={
              <div className="flex gap-1 rounded-lg bg-black/25 p-0.5" role="radiogroup" aria-label="Regelsatz">
                {(['freundlich', 'casino'] as RuleSet[]).map((r) => (
                  <button
                    key={r}
                    role="radio"
                    aria-checked={ruleset === r}
                    onClick={() => chooseRuleset(r)}
                    className={`tag rounded-md px-2.5 py-1 text-[10px] ${ruleset === r ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
                  >
                    {RULESET_LABEL[r]}
                  </button>
                ))}
              </div>
            }
          >
            Spielen
          </SectionLabel>
          <p className="-mt-2 mb-5 text-sm text-white/55">
            {ruleset === 'freundlich'
              ? 'Freundlich: ein Deck, Bank hält ab 17, Aufgeben erlaubt, sechs Karten gewinnen. Mit perfekter Strategie leicht zu deinen Gunsten.'
              : 'Casino: sechs Decks, Bank zieht auf Soft 17, kein Aufgeben. Strenge Spielbank-Regeln – die Bank hat ihren üblichen kleinen Vorteil.'}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MODES.map((m) => (
              <li key={m.mode}>
                <button
                  onClick={() => void start(m.mode)}
                  disabled={busy}
                  className="group flex h-full w-full flex-col gap-2 rounded-xl bg-white/[0.04] p-4 text-left ring-1 ring-white/[0.07] transition hover:bg-white/[0.07] hover:ring-gold-400/40 disabled:opacity-50"
                >
                  <span className="flex items-center gap-2.5 text-gold-300">
                    {m.icon}
                    <span className="display text-2xl text-white uppercase">{m.mode === 'local' ? 'Lokal üben' : MODE_LABEL[m.mode]}</span>
                    <ArrowRight className="ml-auto size-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                  <span className="text-sm text-white/60">{m.text}</span>
                  <span className="tag mt-auto text-[9px] text-white/35">{m.online ? (session ? 'Online · eröffnet einen Tisch' : 'Online · Anmeldung nötig') : 'Offline'}</span>
                </button>
              </li>
            ))}
            <li className="flex flex-col justify-center gap-2 rounded-xl p-4 ring-1 ring-white/[0.05] ring-dashed">
              <span className="tag text-[10px] text-white/45">Turnierlänge</span>
              <div className="flex gap-1">
                {[10, 15, 25].map((n) => (
                  <button key={n} onClick={() => setRounds(n)} className={`tag rounded-md px-2.5 py-1 text-[10px] ${rounds === n ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/50 hover:text-white'}`}>
                    {n} Runden
                  </button>
                ))}
              </div>
              <span className="text-xs text-white/40">Duelle gehen über 20 Runden oder bis einer pleite ist.</span>
            </li>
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
              <p className="text-white/50">Noch keine Online-Tische.</p>
            ) : (
              <ul className="border-t border-white/[0.08]">
                {recent.map((t) => {
                  const s = t.settings as unknown as { mode?: BjMode; ruleset?: RuleSet };
                  return (
                    <li key={t.id}>
                      <Link
                        to={`/bj/${t.code}`}
                        className="group grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-4 border-b border-white/[0.08] py-3 transition-colors hover:bg-white/[0.03]"
                      >
                        <span className="tag text-[11px] text-white/40">{new Date(t.created_at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
                        <span className="truncate font-medium transition-colors group-hover:text-gold-300">
                          {MODE_LABEL[s.mode ?? 'table']} · {RULESET_LABEL[s.ruleset ?? 'freundlich']}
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
                <Link to="/blackjack/statistik" className={`${arrowLink} inline-flex items-center gap-2`}>
                  Statistik <ArrowRight className="size-3.5" />
                </Link>
                <Link to="/blackjack/erfolge" className={`${arrowLink} inline-flex items-center gap-2`}>
                  Erfolge <ArrowRight className="size-3.5" />
                </Link>
              </span>
            }
          >
            Rangliste
          </SectionLabel>
          <div className="mb-5 inline-flex gap-1 rounded-lg bg-black/25 p-0.5" role="tablist" aria-label="Rangliste">
            {(['season', 'allzeit'] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={board === k}
                onClick={() => setBoard(k)}
                className={`tag rounded-md px-2.5 py-1 text-[10px] ${board === k ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
              >
                {k === 'season' ? 'Season' : 'Allzeit · meiste Chips'}
              </button>
            ))}
          </div>
          {board === 'season' ? (
            <SeasonBoard game="blackjack" me={session?.user.id ?? null} />
          ) : !session ? (
            <p className="text-white/50">Die Rangliste sehen angemeldete Spieler.</p>
          ) : leaders === null ? (
            <p className="tag text-[11px] text-white/40">Lädt …</p>
          ) : leaders.length === 0 ? (
            <p className="text-white/50">Noch niemand hat online gespielt. Sei die erste Zeile.</p>
          ) : (
            <Leaderboard rows={leaders} me={session.user.id} />
          )}
        </section>

        {/* ---------- Regeln ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel n="05">So geht Blackjack</SectionLabel>
          <Rules />
        </section>
      </main>
    </div>
  );
}

export function Leaderboard({ rows, me }: { rows: LeaderRow[]; me: string }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="border-b border-white/15 text-white/55">
          <th className="w-8 py-2 text-left font-medium">#</th>
          <th className="py-2 text-left font-medium">Spieler</th>
          <th className="px-2 py-2 text-right font-medium">Gewinn</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Runden</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Strategie</th>
          <th className="py-2 text-right font-medium">Turniere</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.user_id} className={`border-b border-white/5 ${r.user_id === me ? 'text-gold-300' : ''}`}>
            <td className="py-2 text-white/45">{i + 1}</td>
            <td className="truncate py-2">{r.display_name}</td>
            <td className={`px-2 py-2 text-right font-semibold ${r.net > 0 ? 'text-gold-300' : r.net < 0 ? 'text-kontra' : ''}`}>
              {r.net > 0 ? '+' : ''}
              {r.net.toLocaleString('de-DE')}
            </td>
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.rounds}</td>
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.decisions ? `${Math.round(((r.decisions - r.mistakes) / r.decisions) * 100)} %` : '–'}</td>
            <td className="py-2 text-right text-white/70">{r.tournaments_won}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Die Regeln kurz und knapp */
export function Rules() {
  const items: [string, string][] = [
    ['Ziel', 'Näher an 21 als die Bank, ohne drüber zu kommen. Wer über 21 kommt, hat sich überkauft und verliert sofort.'],
    ['Kartenwerte', '2–10 zählen ihren Wert, Bube, Dame und König 10. Das Ass zählt 11 – oder 1, wenn du sonst über 21 kämst.'],
    ['Weiche Hand', 'Solange ein Ass als 11 zählt, heißt die Hand „weich“. Ass + 4 zeigt deshalb „15 oder 5“: Du kannst gefahrlos noch eine Karte ziehen.'],
    ['Blackjack', 'Ass und eine Zehnerkarte als erste zwei Karten. Zahlt 3 zu 2 (100 Einsatz → 150 Gewinn). Hat die Bank auch einen, ist es unentschieden.'],
    ['Die Bank', 'Zeigt eine Karte offen, eine verdeckt. Sie zieht bis 16 und hält ab 17 – sie entscheidet nichts selbst. Im Casino-Regelsatz zieht sie auch auf eine weiche 17.'],
    ['Karte / Halten', 'Karte: eine weitere Karte. Halten: Du bleibst bei deiner Summe, dann ist der Nächste dran.'],
    ['Verdoppeln', 'Auf den ersten zwei Karten: Einsatz verdoppeln, genau eine Karte bekommen.'],
    ['Teilen', 'Zwei gleichwertige Karten werden zu zwei Händen mit je eigenem Einsatz. Bis zu vier Hände. Geteilte Asse bekommen nur je eine Karte.'],
    ['Aufgeben', 'Nur im Regelsatz Freundlich: auf den ersten zwei Karten aufgeben und den halben Einsatz zurückbekommen.'],
    ['Sechs-Karten-Charlie', 'Nur im Regelsatz Freundlich: Wer sechs Karten ohne Überkaufen hat, gewinnt sofort.'],
    ['Strategie-Trainer', 'In den Einstellungen einschaltbar: zeigt dir den mathematisch besten Zug (Basisstrategie) und meldet Abweichungen.'],
  ];
  return (
    <dl className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="tag text-[11px] text-gold-300">{k}</dt>
          <dd className="mt-1 text-sm text-white/70">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
