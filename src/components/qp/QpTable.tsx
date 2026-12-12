import {
  blindsAt,
  fmtAnswer,
  legalOf,
  potSize,
  type QpAction,
  type QpRoundRecord,
  type QpSeat,
  type QpState,
  ROUNDS_PER_LEVEL,
  SPEED_LABEL,
  STAGE_LABEL,
  standings,
  TURN_MS,
} from '@quizpoker';
import { Check, HelpCircle, Lightbulb, Lock, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { keyLabel, matches, REACT_ACTIONS, useKeys } from '../../lib/keybinds';
import { getPrefs } from '../../lib/prefs';
import { REACTION_KINDS, type ReactionKind, type ShownReaction } from '../../lib/reactions';
import { sound } from '../../lib/sound';
import { Seat } from '../Seat';
import { SectionLabel } from '../SectionLabel';
import type { BjPlayer } from '../bj/BjTable';

// Quiz-Poker-Tisch: oben die Frage mit Hinweisen und Antwort, darunter die Kameras aller Spieler
// (Coins, „Im Pot“, Haken für abgegebene Tipps), unten Tipp-Eingabe bzw. Setzen.

export type QpPlayer = BjPlayer;

const fmt = (n: number) => n.toLocaleString('de-DE');
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '±0');
const pctErr = (e: number) => (e === 0 ? 'exakt' : e < 0.001 ? '< 0,1 %' : `${(e * 100).toLocaleString('de-DE', { maximumFractionDigits: e < 0.1 ? 1 : 0 })} % daneben`);
const LAST_LABEL: Record<string, string> = {
  fold: 'Fold',
  check: 'Check',
  call: 'Call',
  raise: 'Raise',
  allin: 'All-in',
  sb: 'Small Blind',
  bb: 'Big Blind',
};

/** Deutsche und englische Schreibweisen: „1.234,5“, „1234.5“, „1 234“, „2,5 Mio“ */
export function parseGuess(raw: string): number | null {
  let t = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  let mult = 1;
  const m = /(mrd|milliarden?|mio|millionen?|tsd|tausend|k)\.?$/.exec(t);
  if (m) {
    mult = m[1].startsWith('mrd') || m[1].startsWith('milliard') ? 1e9 : m[1].startsWith('mio') || m[1].startsWith('million') ? 1e6 : 1e3;
    t = t.slice(0, m.index);
  }
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^-?\d*\.?\d+$/.test(t)) return null;
  const v = Number(t) * mult;
  return Number.isFinite(v) ? v : null;
}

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

export function QpTable({
  state,
  me,
  players,
  plate,
  busy,
  onAct,
  onGuess,
  lead,
  lobby,
  overScreen,
  sheetAction,
  overlay,
  reactions,
}: {
  state: QpState;
  me: string;
  players: Map<string, QpPlayer>;
  /** Ohne Kameras: flache Namensschilder */
  plate: boolean;
  busy: boolean;
  onAct: (a: QpAction) => void;
  onGuess: (value: number) => void;
  /** Aufdecken und nächste Frage: darf ich das (Gastgeber), wer macht es sonst, was passiert */
  lead?: { mine: boolean; host: string; run: (k: 'reveal' | 'next') => void };
  lobby?: ReactNode;
  overScreen?: ReactNode;
  sheetAction?: ReactNode;
  overlay?: ReactNode;
  reactions?: {
    shown: Record<string, ShownReaction>;
    send: (k: ReactionKind) => void;
    sendSound?: (idx: number) => void;
  };
}) {
  const vp = useViewport();
  const keyOf = useKeys();
  const mySeat = state.seats.findIndex((x) => x.uid === me);
  const mine = mySeat >= 0 ? state.seats[mySeat] : null;
  const legal = mySeat >= 0 && state.phase === 'bet' ? legalOf(state, mySeat) : null;
  const myTurn = !!legal;
  const live = state.phase === 'guess' || state.phase === 'bet' || state.phase === 'reveal';
  const now = useNow(live);
  const pot = potSize(state);
  const [sb, bb] = blindsAt(state.level, state.settings.startCoins);
  const last: QpRoundRecord | undefined = state.phase === 'done' || state.phase === 'over' ? state.history[state.history.length - 1] : undefined;
  const lastRound = last && last.round === state.round ? last : undefined;
  const nameOf = (uid: string) => players.get(uid)?.name ?? (uid === me ? 'Du' : 'Ehemalig');

  // ---- Tipp ----
  const [draft, setDraft] = useState('');
  const parsed = parseGuess(draft);
  useEffect(() => setDraft(''), [state.round]);
  const canGuess = state.phase === 'guess' && !!mine && !mine.out;
  const submitGuess = (e?: FormEvent) => {
    e?.preventDefault();
    if (parsed === null || busy || !canGuess) return;
    sound.card();
    onGuess(parsed);
    setDraft('');
  };
  const guessLeft = state.phase === 'guess' ? Math.max(0, state.guessSince + state.settings.guessSeconds * 1000 - now) : null;

  // ---- Erhöhen ----
  const [raiseTo, setRaiseTo] = useState(0);
  useEffect(() => {
    if (legal) setRaiseTo(legal.minTo);
  }, [legal?.minTo, legal?.maxTo, state.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const clampRaise = (v: number) => (legal ? Math.max(legal.minTo, Math.min(legal.maxTo, Math.round(v))) : v);
  const presets: [string, number][] = legal
    ? [
        ['½ Pot', state.currentBet + legal.toCall + Math.round((pot + legal.toCall) / 2)],
        ['Pot', state.currentBet + legal.toCall + pot],
        ['3 BB', bb * 3],
      ]
    : [];

  const play = (a: QpAction) => {
    if (!legal || busy) return;
    if (a.type === 'raise' || a.type === 'call') sound.chips();
    onAct(a);
  };
  const callOrCheck = () => play(legal?.canCheck ? { type: 'check' } : { type: 'call' });
  const raise = (to = raiseTo) => legal?.canRaise && play({ type: 'raise', to: clampRaise(to) });

  // Tastatur (nicht während der Tipp-Eingabe)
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
      if (lead?.mine && !busy && (e.code === 'Enter' || e.code === 'NumpadEnter') && (state.phase === 'reveal' || state.phase === 'done')) {
        e.preventDefault();
        lead.run(state.phase === 'reveal' ? 'reveal' : 'next');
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
  const prev = useRef({
    round: state.round,
    stage: state.stage,
    myTurn,
    pot,
    history: state.history.length,
    phase: state.phase,
  });
  useEffect(() => {
    const p = prev.current;
    if (state.round !== p.round && state.phase === 'guess') sound.deal(4);
    else if (state.stage > p.stage && state.round === p.round) sound.card();
    else if (pot > p.pot && state.round === p.round) sound.chips();
    if (myTurn && !p.myTurn) sound.turn();
    if (state.history.length > p.history && state.history.length) {
      const rec = state.history[state.history.length - 1];
      const m = rec.seats.find((x) => x.uid === me);
      if (m && m.won > 0) {
        sound.chips();
        setTimeout(() => (m.error === 0 ? sound.jackpot() : sound.win()), 250);
      }
    }
    if (state.phase === 'over' && p.phase !== 'over' && mine?.place === 1) setTimeout(() => sound.jackpot(), 600);
    prev.current = {
      round: state.round,
      stage: state.stage,
      myTurn,
      pot,
      history: state.history.length,
      phase: state.phase,
    };
  }, [state.round, state.stage, myTurn, pot, state.history.length, state.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Plätze ----
  const n = state.seats.length;
  const order = mySeat >= 0 ? [...state.seats.keys()].map((k) => (mySeat + k) % n) : [...state.seats.keys()];
  const md = vp.w >= 768;
  const turnUid = state.turn !== null && state.phase === 'bet' ? state.seats[state.turn].uid : null;
  const turnLeft = turnUid ? Math.max(0, TURN_MS - (now - state.turnSince)) : null;
  const sbSeat = live ? blindSeats(state) : null;
  const cols = md ? Math.min(4, n) : 2;

  const seatNode = (i: number) => {
    const x = state.seats[i];
    const p = players.get(x.uid);
    const rec = lastRound?.seats.find((y) => y.uid === x.uid);
    const won = rec && rec.won > 0 ? rec.won : undefined;
    const isTurn = turnUid === x.uid;
    // Nach der Auflösung sieht jeder alle Tipps, auch von denen, die ausgestiegen sind
    const showGuess = !!rec && rec.guess !== null;
    const ownGuess = x.uid === me && x.guess !== null && (state.phase === 'guess' || state.phase === 'bet');
    const inPot = live || state.phase === 'done' ? x.committed : 0;
    const folded = x.folded && !x.out && (live || state.phase === 'done');
    const role = sbSeat ? (sbSeat.button === i ? 'D' : sbSeat.sb === i ? 'SB' : sbSeat.bb === i ? 'BB' : null) : null;
    return (
      <div key={x.uid} className={`relative transition-[filter,opacity] duration-500 ${x.out ? 'opacity-75 grayscale-[70%]' : folded ? 'opacity-60' : ''}`}>
        <Seat
          name={nameOf(x.uid)}
          stream={p?.stream}
          isMe={x.uid === me}
          videoOff={p?.videoOff}
          isTurn={isTurn}
          online={p?.online}
          connecting={p?.connecting}
          title={p?.title}
          badges={p?.badges}
          frame={(p?.frame ?? null) as never}
          crown={p?.crown}
          avatar={p?.avatar}
          avatarColor={p?.avatarColor}
          profileId={p?.profileId}
          plate={plate}
          compact={!md}
          status={
            x.out ? (
              x.place ? `Platz ${x.place}` : 'raus'
            ) : (
              <span className="inline-flex flex-wrap items-center gap-x-2">
                <span>
                  {fmt(x.chips)} Coins{x.allIn ? ' · All-in' : folded ? ' · Fold' : ''}
                  {x.away ? ' · abwesend' : ''}
                </span>
                {inPot > 0 && (
                  <motion.span key={inPot} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="inline-flex items-center gap-1 text-gold-300">
                    <ChipIcon /> Im Pot {fmt(inPot)}
                  </motion.span>
                )}
              </span>
            )
          }
          reaction={reactions?.shown[x.uid]}
        />
        {/* Oben rechts: getippt */}
        {live && !x.out && !x.folded && (
          <div
            className={`absolute top-1.5 right-1.5 z-30 flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold shadow-card ${x.guessed ? 'bg-emerald-500/90 text-white' : 'bg-black/60 text-white/60'}`}
            title={x.guessed ? 'Hat getippt' : 'Tippt noch …'}
          >
            {x.guessed ? <Check className="size-3" /> : <span className="size-1.5 animate-pulse rounded-full bg-white/70" />}
            {md && (x.guessed ? (ownGuess ? fmtAnswer(x.guess!, '') : 'getippt') : 'tippt …')}
          </div>
        )}
        {/* Aufgedeckter Tipp */}
        {showGuess && (
          <motion.div
            key={`g${lastRound?.round}`}
            initial={{ opacity: 0, scale: 0.7, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className={`absolute top-1.5 right-1.5 z-30 rounded-lg px-2 py-0.5 text-right shadow-card ring-1 ${rec!.best ? 'bg-gold-400 text-felt-950 ring-gold-200' : 'bg-black/75 text-white ring-white/15'}`}
          >
            <div className="text-xs font-bold tabular-nums">{fmtAnswer(rec!.guess!, '')}</div>
            <div className="text-[9px] opacity-80">
              {pctErr(rec!.error ?? 0)}
              {rec!.folded ? ' · ausgestiegen' : ''}
            </div>
          </motion.div>
        )}
        {/* Rolle und letzte Aktion oben links */}
        {(role || (x.last && live && x.last.kind !== 'sb' && x.last.kind !== 'bb')) && !x.out && (
          <div className="absolute top-1.5 left-1.5 z-30 flex items-center gap-1">
            {role && (
              <span
                className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[9px] font-black shadow-card ${role === 'D' ? 'bg-white text-felt-950' : 'bg-black/70 text-white/80 ring-1 ring-white/20'}`}
              >
                {role}
              </span>
            )}
            {x.last && live && x.last.kind !== 'sb' && x.last.kind !== 'bb' && (
              <span
                className={`tag rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] ${x.last.kind === 'fold' ? 'text-white/50' : x.last.kind === 'raise' || x.last.kind === 'allin' ? 'text-gold-300' : 'text-white/80'}`}
              >
                {LAST_LABEL[x.last.kind]}
              </span>
            )}
          </div>
        )}
        {won !== undefined && (
          <motion.div
            key={`w${lastRound?.round}`}
            initial={{ opacity: 0, y: 6, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="tag absolute -top-3 left-1/2 z-40 -translate-x-1/2 rounded-full bg-gold-400 px-2 py-0.5 text-[10px] whitespace-nowrap text-felt-950 shadow-card"
          >
            +{fmt(won)}
          </motion.div>
        )}
        {/* Ausgeschieden */}
        {x.out && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-30 -translate-y-1/2 -rotate-3 bg-black/70 py-1 text-center text-[11px] font-bold tracking-[0.2em] text-white/85 uppercase ring-1 ring-white/10">
            Raus{x.place ? ` · Platz ${x.place}` : ''}
          </div>
        )}
      </div>
    );
  };

  // ---- Sitzordnung: du unten, die anderen im Uhrzeigersinn links hoch und rechts runter ----
  const wide = vp.w >= 1024;
  const others = order.slice(1);
  const half = Math.min(3, Math.ceil(others.length / 2));
  const leftSeats = others.slice(0, half).reverse();
  const rightSeats = others.slice(half, half + 3);
  const bottomSeats = [order[0], ...others.slice(half + 3)];
  // Seitenkameras so groß, dass drei übereinander auf den Bildschirm passen
  const sideW = Math.round(Math.max(170, Math.min(340, ((vp.h - 130) / 3 - 34) * (4 / 3))));
  const bottomW = Math.round(sideW * 0.8);
  const feltH = Math.round(Math.max(120, Math.min(210, vp.h - 740)));
  /** Wo die Chips eines Spielers auf dem Tisch liegen (Prozent), passend zu seiner Kamera */
  const chipSpots = new Map<number, [number, number]>();
  if (wide) {
    leftSeats.forEach((i, k) => chipSpots.set(i, [9, 22 + (56 * (k + 0.5)) / leftSeats.length]));
    rightSeats.forEach((i, k) => chipSpots.set(i, [91, 22 + (56 * (k + 0.5)) / rightSeats.length]));
    bottomSeats.forEach((i, k) => chipSpots.set(i, [50 + (k - (bottomSeats.length - 1) / 2) * 18, 80]));
  } else {
    order.forEach((i, k) => {
      const a = Math.PI / 2 + (k * 2 * Math.PI) / order.length;
      chipSpots.set(i, [50 + 40 * Math.cos(a), 50 + 34 * Math.sin(a)]);
    });
  }
  const felt = live || state.phase === 'done' ? (
    <PokerFelt state={state} spots={chipSpots} lastRound={lastRound} nameOf={nameOf} height={wide ? feltH : 150} bb={bb} />
  ) : null;

  const infoBar = state.phase !== 'lobby' && (
    <div className="grid grid-cols-2 items-center gap-x-4 gap-y-1 rounded-2xl bg-black/40 px-4 py-2 shadow-card ring-1 ring-gold-400/25 sm:grid-cols-4">
      <Info
        label={state.settings.end === 'questions' ? 'Frage' : 'Runde'}
        value={state.settings.end === 'questions' ? `${state.round}/${state.settings.questions}` : String(state.round)}
      />
      <Info label="Pot" value={fmt(lastRound ? lastRound.pots.reduce((n, p) => n + p.amount, 0) : pot)} gold />
      <Info label="Einsatz" value={fmt(state.currentBet)} />
      <Info label="Blinds" value={`${fmt(sb)} / ${fmt(bb)}`} />
    </div>
  );

  const center =
    state.phase === 'lobby' ? (
      <LobbyIntro />
    ) : state.phase === 'over' ? (
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="panel p-6 text-center">
        <Trophy className="mx-auto size-8 text-gold-300" />
        <div className="display mt-2 text-3xl text-gold-300 uppercase sm:text-4xl">{standings(state)[0] ? `${nameOf(standings(state)[0].uid)} gewinnt` : 'Spiel vorbei'}</div>
        <div className="tag mt-1 text-[10px] text-white/55">
          {state.round} Fragen · {mine?.place ? `du wirst ${mine.place}.` : ''}
        </div>
      </motion.div>
    ) : (
      state.question && <QuestionCard state={state} lastRound={lastRound} me={me} nameOf={nameOf} myGuess={mine?.guess ?? null} />
    );

  const timers = (
    <>
      {guessLeft !== null && (
        <div className="flex w-full max-w-md items-center gap-2" title={`Noch ${Math.ceil(guessLeft / 1000)} s zum Tippen`}>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full transition-[width] duration-200 ${guessLeft < 10_000 ? 'bg-kontra' : 'bg-gold-400'}`}
              style={{ width: `${(guessLeft / (state.settings.guessSeconds * 1000)) * 100}%` }}
            />
          </div>
          <span className="tag w-8 text-right text-[10px] text-white/55 tabular-nums">{Math.ceil(guessLeft / 1000)}s</span>
        </div>
      )}
      {turnLeft !== null && turnUid && (
        <div className="flex w-full max-w-md items-center gap-2" title={`${nameOf(turnUid)}: noch ${Math.ceil(turnLeft / 1000)} s`}>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full transition-[width] duration-200 ${turnUid === me ? 'bg-gold-400' : 'bg-white/40'}`} style={{ width: `${(turnLeft / TURN_MS) * 100}%` }} />
          </div>
          <span className="tag w-8 text-right text-[10px] text-white/55 tabular-nums">{Math.ceil(turnLeft / 1000)}s</span>
        </div>
      )}
    </>
  );

  const controls = (
    <div className="panel flex min-h-[72px] w-full flex-wrap items-center justify-center gap-2 p-3 sm:gap-3">
      {state.phase === 'lobby' ? (
        lobby
      ) : state.phase === 'over' ? (
        overScreen
      ) : canGuess ? (
        <form onSubmit={submitGuess} className="flex w-full flex-wrap items-center justify-center gap-2">
          <label className="sr-only" htmlFor="qp-guess">
            Dein Tipp
          </label>
          <div className="relative w-full max-w-xs">
            <input
              id="qp-guess"
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={mine?.guessed ? 'Tipp ändern …' : 'Dein Tipp …'}
              className="w-full rounded-lg bg-black/40 px-3 py-2.5 pr-16 text-lg font-semibold tabular-nums text-white ring-1 ring-white/15 outline-none placeholder:text-white/30 focus:ring-gold-300"
            />
            {state.question?.unit && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-white/45">{state.question.unit}</span>}
          </div>
          <button className="btn-primary min-w-28" disabled={busy || parsed === null}>
            {mine?.guessed ? 'Ändern' : 'Tippen'}
          </button>
          <span className="w-full text-center text-xs text-white/50">
            {draft && parsed === null
              ? 'Bitte eine Zahl eingeben, z. B. 1.250 oder 2,5 Mio.'
              : draft && parsed !== null
                ? `= ${fmtAnswer(parsed, state.question?.unit)}`
                : mine?.guessed
                  ? `Dein Tipp: ${fmtAnswer(mine.guess ?? 0, state.question?.unit)} · warte auf die anderen …`
                  : 'Geheim tippen – danach wird gesetzt. Wer nicht tippt, ist in dieser Runde raus.'}
          </span>
        </form>
      ) : (state.phase === 'reveal' || state.phase === 'done') && lead ? (
        lead.mine ? (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-white/60">{state.phase === 'reveal' ? 'Setzrunde vorbei.' : 'Frage aufgelöst.'}</span>
            <button className="btn-primary min-w-44 gap-2" disabled={busy} onClick={() => lead.run(state.phase === 'reveal' ? 'reveal' : 'next')}>
              {state.phase === 'reveal' ? `${STAGE_LABEL[Math.min(3, state.stage + 1)]} aufdecken` : 'Nächste Frage'}
              <kbd className="hidden rounded border border-current/30 px-1 text-[10px] opacity-60 sm:inline">Enter</kbd>
            </button>
          </div>
        ) : (
          <span className="text-center text-sm text-white/65">
            {state.phase === 'reveal'
              ? `Warte auf ${lead.host}: ${STAGE_LABEL[Math.min(3, state.stage + 1)]} wird gleich aufgedeckt …`
              : `Warte auf ${lead.host}: gleich kommt die nächste Frage …`}
          </span>
        )
      ) : legal ? (
        <>
          <button className="btn-secondary min-w-20 gap-2" disabled={busy} onClick={() => play({ type: 'fold' })}>
            Fold <Kbd code={keyOf('pk.fold')[0]} />
          </button>
          <button className="btn-primary min-w-28 gap-2" disabled={busy} onClick={callOrCheck}>
            {legal.canCheck ? 'Check' : legal.toCall >= mine!.chips ? `All-in ${fmt(legal.toCall)}` : `Call ${fmt(legal.toCall)}`} <Kbd code={keyOf('pk.call')[0]} />
          </button>
          {legal.canRaise && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={legal.minTo}
                    max={legal.maxTo}
                    step={Math.max(1, Math.round(bb / 2))}
                    value={raiseTo}
                    onChange={(e) => setRaiseTo(clampRaise(Number(e.target.value)))}
                    className="w-32 accent-[#d9b45a] sm:w-40"
                    aria-label="Erhöhen auf"
                  />
                  <input
                    type="number"
                    min={legal.minTo}
                    max={legal.maxTo}
                    step={Math.max(1, Math.round(bb / 2))}
                    value={raiseTo}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                    onBlur={() => setRaiseTo(clampRaise(raiseTo))}
                    className="w-24 rounded-md bg-black/40 px-2 py-1 text-sm font-semibold tabular-nums text-white ring-1 ring-white/15 outline-none focus:ring-gold-300"
                    aria-label="Betrag"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {presets.map(([label, v]) => (
                    <button
                      key={label}
                      className="tag rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-white/60 hover:text-white"
                      onClick={() => setRaiseTo(clampRaise(v))}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    className="tag rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-white/60 hover:text-white"
                    onClick={() => setRaiseTo(legal.maxTo)}
                    title={keyLabel(keyOf('pk.allin')[0] ?? '')}
                  >
                    All-in
                  </button>
                </div>
              </div>
              <button className="btn-primary min-w-32 gap-2" disabled={busy} onClick={() => raise()}>
                {clampRaise(raiseTo) >= legal.maxTo ? 'All-in' : state.currentBet === 0 ? 'Setzen' : 'Erhöhen auf'} {fmt(clampRaise(raiseTo))} <Kbd code={keyOf('pk.raise')[0]} />
              </button>
            </div>
          )}
        </>
      ) : (
        <span className="text-center text-sm text-white/65">
          {mine?.out
            ? `Ausgeschieden${mine.place ? ` · Platz ${mine.place}` : ''} – du kannst weiter zuschauen.`
            : state.phase === 'guess'
              ? 'Es wird getippt …'
              : state.phase === 'done'
                ? 'Gleich kommt die nächste Frage …'
                : turnUid
                  ? mine?.folded
                    ? `Du bist ausgestiegen · ${nameOf(turnUid)} ist dran …`
                    : `${nameOf(turnUid)} ist dran …`
                  : 'Die Tipps werden aufgedeckt …'}
        </span>
      )}
    </div>
  );

  const sideSeat = (i: number) => (
    <div key={i} style={{ width: bottomSeats.includes(i) ? bottomW : sideW }}>
      {seatNode(i)}
    </div>
  );

  return (
    <div className="felt relative isolate flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_360px] 2xl:overflow-hidden">
      {wide ? (
        // Großer Bildschirm: Kameras links, rechts und unten um den Tisch, in der Mitte Frage, Hinweise und Antwort
        <section className="relative grid min-h-full shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] gap-4 p-3 xl:gap-6 2xl:min-h-0 2xl:overflow-x-hidden 2xl:overflow-y-auto" aria-label="Tisch">
          {/* Kameras in die Ecken, in der Mitte Frage, Tisch und Bedienung */}
          <div className="flex flex-col justify-between gap-3">{leftSeats.map(sideSeat)}</div>
          <div className="flex min-w-0 flex-col items-center gap-2.5">
            <div className="w-full max-w-3xl">{infoBar}</div>
            <div className="w-full max-w-3xl">{center}</div>
            {felt && <div className="my-auto w-full max-w-3xl py-1">{felt}</div>}
            {timers}
            <div className="w-full max-w-3xl">{controls}</div>
            <div className="flex flex-wrap items-end justify-center gap-5">{bottomSeats.map(sideSeat)}</div>
          </div>
          <div className="flex flex-col justify-between gap-3">{rightSeats.map(sideSeat)}</div>
          {overlay}
        </section>
      ) : (
        <section className="relative flex shrink-0 flex-col" aria-label="Tisch">
          <div className="mx-3 mt-3 md:mx-6">{infoBar}</div>
          <div className="mx-auto mt-4 w-full max-w-3xl px-3">{center}</div>
          {felt && <div className="mx-auto mt-4 w-full max-w-3xl px-3">{felt}</div>}
          <div className="mx-auto mt-5 grid w-full max-w-5xl gap-x-3 gap-y-5 px-3 md:px-6" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {order.map((i) => seatNode(i))}
          </div>
          {overlay}
          <div className="sticky bottom-0 z-40 mx-auto mt-auto flex w-full max-w-3xl flex-col items-center gap-2 px-3 pt-5 pb-3">
            {timers}
            {controls}
          </div>
        </section>
      )}

      <aside className="flex min-h-0 flex-col border-t border-white/[0.06] bg-felt-900/60 p-4 sm:p-5 2xl:border-t-0 2xl:border-l">
        <SectionLabel n="01" action={sheetAction}>
          Spielstand
        </SectionLabel>
        <Scoreboard state={state} me={me} nameOf={nameOf} />
      </aside>
    </div>
  );
}

const CHIP_COLORS = ['#c0392b', '#1f5fa8', '#1e8449', '#1b1b1b', '#7d3c98', '#d4ac0d'];

/** Ein Chipstapel: je mehr Coins, desto höher */
function ChipStack({ amount, bb, big }: { amount: number; bb: number; big?: boolean }) {
  const n = Math.max(1, Math.min(big ? 10 : 7, Math.round(Math.log2(amount / Math.max(1, bb) + 1)) + 1));
  const w = big ? 34 : 26;
  const h = big ? 12 : 10;
  return (
    <div className="relative" style={{ width: w, height: h + (n - 1) * 3.5 }} aria-hidden>
      {Array.from({ length: n }, (_, k) => (
        <span
          key={k}
          className="absolute left-0 rounded-[50%] border-2 border-dashed border-white/75 shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
          style={{ bottom: k * 3.5, width: w, height: h, background: CHIP_COLORS[k % CHIP_COLORS.length] }}
        />
      ))}
    </div>
  );
}

/** Pokertisch in der Mitte: vor jedem Spieler seine Chips im Pot, in der Mitte der Pot */
function PokerFelt({
  state,
  spots,
  lastRound,
  nameOf,
  height,
  bb,
}: {
  state: QpState;
  spots: Map<number, [number, number]>;
  lastRound: QpRoundRecord | undefined;
  nameOf: (uid: string) => string;
  height: number;
  bb: number;
}) {
  const done = state.phase === 'done' && lastRound;
  const pot = done ? lastRound.pots.reduce((n, p) => n + p.amount, 0) : potSize(state);
  const winners = done ? [...new Set(lastRound.pots.flatMap((p) => p.winners))] : [];
  return (
    <div
      className="relative mx-auto w-full overflow-hidden rounded-[999px] border-[7px] border-[#5a3a20] shadow-[inset_0_0_50px_rgba(0,0,0,0.65),0_12px_30px_rgba(0,0,0,0.45)]"
      style={{ height, background: 'radial-gradient(ellipse at center, #1f7a4d 0%, #135a37 55%, #0b3a23 100%)' }}
    >
      <div className="pointer-events-none absolute inset-3 rounded-[999px] ring-1 ring-gold-300/20" />
      {/* Pot */}
      <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
        {pot > 0 && <ChipStack amount={pot} bb={bb} big />}
        <motion.div key={pot} initial={{ scale: 1.2 }} animate={{ scale: 1 }} className="rounded-full bg-black/55 px-3 py-0.5 text-center ring-1 ring-gold-400/30">
          <span className="tag mr-1.5 text-[9px] text-white/50">Pot</span>
          <span className="display text-lg text-gold-300 tabular-nums">{fmt(pot)}</span>
        </motion.div>
        {done && winners.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="tag text-[10px] whitespace-nowrap text-white/80">
            → {winners.map(nameOf).join(' & ')}
          </motion.div>
        )}
      </div>
      {/* Einsätze der Spieler */}
      {!done &&
        state.seats.map((x, i) => {
          const at = spots.get(i);
          if (!at || x.committed <= 0) return null;
          return (
            <motion.div
              key={x.uid}
              layout
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: x.folded ? 0.55 : 1, scale: 1 }}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
              style={{ left: `${at[0]}%`, top: `${at[1]}%` }}
              title={`${nameOf(x.uid)}: ${fmt(x.committed)} im Pot`}
            >
              <ChipStack amount={x.committed} bb={bb} />
              <span className="rounded bg-black/55 px-1 text-[10px] font-semibold text-white/90 tabular-nums">{fmt(x.committed)}</span>
            </motion.div>
          );
        })}
    </div>
  );
}

/** Button, Small und Big Blind der laufenden Runde */
function blindSeats(s: QpState): { button: number; sb: number; bb: number } | null {
  const n = s.seats.length;
  const next = (from: number) => {
    for (let k = 1; k <= n; k++) if (!s.seats[(from + k) % n].out) return (from + k) % n;
    return from;
  };
  // Wie in der Engine: zu zweit ist der Button Small Blind
  const alive = s.seats.filter((x) => !x.out).length;
  const sb = alive === 2 ? s.button : next(s.button);
  return { button: s.button, sb, bb: next(sb) };
}

function Info({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="flex items-baseline justify-center gap-2">
      <span className="tag text-[10px] text-white/45">{label}</span>
      <motion.span key={value} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className={`display text-2xl tabular-nums ${gold ? 'text-gold-300' : 'text-white'}`}>
        {value}
      </motion.span>
    </div>
  );
}

function Kbd({ code }: { code?: string }) {
  if (!code) return null;
  return <kbd className="hidden rounded border border-current/30 px-1 text-[10px] opacity-60 sm:inline">{keyLabel(code)}</kbd>;
}

function ChipIcon() {
  return <span className="inline-block size-2.5 rounded-full border-2 border-dashed border-white/70" style={{ background: '#c0392b' }} />;
}

function LobbyIntro() {
  return (
    <div className="panel p-5 text-center">
      <HelpCircle className="mx-auto size-7 text-gold-300" />
      <h2 className="display mt-2 text-2xl text-white uppercase">Quiz-Poker</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-white/65">
        Jede Runde eine Schätzfrage: alle tippen geheim, dann wird gesetzt wie beim Poker. Nach jedem Hinweis und nach der Auflösung gibt es eine neue Setzrunde. Wer am Ende am
        nächsten dran ist, gewinnt den Pot – bluffen ausdrücklich erlaubt.
      </p>
    </div>
  );
}

function QuestionCard({
  state,
  lastRound,
  me,
  nameOf,
  myGuess,
}: {
  state: QpState;
  lastRound: QpRoundRecord | undefined;
  me: string;
  nameOf: (uid: string) => string;
  myGuess: number | null;
}) {
  const q = state.question!;
  const rows: { label: string; text: string | null; answer?: boolean; wait: string }[] = [
    { label: 'Hinweis 1', text: q.hints[0] ?? null, wait: 'nach der ersten Setzrunde' },
    { label: 'Hinweis 2', text: q.hints[1] ?? null, wait: 'nach der zweiten Setzrunde' },
    { label: 'Antwort', text: q.answer !== null ? fmtAnswer(q.answer, q.unit) : null, answer: true, wait: 'vor der letzten Setzrunde' },
  ];
  return (
    <motion.div key={q.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-2">
      <div className="relative rounded-2xl bg-felt-950/80 px-5 py-4 text-center shadow-card ring-1 ring-gold-400/30 sm:px-8">
        <div className="flex items-center justify-center gap-2">
          <span className="tag rounded-full bg-gold-400/15 px-2 py-0.5 text-[10px] text-gold-200">{q.category || 'Frage'}</span>
          <span className="tag text-[10px] text-white/40">{state.phase === 'guess' ? 'Jetzt tippen' : STAGE_LABEL[state.stage]}</span>
        </div>
        <h2 className="mt-2 text-xl leading-snug font-bold text-white sm:text-2xl xl:text-3xl">{q.text}</h2>
        {myGuess !== null && (state.phase === 'guess' || state.phase === 'bet') && (
          <p className="mt-2 text-sm text-white/65">
            Dein Tipp: <b className="text-white tabular-nums">{fmtAnswer(myGuess, q.unit)}</b>
          </p>
        )}
      </div>

      <div className="flex items-center gap-3 px-2" aria-hidden>
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-gold-400/50" />
        <span className="tag text-[11px] tracking-[0.3em] text-gold-300">♠ Hinweise &amp; Antwort ♠</span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-gold-400/50" />
      </div>

      <div className="flex flex-col gap-1.5">
        {rows.map((r, i) => (
          <div
            key={r.label}
            className={`relative flex min-h-10 items-center justify-center overflow-hidden rounded-xl px-4 py-2 text-center ring-1 ${
              r.text
                ? r.answer
                  ? 'bg-gold-400 text-felt-950 ring-gold-200'
                  : 'bg-white/[0.08] text-white ring-white/15'
                : i % 2
                  ? 'bg-black/35 ring-white/[0.06]'
                  : 'bg-kontra/15 ring-kontra/20'
            }`}
          >
            <AnimatePresence mode="wait">
              {r.text ? (
                <motion.span key="t" initial={{ opacity: 0, rotateX: 90 }} animate={{ opacity: 1, rotateX: 0 }} className="flex items-center gap-2">
                  {r.answer ? (
                    <>
                      <span className="tag text-[10px] opacity-70">Antwort</span>
                      <span className="text-xl font-black tabular-nums">{r.text}</span>
                    </>
                  ) : (
                    <>
                      <Lightbulb className="size-4 shrink-0 text-gold-300" />
                      <span className="text-sm sm:text-base">{r.text}</span>
                    </>
                  )}
                </motion.span>
              ) : (
                <span key="l" className="flex items-center gap-2 rounded-full bg-black/45 px-3 py-1 ring-1 ring-white/10" title={`Kommt ${r.wait}`}>
                  <Lock className="size-3.5 text-white/60" />
                  <span className="tag text-[10px] text-white/75">{r.label}</span>
                </span>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
      {lastRound && <RoundHeadline record={lastRound} me={me} nameOf={nameOf} />}
      {q.source && <p className="text-center text-[11px] text-white/35">Quelle: {q.source}</p>}
    </motion.div>
  );
}

function RoundHeadline({ record, me, nameOf }: { record: QpRoundRecord; me: string; nameOf: (uid: string) => string }) {
  const mine = record.seats.find((x) => x.uid === me);
  const total = record.pots.reduce((n, p) => n + p.amount, 0);
  const winners = [...new Set(record.pots.flatMap((p) => p.winners))];
  const iWon = !!mine && mine.won > 0;
  const text = winners.length === 1 ? (winners[0] === me ? 'Du gewinnst' : `${nameOf(winners[0])} gewinnt`) : `Geteilt: ${winners.map(nameOf).join(', ')}`;
  const best = record.seats.filter((x) => x.shown && x.best);
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 border-t border-white/10 pt-3 text-center">
      <div className={`display text-2xl uppercase sm:text-3xl ${iWon ? 'text-gold-300' : 'text-white/85'}`}>
        {text} {fmt(total)}
      </div>
      <div className="tag mt-0.5 text-[10px] text-white/60">
        {record.showdown ? (best.length ? `am nächsten: ${best.map((x) => nameOf(x.uid)).join(', ')}` : '') : 'alle anderen sind ausgestiegen'}
        {mine && mine.delta !== 0 ? ` · du ${signed(mine.delta)}` : ''}
      </div>
    </motion.div>
  );
}

/** Spielstand: Coins und Plätze, Verlauf der Fragen */
function Scoreboard({ state, me, nameOf }: { state: QpState; me: string; nameOf: (uid: string) => string }) {
  const mine = state.seats.find((x) => x.uid === me);
  const per = ROUNDS_PER_LEVEL[state.settings.speed];
  const nextIn = state.round ? per - ((state.round - 1) % per) - 1 : per;
  const [nsb, nbb] = blindsAt(state.level + 1, state.settings.startCoins);
  const ranking = [...state.seats].sort((a, b) => (a.out === b.out ? b.chips + b.committed - (a.chips + a.committed) : a.out ? 1 : -1) || (a.place ?? 99) - (b.place ?? 99));
  const rows = [...state.history].reverse();
  const myDelta = mine ? mine.chips + (state.phase === 'bet' || state.phase === 'guess' ? mine.committed : 0) - state.settings.startCoins : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="tag text-[10px] text-white/45">Coins</div>
          <motion.div key={mine?.chips} initial={{ scale: 1.15, color: '#f6dc8c' }} animate={{ scale: 1, color: '#ffffff' }} className="display origin-left text-5xl tabular-nums">
            {mine ? fmt(mine.chips) : '–'}
          </motion.div>
        </div>
        <div className="text-right">
          <div className="tag text-[10px] text-white/45">
            {state.settings.end === 'questions' ? `${state.settings.questions} Fragen` : 'K.-o.'} · {SPEED_LABEL[state.settings.speed]}
          </div>
          <div className={`text-lg font-bold tabular-nums ${myDelta > 0 ? 'text-gold-300' : myDelta < 0 ? 'text-kontra' : 'text-white/70'}`}>{signed(myDelta)}</div>
        </div>
      </div>

      {state.phase !== 'lobby' && state.phase !== 'over' && (
        <p className="mt-2 text-[11px] text-white/45">
          Blinds steigen in {nextIn + 1} {nextIn ? 'Fragen' : 'Frage'} auf {fmt(nsb)}/{fmt(nbb)}
        </p>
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
          <p className="px-1 text-sm text-white/50">{state.phase === 'lobby' ? 'Das Spiel hat noch nicht begonnen.' : 'Noch keine Frage aufgelöst.'}</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => {
              const x = r.seats.find((y) => y.uid === me);
              const w = [...new Set(r.pots.flatMap((p) => p.winners))];
              return (
                <motion.li
                  key={r.round}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-lg bg-black/20 px-3 py-2 text-sm ring-1 ring-white/[0.05]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-[12px] text-white/60">
                      <span className="text-white/35 tabular-nums">{r.round}. </span>
                      {r.question.text}
                    </span>
                    <span className={`shrink-0 font-semibold tabular-nums ${!x ? 'text-white/25' : x.delta > 0 ? 'text-gold-300' : x.delta < 0 ? 'text-kontra' : 'text-white/50'}`}>
                      {x ? signed(x.delta) : '–'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-semibold text-white/85 tabular-nums">{fmtAnswer(r.question.answer, r.question.unit)}</span>
                    <span className="truncate text-white/55">
                      {w.map(nameOf).join(', ')} · {fmt(r.pots.reduce((n, p) => n + p.amount, 0))}
                    </span>
                  </div>
                  {x?.guess !== null && x?.guess !== undefined && (
                    <div className="mt-0.5 text-[11px] text-white/40">
                      Dein Tipp {fmtAnswer(x.guess, '')} · {pctErr(x.error ?? 0)}
                    </div>
                  )}
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export type { QpSeat };
