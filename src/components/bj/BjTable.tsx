import { type BindAction, keyLabel, matches, REACT_ACTIONS, useKeys } from '../../lib/keybinds';
import {
  ACTION_NAME,
  type BjAction,
  type BjCard,
  type BjHand,
  type BjRoundRecord,
  type BjState,
  bjStats,
  canBet,
  handValue,
  HIDDEN,
  legalActions,
  maxBetOf,
  MODE_LABEL,
  NUDGE_MS,
  recommend,
  RULESET_LABEL,
  standings,
  waitingFor,
  type HandResult,
} from '@blackjack';
import { Landmark, Lightbulb } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { bjMath, explainMove, fmtEv } from '../../lib/bjMath';
import { getPrefs, usePrefs } from '../../lib/prefs';
import { REACTION_KINDS, type ReactionKind, type ShownReaction } from '../../lib/reactions';
import { sound } from '../../lib/sound';
import { PlayingCard } from '../PlayingCard';
import { Seat } from '../Seat';
import { SectionLabel } from '../SectionLabel';

// Blackjack-Tisch im Doppelkopf-Look: Profilblöcke in den Ecken, ovale Matte, Spielstand am rechten Rand.
// Wird lokal (ein Platz gegen die Bank) und online (bis zu vier Plätze) benutzt.

export interface BjPlayer {
  uid: string;
  name: string;
  stream?: MediaStream | null;
  online?: boolean;
  connecting?: boolean;
  videoOff?: boolean;
  title?: string | null;
  badges?: string[];
  frame?: string | null;
  crown?: string[] | null;
  avatar?: string | null;
  avatarColor?: string | null;
  profileId?: string | null;
}

const CHIPS = [10, 25, 50, 100, 500] as const;
const CHIP_COLOR: Record<number, string> = { 10: '#e8e2d0', 25: '#3f8f5a', 50: '#c0392b', 100: '#1d1d22', 500: '#6b3fa0' };

export const RESULT: Record<HandResult, { label: string; tone: string }> = {
  blackjack: { label: 'Blackjack', tone: 'text-gold-300' },
  win: { label: 'Gewonnen', tone: 'text-emerald-300' },
  push: { label: 'Unentschieden', tone: 'text-white/70' },
  lose: { label: 'Verloren', tone: 'text-kontra' },
  bust: { label: 'Überkauft', tone: 'text-kontra' },
  surrender: { label: 'Aufgegeben', tone: 'text-white/60' },
};

const BJ_BIND: Record<BjAction, BindAction> = { hit: 'bj.hit', stand: 'bj.stand', double: 'bj.double', split: 'bj.split', surrender: 'bj.surrender' };
const ORDER: BjAction[] = ['hit', 'stand', 'double', 'split', 'surrender'];

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
const fmt = (n: number) => n.toLocaleString('de-DE');

type Corner = 'bl' | 'br' | 'tl' | 'tr';
const CORNER_CLASS: Record<Corner, string> = {
  bl: 'bottom-3 left-3',
  br: 'bottom-3 right-3',
  tl: 'top-3 left-3',
  tr: 'top-3 right-3',
};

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

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function BjTable({
  state,
  me,
  players,
  plate,
  isHost,
  busy,
  onBet,
  onAction,
  onDeal,
  onNudge,
  onReset,
  sheetAction,
  overlay,
  banner,
  reactions,
}: {
  state: BjState;
  me: string;
  players: Map<string, BjPlayer>;
  /** Ohne Kameras: flache Namensschilder */
  plate: boolean;
  isHost: boolean;
  busy: boolean;
  onBet: (amount: number) => void;
  onAction: (a: BjAction) => void;
  onDeal?: () => void;
  onNudge?: () => void;
  onReset?: () => void;
  /** Rechts oben im Spielstand, z. B. „Neuer Abend“ */
  sheetAction?: ReactNode;
  /** Über dem Tisch (z. B. Erfolgs-Banner) */
  overlay?: ReactNode;
  /** Über der Steuerung, z. B. Wartehinweis */
  banner?: ReactNode;
  /** Emotes und Soundboard wie bei Doppelkopf */
  reactions?: { shown: Record<string, ShownReaction>; send: (k: ReactionKind) => void; sendSound?: (idx: number) => void };
}) {
  const vp = useViewport();
  const [prefs] = usePrefs();
  const mySeat = state.seats.findIndex((x) => x.uid === me);
  const mine = mySeat >= 0 ? state.seats[mySeat] : null;
  const legal = mySeat >= 0 ? legalActions(state, mySeat) : [];
  const myTurn = legal.length > 0;
  const activeHand = myTurn && state.turn ? mine!.hands[state.turn.hand] : null;
  const tip = prefs.bjTrainer && activeHand ? recommend(activeHand.cards, state.dealer[0], state.rules, legal) : null;
  const math = useMemo(
    () => (tip && prefs.bjExplain && activeHand ? bjMath(activeHand.cards, state.dealer[0], state.rules, legal) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tip, prefs.bjExplain, activeHand?.cards.join(), state.dealer[0], legal.join()],
  );
  const solo = state.seats.length === 1;
  const keyOf = useKeys();
  const now = useNow(state.phase === 'playing');

  // ---- Einsatz (lokal gemerkt) ----
  const [bet, setBetState] = useState(() => {
    try {
      return Number(localStorage.getItem('bj:lastBet')) || 50;
    } catch {
      return 50;
    }
  });
  const setBet = (b: number) => {
    setBetState(b);
    try {
      localStorage.setItem('bj:lastBet', String(b));
    } catch {
      // egal
    }
  };
  const maxBet = mySeat >= 0 ? maxBetOf(state.phase === 'done' && state.settings.mode === 'duel' ? { ...state, banker: state.round % 2 } : state, mySeat) : 0;
  const betOk = mySeat >= 0 && canBet(state, mySeat, bet);
  const mayBet = mySeat >= 0 && (state.phase === 'done' || (state.phase === 'betting' && mine!.bet === null)) && canBet(state, mySeat, state.rules.minBet);
  useEffect(() => {
    if (mayBet && bet > maxBet && maxBet >= state.rules.minBet) setBet(maxBet);
  }, [mayBet, bet, maxBet, state.rules.minBet]);

  // ---- Trainer: Abweichung kurz anzeigen ----
  const [note, setNote] = useState<string | null>(null);
  const play = (a: BjAction) => {
    if (!legal.includes(a) || busy) return;
    if (tip && tip !== a) {
      setNote(`Basisstrategie: ${ACTION_NAME[tip]}`);
      setTimeout(() => setNote(null), 3500);
    }
    if (a === 'double' || a === 'split') sound.chips();
    onAction(a);
  };
  const placeBet = (amount: number) => {
    if (busy) return;
    if (amount > 0 && !canBet(state, mySeat, amount)) return;
    if (amount > 0) sound.chips();
    onBet(amount);
  };

  // Tastatur: H/S/D/T/A im Zug, Enter zum Setzen
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || el?.closest?.('input, textarea, select, [contenteditable]')) return;
      // Ziffern: Soundboard-Taste geht vor, dann die Reaktionen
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
      if (myTurn) {
        const a = ORDER.find((x) => matches(e, BJ_BIND[x]));
        if (a) play(a);
      } else if (matches(e, 'bj.bet') && mayBet && betOk) placeBet(bet);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  // ---- Töne: neue Runde, neue Karten ----
  const cardCount = state.dealer.length + state.seats.reduce((n, x) => n + x.hands.reduce((m, h) => m + h.cards.length, 0), 0);
  const prev = useRef({ round: state.round, cards: cardCount, myTurn });
  useEffect(() => {
    const p = prev.current;
    if (state.round !== p.round && state.phase !== 'betting') sound.deal(Math.min(10, cardCount));
    else if (cardCount > p.cards) sound.card();
    if (myTurn && !p.myTurn && !solo) sound.turn();
    prev.current = { round: state.round, cards: cardCount, myTurn };
  }, [state.round, state.phase, cardCount, myTurn, solo]);

  // ---- Töne: Auszahlung am Rundenende (Chips, bei Gewinn ein Jingle) ----
  const rounds = state.history.length;
  const prevRounds = useRef(rounds);
  useEffect(() => {
    if (rounds <= prevRounds.current) {
      prevRounds.current = rounds;
      return;
    }
    prevRounds.current = rounds;
    const rec = state.history[rounds - 1];
    const mineRec = rec?.seats.find((x) => x.uid === me);
    const delta = mineRec ? mineRec.delta : rec?.banker === me ? (rec.bankerDelta ?? 0) : 0;
    if (delta <= 0) return;
    sound.chips();
    if (mineRec?.hands.some((h) => h.result === 'blackjack')) setTimeout(() => sound.jackpot(), 250);
    else setTimeout(() => sound.win(), 250);
  }, [rounds, state.history, me]);

  // ---- Plätze: ich unten links, dann im Uhrzeigersinn ----
  const corners = useMemo(() => {
    const order = mySeat >= 0 ? [...state.seats.slice(mySeat), ...state.seats.slice(0, mySeat)] : state.seats;
    const slots: Corner[] = order.length === 2 ? ['bl', 'br'] : order.length === 3 ? ['bl', 'tl', 'br'] : ['bl', 'tl', 'tr', 'br'];
    return order.map((x, i) => ({ uid: x.uid, corner: slots[i] }));
  }, [state.seats, mySeat]);
  const spotOrder = useMemo(() => {
    const rank: Record<Corner, number> = { bl: 0, tl: 1, tr: 2, br: 3 };
    return [...corners].sort((a, b) => rank[a.corner] - rank[b.corner]).map((c) => c.uid);
  }, [corners]);

  const lg = vp.w >= 1024;
  const md = vp.w >= 768;
  const crowd = state.seats.length > 2 ? 0.72 : state.seats.length === 2 ? 0.86 : 1;
  const cardW = Math.round(Math.max(48, Math.min(104, (lg ? (vp.w - 360) * 0.1 : vp.w * 0.14) * crowd, vp.h * 0.11)));
  const seatW = lg ? Math.min(300, Math.max(220, (vp.w - 360) * 0.2)) : md ? 200 : 0;

  const nameOf = (uid: string) => players.get(uid)?.name ?? (uid === me ? 'Du' : 'Ehemalig');
  const bankerUid = state.banker !== null ? state.seats[state.banker]?.uid : null;
  const waiting = waitingFor(state).map((i) => state.seats[i].uid);
  const turnUid = state.turn ? state.seats[state.turn.seat].uid : null;
  const last = state.phase === 'done' || state.phase === 'over' ? state.history[state.history.length - 1] : undefined;
  const myLast = last?.seats.find((x) => x.uid === me);
  const stalled = !!turnUid && turnUid !== me && now - state.turnSince > NUDGE_MS;

  const seatStatus = (uid: string): string => {
    const i = state.seats.findIndex((x) => x.uid === uid);
    const x = state.seats[i];
    const parts = [`${fmt(x.chips)} Chips`];
    if (uid === bankerUid) parts.push('Bank');
    else if (state.phase === 'betting') parts.push(x.bet === null ? (waiting.includes(uid) ? 'setzt …' : 'pleite') : x.bet === 0 ? 'setzt aus' : `Einsatz ${x.bet}`);
    else if (x.hands.length) parts.push(`Einsatz ${x.hands.reduce((n, h) => n + h.bet, 0)}`);
    if (turnUid === uid) parts.push('ist dran');
    return parts.join(' · ');
  };

  const seatTile = (uid: string, compact = false) => {
    const p = players.get(uid);
    return (
      <Seat
        name={nameOf(uid)}
        stream={p?.stream}
        isMe={uid === me}
        videoOff={p?.videoOff}
        isTurn={turnUid === uid || (state.phase === 'betting' && waiting.includes(uid) && !solo)}
        online={p?.online}
        connecting={p?.connecting}
        compact={compact}
        title={p?.title}
        badges={p?.badges}
        frame={(p?.frame ?? null) as never}
        crown={p?.crown}
        avatar={p?.avatar}
        avatarColor={p?.avatarColor}
        profileId={compact ? null : p?.profileId}
        plate={plate && !compact}
        status={seatStatus(uid)}
        reaction={reactions?.shown[uid]}
      />
    );
  };

  const bankTile = (
    <Seat
      name="Bank"
      stream={null}
      plate
      media={<Landmark className="size-6 text-felt-950" />}
      giphy={false}
      avatarColor="#d9b45a"
      status={`${RULESET_LABEL[state.settings.ruleset]} · ${state.rules.dealerHitsSoft17 ? 'zieht auf Soft 17' : 'hält ab 17'}`}
    />
  );

  const dealerName = bankerUid ? `Bank · ${nameOf(bankerUid)}` : 'Bank';

  return (
    <div className="felt relative isolate flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_380px]">
      {/* ---------- Tisch ---------- */}
      <section className="relative flex min-h-[600px] flex-col lg:min-h-0" aria-label="Tisch">
        {/* Handy: Plätze als Leiste oben */}
        {!md && (
          <div className="flex gap-2 overflow-x-auto px-3 pt-3">
            {corners.map((c) => (
              <div key={c.uid} className="w-28 shrink-0">
                {seatTile(c.uid, true)}
              </div>
            ))}
          </div>
        )}

        <div className="relative flex flex-1 flex-col items-center justify-between px-3 pt-4 pb-3" style={md ? { paddingLeft: seatW + 24, paddingRight: seatW + 24 } : undefined}>
          <Mat />
          <Shoe state={state} />

          {/* Bank */}
          <div className="relative z-10 flex flex-col items-center gap-2 pt-2">
            <HandLabel name={dealerName} cards={state.dealer} final={state.holeRevealed} />
            <CardRow cards={state.dealer} width={cardW} dealer seats={spotOrder.length} />
          </div>

          {/* Mitte: Ergebnis, Hinweise */}
          <div className="relative z-10 grid min-h-20 place-items-center text-center">
            <AnimatePresence mode="wait">
              {state.phase === 'over' ? (
                <motion.div key="over" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}>
                  <div className="display text-4xl text-gold-300 uppercase sm:text-5xl">{state.settings.mode === 'duel' ? 'Duell vorbei' : 'Turnier vorbei'}</div>
                  <ol className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                    {standings(state).map((x) => (
                      <li key={x.uid} className={x.uid === me ? 'text-gold-300' : 'text-white/75'}>
                        {x.rank}. {nameOf(x.uid)} · {fmt(x.chips)}
                      </li>
                    ))}
                  </ol>
                </motion.div>
              ) : myLast || (last && bankerUid === me) ? (
                <motion.div
                  key={`r${last!.round}`}
                  initial={{ opacity: 0, scale: 0.8, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: state.dealer.length > 2 ? 0.25 + (state.dealer.length - 2) * 0.3 : 0.35 }}
                >
                  <RoundHeadline record={last!} me={me} />
                </motion.div>
              ) : note ? (
                <motion.p key="note" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tag rounded-full bg-black/40 px-3 py-1.5 text-[11px] text-gold-200">
                  <Lightbulb className="mr-1 inline size-3.5" />
                  {note}
                </motion.p>
              ) : state.phase === 'betting' && state.round === 0 ? (
                <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tag text-[11px] text-white/40">
                  Blackjack zahlt 3 zu 2 · {state.rules.dealerHitsSoft17 ? 'Bank zieht auf Soft 17' : 'Bank hält ab 17'}
                  {state.rules.surrender ? ' · Aufgeben erlaubt' : ''}
                  {state.rules.charlie ? ` · ${state.rules.charlie} Karten gewinnen` : ''}
                </motion.p>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Plätze auf der Matte */}
          <div className="relative z-10 flex w-full flex-wrap items-end justify-center gap-x-4 gap-y-3 sm:gap-x-8">
            {spotOrder.map((uid) => {
              const i = state.seats.findIndex((x) => x.uid === uid);
              const x = state.seats[i];
              const k = spotOrder.indexOf(uid);
              return (
                <div key={uid} className="flex flex-col items-center gap-1">
                  <div className="flex items-end gap-2">
                    {x.hands.length ? (
                      x.hands.map((h, j) => (
                        <PlayerHand
                          key={j}
                          hand={h}
                          width={cardW}
                          spot={k}
                          seats={spotOrder.length}
                          active={state.phase === 'playing' && state.turn?.seat === i && state.turn.hand === j && (x.hands.length > 1 || !solo)}
                        />
                      ))
                    ) : (
                      <div style={{ height: cardW * 1.4 + 30, width: cardW * 1.2 }} className="grid place-items-end justify-center">
                        <span className="tag text-[10px] text-white/30">{uid === bankerUid ? 'Bank' : x.bet === 0 ? 'setzt aus' : 'frei'}</span>
                      </div>
                    )}
                  </div>
                  {!solo && <span className={`tag max-w-32 truncate text-[10px] ${uid === me ? 'text-gold-300' : 'text-white/45'}`}>{nameOf(uid)}</span>}
                </div>
              );
            })}
          </div>

          {/* Steuerung */}
          <div className="relative z-10 mt-3 flex w-full max-w-2xl flex-col items-center gap-2">
            {banner}
            {tip && !math && (
              <span className="tag flex items-center gap-1.5 rounded-full bg-gold-400/15 px-3 py-1 text-[10px] text-gold-200 ring-1 ring-gold-400/30">
                <Lightbulb className="size-3.5" /> Trainer: {ACTION_NAME[tip]}
              </span>
            )}
            {tip && math && activeHand && <TrainerExplain tip={tip} math={math} cards={activeHand.cards} decks={state.rules.decks} />}
            <div className="panel flex min-h-[72px] w-full flex-wrap items-center justify-center gap-2 p-3 sm:gap-3">
              {myTurn ? (
                ORDER.filter((a) => a !== 'surrender' || state.rules.surrender).map((a) => {
                  const ok = legal.includes(a);
                  return (
                    <button
                      key={a}
                      className={`${a === 'hit' || a === 'stand' ? 'btn-primary' : 'btn-secondary'} min-w-24 gap-2 disabled:opacity-30 ${tip === a ? 'ring-2 ring-gold-300 ring-offset-2 ring-offset-felt-800' : ''}`}
                      disabled={!ok || busy}
                      onClick={() => play(a)}
                    >
                      {ACTION_NAME[a]}
                      <kbd className="hidden rounded border border-current/30 px-1 text-[10px] opacity-60 sm:inline">{keyLabel(keyOf(BJ_BIND[a])[0] ?? '')}</kbd>
                    </button>
                  );
                })
              ) : state.phase === 'over' ? (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <span className="text-sm text-white/70">{state.settings.mode === 'duel' ? 'Noch ein Duell?' : 'Noch ein Turnier?'}</span>
                  {onReset && (
                    <button className="btn-primary" onClick={onReset} disabled={busy}>
                      {state.settings.mode === 'duel' ? 'Revanche' : 'Neues Turnier'}
                    </button>
                  )}
                </div>
              ) : mine && mine.chips < state.rules.minBet && state.phase !== 'playing' && bankerUid !== me ? (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <span className="text-sm text-white/70">Keine Chips mehr für den Mindesteinsatz.</span>
                  {onReset && (isHost || solo) && (
                    <button className="btn-primary" onClick={onReset} disabled={busy}>
                      Neuer Abend
                    </button>
                  )}
                </div>
              ) : mayBet ? (
                <>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {CHIPS.map((v) => (
                      <Chip key={v} value={v} disabled={bet + v > maxBet} onClick={() => setBet(Math.min(maxBet, bet + v))} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="min-w-16 text-center">
                      <div className="tag text-[10px] text-white/45">Einsatz</div>
                      <motion.div key={bet} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="text-xl font-bold tabular-nums text-gold-300">
                        {bet}
                      </motion.div>
                    </div>
                    <button className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => setBet(0)} disabled={!bet}>
                      Löschen
                    </button>
                    {(state.settings.mode === 'table' || state.settings.mode === 'tournament') && (
                      <button className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => placeBet(0)} disabled={busy}>
                        Aussetzen
                      </button>
                    )}
                    <button className="btn-primary px-5" disabled={!betOk || busy} onClick={() => placeBet(bet)} title={keyLabel(keyOf('bj.bet')[0] ?? '')}>
                      {solo ? (state.phase === 'done' ? 'Nächste Runde' : 'Austeilen') : 'Setzen'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-white/65">
                  {state.phase === 'betting' ? (
                    <>
                      <span>
                        {bankerUid === me ? 'Du bist diese Runde die Bank. ' : ''}
                        {waiting.length ? `Warte auf ${waiting.map(nameOf).join(', ')} …` : 'Gleich wird ausgeteilt …'}
                      </span>
                      {isHost && onDeal && state.seats.some((x) => (x.bet ?? 0) > 0) && waiting.length > 0 && (
                        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={onDeal} disabled={busy}>
                          Jetzt austeilen
                        </button>
                      )}
                    </>
                  ) : state.phase === 'playing' ? (
                    <>
                      <span>{turnUid ? `${nameOf(turnUid)} ist dran …` : 'Die Bank spielt …'}</span>
                      {stalled && onNudge && (
                        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={onNudge} disabled={busy}>
                          Antreiben (hält automatisch)
                        </button>
                      )}
                    </>
                  ) : (
                    <span>Zuschauen</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Profilblöcke in den Ecken wie bei Doppelkopf */}
        {md &&
          corners.map((c) => (
            <div key={c.uid} className={`absolute z-20 ${CORNER_CLASS[c.corner]}`} style={{ width: seatW }}>
              {seatTile(c.uid)}
            </div>
          ))}
        {/* Die Bank sitzt oben links, solange die Ecke frei ist (nicht im Duell, dort ist ein Spieler die Bank) */}
        {md && state.settings.mode !== 'duel' && !corners.some((c) => c.corner === 'tl') && (
          <div className="absolute top-3 left-3 z-20" style={{ width: seatW }}>
            {bankTile}
          </div>
        )}
        {overlay}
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

function RoundHeadline({ record, me }: { record: BjRoundRecord; me: string }) {
  const mine = record.seats.find((x) => x.uid === me);
  const delta = mine ? mine.delta : (record.bankerDelta ?? 0);
  let text = delta > 0 ? 'Gewonnen' : delta < 0 ? 'Verloren' : 'Unentschieden';
  if (mine && mine.hands.length === 1) {
    const r = mine.hands[0].result;
    if (r === 'blackjack') text = 'Blackjack!';
    else if (r === 'bust') text = 'Überkauft';
    else if (r === 'surrender') text = 'Aufgegeben';
    else if (r === 'win' && record.dealer.total > 21) text = 'Bank überkauft';
    else if (r === 'lose' && record.dealer.total === 21 && record.dealer.cards.length === 2) text = 'Bank: Blackjack';
  }
  return (
    <>
      <div className={`display text-4xl uppercase sm:text-5xl ${delta > 0 ? 'text-gold-300' : delta < 0 ? 'text-kontra' : 'text-white/80'}`}>{text}</div>
      <div className="tag mt-1 text-[11px] text-white/60">
        {signed(delta)} Chips{!mine ? ' als Bank' : ''}
      </div>
    </>
  );
}

/** Der ovale Filz wie beim Doppelkopf-Stich */
function Mat() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-[3%] top-[2%] bottom-[16%] md:inset-x-[14%]">
      <div
        className="absolute inset-0 rounded-[50%]"
        style={{
          background: 'radial-gradient(ellipse at 50% 38%, var(--mat-1) 0%, var(--mat-2) 48%, var(--mat-3) 78%, var(--mat-4) 100%)',
          boxShadow: 'inset 0 2px 40px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(217,180,90,0.28), 0 30px 80px -24px rgba(0,0,0,0.7)',
        }}
      />
      <div className="absolute inset-[6%] rounded-[50%] border border-dashed border-gold-400/15" />
      <div className="absolute inset-0 grid place-items-center">
        <span className="display text-[min(16vw,8rem)] leading-none text-white/[0.04] select-none">21</span>
      </div>
    </div>
  );
}

/** Kartenschuh: wie viel noch drin ist */
function Shoe({ state }: { state: BjState }) {
  const left = state.shoeSize ? state.shoeLeft / state.shoeSize : 1;
  return (
    <div className="absolute top-3 right-[calc(50%-11rem)] z-10 hidden flex-col items-end gap-1 sm:flex">
      <div className="relative h-12 w-10">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="absolute inset-0 rounded-[4px] border border-white/20 shadow-card"
            style={{ transform: `translate(${-i * 3}px, ${i * 2}px)`, background: 'linear-gradient(135deg,#7a1f2b,#4a0f18)' }}
          />
        ))}
      </div>
      <div className="h-1 w-12 overflow-hidden rounded-full bg-white/10" title={`${state.shoeLeft} Karten im Schuh`}>
        <div className="h-full bg-gold-400/70" style={{ width: `${left * 100}%` }} />
      </div>
      <AnimatePresence>
        {state.reshuffled && state.phase === 'playing' && (
          <motion.span key={state.round} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tag text-[9px] text-gold-300">
            Neu gemischt
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Punktzahl einer Hand. Mit Ass als 11 („weich“) steht die kleinere Zählweise klein daneben. */
function Total({ cards, final }: { cards: BjCard[]; final: boolean }) {
  const { total, soft } = handValue(cards);
  const showSoft = soft && !final && total < 21;
  return (
    <motion.span
      key={`${cards.length}-${total}`}
      initial={{ scale: 1.3 }}
      animate={{ scale: 1 }}
      className="inline-flex items-baseline gap-1 rounded-full bg-black/40 px-2 py-0.5 text-sm font-bold tabular-nums text-white"
      title={showSoft ? `Das Ass zählt 11 oder 1: ${total} oder ${total - 10}` : undefined}
    >
      {total}
      {showSoft && <span className="text-[10px] font-medium text-white/55">oder {total - 10}</span>}
    </motion.span>
  );
}

function HandLabel({ name, cards, final }: { name: string; cards: BjCard[]; final: boolean }) {
  const shown = cards.filter((c) => c !== HIDDEN);
  return (
    <div className="flex h-6 items-center gap-2">
      <span className="tag text-[11px] text-white/55">{name}</span>
      {shown.length > 0 && <Total cards={shown} final={final} />}
    </div>
  );
}

/** Karten einer Hand, leicht überlappend; neue Karten fliegen aus dem Schuh herein */
function CardRow({ cards, width, dealer, spot = 0, seats = 1 }: { cards: BjCard[]; width: number; dealer?: boolean; spot?: number; seats?: number }) {
  const step = 0.16;
  return (
    <div className="flex" style={{ height: width * 1.4, paddingRight: cards.length ? width * 0.55 : 0 }}>
      {cards.map((c, i) => {
        // Austeilen: erst alle Spieler, dann die Bank offen, dann alle Spieler, dann die Bank verdeckt
        const delay = dealer
          ? i < 2
            ? (i === 0 ? seats : 2 * seats + 1) * step
            : 0.25 + (i - 2) * 0.3
          : i < 2
            ? (i === 0 ? spot : seats + 1 + spot) * step
            : 0;
        const hidden = c === HIDDEN;
        return (
          <motion.div
            key={dealer ? `d${i}` : c}
            layoutId={dealer ? undefined : c}
            initial={{ x: 320, y: dealer ? -40 : -260, rotate: 18, opacity: 0 }}
            animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            transition={{ delay, type: 'spring', stiffness: 260, damping: 26 }}
            style={{ marginRight: -width * 0.55, zIndex: i, perspective: 800 }}
          >
            <motion.div key={c} initial={dealer && i === 1 && !hidden ? { rotateY: 90 } : false} animate={{ rotateY: 0 }} transition={{ duration: 0.22 }}>
              <PlayingCard card={hidden ? null : c} back={hidden} width={width} />
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}

function PlayerHand({ hand, width, active, spot, seats }: { hand: BjHand; width: number; active: boolean; spot: number; seats: number }) {
  const res = hand.result ? RESULT[hand.result] : null;
  return (
    <div
      className={`flex flex-col items-center gap-1.5 rounded-2xl p-1.5 transition-shadow ${
        active ? 'shadow-[0_0_0_1.5px_rgba(232,205,133,0.75),0_0_40px_2px_rgba(217,180,90,0.25)]' : ''
      }`}
    >
      <CardRow cards={hand.cards} width={width} spot={spot} seats={seats} />
      <div className="flex h-6 items-center gap-1.5">
        <Total cards={hand.cards} final={hand.done} />
        <span className="flex items-center gap-1 text-xs tabular-nums text-gold-300">
          <span className="inline-block size-3 rounded-full border-2 border-dashed border-white/60" style={{ background: '#c0392b' }} />
          {hand.bet}
        </span>
        {res && <span className={`tag text-[9px] ${res.tone}`}>{res.label}</span>}
      </div>
    </div>
  );
}

function Chip({ value, disabled, onClick }: { value: number; disabled: boolean; onClick: () => void }) {
  const bg = CHIP_COLOR[value];
  const light = value === 10;
  return (
    <motion.button
      whileHover={disabled ? undefined : { y: -3 }}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      disabled={disabled}
      onClick={onClick}
      aria-label={`${value} setzen`}
      className="grid size-10 place-items-center rounded-full text-[11px] font-bold tabular-nums shadow-card disabled:opacity-25 sm:size-12"
      style={{
        background: `radial-gradient(circle, ${bg} 52%, transparent 53%), repeating-conic-gradient(${bg} 0 30deg, ${light ? '#b9b19a' : '#f3ede0'} 30deg 45deg)`,
        color: light ? '#1d1d22' : '#fff',
        boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.25), 0 3px 8px -2px rgba(0,0,0,0.6)',
      }}
    >
      {value}
    </motion.button>
  );
}

/** Spielstand: Chips, Rangfolge, Kennzahlen und die Punkteliste der Runden */
function Scoreboard({ state, me, nameOf }: { state: BjState; me: string; nameOf: (uid: string) => string }) {
  const mine = state.seats.find((x) => x.uid === me);
  const solo = state.seats.length === 1;
  const st = useMemo(() => bjStats(state.history, me, state.settings.startChips), [state.history, me, state.settings.startChips]);
  const pending = mine && state.phase === 'playing' ? mine.hands.reduce((s, h) => s + h.bet, 0) : 0;
  const diff = mine ? mine.chips + pending - state.settings.startChips : 0;
  const accuracy = st.decisions ? Math.round(((st.decisions - st.mistakes) / st.decisions) * 100) : null;
  const items: [string, string | number][] = [
    ['Runden', state.settings.rounds ? `${state.round}/${state.settings.rounds}` : st.rounds],
    ['Siegquote', st.hands ? `${Math.round((st.wins / st.hands) * 100)} %` : '–'],
    ['Blackjacks', st.blackjacks],
    ['Strategie', accuracy === null ? '–' : `${accuracy} %`],
  ];
  const ranking = [...state.seats].sort((a, b) => b.chips - a.chips);
  const rows = [...state.history].reverse();
  const cols = solo ? [me] : state.seats.map((x) => x.uid);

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
          <div className="tag text-[10px] text-white/45">{MODE_LABEL[state.settings.mode]} · {RULESET_LABEL[state.settings.ruleset]}</div>
          <div className={`text-lg font-bold tabular-nums ${diff > 0 ? 'text-gold-300' : diff < 0 ? 'text-kontra' : 'text-white/70'}`}>{signed(diff)}</div>
        </div>
      </div>

      {!solo && (
        <ol className="mt-3 space-y-1 text-sm">
          {ranking.map((x, i) => (
            <li key={x.uid} className={`flex items-center justify-between gap-2 ${x.uid === me ? 'text-gold-300' : 'text-white/80'}`}>
              <span className="truncate">
                <span className="mr-2 text-white/35 tabular-nums">{i + 1}.</span>
                {nameOf(x.uid)}
              </span>
              <span className="tabular-nums">{fmt(x.chips)}</span>
            </li>
          ))}
        </ol>
      )}

      <dl className="mt-4 grid grid-cols-4 gap-2">
        {items.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="tag truncate text-[9px] text-white/40">{k}</dt>
            <dd className="text-base font-semibold tabular-nums text-white/90">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
        {!rows.length ? (
          <p className="px-1 text-sm text-white/50">Noch keine Runde gespielt.</p>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-felt-900">
              <tr className="border-b border-white/15 text-white/60">
                <th className="w-8 py-1 text-left font-medium">#</th>
                {solo ? (
                  <>
                    <th className="px-1 py-1 text-right font-medium">Einsatz</th>
                    <th className="px-1 py-1 text-center font-medium">Blatt</th>
                    <th className="px-1 py-1 text-right font-medium">±</th>
                    <th className="py-1 text-right font-medium">Stand</th>
                  </>
                ) : (
                  cols.map((uid) => (
                    <th key={uid} className={`max-w-16 truncate px-1 py-1 text-right font-medium ${uid === me ? 'text-gold-300' : ''}`}>
                      {nameOf(uid)}
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const x = r.seats.find((y) => y.uid === me);
                return (
                  <motion.tr key={r.round} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="border-b border-white/5 last:border-0">
                    <td className="py-1 text-xs text-white/45">{r.round}</td>
                    {solo ? (
                      x ? (
                        <>
                          <td className="px-1 py-1 text-right text-white/70">{x.staked}</td>
                          <td className="px-1 py-1 text-center text-xs" title={x.hands.map((h) => RESULT[h.result].label).join(', ')}>
                            {x.hands.map((h, i) => (
                              <span key={i} className={RESULT[h.result].tone}>
                                {i > 0 && <span className="text-white/30"> · </span>}
                                {h.result === 'blackjack' ? 'BJ' : h.result === 'surrender' ? 'A' : h.total}
                                {h.doubled && <sup className="text-white/40">×2</sup>}
                              </span>
                            ))}
                            <span className="text-white/35"> : {r.dealer.total > 21 ? `${r.dealer.total}✕` : r.dealer.total}</span>
                          </td>
                          <td className={`px-1 py-1 text-right font-semibold ${x.delta > 0 ? 'text-gold-300' : x.delta < 0 ? 'text-kontra' : 'text-white/50'}`}>{signed(x.delta)}</td>
                          <td className="py-1 text-right text-white/80">{fmt(x.chipsAfter)}</td>
                        </>
                      ) : (
                        <td colSpan={4} />
                      )
                    ) : (
                      cols.map((uid) => {
                        const y = r.seats.find((z) => z.uid === uid);
                        const d = y ? y.delta : r.banker === uid ? (r.bankerDelta ?? 0) : null;
                        return (
                          <td key={uid} className="px-1 py-1 text-right" title={y ? y.hands.map((h) => `${h.total} ${RESULT[h.result].label}`).join(', ') : r.banker === uid ? 'Bank' : 'ausgesetzt'}>
                            {d === null ? (
                              <span className="text-white/25">–</span>
                            ) : (
                              <span className={`font-semibold ${d > 0 ? 'text-gold-300' : d < 0 ? 'text-kontra' : 'text-white/50'}`}>
                                {signed(d)}
                                {r.banker === uid && <sup className="ml-0.5 text-white/40">B</sup>}
                              </span>
                            )}
                          </td>
                        );
                      })
                    )}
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

/** Trainer mit Begründung: Wahrscheinlichkeiten und Erwartungswert je Zug */
function TrainerExplain({ tip, math, cards, decks }: { tip: BjAction; math: ReturnType<typeof bjMath>; cards: BjCard[]; decks: number }) {
  const rows = ORDER.filter((a) => math.ev[a] !== undefined);
  return (
    <motion.div
      key={`${tip}-${cards.join()}`}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full rounded-xl bg-felt-950/80 p-3 text-left ring-1 ring-gold-400/30 backdrop-blur-sm"
    >
      <div className="flex items-center gap-2">
        <Lightbulb className="size-4 shrink-0 text-gold-300" />
        <span className="text-sm font-semibold text-gold-200">Trainer: {ACTION_NAME[tip]}</span>
        <span className="tag ml-auto text-[9px] text-white/40">
          Bank überkauft {Math.round(math.dealerBust)} % · du bei Karte {Math.round(math.playerBust)} %
        </span>
      </div>
      <p className="mt-1.5 text-[13px] leading-snug text-white/80">{explainMove(tip, math, cards)}</p>
      <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Erwartungswert je Zug">
        {rows.map((a) => {
          const v = math.ev[a]!;
          const best = a === math.best;
          return (
            <span
              key={a}
              className={`tag flex items-baseline gap-1.5 rounded-md px-2 py-1 text-[10px] tabular-nums ${best ? 'bg-gold-400/20 text-gold-100 ring-1 ring-gold-400/50' : 'bg-white/[0.06] text-white/60'}`}
              title={`Im Schnitt ${v >= 0 ? 'gewinnst' : 'verlierst'} du ${Math.abs(Math.round(v * 100))} Chips je 100 Chips Einsatz`}
            >
              {ACTION_NAME[a]}
              <b className="text-[12px]">{fmtEv(v)}</b>
            </span>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-white/40">
        Erwartungswert = was der Zug im Schnitt bringt, gemessen am Einsatz (−0,50 heißt: auf Dauer 50 Chips Verlust je 100 Einsatz). Gerechnet mit unendlich vielen Karten; die Bank hat keinen Blackjack. Die Basisstrategie ist
        auf {decks === 1 ? 'ein Kartenspiel' : `${decks} Kartenspiele`} abgestimmt – bei sehr knappen Fällen kann der beste Wert deshalb leicht vom Tipp abweichen.
      </p>
    </motion.div>
  );
}
