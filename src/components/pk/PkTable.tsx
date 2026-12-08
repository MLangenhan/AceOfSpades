import {
  advise,
  blindsAt,
  describe,
  equity,
  evaluate,
  HANDS_PER_LEVEL,
  HIDDEN,
  legalOf,
  outs,
  type PkAction,
  type PkCard,
  type PkHandRecord,
  type PkSeat,
  type PkState,
  pkBotName,
  potSize,
  preflopStrength,
  SPEED_LABEL,
  standings,
  startingHand,
  STREET_LABEL,
  type Street,
  TURN_MS,
} from '@poker';
import { Lightbulb, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { keyLabel, matches, REACT_ACTIONS, useKeys } from '../../lib/keybinds';
import { getPrefs, usePrefs } from '../../lib/prefs';
import { REACTION_KINDS, type ReactionKind, type ShownReaction } from '../../lib/reactions';
import { sound } from '../../lib/sound';
import { PlayingCard } from '../PlayingCard';
import { Seat } from '../Seat';
import { SectionLabel } from '../SectionLabel';
import type { BjPlayer } from '../bj/BjTable';

// Pokertisch im Look von Doppelkopf und Blackjack: ovaler Filz, die Plätze im Kreis darum,
// ich unten in der Mitte. Wird lokal (gegen Bots im Browser) und online benutzt.

export type PkPlayer = BjPlayer;

const fmt = (n: number) => n.toLocaleString('de-DE');
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '±0');
const pct = (x: number) => `${Math.round(x * 100)} %`;
const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river'];
const isStreet = (p: string): p is Street => (STREETS as string[]).includes(p);

const LAST_LABEL: Record<string, string> = { fold: 'Fold', check: 'Check', call: 'Call', raise: 'Raise', allin: 'All-in', sb: 'Small Blind', bb: 'Big Blind' };


function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

function useNow(active: boolean, every = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [active, every]);
  return now;
}

export function PkTable({
  state,
  me,
  players,
  plate,
  busy,
  onAct,
  lobby,
  overScreen,
  sheetAction,
  overlay,
  reactions,
}: {
  state: PkState;
  me: string;
  players: Map<string, PkPlayer>;
  /** Ohne Kameras: flache Namensschilder */
  plate: boolean;
  busy: boolean;
  onAct: (a: PkAction) => void;
  /** Inhalt der Steuerleiste in der Lobby (Einstellungen, Start) */
  lobby?: ReactNode;
  /** Steuerleiste nach dem Turnier (Neues Turnier …) */
  overScreen?: ReactNode;
  sheetAction?: ReactNode;
  overlay?: ReactNode;
  reactions?: { shown: Record<string, ShownReaction>; send: (k: ReactionKind) => void; sendSound?: (idx: number) => void };
}) {
  const vp = useViewport();
  const [prefs] = usePrefs();
  const keyOf = useKeys();
  const mySeat = state.seats.findIndex((x) => x.uid === me);
  const mine = mySeat >= 0 ? state.seats[mySeat] : null;
  const legal = mySeat >= 0 ? legalOf(state, mySeat) : null;
  const myTurn = !!legal;
  const playing = isStreet(state.phase);
  const now = useNow(playing);
  const pot = potSize(state);
  const [sb, bb] = blindsAt(state.level);
  const last: PkHandRecord | undefined = state.phase === 'done' || state.phase === 'over' ? state.history[state.history.length - 1] : undefined;
  const lastHand = last && last.hand === state.hand ? last : undefined;

  const nameOf = (uid: string) => players.get(uid)?.name ?? (uid.startsWith('bot-') ? pkBotName(uid) : uid === me ? 'Du' : 'Ehemalig');

  // ---- Trainer: Blatt, Gewinnchance, Pot Odds ----
  const hole = mine && mine.cards.length === 2 && !mine.cards.includes(HIDDEN) ? mine.cards : null;
  const inHand = !!hole && !!mine && !mine.folded && !mine.out && playing;
  const opponents = state.seats.filter((x) => x.uid !== me && !x.out && !x.folded).length;
  const trainer = prefs.pkTrainer && inHand && opponents > 0;
  const eq = useMemo(
    () => (trainer && hole ? equity(hole, state.board, opponents, state.board.length >= 3 ? 1500 : 1000, Math.random).win : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trainer, hole?.join(), state.board.join(), opponents],
  );
  const handLabel = hole
    ? state.board.length >= 3
      ? describe(evaluate([...hole, ...state.board]))
      : `${startingHand(hole)} · Starthand ${Math.round(preflopStrength(hole) * 100)}/100`
    : null;
  const outsCount = hole && (state.board.length === 3 || state.board.length === 4) ? outs(hole, state.board) : 0;
  const tip = trainer && legal && eq !== null ? advise(eq, legal.toCall, pot, opponents, outsCount) : null;

  // ---- Erhöhen ----
  const [raiseTo, setRaiseTo] = useState(0);
  useEffect(() => {
    if (legal) setRaiseTo(legal.minTo);
  }, [legal?.minTo, legal?.maxTo, state.hand]); // eslint-disable-line react-hooks/exhaustive-deps
  const clampRaise = (v: number) => (legal ? Math.max(legal.minTo, Math.min(legal.maxTo, Math.round(v))) : v);
  const presets: [string, number][] = legal
    ? [
        ['½ Pot', state.currentBet + legal.toCall + Math.round((pot + legal.toCall) / 2)],
        ['Pot', state.currentBet + legal.toCall + pot],
        ['3 BB', bb * 3],
      ]
    : [];

  const play = (a: PkAction) => {
    if (!legal || busy) return;
    if (a.type === 'raise' || a.type === 'call') sound.chips();
    onAct(a);
  };
  const callOrCheck = () => play(legal?.canCheck ? { type: 'check' } : { type: 'call' });
  const raise = (to = raiseTo) => legal?.canRaise && play({ type: 'raise', to: clampRaise(to) });

  // Tastatur
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || el?.closest?.('input:not([type=range]), textarea, select, [contenteditable]')) return;
      const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
      const bound = digit ? getPrefs().soundHotkeys[(Number(digit[1]) + 9) % 10] : null;
      if (reactions && bound !== null && bound !== undefined) {
        reactions.sendSound?.(bound);
        return;
      }
      const r = REACT_ACTIONS.findIndex((a) => matches(e, a));
      if (reactions && r >= 0) {
        reactions.send(REACTION_KINDS[r]);
        return;
      }
      if (!legal) return;
      if (matches(e, 'pk.fold')) play({ type: 'fold' });
      else if (matches(e, 'pk.call')) callOrCheck();
      else if (matches(e, 'pk.raise')) raise();
      else if (matches(e, 'pk.allin')) raise(legal.maxTo);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  // ---- Töne ----
  const betSum = state.seats.reduce((n, x) => n + x.committed, 0);
  const prev = useRef({ hand: state.hand, board: state.board.length, myTurn, bets: betSum, history: state.history.length, phase: state.phase });
  useEffect(() => {
    const p = prev.current;
    if (state.hand !== p.hand && playing) sound.deal(Math.min(10, state.seats.filter((x) => !x.out).length * 2));
    else if (state.board.length > p.board) sound.card();
    else if (betSum > p.bets && state.hand === p.hand) sound.chips();
    if (myTurn && !p.myTurn) sound.turn();
    if (state.history.length > p.history && state.history.length) {
      const rec = state.history[state.history.length - 1];
      const mineRec = rec.seats.find((x) => x.uid === me);
      if (mineRec && mineRec.won > 0) {
        sound.chips();
        setTimeout(() => (mineRec.hand === 'royal' || mineRec.hand === 'straightFlush' || mineRec.hand === 'quads' ? sound.jackpot() : sound.win()), 250);
      }
    }
    if (state.phase === 'over' && p.phase !== 'over' && mine?.place === 1) setTimeout(() => sound.jackpot(), 600);
    prev.current = { hand: state.hand, board: state.board.length, myTurn, bets: betSum, history: state.history.length, phase: state.phase };
  }, [state.hand, state.board.length, myTurn, betSum, state.history.length, state.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Plätze im Kreis, ich unten ----
  const n = state.seats.length;
  const order = mySeat >= 0 ? [...state.seats.keys()].map((k) => (mySeat + k) % n) : [...state.seats.keys()];
  const md = vp.w >= 768;
  const lg = vp.w >= 1024;
  const seatW = md ? Math.round((lg ? 180 : 150) * (n > 6 ? 0.85 : 1)) : 84;
  const cardW = Math.round(md ? Math.max(44, Math.min(86, lg ? (vp.w - 360) * 0.07 : vp.w * 0.08, vp.h * 0.095)) : Math.min(48, (vp.w - 150) / 5.4));
  // Halbachsen der Sitz-Ellipse in Prozent der Tischfläche (Handy: schmaler, dafür höher)
  const rx = md ? 41 : 35;
  const ry = md ? 39 : 42;
  const posOf = (k: number) => {
    const a = Math.PI / 2 + (k / n) * Math.PI * 2;
    return { x: 50 + rx * Math.cos(a), y: 50 + ry * Math.sin(a), cos: Math.cos(a), sin: Math.sin(a) };
  };

  const turnUid = state.turn !== null && playing ? state.seats[state.turn].uid : null;
  const turnLeft = turnUid && !state.seats[state.turn!].bot ? Math.max(0, TURN_MS - (now - state.turnSince)) : null;
  const winners = new Map<string, number>();
  for (const x of lastHand?.seats ?? []) if (x.won > 0) winners.set(x.uid, x.won);

  /** Karten eines Platzes: eigene offen, beim Showdown gezeigte offen, sonst verdeckt */
  const cardsOf = (x: PkSeat): (PkCard | null)[] => {
    const rec = lastHand?.seats.find((y) => y.uid === x.uid);
    if (rec?.shown && rec.cards.length) return rec.cards;
    if (x.out) return [];
    if (x.folded) return [];
    if (!x.cards.length) return [];
    return x.cards.map((c) => (c === HIDDEN ? null : c));
  };

  const seatStatus = (x: PkSeat): string => {
    if (x.out) return x.place ? `Platz ${x.place}` : 'ausgeschieden';
    const parts = [`${fmt(x.chips)} Chips`];
    if (x.allIn) parts.push('All-in');
    else if (x.folded && playing) parts.push('Fold');
    if (x.away) parts.push('abwesend');
    return parts.join(' · ');
  };

  const seatNode = (i: number) => {
    const x = state.seats[i];
    const p = players.get(x.uid);
    const isTurn = turnUid === x.uid;
    const won = winners.get(x.uid);
    const tile = md ? (
      <Seat
        name={nameOf(x.uid)}
        stream={x.bot ? null : p?.stream}
        isMe={x.uid === me}
        videoOff={p?.videoOff}
        isTurn={isTurn}
        online={x.bot ? true : p?.online}
        connecting={p?.connecting}
        title={p?.title}
        badges={p?.badges}
        frame={(p?.frame ?? null) as never}
        crown={p?.crown}
        avatar={p?.avatar}
        avatarColor={p?.avatarColor ?? (x.bot ? '#7dd3fc' : undefined)}
        profileId={p?.profileId}
        plate={plate || x.bot}
        giphy={!x.bot}
        status={seatStatus(x)}
        reaction={reactions?.shown[x.uid]}
      />
    ) : (
      <div className={`rounded-lg px-1.5 py-1 text-center ring-1 ${isTurn ? 'bg-gold-400/20 ring-gold-300' : 'bg-black/45 ring-white/10'} ${x.out ? 'opacity-40' : ''}`}>
        <div className={`truncate text-[11px] font-semibold ${x.uid === me ? 'text-gold-300' : 'text-white'}`}>{nameOf(x.uid)}</div>
        <div className="truncate text-[10px] text-white/60 tabular-nums">{x.out ? (x.place ? `Platz ${x.place}` : 'raus') : fmt(x.chips)}</div>
      </div>
    );
    return (
      <div className={`relative transition-opacity ${x.folded && playing && !x.out ? 'opacity-60' : ''}`} style={{ width: seatW }}>
        {tile}
        {won !== undefined && (
          <motion.div
            key={`w${lastHand?.hand}`}
            initial={{ opacity: 0, y: 6, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="tag absolute -top-3 left-1/2 z-30 -translate-x-1/2 rounded-full bg-gold-400 px-2 py-0.5 text-[10px] whitespace-nowrap text-felt-950 shadow-card"
          >
            +{fmt(won)}
          </motion.div>
        )}
        {state.phase !== 'over' && state.allInEquity?.[x.uid] !== undefined && (
          <div className="tag absolute -top-3 right-1 z-30 rounded-full bg-black/70 px-2 py-0.5 text-[10px] text-gold-200 ring-1 ring-gold-400/40">{pct(state.allInEquity[x.uid])}</div>
        )}
      </div>
    );
  };

  return (
    <div className="felt relative isolate flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_380px]">
      {/* ---------- Tisch ---------- */}
      <section className="relative flex min-h-[640px] flex-col lg:min-h-0" aria-label="Tisch">
        <div className="relative mx-3 mt-3 min-h-[420px] flex-1 md:mx-6">
          <Mat />
          {/* Mitte: Board, Pot, Ergebnis */}
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 px-[18%]">
            <div className="tag flex items-center gap-3 text-[10px] text-white/45">
              {state.phase === 'lobby' ? 'Lobby' : state.phase === 'over' ? 'Turnier vorbei' : `Hand ${state.hand} · ${isStreet(state.phase) ? STREET_LABEL[state.phase] : 'Showdown'}`}
              {state.phase !== 'lobby' && state.phase !== 'over' && (
                <span>
                  Blinds {sb}/{bb}
                </span>
              )}
            </div>
            <Board cards={state.board} width={cardW} hand={state.hand} />
            <div className="h-14 text-center">
              <AnimatePresence mode="wait">
                {state.phase === 'over' ? (
                  <motion.div key="over" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}>
                    <div className="display text-3xl text-gold-300 uppercase sm:text-4xl">{standings(state)[0] ? `${nameOf(standings(state)[0].uid)} gewinnt` : 'Turnier vorbei'}</div>
                  </motion.div>
                ) : lastHand ? (
                  <motion.div key={`r${lastHand.hand}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <HandHeadline record={lastHand} me={me} nameOf={nameOf} />
                  </motion.div>
                ) : pot > 0 ? (
                  <motion.div key="pot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                    <span className="tag text-[10px] text-white/45">Pot</span>
                    <motion.span key={pot} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="flex items-center gap-1.5 text-2xl font-bold tabular-nums text-gold-300">
                      <ChipIcon /> {fmt(pot)}
                    </motion.span>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>

          {/* Einsätze und Dealer-Button vor den Plätzen */}
          {state.phase !== 'lobby' &&
            order.map((i, k) => {
              const x = state.seats[i];
              const p = posOf(k);
              const bx = 50 + rx * 0.58 * p.cos;
              const by = 50 + ry * 0.52 * p.sin;
              return (
                <div key={`b${x.uid}`} className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1" style={{ left: `${bx}%`, top: `${by}%` }}>
                  {state.button === i && !x.out && <span className="grid size-5 place-items-center rounded-full bg-white text-[10px] font-black text-felt-950 shadow-card">D</span>}
                  <AnimatePresence>
                    {x.bet > 0 && playing && (
                      <motion.span
                        key={`${state.hand}-${state.phase}`}
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.6 }}
                        className="flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold tabular-nums text-white"
                      >
                        <ChipIcon /> {fmt(x.bet)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {x.last && playing && x.last.kind !== 'sb' && x.last.kind !== 'bb' && (
                    <span className={`tag text-[9px] ${x.last.kind === 'fold' ? 'text-white/40' : x.last.kind === 'raise' || x.last.kind === 'allin' ? 'text-gold-300' : 'text-white/70'}`}>{LAST_LABEL[x.last.kind]}</span>
                  )}
                </div>
              );
            })}

          {/* Plätze */}
          {order.map((i, k) => {
            const x = state.seats[i];
            const p = posOf(k);
            const cards = cardsOf(x);
            const isMe = x.uid === me;
            const w = isMe ? cardW : Math.round(cardW * 0.62);
            return (
              <div
                key={x.uid}
                className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
                style={{ left: `${p.x}%`, top: `${p.y}%`, flexDirection: p.sin > 0.3 ? 'column-reverse' : 'column' }}
              >
                {seatNode(i)}
                {cards.length > 0 && <Hole cards={cards} width={w} hand={state.hand} highlight={winners.has(x.uid)} />}
              </div>
            );
          })}
          {overlay}
        </div>

        {/* Steuerung */}
        <div className="relative z-10 mx-auto mt-3 mb-3 flex w-full max-w-3xl flex-col items-center gap-2 px-3">
          {trainer && hole && (
            <Trainer handLabel={handLabel!} eq={eq} tip={tip} toCall={legal?.toCall ?? 0} pot={pot} outsCount={outsCount} opponents={opponents} />
          )}
          {turnLeft !== null && turnUid && (
            <div className="h-1 w-full max-w-md overflow-hidden rounded-full bg-white/10" title={`${nameOf(turnUid)}: noch ${Math.ceil(turnLeft / 1000)} s`}>
              <div className={`h-full transition-[width] duration-200 ${turnUid === me ? 'bg-gold-400' : 'bg-white/40'}`} style={{ width: `${(turnLeft / TURN_MS) * 100}%` }} />
            </div>
          )}
          <div className="panel flex min-h-[72px] w-full flex-wrap items-center justify-center gap-2 p-3 sm:gap-3">
            {state.phase === 'lobby' ? (
              lobby
            ) : state.phase === 'over' ? (
              overScreen
            ) : legal ? (
              <>
                <button
                  className={`btn-secondary min-w-20 gap-2 ${tip?.advice === 'fold' ? 'ring-2 ring-gold-300 ring-offset-2 ring-offset-felt-800' : ''}`}
                  disabled={busy}
                  onClick={() => play({ type: 'fold' })}
                >
                  Fold <Kbd code={keyOf('pk.fold')[0]} />
                </button>
                <button
                  className={`btn-primary min-w-28 gap-2 ${tip && (tip.advice === 'call' || tip.advice === 'check') ? 'ring-2 ring-gold-300 ring-offset-2 ring-offset-felt-800' : ''}`}
                  disabled={busy}
                  onClick={callOrCheck}
                >
                  {legal.canCheck ? 'Check' : legal.toCall >= mine!.chips ? `All-in ${fmt(legal.toCall)}` : `Call ${fmt(legal.toCall)}`} <Kbd code={keyOf('pk.call')[0]} />
                </button>
                {legal.canRaise && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <div className="flex flex-col gap-1">
                      <input
                        type="range"
                        min={legal.minTo}
                        max={legal.maxTo}
                        step={Math.max(1, Math.round(bb / 2))}
                        value={raiseTo}
                        onChange={(e) => setRaiseTo(clampRaise(Number(e.target.value)))}
                        className="w-36 accent-[#d9b45a] sm:w-44"
                        aria-label="Erhöhen auf"
                      />
                      <div className="flex gap-1">
                        {presets.map(([label, v]) => (
                          <button key={label} className="tag rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-white/60 hover:text-white" onClick={() => setRaiseTo(clampRaise(v))}>
                            {label}
                          </button>
                        ))}
                        <button className="tag rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-white/60 hover:text-white" onClick={() => setRaiseTo(legal.maxTo)} title={keyLabel(keyOf('pk.allin')[0] ?? '')}>
                          All-in
                        </button>
                      </div>
                    </div>
                    <button
                      className={`btn-primary min-w-32 gap-2 ${tip?.advice === 'raise' ? 'ring-2 ring-gold-300 ring-offset-2 ring-offset-felt-800' : ''}`}
                      disabled={busy}
                      onClick={() => raise()}
                    >
                      {raiseTo >= legal.maxTo ? 'All-in' : state.currentBet === 0 ? 'Setzen' : 'Erhöhen auf'} {fmt(raiseTo)} <Kbd code={keyOf('pk.raise')[0]} />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <span className="text-sm text-white/65">
                {mine?.out
                  ? `Ausgeschieden${mine.place ? ` · Platz ${mine.place}` : ''} – du kannst weiter zuschauen.`
                  : state.phase === 'done'
                    ? 'Gleich kommt die nächste Hand …'
                    : turnUid
                      ? mine?.folded
                        ? `Du bist ausgestiegen · ${nameOf(turnUid)} ist dran …`
                        : `${nameOf(turnUid)} ist dran …`
                      : 'Die Karten werden aufgedeckt …'}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* ---------- Spielstand: ganz rechts ---------- */}
      <aside className="flex min-h-0 flex-col border-white/[0.06] bg-felt-900/60 p-4 sm:p-5 lg:border-l">
        <SectionLabel n="01" action={sheetAction}>
          Spielstand
        </SectionLabel>
        <Scoreboard state={state} me={me} nameOf={nameOf} />
      </aside>
    </div>
  );
}

function Kbd({ code }: { code?: string }) {
  if (!code) return null;
  return <kbd className="hidden rounded border border-current/30 px-1 text-[10px] opacity-60 sm:inline">{keyLabel(code)}</kbd>;
}

function ChipIcon() {
  return <span className="inline-block size-3 rounded-full border-2 border-dashed border-white/70" style={{ background: '#c0392b' }} />;
}

function HandHeadline({ record, me, nameOf }: { record: PkHandRecord; me: string; nameOf: (uid: string) => string }) {
  const mine = record.seats.find((x) => x.uid === me);
  const total = record.pots.reduce((n, p) => n + p.amount, 0);
  const winners = [...new Set(record.pots.flatMap((p) => p.winners))];
  const best = record.seats.find((x) => winners.includes(x.uid) && x.handName);
  const iWon = !!mine && mine.won > 0;
  const text = winners.length === 1 ? (winners[0] === me ? 'Du gewinnst' : `${nameOf(winners[0])} gewinnt`) : `Split: ${winners.map(nameOf).join(', ')}`;
  return (
    <>
      <div className={`display text-2xl uppercase sm:text-3xl ${iWon ? 'text-gold-300' : 'text-white/85'}`}>
        {text} {fmt(total)}
      </div>
      <div className="tag mt-0.5 text-[10px] text-white/60">
        {best?.handName ?? (record.showdown ? '' : 'alle anderen sind ausgestiegen')}
        {mine && mine.delta !== 0 ? ` · du ${signed(mine.delta)}` : ''}
      </div>
    </>
  );
}

/** Ovaler Filz */
function Mat() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-[7%] inset-y-[10%]">
      <div
        className="absolute inset-0 rounded-[50%]"
        style={{
          background: 'radial-gradient(ellipse at 50% 38%, var(--mat-1) 0%, var(--mat-2) 48%, var(--mat-3) 78%, var(--mat-4) 100%)',
          boxShadow: 'inset 0 2px 40px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(217,180,90,0.28), 0 0 0 10px rgba(40,22,10,0.85), 0 0 0 12px rgba(217,180,90,0.25), 0 30px 80px -24px rgba(0,0,0,0.7)',
        }}
      />
      <div className="absolute inset-[7%] rounded-[50%] border border-dashed border-gold-400/15" />
    </div>
  );
}

/** Gemeinschaftskarten: fünf Plätze, neue Karten fliegen herein */
function Board({ cards, width, hand }: { cards: PkCard[]; width: number; hand: number }) {
  return (
    <div className="flex gap-1.5 sm:gap-2" aria-label="Gemeinschaftskarten">
      {[0, 1, 2, 3, 4].map((i) => {
        const c = cards[i];
        return (
          <div key={i} className="rounded-[6px] border border-dashed border-white/15" style={{ width, height: width * 1.4 }}>
            <AnimatePresence>
              {c && (
                <motion.div
                  key={`${hand}-${c}`}
                  initial={{ y: -40, rotateY: 90, opacity: 0 }}
                  animate={{ y: 0, rotateY: 0, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: i < 3 ? i * 0.12 : 0, type: 'spring', stiffness: 260, damping: 24 }}
                >
                  <PlayingCard card={c as never} width={width} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

function Hole({ cards, width, hand, highlight }: { cards: (PkCard | null)[]; width: number; hand: number; highlight: boolean }) {
  return (
    <div className={`flex rounded-lg ${highlight ? 'shadow-[0_0_0_1.5px_rgba(232,205,133,0.8),0_0_30px_2px_rgba(217,180,90,0.35)]' : ''}`} style={{ paddingRight: width * 0.45 }}>
      {cards.map((c, i) => (
        <motion.div
          key={`${hand}-${i}-${c ?? 'x'}`}
          initial={{ y: -30, opacity: 0, rotate: -8 }}
          animate={{ y: 0, opacity: 1, rotate: i ? 5 : -4 }}
          transition={{ delay: i * 0.08, type: 'spring', stiffness: 260, damping: 24 }}
          style={{ marginRight: -width * 0.45 }}
        >
          <PlayingCard card={(c ?? null) as never} back={!c} width={width} />
        </motion.div>
      ))}
    </div>
  );
}

function Trainer({
  handLabel,
  eq,
  tip,
  toCall,
  pot,
  outsCount,
  opponents,
}: {
  handLabel: string;
  eq: number | null;
  tip: ReturnType<typeof advise> | null;
  toCall: number;
  pot: number;
  outsCount: number;
  opponents: number;
}) {
  const ADV: Record<string, string> = { fold: 'Fold', check: 'Check', call: 'Mitgehen', raise: 'Setzen/Erhöhen' };
  return (
    <div className="w-full rounded-xl bg-felt-950/80 p-3 text-left ring-1 ring-gold-400/30 backdrop-blur-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2 text-sm font-semibold text-gold-200">
          <Lightbulb className="size-4 shrink-0 text-gold-300" />
          {handLabel}
        </span>
        <span className="tag ml-auto flex flex-wrap gap-3 text-[10px] text-white/60">
          {eq !== null && (
            <span title={`Simuliert gegen ${opponents} zufällige Hände`}>
              Gewinnchance <b className="text-[12px] text-white">{pct(eq)}</b>
            </span>
          )}
          {toCall > 0 && (
            <span title="So viel Gewinnchance brauchst du, damit sich Mitgehen lohnt">
              Pot Odds <b className="text-[12px] text-white">{pct(toCall / (pot + toCall))}</b>
            </span>
          )}
          {outsCount > 0 && (
            <span title="Karten, die dein Blatt deutlich verbessern">
              Outs <b className="text-[12px] text-white">{outsCount}</b>
            </span>
          )}
        </span>
      </div>
      {tip && (
        <p className="mt-1.5 text-[13px] leading-snug text-white/80">
          <b className="text-gold-200">Trainer: {ADV[tip.advice]}.</b> {tip.reason}
          {toCall > 0 && <span className="text-white/45"> Erwartungswert fürs Mitgehen: {signed(Math.round(tip.evCall))} Chips.</span>}
        </p>
      )}
    </div>
  );
}

/** Spielstand: Blinds, Chips und Plätze, Verlauf der Hände */
function Scoreboard({ state, me, nameOf }: { state: PkState; me: string; nameOf: (uid: string) => string }) {
  const mine = state.seats.find((x) => x.uid === me);
  const [sb, bb] = blindsAt(state.level);
  const per = HANDS_PER_LEVEL[state.settings.speed];
  const nextIn = state.hand ? per - ((state.hand - 1) % per) - 1 : per;
  const [nsb, nbb] = blindsAt(state.level + 1);
  const ranking = [...state.seats].sort((a, b) => (a.out === b.out ? b.chips - a.chips : a.out ? 1 : -1) || (a.place ?? 99) - (b.place ?? 99));
  const rows = [...state.history].reverse();
  const myDelta = mine ? mine.chips - state.settings.startChips : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="tag text-[10px] text-white/45">Chips</div>
          <motion.div key={mine?.chips} initial={{ scale: 1.15, color: '#f6dc8c' }} animate={{ scale: 1, color: '#ffffff' }} className="display origin-left text-5xl tabular-nums">
            {mine ? fmt(mine.chips) : '–'}
          </motion.div>
        </div>
        <div className="text-right">
          <div className="tag text-[10px] text-white/45">
            Sit &amp; Go · {SPEED_LABEL[state.settings.speed]}
          </div>
          <div className={`text-lg font-bold tabular-nums ${myDelta > 0 ? 'text-gold-300' : myDelta < 0 ? 'text-kontra' : 'text-white/70'}`}>{signed(myDelta)}</div>
        </div>
      </div>

      {state.phase !== 'lobby' && (
        <dl className="mt-3 grid grid-cols-3 gap-2">
          <div>
            <dt className="tag text-[9px] text-white/40">Blinds</dt>
            <dd className="text-base font-semibold tabular-nums text-white/90">
              {sb}/{bb}
            </dd>
          </div>
          <div>
            <dt className="tag text-[9px] text-white/40">Level</dt>
            <dd className="text-base font-semibold tabular-nums text-white/90">{state.level + 1}</dd>
          </div>
          <div title={`Danach ${nsb}/${nbb}`}>
            <dt className="tag text-[9px] text-white/40">Erhöhung in</dt>
            <dd className="text-base font-semibold tabular-nums text-white/90">{state.phase === 'over' ? '–' : `${nextIn + 1} H.`}</dd>
          </div>
        </dl>
      )}

      <ol className="mt-3 space-y-1 text-sm">
        {ranking.map((x, i) => (
          <li key={x.uid} className={`flex items-center justify-between gap-2 ${x.uid === me ? 'text-gold-300' : x.out ? 'text-white/40' : 'text-white/80'}`}>
            <span className="flex min-w-0 items-center truncate">
              <span className="mr-2 w-5 text-white/35 tabular-nums">{x.place ?? i + 1}.</span>
              {x.place === 1 && <Trophy className="mr-1 size-3.5 text-gold-300" />}
              <span className="truncate">{nameOf(x.uid)}</span>
            </span>
            <span className="tabular-nums">{x.out ? 'raus' : fmt(x.chips)}</span>
          </li>
        ))}
      </ol>

      <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
        {!rows.length ? (
          <p className="px-1 text-sm text-white/50">{state.phase === 'lobby' ? 'Das Turnier hat noch nicht begonnen.' : 'Noch keine Hand fertig.'}</p>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-felt-900">
              <tr className="border-b border-white/15 text-white/60">
                <th className="w-8 py-1 text-left font-medium">#</th>
                <th className="px-1 py-1 text-left font-medium">Gewinner</th>
                <th className="px-1 py-1 text-right font-medium">Pot</th>
                <th className="py-1 text-right font-medium">Du</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const x = r.seats.find((y) => y.uid === me);
                const w = [...new Set(r.pots.flatMap((p) => p.winners))];
                const best = r.seats.find((y) => w.includes(y.uid) && y.handName);
                return (
                  <motion.tr key={r.hand} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="border-b border-white/5 last:border-0">
                    <td className="py-1 text-xs text-white/45">{r.hand}</td>
                    <td className="max-w-0 truncate px-1 py-1 text-white/80" title={best?.handName ?? undefined}>
                      {w.map(nameOf).join(', ')}
                      {best?.handName && <span className="text-[11px] text-white/40"> · {best.handName}</span>}
                    </td>
                    <td className="px-1 py-1 text-right text-white/70">{fmt(r.pots.reduce((n, p) => n + p.amount, 0))}</td>
                    <td className={`py-1 text-right font-semibold ${!x ? 'text-white/25' : x.delta > 0 ? 'text-gold-300' : x.delta < 0 ? 'text-kontra' : 'text-white/50'}`}>{x ? signed(x.delta) : '–'}</td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
