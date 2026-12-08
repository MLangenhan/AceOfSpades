import { MODE_LABEL, type BjMode, RULESET_LABEL, type RuleSet } from '@blackjack';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { arrowLink, SectionLabel } from '../components/SectionLabel';
import { TopBar } from '../components/TopBar';
import { SeasonBoard } from '../components/SeasonBoard';
import { useAuth } from '../lib/auth';
import type { BjResultRow } from '../lib/bj';
import { supabase } from '../lib/supabase';
import { Leaderboard, type LeaderRow } from './BlackjackHome';

interface FinalRow {
  table_id: string;
  user_id: string;
  mode: string;
  ruleset: string;
  rank: number;
  chips: number;
  players: number;
  created_at?: string;
}

const de = (n: number) => n.toLocaleString('de-DE');
const signed = (n: number) => `${n > 0 ? '+' : ''}${de(n)}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '–');
const tone = (n: number) => (n > 0 ? 'text-gold-300' : n < 0 ? 'text-kontra' : '');

/** Alle Kennzahlen aus den eigenen Server-Runden */
function analyse(rows: BjResultRow[]) {
  const own = rows.filter((r) => !r.banker);
  const hands = own.flatMap((r) => r.hands ?? []);
  const count = (f: (h: (typeof hands)[number]) => boolean) => hands.filter(f).length;
  const wins = count((h) => h.result === 'win' || h.result === 'blackjack');
  const pushes = count((h) => h.result === 'push');
  const losses = count((h) => h.result === 'lose' || h.result === 'bust' || h.result === 'surrender');
  const doubled = hands.filter((h) => h.doubled);
  const split = hands.filter((h) => h.split);
  const won = (h: (typeof hands)[number]) => h.result === 'win' || h.result === 'blackjack';
  const deltas = own.map((r) => r.delta);
  const dealerBust = own.filter((r) => r.dealer && r.dealer.total > 21).length;
  // längste Gewinn- und Pechsträhne in Runden
  let streak = 0;
  let best = 0;
  let worst = 0;
  for (const d of [...deltas].reverse()) {
    if (d > 0) streak = streak > 0 ? streak + 1 : 1;
    else if (d < 0) streak = streak < 0 ? streak - 1 : -1;
    else streak = 0;
    best = Math.max(best, streak);
    worst = Math.min(worst, streak);
  }
  const wagered = own.reduce((a, r) => a + r.staked, 0);
  const net = own.reduce((a, r) => a + r.delta, 0);
  const decisions = own.reduce((a, r) => a + r.decisions, 0);
  const mistakes = own.reduce((a, r) => a + r.mistakes, 0);
  return {
    rounds: own.length,
    hands: hands.length,
    net,
    wagered,
    roi: wagered ? (net / wagered) * 100 : 0,
    wins,
    pushes,
    losses,
    blackjacks: count((h) => h.result === 'blackjack'),
    busts: count((h) => h.result === 'bust'),
    charlies: count((h) => h.result === 'win' && h.cards.length >= 6 && h.total <= 21),
    surrenders: count((h) => h.result === 'surrender'),
    doubled: doubled.length,
    doubledWon: doubled.filter(won).length,
    split: split.length,
    splitWon: split.filter(won).length,
    decisions,
    mistakes,
    biggestWin: deltas.length ? Math.max(0, ...deltas) : 0,
    biggestLoss: deltas.length ? Math.min(0, ...deltas) : 0,
    avgBet: own.length ? Math.round(wagered / own.length) : 0,
    dealerBust,
    bestStreak: best,
    worstStreak: -worst,
    bankerRounds: rows.filter((r) => r.banker).length,
    bankerNet: rows.filter((r) => r.banker).reduce((a, r) => a + r.delta, 0),
  };
}

/** Blackjack-Statistik: eigene Kennzahlen, Chipverlauf, Aufschlüsselung, globale Rangliste */
export function BlackjackStatsPage() {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const [rows, setRows] = useState<BjResultRow[] | null>(null);
  const [finals, setFinals] = useState<FinalRow[]>([]);
  const [leaders, setLeaders] = useState<LeaderRow[] | null>(null);
  const [ruleset, setRuleset] = useState<RuleSet | 'all'>('all');
  // Wessen Statistik: man selbst oder jemand aus der Rangliste
  const [who, setWho] = useState('');
  const target = who || me;
  const pick = (uid: string) => {
    setWho(uid === me ? '' : uid);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!me) return;
    void supabase
      .from('bj_leaderboard')
      .select('*')
      .order('net', { ascending: false })
      .limit(200)
      .then(({ data }) => setLeaders((data ?? []) as LeaderRow[]));
  }, [me]);

  useEffect(() => {
    if (!target) return;
    let live = true;
    setRows(null);
    (async () => {
      const [{ data: r }, { data: f }] = await Promise.all([
        supabase.from('bj_results').select('*').eq('user_id', target).order('created_at', { ascending: false }).limit(5000),
        supabase.from('bj_finals').select('*').eq('user_id', target),
      ]);
      if (!live) return;
      setRows((r ?? []) as BjResultRow[]);
      setFinals((f ?? []) as FinalRow[]);
    })();
    return () => {
      live = false;
    };
  }, [target]);
  const targetName = target === me ? 'Du' : (leaders?.find((l) => l.user_id === target)?.display_name ?? '…');
  const players = (leaders ?? []).slice().sort((x, y) => (x.user_id === me ? -1 : y.user_id === me ? 1 : x.display_name.localeCompare(y.display_name)));

  const filtered = useMemo(() => (rows ?? []).filter((r) => ruleset === 'all' || r.ruleset === ruleset), [rows, ruleset]);
  const a = useMemo(() => analyse(filtered), [filtered]);
  const byMode = useMemo(() => {
    const m = new Map<string, BjResultRow[]>();
    for (const r of filtered) m.set(r.mode, [...(m.get(r.mode) ?? []), r]);
    return [...m.entries()].map(([mode, rs]) => ({ mode, ...analyse(rs) }));
  }, [filtered]);
  const tourn = finals.filter((f) => f.mode === 'tournament' && f.players > 1);
  const duels = finals.filter((f) => f.mode === 'duel');

  return (
    <div className="felt min-h-full">
      <TopBar game="blackjack" />
      <main className="mx-auto max-w-5xl px-4 pt-4 pb-20">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="display text-5xl uppercase">
              Statistik{target !== me && <span className="text-gold-300"> · {targetName}</span>}
            </h1>
            <p className="tag mt-1 text-[11px] text-white/45">Nur Online-Runden · lokale Übungsrunden zählen nicht</p>
          </div>
          <div className="flex gap-1 rounded-lg bg-black/25 p-0.5" role="radiogroup" aria-label="Regelsatz">
            {(['all', 'freundlich', 'casino'] as const).map((r) => (
              <button
                key={r}
                role="radio"
                aria-checked={ruleset === r}
                onClick={() => setRuleset(r)}
                className={`tag rounded-md px-2.5 py-1 text-[10px] ${ruleset === r ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
              >
                {r === 'all' ? 'Alle' : RULESET_LABEL[r]}
              </button>
            ))}
          </div>
        </div>

        {/* Spieler wählen: alle, die schon online Blackjack gespielt haben */}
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
        ) : a.rounds === 0 && a.bankerRounds === 0 ? (
          <p className="py-10 text-white/55">
            {target === me ? 'Noch keine Online-Runden' : `${targetName} hat noch keine Online-Runden`}{ruleset !== 'all' ? ` im Regelsatz ${RULESET_LABEL[ruleset]}` : ''}.{' '}
            <Link to="/blackjack" className={arrowLink}>
              Tisch eröffnen →
            </Link>
          </p>
        ) : (
          <>
            {/* ---------- Kopfzahlen ---------- */}
            <section className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/[0.08] py-8 sm:grid-cols-4">
              <Kpi label="Chips gewonnen" value={signed(a.net)} cls={tone(a.net)} big />
              <Kpi label="Rendite je Einsatz" value={`${a.roi > 0 ? '+' : ''}${a.roi.toFixed(1).replace('.', ',')} %`} cls={tone(a.roi)} big />
              <Kpi label="Runden" value={de(a.rounds)} sub={`${de(a.hands)} Hände`} big />
              <Kpi label="Strategie" value={pct(a.decisions - a.mistakes, a.decisions)} sub={`${de(a.mistakes)} Abweichungen`} big />
            </section>

            {/* ---------- Verlauf ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="01">Chipverlauf · Gewinn kumuliert</SectionLabel>
              <ChipCurve rows={filtered.filter((r) => !r.banker)} />
            </section>

            {/* ---------- Hände ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="02">Hände</SectionLabel>
              <ResultBar wins={a.wins} pushes={a.pushes} losses={a.losses} />
              <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                <Kpi label="Blackjacks" value={de(a.blackjacks)} sub={pct(a.blackjacks, a.hands)} />
                <Kpi label="Überkauft" value={de(a.busts)} sub={pct(a.busts, a.hands)} />
                <Kpi label="Bank überkauft" value={de(a.dealerBust)} sub={pct(a.dealerBust, a.rounds)} />
                <Kpi label="Charlies" value={de(a.charlies)} />
                <Kpi label="Verdoppelt" value={de(a.doubled)} sub={`${pct(a.doubledWon, a.doubled)} gewonnen`} />
                <Kpi label="Geteilt" value={de(a.split)} sub={`${pct(a.splitWon, a.split)} gewonnen`} />
                <Kpi label="Aufgegeben" value={de(a.surrenders)} sub={pct(a.surrenders, a.hands)} />
                <Kpi label="Ø Einsatz" value={de(a.avgBet)} sub={`${de(a.wagered)} gesamt`} />
              </div>
            </section>

            {/* ---------- Rekorde ---------- */}
            <section className="border-t border-white/[0.08] py-8">
              <SectionLabel n="03">Rekorde</SectionLabel>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                <Kpi label="Größter Gewinn" value={signed(a.biggestWin)} cls={tone(a.biggestWin)} />
                <Kpi label="Größter Verlust" value={signed(a.biggestLoss)} cls={tone(a.biggestLoss)} />
                <Kpi label="Längste Glückssträhne" value={`${a.bestStreak} Runden`} />
                <Kpi label="Längste Pechsträhne" value={`${a.worstStreak} Runden`} />
                <Kpi label="Turniere gewonnen" value={`${tourn.filter((f) => f.rank === 1).length} / ${tourn.length}`} />
                <Kpi label="Duelle gewonnen" value={`${duels.filter((f) => f.rank === 1).length} / ${duels.length}`} />
                <Kpi label="Runden als Bank" value={de(a.bankerRounds)} />
                <Kpi label="Ergebnis als Bank" value={signed(a.bankerNet)} cls={tone(a.bankerNet)} />
              </div>
            </section>

            {/* ---------- Nach Modus ---------- */}
            {byMode.length > 0 && (
              <section className="border-t border-white/[0.08] py-8">
                <SectionLabel n="04">Nach Spielmodus</SectionLabel>
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-white/15 text-white/55">
                      <th className="py-2 text-left font-medium">Modus</th>
                      <th className="px-2 py-2 text-right font-medium">Runden</th>
                      <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Siegquote</th>
                      <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Strategie</th>
                      <th className="py-2 text-right font-medium">Gewinn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byMode.map((m) => (
                      <tr key={m.mode} className="border-b border-white/5">
                        <td className="py-2">{MODE_LABEL[m.mode as BjMode] ?? m.mode}</td>
                        <td className="px-2 py-2 text-right text-white/70">{de(m.rounds)}</td>
                        <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{pct(m.wins, m.wins + m.losses + m.pushes)}</td>
                        <td className="hidden px-2 py-2 text-right text-white/70 sm:table-cell">{pct(m.decisions - m.mistakes, m.decisions)}</td>
                        <td className={`py-2 text-right font-semibold ${tone(m.net + m.bankerNet)}`}>{signed(m.net + m.bankerNet)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </>
        )}

        {/* ---------- Season ---------- */}
        <section className="border-t border-white/[0.08] py-8">
          <SectionLabel n="05">Season</SectionLabel>
          <SeasonBoard game="blackjack" me={me} />
        </section>

        {/* ---------- Global ---------- */}
        <section className="border-t border-white/[0.08] py-8">
          <SectionLabel
            n="06"
            action={
              <Link to="/blackjack/erfolge" className={arrowLink}>
                Erfolge →
              </Link>
            }
          >
            Rangliste · Allzeit · meiste Chips gewonnen
          </SectionLabel>
          {leaders === null ? (
            <p className="tag text-[11px] text-white/40">Lädt …</p>
          ) : leaders.length === 0 ? (
            <p className="text-white/50">Noch niemand hat online gespielt.</p>
          ) : (
            <Leaderboard rows={leaders.slice(0, 25)} me={me} onPick={pick} selected={target} />
          )}
        </section>
      </main>
    </div>
  );
}

export function Kpi({ label, value, sub, cls = '', big }: { label: string; value: string; sub?: string; cls?: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="tag text-[10px] text-white/45">{label}</div>
      <div className={`mt-1 font-semibold tabular-nums ${big ? 'display text-4xl' : 'text-xl'} ${cls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-white/45 tabular-nums">{sub}</div>}
    </div>
  );
}

/** Gewonnen / Unentschieden / Verloren als ein gestapelter Balken mit Beschriftung */
function ResultBar({ wins, pushes, losses }: { wins: number; pushes: number; losses: number }) {
  const total = wins + pushes + losses || 1;
  const parts = [
    { k: 'Gewonnen', n: wins, c: 'var(--color-gold-400)' },
    { k: 'Unentschieden', n: pushes, c: 'rgba(255,255,255,0.35)' },
    { k: 'Verloren', n: losses, c: 'var(--color-kontra)' },
  ];
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded" role="img" aria-label={parts.map((p) => `${p.k} ${p.n}`).join(', ')}>
        {parts.map((p) => p.n > 0 && <div key={p.k} title={`${p.k}: ${p.n} (${pct(p.n, total)})`} style={{ width: `${(p.n / total) * 100}%`, background: p.c }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/65">
        {parts.map((p) => (
          <span key={p.k} className="inline-flex items-center gap-1.5 tabular-nums">
            <span className="size-2 rounded-sm" style={{ background: p.c }} />
            {p.k} {de(p.n)} · {pct(p.n, total)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Kumulierter Gewinn über alle Runden; Linie mit Nulllinie, Fadenkreuz und Tooltip */
export function ChipCurve({ rows, unit = 'Runde', units = 'Runden' }: { rows: { id: number; delta: number; created_at: string }[]; unit?: string; units?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const pts = useMemo(() => {
    let sum = 0;
    return [...rows]
      .sort((x, y) => x.created_at.localeCompare(y.created_at) || x.id - y.id)
      .map((r) => ({ v: (sum += r.delta), d: r.delta, at: r.created_at }));
  }, [rows]);
  if (pts.length < 2) return <p className="text-sm text-white/50">Ab zwei {units} gibt es hier eine Kurve.</p>;
  const W = 800;
  const H = 220;
  const P = { l: 52, r: 12, t: 12, b: 24 };
  const vs = [0, ...pts.map((p) => p.v)];
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const span = hi - lo || 1;
  const x = (i: number) => P.l + (i / (pts.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / span) * (H - P.t - P.b);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const ticks = [hi, 0, lo].filter((v, i, arr) => arr.indexOf(v) === i);
  const last = pts[pts.length - 1];
  const h = hover !== null ? pts[hover] : null;

  function move(e: React.PointerEvent) {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (pts.length - 1));
    setHover(Math.max(0, Math.min(pts.length - 1, i)));
  }

  return (
    <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none"
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Chipverlauf über ${pts.length} ${units}, Endstand ${signed(last.v)}`}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="white" strokeOpacity={v === 0 ? 0.3 : 0.08} strokeDasharray={v === 0 ? undefined : '3 4'} />
            <text x={P.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="white" fillOpacity="0.5">
              {signed(v)}
            </text>
          </g>
        ))}
        <text x={P.l} y={H - 6} fontSize="11" fill="white" fillOpacity="0.45">
          {unit} 1
        </text>
        <text x={W - P.r} y={H - 6} fontSize="11" textAnchor="end" fill="white" fillOpacity="0.45">
          {unit} {pts.length}
        </text>
        <path d={d} fill="none" stroke="var(--color-gold-400)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {h && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="white" strokeOpacity="0.3" />
            <circle cx={x(hover)} cy={y(h.v)} r="5" fill="var(--color-gold-300)" stroke="var(--color-felt-900)" strokeWidth="2" />
          </>
        )}
        {!h && <circle cx={x(pts.length - 1)} cy={y(last.v)} r="4" fill="var(--color-gold-300)" stroke="var(--color-felt-900)" strokeWidth="2" />}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 rounded-md border border-white/15 bg-black/80 px-2.5 py-1.5 text-xs tabular-nums shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > pts.length / 2 ? '-105%' : '5%'})` }}
        >
          <div className="text-white/55">{unit} {hover + 1} · {new Date(h.at).toLocaleDateString('de-DE')}</div>
          <div className="font-semibold">Gesamt {signed(h.v)}</div>
          <div className={tone(h.d)}>{unit} {signed(h.d)}</div>
        </div>
      )}
    </div>
  );
}
