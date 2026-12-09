import { DEFAULT_QP_SETTINGS, type QpSettings, SOURCE_LABEL, SPEED_LABEL } from '@quizpoker';
import { ArrowRight, Users } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KinoHero } from '../components/KinoHero';
import { SeasonBoard } from '../components/SeasonBoard';
import { arrowLink, SectionLabel } from '../components/SectionLabel';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { qpApi } from '../lib/qp';
import { useFx } from '../lib/prefs';
import { supabase, type TableRow } from '../lib/supabase';

export interface QpLeaderRow {
  user_id: string;
  display_name: string;
  points: number;
  games: number;
  wins: number;
  rounds: number;
  pots_won: number;
  best_guesses: number;
  exact: number;
  avg_error: number | null;
  biggest_pot: number;
}

/** Quiz-Poker-Startseite im Kino-Look: Spielen, Beitreten, Rangliste, Regeln */
export function QuizPokerHome() {
  const { session, profile } = useAuth();
  const effects = useFx('scene');
  const navigate = useNavigate();
  const location = useLocation();
  const [kino] = useState(() => Boolean((location.state as { kino?: boolean } | null)?.kino));
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [leaders, setLeaders] = useState<QpLeaderRow[] | null>(null);
  const [recent, setRecent] = useState<TableRow[] | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Quiz-Poker · Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const [{ data: top }, { data: mine }] = await Promise.all([
        supabase.from('qp_leaderboard').select('*').gt('games', 0).order('points', { ascending: false }).limit(10),
        supabase.from('table_players').select('table_id').eq('user_id', session.user.id),
      ]);
      setLeaders((top ?? []) as QpLeaderRow[]);
      const ids = (mine ?? []).map((m) => m.table_id as string);
      if (!ids.length) return setRecent([]);
      const { data: tables } = await supabase.from('tables').select('*').in('id', ids).eq('game', 'quizpoker').order('last_played_at', { ascending: false }).limit(6);
      setRecent((tables ?? []) as TableRow[]);
    })();
  }, [session]);

  async function start() {
    if (!session) return navigate('/login', { state: { from: '/quizpoker' } });
    setBusy(true);
    try {
      const t = await qpApi.createTable(DEFAULT_QP_SETTINGS);
      navigate(`/qp/${t.code}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function join(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const fromLink = c.match(/\/QP\/([A-Z0-9]+)/)?.[1];
    if (!session) return navigate('/login', { state: { from: '/quizpoker' } });
    if (fromLink || c) navigate(`/qp/${fromLink ?? c}`);
  }

  return (
    <div className="kino-page min-h-full">
      <KinoHero kino={kino} effects={effects} mode="quizpoker" topBar={<TopBar game="quizpoker" />}>
        <h1 className="display text-[clamp(4rem,12vw,9rem)] leading-[0.8] uppercase drop-shadow-[2px_8px_6px_rgba(0,0,0,0.25)]">Quiz-Poker</h1>
        <p className="display mt-4 text-3xl sm:text-4xl">{profile ? `Hallo ${profile.display_name}` : 'Schätzen und setzen'}</p>
        <p className="tag mt-2 max-w-md text-[11px] opacity-70">Schätzfragen, Hinweise, Einsätze. Wissen ist dein Blatt – Bluffen auch.</p>
      </KinoHero>

      <main className="mx-auto max-w-5xl px-4 pb-20">
        {/* ---------- Spielen ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel n="01">Spielen</SectionLabel>
          <p className="-mt-2 mb-5 text-sm text-white/55">
            Bis zu acht Spieler mit Kamera. Du eröffnest den Tisch, stellst Startcoins, Spielende und Fragen ein und lädst Freunde mit dem Code ein. Zählt für Statistik, Erfolge
            und Rangliste.
          </p>
          <button
            onClick={() => void start()}
            disabled={busy}
            className="group flex w-full flex-col gap-2 rounded-xl bg-white/[0.04] p-4 text-left ring-1 ring-white/[0.07] transition hover:bg-white/[0.07] hover:ring-gold-400/40 disabled:opacity-50 sm:max-w-md"
          >
            <span className="flex items-center gap-2.5 text-gold-300">
              <Users className="size-5" />
              <span className="display text-2xl text-white uppercase">Tisch eröffnen</span>
              <ArrowRight className="ml-auto size-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
            </span>
            <span className="text-sm text-white/60">Fragen aus dem Katalog (über 200 Schätzfragen), eigene Fragen oder gemischt.</span>
            <span className="tag mt-auto text-[9px] text-white/35">{session ? 'Online · eröffnet einen Tisch' : 'Online · Anmeldung nötig'}</span>
          </button>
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
              <p className="text-white/50">Noch keine Quiz-Poker-Tische.</p>
            ) : (
              <ul className="border-t border-white/[0.08]">
                {recent.map((t) => {
                  const s = {
                    ...DEFAULT_QP_SETTINGS,
                    ...(t.settings as unknown as Partial<QpSettings>),
                  };
                  return (
                    <li key={t.id}>
                      <Link
                        to={`/qp/${t.code}`}
                        className="group grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-4 border-b border-white/[0.08] py-3 transition-colors hover:bg-white/[0.03]"
                      >
                        <span className="tag text-[11px] text-white/40">
                          {new Date(t.last_played_at ?? t.created_at).toLocaleDateString('de-DE', {
                            day: '2-digit',
                            month: '2-digit',
                            year: '2-digit',
                          })}
                        </span>
                        <span className="truncate font-medium transition-colors group-hover:text-gold-300">
                          {t.name ?? 'Quizrunde'} · {s.end === 'questions' ? `${s.questions} Fragen` : 'K.-o.'} · {SOURCE_LABEL[s.source]} · {SPEED_LABEL[s.speed]}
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
                <Link to="/quizpoker/statistik" className={`${arrowLink} inline-flex items-center gap-2`}>
                  Statistik <ArrowRight className="size-3.5" />
                </Link>
                <Link to="/quizpoker/erfolge" className={`${arrowLink} inline-flex items-center gap-2`}>
                  Erfolge <ArrowRight className="size-3.5" />
                </Link>
              </span>
            }
          >
            Rangliste
          </SectionLabel>
          <SeasonBoard game="quizpoker" me={session?.user.id ?? null} />
          <h3 className="tag mt-10 mb-3 text-[11px] text-white/55">Allzeit · Spielpunkte</h3>
          {!session ? (
            <p className="text-white/50">Die Rangliste sehen angemeldete Spieler.</p>
          ) : leaders === null ? (
            <p className="tag text-[11px] text-white/40">Lädt …</p>
          ) : leaders.length === 0 ? (
            <p className="text-white/50">Noch niemand hat ein Spiel beendet. Sei die erste Zeile.</p>
          ) : (
            <QpLeaderboard rows={leaders} me={session.user.id} />
          )}
        </section>

        {/* ---------- Regeln ---------- */}
        <section className="border-t border-white/[0.08] py-10">
          <SectionLabel n="05">So geht Quiz-Poker</SectionLabel>
          <QpRules />
        </section>
      </main>
    </div>
  );
}

export function QpLeaderboard({ rows, me, onPick, selected }: { rows: QpLeaderRow[]; me: string; onPick?: (uid: string) => void; selected?: string }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="border-b border-white/15 text-white/55">
          <th className="w-8 py-2 text-left font-medium">#</th>
          <th className="py-2 text-left font-medium">Spieler</th>
          <th className="px-2 py-2 text-right font-medium">Punkte</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Spiele</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Fragen</th>
          <th className="hidden px-2 py-2 text-right font-medium sm:table-cell" title="Bester Tipp beim Showdown">
            Beste Tipps
          </th>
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
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.games}</td>
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.rounds.toLocaleString('de-DE')}</td>
            <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{r.best_guesses}</td>
            <td className="py-2 text-right text-white/70">{r.wins}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Die Regeln kurz und knapp */
export function QpRules() {
  const items: [string, string][] = [
    ['Ziel', 'Alle Coins gewinnen – oder nach der eingestellten Zahl an Fragen die meisten haben. Wer keine Coins mehr hat, scheidet aus.'],
    [
      'Tippen',
      'Jede Runde kommt eine Schätzfrage. Alle tippen geheim eine Zahl. Bis alle getippt haben, darfst du deinen Tipp noch ändern. Wer bis zum Ablauf der Zeit nicht tippt, ist in dieser Runde raus.',
    ],
    ['Blinds', 'Wie beim Poker zahlen die zwei Spieler links vom Dealer Pflichteinsätze, Small und Big Blind. Sie steigen alle paar Fragen.'],
    [
      'Setzrunden',
      'Nach dem Tippen wird gesetzt: Fold (aussteigen), Check (schieben), Call (mitgehen) oder Raise (erhöhen). Dann kommt Hinweis 1 mit neuer Setzrunde, danach Hinweis 2 mit neuer Setzrunde.',
    ],
    ['Auflösung', 'Dann wird die richtige Antwort gezeigt – und es gibt eine letzte Setzrunde. Jetzt weißt du, wie gut dein Tipp war. Die Tipps der anderen bleiben verdeckt.'],
    [
      'Showdown',
      'Wer noch dabei ist, deckt auf. Der Tipp am nächsten an der Antwort gewinnt den Pot, gleich nahe Tipps teilen. Steigen alle anderen aus, gewinnt der Letzte, ohne seinen Tipp zu zeigen.',
    ],
    ['Bluffen', 'Nach der Auflösung weißt nur du, ob du nah dran warst. Selbstbewusst erhöhen mit einem miesen Tipp kann trotzdem den Pot holen.'],
    ['All-in', 'Setzt du alles, entsteht wie beim Poker ein Nebenpot, den du nicht gewinnen kannst.'],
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
