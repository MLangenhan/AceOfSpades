import { fmtAnswer } from '@quizpoker';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SeasonBoard } from '../components/SeasonBoard';
import { arrowLink, SectionLabel } from '../components/SectionLabel';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import type { QpFinalRow, QpResultRow } from '../lib/qp';
import { supabase } from '../lib/supabase';
import { ChipCurve, Kpi } from './BlackjackStatsPage';
import { QpLeaderboard, type QpLeaderRow } from './QuizPokerHome';

const de = (n: number) => n.toLocaleString('de-DE');
const signed = (n: number) => `${n > 0 ? '+' : ''}${de(n)}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '–');
const tone = (n: number) => (n > 0 ? 'text-gold-300' : n < 0 ? 'text-kontra' : '');
const points = (f: QpFinalRow) => Math.max(0, f.players - f.place) * 10 + (f.place === 1 && f.players > 1 ? 10 : 0);
const errLabel = (e: number | null) => (e === null ? '–' : e === 0 ? 'exakt' : `${(e * 100).toLocaleString('de-DE', { maximumFractionDigits: e < 0.1 ? 1 : 0 })} %`);

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Kennzahlen aus den eigenen Fragen */
function analyse(rows: QpResultRow[]) {
  const count = (f: (r: QpResultRow) => boolean) => rows.filter(f).length;
  const shown = rows.filter((r) => r.shown && r.error !== null);
  const errors = shown.map((r) => r.error!);
  const byCat = new Map<string, number[]>();
  for (const r of shown) {
    const c = r.category || 'Sonstiges';
    byCat.set(c, [...(byCat.get(c) ?? []), r.error!]);
  }
  const cats = [...byCat.entries()]
    .map(([c, es]) => ({
      c,
      n: es.length,
      med: median(es)!,
      hit: es.filter((e) => e <= 0.1).length,
    }))
    .sort((a, b) => a.med - b.med);
  const deltas = rows.map((r) => r.delta);
  return {
    rounds: rows.length,
    net: rows.reduce((a, r) => a + r.delta, 0),
    potsWon: count((r) => r.won > 0),
    shown: shown.length,
    best: count((r) => r.best),
    exact: count((r) => r.shown && r.error === 0),
    close: count((r) => r.shown && r.error !== null && r.error <= 0.05),
    medErr: median(errors),
    stealWins: count((r) => r.won > 0 && !r.shown),
    bluffWins: count((r) => r.won > 0 && r.shown && !r.best),
    foldedEarly: count((r) => r.folded_on === 0),
    foldedAnswer: count((r) => r.folded_on === 3),
    toAnswer: count((r) => r.folded_on === null || r.folded_on === 3),
    allIns: count((r) => r.all_in),
    allInsSurvived: count((r) => r.all_in && r.chips_after > 0),
    biggestPot: rows.reduce((m, r) => Math.max(m, r.won), 0),
    biggestLoss: deltas.length ? Math.min(0, ...deltas) : 0,
    cats,
  };
}

/** Quiz-Poker-Statistik: Treffsicherheit, Setzverhalten, Spiele, Rangliste – auch für andere Spieler */
export function QuizPokerStatsPage() {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const [rows, setRows] = useState<QpResultRow[] | null>(null);
  const [finals, setFinals] = useState<QpFinalRow[]>([]);
  const [leaders, setLeaders] = useState<QpLeaderRow[] | null>(null);
  const [who, setWho] = useState('');
  const target = who || me;
  const pick = (uid: string) => {
    setWho(uid === me ? '' : uid);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!me) return;
    void supabase
      .from('qp_leaderboard')
      .select('*')
      .gt('rounds', 0)
      .order('points', { ascending: false })
      .limit(200)
      .then(({ data }) => setLeaders((data ?? []) as QpLeaderRow[]));
  }, [me]);

  useEffect(() => {
    if (!target) return;
    let live = true;
    setRows(null);
    (async () => {
      const [{ data: r }, { data: f }] = await Promise.all([
        supabase.from('qp_results').select('*').eq('user_id', target).order('created_at', { ascending: false }).limit(5000),
        supabase.from('qp_finals').select('*').eq('user_id', target).order('created_at', { ascending: false }),
      ]);
      if (!live) return;
      setRows((r ?? []) as QpResultRow[]);
      setFinals((f ?? []) as QpFinalRow[]);
    })();
    return () => {
      live = false;
    };
  }, [target]);

  const targetName = target === me ? 'Du' : (leaders?.find((l) => l.user_id === target)?.display_name ?? '…');
  const players = (leaders ?? []).slice().sort((x, y) => (x.user_id === me ? -1 : y.user_id === me ? 1 : x.display_name.localeCompare(y.display_name)));
  const a = useMemo(() => analyse(rows ?? []), [rows]);
  const games = finals.filter((f) => f.players > 1);
  const wins = games.filter((f) => f.place === 1).length;
  const avgPlace = games.length ? games.reduce((s, f) => s + f.place, 0) / games.length : 0;
  const recent = (rows ?? []).slice(0, 12);

  return (
    <div className="felt min-h-full">
      <TopBar game="quizpoker" />
      <main className="mx-auto max-w-5xl px-4 pt-4 pb-20">
        <div className="mb-6">
          <h1 className="display text-5xl uppercase">
            Statistik
            {target !== me && <span className="text-gold-300"> · {targetName}</span>}
          </h1>
          <p className="tag mt-1 text-[11px] text-white/45">Tipps zählen nur, wenn sie beim Showdown aufgedeckt wurden</p>
        </div>

        {players.length > 1 && (
          <div className="-mt-2 mb-6 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Spieler">
            {players.map((p) => (
              <button
                key={p.user_id}
                role="radio"
                aria-checked={p.user_id === target}
                onClick={() => pick(p.user_id)}
                className={`rounded-full px-3 py-1 text-xs transition ${
                  p.user_id === target ? 'bg-gold-400/20 text-gold-100 ring-1 ring-gold-400/60' : 'bg-white/[0.05] text-white/60 hover:bg-white/10 hover:text-white'
                }`}
              >
                {p.user_id === me ? 'Du' : p.display_name}
              </button>
            ))}
          </div>
        )}

        {rows === null ? (
          <p className="tag text-[11px] text-white/40">Lädt …</p>
        ) : a.rounds === 0 ? (
          <p className="py-10 text-white/55">
            {target === me ? 'Noch keine Fragen gespielt' : `${targetName} hat noch keine Fragen gespielt`}.{' '}
            <Link to="/quizpoker" className={arrowLink}>
              Tisch eröffnen →
            </Link>
          </p>
        ) : (
          <>
            {/* ---------- Kopfzahlen ---------- */}
            <section className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/[0.08] py-8 sm:grid-cols-4">
              <Kpi label="Spielpunkte" value={de(games.reduce((s, f) => s + points(f), 0))} sub={`${de(games.length)} Spiele`} big />
              <Kpi label="Siege" value={`${wins}`} sub={games.length ? `Ø Platz ${avgPlace.toFixed(1).replace('.', ',')}` : 'noch keins beendet'} big />
              <Kpi label="Fragen" value={de(a.rounds)} sub={`${pct(a.potsWon, a.rounds)} Pots gewonnen`} big />
              <Kpi label="Coins aus Runden" value={signed(a.net)} cls={tone(a.net)} big />
            </section>

            {/* ---------- Verlauf ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="01">Coinverlauf · Gewinn kumuliert über alle Fragen</SectionLabel>
              <ChipCurve rows={rows} unit="Frage" units="Fragen" />
            </section>

            {/* ---------- Treffsicherheit ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="02">Treffsicherheit</SectionLabel>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                <Kpi label="Typische Abweichung" value={errLabel(a.medErr)} sub={`Median aus ${de(a.shown)} aufgedeckten Tipps`} />
                <Kpi label="Bester Tipp" value={pct(a.best, a.shown)} sub={`${de(a.best)} × am nächsten dran`} />
                <Kpi label="Volltreffer" value={de(a.exact)} sub="exakt getroffen" />
                <Kpi label="Höchstens 5 % daneben" value={pct(a.close, a.shown)} sub={`${de(a.close)} Tipps`} />
              </div>
            </section>

            {/* ---------- Setzverhalten ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="03">Setzverhalten</SectionLabel>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                <Kpi label="Bis zur Antwort dabei" value={pct(a.toAnswer, a.rounds)} sub={`${pct(a.foldedEarly, a.rounds)} schon vor dem ersten Hinweis raus`} />
                <Kpi label="Nach der Antwort raus" value={pct(a.foldedAnswer, a.toAnswer)} sub="ausgestiegen, als die Lösung kam" />
                <Kpi label="Pots ohne Aufdecken" value={de(a.stealWins)} sub="alle anderen sind ausgestiegen" />
                <Kpi label="Showdown-Bluffs" value={de(a.bluffWins)} sub="ein Besserer ist vorher ausgestiegen" />
                <Kpi label="All-ins" value={de(a.allIns)} sub={`${pct(a.allInsSurvived, a.allIns)} überlebt`} />
                <Kpi label="Größter Pot" value={de(a.biggestPot)} />
                <Kpi label="Größter Verlust" value={signed(a.biggestLoss)} cls={tone(a.biggestLoss)} />
              </div>
              <p className="mt-4 text-xs text-white/40">
                „Showdown-Bluffs“: Pot geholt, obwohl jemand, der vorher ausgestiegen ist, den besseren Tipp hatte – du hast ihn rausgedrängt.
              </p>
            </section>

            {/* ---------- Kategorien ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="04">Stärken nach Kategorie · typische Abweichung</SectionLabel>
              {!a.cats.length ? (
                <p className="text-sm text-white/50">Noch kein Tipp aufgedeckt.</p>
              ) : (
                <ul className="space-y-1.5">
                  {a.cats.map(({ c, n, med, hit }) => {
                    const w = Math.max(4, Math.min(100, (1 - Math.min(1, med)) * 100));
                    return (
                      <li key={c} className="grid grid-cols-[8rem_minmax(0,1fr)_7rem] items-center gap-3 text-sm" title={`${c}: ${n} Tipps, ${hit} höchstens 10 % daneben`}>
                        <span className="truncate text-white/75">{c}</span>
                        <span
                          className="h-3 rounded-r"
                          style={{
                            width: `${w}%`,
                            background: 'var(--color-gold-400)',
                          }}
                        />
                        <span className="text-right text-white/70 tabular-nums">
                          {errLabel(med)} <span className="text-white/35">· {n}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-3 text-xs text-white/40">Je länger der Balken, desto näher dran. Die Zahl rechts: wie viele Tipps aufgedeckt wurden.</p>
            </section>

            {/* ---------- Letzte Fragen ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="05">Letzte Fragen</SectionLabel>
              <ul className="divide-y divide-white/5">
                {recent.map((r) => (
                  <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-2 text-sm">
                    <span className="truncate text-white/80" title={r.question}>
                      {r.question}
                    </span>
                    <span className={`text-right font-semibold tabular-nums ${tone(r.delta)}`}>{signed(r.delta)}</span>
                    <span className="text-xs text-white/45">
                      Antwort {fmtAnswer(r.answer, r.unit ?? '')}
                      {r.shown && r.guess !== null ? ` · Tipp ${fmtAnswer(r.guess, '')} (${errLabel(r.error)})` : r.folded_on !== null ? ' · ausgestiegen' : ' · nicht aufgedeckt'}
                    </span>
                    <span className="text-right text-xs text-white/35">{r.best ? 'bester Tipp' : ''}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* ---------- Spiele ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="06">Letzte Spiele</SectionLabel>
              {!games.length ? (
                <p className="text-sm text-white/50">Noch kein Spiel zu Ende gespielt.</p>
              ) : (
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-white/15 text-white/55">
                      <th className="py-2 text-left font-medium">Datum</th>
                      <th className="px-2 py-2 text-right font-medium">Platz</th>
                      <th className="hidden px-2 py-2 text-left font-medium sm:table-cell">Modus</th>
                      <th className="px-2 py-2 text-right font-medium">Fragen</th>
                      <th className="py-2 text-right font-medium">Punkte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {games.slice(0, 15).map((f, i) => (
                      <tr key={`${f.table_id}-${f.created_at}-${i}`} className="border-b border-white/5">
                        <td className="py-2 text-white/60">{new Date(f.created_at).toLocaleDateString('de-DE')}</td>
                        <td className={`px-2 py-2 text-right font-semibold ${f.place === 1 ? 'text-gold-300' : ''}`}>
                          {f.place}/{f.players}
                        </td>
                        <td className="hidden px-2 py-2 text-white/60 sm:table-cell">
                          {f.end_mode === 'questions' ? 'Feste Fragenzahl' : 'K.-o.'} · {de(f.start_coins)} Coins
                        </td>
                        <td className="px-2 py-2 text-right text-white/60">{f.rounds}</td>
                        <td className="py-2 text-right">{points(f)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}

        {/* ---------- Season ---------- */}
        <section className="border-t border-white/[0.08] py-8">
          <SectionLabel n="07">Season</SectionLabel>
          <SeasonBoard game="quizpoker" me={me} />
        </section>

        {/* ---------- Global ---------- */}
        <section className="border-t border-white/[0.08] py-8">
          <SectionLabel
            n="08"
            action={
              <Link to="/quizpoker/erfolge" className={arrowLink}>
                Erfolge →
              </Link>
            }
          >
            Rangliste · Allzeit · Spielpunkte
          </SectionLabel>
          {leaders === null ? (
            <p className="tag text-[11px] text-white/40">Lädt …</p>
          ) : leaders.length === 0 ? (
            <p className="text-white/50">Noch niemand hat Quiz-Poker gespielt.</p>
          ) : (
            <QpLeaderboard rows={leaders.slice(0, 25)} me={me} onPick={pick} selected={target} />
          )}
        </section>
      </main>
    </div>
  );
}
