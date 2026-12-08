import { CATEGORY_LABEL, CATEGORY_ORDER, type HandCategory, PK_BOT_LEVEL_LABEL, type PkBotLevel } from '@poker';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SeasonBoard } from '../components/SeasonBoard';
import { arrowLink, SectionLabel } from '../components/SectionLabel';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import type { PkFinalRow, PkResultRow } from '../lib/pk';
import { supabase } from '../lib/supabase';
import { ChipCurve, Kpi } from './BlackjackStatsPage';
import { PkLeaderboard, type PkLeaderRow } from './PokerHome';

const de = (n: number) => n.toLocaleString('de-DE');
const signed = (n: number) => `${n > 0 ? '+' : ''}${de(n)}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '–');
const tone = (n: number) => (n > 0 ? 'text-gold-300' : n < 0 ? 'text-kontra' : '');
const points = (f: PkFinalRow) => Math.max(0, f.players - f.place) * 10 + (f.place === 1 && f.players > 1 ? 10 : 0);

/** Kennzahlen aus den eigenen Online-Händen */
function analyse(rows: PkResultRow[]) {
  const n = rows.length;
  const count = (f: (r: PkResultRow) => boolean) => rows.filter(f).length;
  const sawFlop = count((r) => r.saw_flop);
  const showdowns = count((r) => r.showdown);
  const shown = rows.filter((r) => r.won_showdown && r.hand_category);
  const cats = new Map<HandCategory, number>();
  for (const r of shown) cats.set(r.hand_category as HandCategory, (cats.get(r.hand_category as HandCategory) ?? 0) + 1);
  const best = shown.reduce<PkResultRow | null>(
    (b, r) => (!b || CATEGORY_ORDER.indexOf(r.hand_category as HandCategory) > CATEGORY_ORDER.indexOf(b.hand_category as HandCategory) ? r : b),
    null,
  );
  const deltas = rows.map((r) => r.delta);
  return {
    hands: n,
    net: rows.reduce((a, r) => a + r.delta, 0),
    vpip: count((r) => r.vpip),
    pfr: count((r) => r.pfr),
    sawFlop,
    showdowns,
    wonShowdown: count((r) => r.won_showdown),
    potsWon: count((r) => r.won > 0),
    allIns: count((r) => r.all_in),
    allInsSurvived: count((r) => r.all_in && r.chips_after > 0),
    foldedPre: count((r) => r.folded_on === 'preflop'),
    biggestPot: rows.reduce((m, r) => Math.max(m, r.won), 0),
    biggestLoss: deltas.length ? Math.min(0, ...deltas) : 0,
    cats,
    best,
  };
}

/** Poker-Statistik: Spielstil, Showdowns, Turniere, Rangliste – auch für andere Spieler */
export function PokerStatsPage() {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const [rows, setRows] = useState<PkResultRow[] | null>(null);
  const [finals, setFinals] = useState<PkFinalRow[]>([]);
  const [leaders, setLeaders] = useState<PkLeaderRow[] | null>(null);
  const [onlyHumans, setOnlyHumans] = useState(false);
  const [who, setWho] = useState('');
  const target = who || me;
  const pick = (uid: string) => {
    setWho(uid === me ? '' : uid);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!me) return;
    void supabase
      .from('pk_leaderboard')
      .select('*')
      .gt('hands', 0)
      .order('points', { ascending: false })
      .limit(200)
      .then(({ data }) => setLeaders((data ?? []) as PkLeaderRow[]));
  }, [me]);

  useEffect(() => {
    if (!target) return;
    let live = true;
    setRows(null);
    (async () => {
      const [{ data: r }, { data: f }] = await Promise.all([
        supabase.from('pk_results').select('*').eq('user_id', target).order('created_at', { ascending: false }).limit(5000),
        supabase.from('pk_finals').select('*').eq('user_id', target).order('created_at', { ascending: false }),
      ]);
      if (!live) return;
      setRows((r ?? []) as PkResultRow[]);
      setFinals((f ?? []) as PkFinalRow[]);
    })();
    return () => {
      live = false;
    };
  }, [target]);

  const targetName = target === me ? 'Du' : (leaders?.find((l) => l.user_id === target)?.display_name ?? '…');
  const players = (leaders ?? []).slice().sort((x, y) => (x.user_id === me ? -1 : y.user_id === me ? 1 : x.display_name.localeCompare(y.display_name)));
  const filtered = useMemo(() => (rows ?? []).filter((r) => !onlyHumans || r.bots === 0), [rows, onlyHumans]);
  const a = useMemo(() => analyse(filtered), [filtered]);
  const tourneys = finals.filter((f) => f.players > 1 && (!onlyHumans || f.bots === 0));
  const wins = tourneys.filter((f) => f.place === 1).length;
  const avgPlace = tourneys.length ? tourneys.reduce((s, f) => s + f.place, 0) / tourneys.length : 0;
  const catMax = Math.max(1, ...a.cats.values());

  return (
    <div className="felt min-h-full">
      <TopBar game="poker" />
      <main className="mx-auto max-w-5xl px-4 pt-4 pb-20">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="display text-5xl uppercase">
              Statistik{target !== me && <span className="text-gold-300"> · {targetName}</span>}
            </h1>
            <p className="tag mt-1 text-[11px] text-white/45">Nur Online-Hände · lokale Übungsturniere zählen nicht</p>
          </div>
          <div className="flex gap-1 rounded-lg bg-black/25 p-0.5" role="radiogroup" aria-label="Tische">
            {([false, true] as const).map((v) => (
              <button
                key={String(v)}
                role="radio"
                aria-checked={onlyHumans === v}
                onClick={() => setOnlyHumans(v)}
                className={`tag rounded-md px-2.5 py-1 text-[10px] ${onlyHumans === v ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
              >
                {v ? 'Ohne Bots' : 'Alle Tische'}
              </button>
            ))}
          </div>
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
        ) : a.hands === 0 ? (
          <p className="py-10 text-white/55">
            {target === me ? 'Noch keine Online-Hände' : `${targetName} hat noch keine Online-Hände`}
            {onlyHumans ? ' an Tischen ohne Bots' : ''}.{' '}
            <Link to="/poker" className={arrowLink}>
              Tisch eröffnen →
            </Link>
          </p>
        ) : (
          <>
            {/* ---------- Kopfzahlen ---------- */}
            <section className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/[0.08] py-8 sm:grid-cols-4">
              <Kpi label="Turnierpunkte" value={de(tourneys.reduce((s, f) => s + points(f), 0))} sub={`${de(tourneys.length)} Sit & Gos`} big />
              <Kpi label="Turniersiege" value={`${wins}`} sub={tourneys.length ? `Ø Platz ${avgPlace.toFixed(1).replace('.', ',')}` : 'noch keins beendet'} big />
              <Kpi label="Hände" value={de(a.hands)} sub={`${pct(a.potsWon, a.hands)} Pots gewonnen`} big />
              <Kpi label="Chips aus Händen" value={signed(a.net)} cls={tone(a.net)} big />
            </section>

            {/* ---------- Verlauf ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="01">Chipverlauf · Gewinn kumuliert über alle Hände</SectionLabel>
              <ChipCurve rows={filtered} unit="Hand" units="Hände" />
            </section>

            {/* ---------- Spielstil ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="02">Spielstil</SectionLabel>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                <Kpi label="VPIP" value={pct(a.vpip, a.hands)} sub="freiwillig Geld in den Pot" />
                <Kpi label="PFR" value={pct(a.pfr, a.hands)} sub="vor dem Flop erhöht" />
                <Kpi label="Flop gesehen" value={pct(a.sawFlop, a.hands)} sub={`${de(a.foldedPre)} × vor dem Flop raus`} />
                <Kpi label="Showdowns" value={pct(a.showdowns, a.sawFlop)} sub={`${pct(a.wonShowdown, a.showdowns)} davon gewonnen`} />
                <Kpi label="All-ins" value={de(a.allIns)} sub={`${pct(a.allInsSurvived, a.allIns)} überlebt`} />
                <Kpi label="Größter Pot" value={de(a.biggestPot)} />
                <Kpi label="Größter Verlust" value={signed(a.biggestLoss)} cls={tone(a.biggestLoss)} />
                <Kpi label="Bestes Blatt" value={a.best?.hand_category ? CATEGORY_LABEL[a.best.hand_category as HandCategory] : '–'} sub={a.best?.hand_name ?? undefined} />
              </div>
              <p className="mt-4 text-xs text-white/40">
                Faustregel: VPIP um 20–30 % und PFR knapp darunter gelten als solide. Viel höheres VPIP heißt: zu viele Hände mitgespielt.
              </p>
            </section>

            {/* ---------- Gewinnerblätter ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="03">Gewonnene Showdowns nach Blatt</SectionLabel>
              {a.cats.size === 0 ? (
                <p className="text-sm text-white/50">Noch keinen Showdown gewonnen.</p>
              ) : (
                <ul className="space-y-1.5">
                  {[...CATEGORY_ORDER].reverse().filter((c) => a.cats.has(c)).map((c) => {
                    const v = a.cats.get(c)!;
                    return (
                      <li key={c} className="grid grid-cols-[8rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm" title={`${CATEGORY_LABEL[c]}: ${v}`}>
                        <span className="truncate text-white/75">{CATEGORY_LABEL[c]}</span>
                        <span className="h-3 rounded-r" style={{ width: `${(v / catMax) * 100}%`, background: 'var(--color-gold-400)' }} />
                        <span className="text-right text-white/70 tabular-nums">{de(v)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* ---------- Turniere ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="04">Letzte Sit &amp; Gos</SectionLabel>
              {!tourneys.length ? (
                <p className="text-sm text-white/50">Noch kein Sit &amp; Go zu Ende gespielt.</p>
              ) : (
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-white/15 text-white/55">
                      <th className="py-2 text-left font-medium">Datum</th>
                      <th className="px-2 py-2 text-right font-medium">Platz</th>
                      <th className="hidden px-2 py-2 text-left font-medium sm:table-cell">Tisch</th>
                      <th className="px-2 py-2 text-right font-medium">Hände</th>
                      <th className="py-2 text-right font-medium">Punkte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tourneys.slice(0, 15).map((f, i) => (
                      <tr key={`${f.table_id}-${f.created_at}-${i}`} className="border-b border-white/5">
                        <td className="py-2 text-white/60">{new Date(f.created_at).toLocaleDateString('de-DE')}</td>
                        <td className={`px-2 py-2 text-right font-semibold ${f.place === 1 ? 'text-gold-300' : ''}`}>
                          {f.place}/{f.players}
                        </td>
                        <td className="hidden px-2 py-2 text-white/60 sm:table-cell">
                          {f.bots ? `${f.players - f.bots} Menschen, ${f.bots} Bots (${PK_BOT_LEVEL_LABEL[(f.bot_level ?? 'medium') as PkBotLevel]})` : `${f.players} Menschen`}
                        </td>
                        <td className="px-2 py-2 text-right text-white/60">{f.hands}</td>
                        <td className="py-2 text-right">{f.bots ? <span className="text-white/35" title="Mit Bots: zählt nicht für die Season">({points(f)})</span> : points(f)}</td>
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
          <SectionLabel n="05">Season</SectionLabel>
          <SeasonBoard game="poker" me={me} />
        </section>

        {/* ---------- Global ---------- */}
        <section className="border-t border-white/[0.08] py-8">
          <SectionLabel
            n="06"
            action={
              <Link to="/poker/erfolge" className={arrowLink}>
                Erfolge →
              </Link>
            }
          >
            Rangliste · Allzeit · Turnierpunkte
          </SectionLabel>
          {leaders === null ? (
            <p className="tag text-[11px] text-white/40">Lädt …</p>
          ) : leaders.length === 0 ? (
            <p className="text-white/50">Noch niemand hat online gespielt.</p>
          ) : (
            <PkLeaderboard rows={leaders.slice(0, 25)} me={me} onPick={pick} selected={target} />
          )}
        </section>
      </main>
    </div>
  );
}
