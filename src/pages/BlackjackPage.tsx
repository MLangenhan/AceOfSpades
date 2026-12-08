import {
  act,
  type BjAction,
  type BjCard,
  type BjHand,
  type BjState,
  bjStats,
  canBet,
  createBjGame,
  type HandResult,
  handValue,
  isBroke,
  legalActions,
  startRound,
} from '@blackjack';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PlayingCard } from '../components/PlayingCard';
import { SectionLabel } from '../components/SectionLabel';
import { TopBar } from '../components/TopBar';
import { sound } from '../lib/sound';

const STORE = 'bj:solo:v1';
const CHIPS = [10, 25, 50, 100, 500] as const;
const CHIP_COLOR: Record<number, string> = { 10: '#e8e2d0', 25: '#3f8f5a', 50: '#c0392b', 100: '#1d1d22', 500: '#6b3fa0' };

const RESULT: Record<HandResult, { label: string; tone: string }> = {
  blackjack: { label: 'Blackjack', tone: 'text-gold-300' },
  win: { label: 'Gewonnen', tone: 'text-emerald-300' },
  push: { label: 'Unentschieden', tone: 'text-white/70' },
  lose: { label: 'Verloren', tone: 'text-kontra' },
  bust: { label: 'Überkauft', tone: 'text-kontra' },
};

const ACTION_LABEL: Record<BjAction, { label: string; key: string }> = {
  hit: { label: 'Karte', key: 'H' },
  stand: { label: 'Halten', key: 'S' },
  double: { label: 'Verdoppeln', key: 'D' },
  split: { label: 'Teilen', key: 'T' },
};

interface Saved {
  game: BjState;
  bet: number;
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      if (s?.game?.rules && Array.isArray(s.game.shoe) && Array.isArray(s.game.history)) return s;
    }
  } catch {
    // kaputter Speicher: neu anfangen
  }
  return { game: createBjGame(), bet: 50 };
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

/** Kartenbreite passend zum Fenster */
function useCardWidth() {
  const calc = () => Math.round(Math.max(58, Math.min(108, window.innerWidth * 0.14, window.innerHeight * 0.115)));
  const [w, setW] = useState(calc);
  useEffect(() => {
    const on = () => setW(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

/**
 * Blackjack, erster Modus: eine Person gegen die Bank, komplett im Browser.
 * Der Spielstand (Chips, Runden) bleibt im Browser gespeichert, bis man einen neuen Abend startet.
 */
export function BlackjackPage() {
  const location = useLocation();
  const kino = !!(location.state as { kino?: boolean } | null)?.kino;
  const [{ game, bet }, setSaved] = useState(load);
  const [confirmReset, setConfirmReset] = useState(false);
  const cardW = useCardWidth();

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ game, bet }));
    } catch {
      // ohne Speicher geht es trotzdem
    }
  }, [game, bet]);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Blackjack · Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);

  const setGame = (g: BjState) => setSaved((s) => ({ ...s, game: g }));
  const setBet = (b: number) => setSaved((s) => ({ ...s, bet: b }));

  const actions = legalActions(game);
  const betting = game.phase !== 'player';
  const broke = isBroke(game);
  const maxBet = Math.min(game.rules.maxBet, game.chips);
  const betOk = canBet(game, bet);

  const deal = () => {
    if (!betOk) return;
    setGame(startRound(game, bet));
    sound.deal(4);
  };
  const play = (a: BjAction) => {
    if (!actions.includes(a)) return;
    const next = act(game, a);
    setGame(next);
    sound.card();
    if (next.phase === 'done' && next.dealer.length > 2) sound.card(0.35);
  };
  const addChip = (v: number) => setBet(Math.min(maxBet, bet + v));
  const newEvening = () => {
    setSaved({ game: createBjGame(), bet: 50 });
    setConfirmReset(false);
    sound.collect();
  };

  // Tastatur: H/S/D/T im Zug, Enter zum Austeilen
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (game.phase === 'player') {
        const a = (Object.keys(ACTION_LABEL) as BjAction[]).find((x) => ACTION_LABEL[x].key.toLowerCase() === k);
        if (a) play(a);
      } else if (k === 'enter') deal();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  // Bei zu hohem Einsatz (nach Verlust) automatisch kürzen
  useEffect(() => {
    if (betting && bet > maxBet && maxBet >= game.rules.minBet) setBet(maxBet);
  }, [betting, bet, maxBet, game.rules.minBet]);

  const last = game.phase === 'done' ? game.history[game.history.length - 1] : undefined;

  return (
    <div className="flex h-full flex-col">
      <TopBar game="blackjack">
        <span className="tag hidden truncate text-[11px] text-white/55 md:inline">Gegen die Bank · Runde {game.round || '–'}</span>
      </TopBar>
      <div className="felt relative isolate flex-1 overflow-y-auto lg:overflow-hidden">
        <div className="mx-auto grid min-h-full max-w-7xl gap-4 p-3 sm:p-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* ---------- Tisch ---------- */}
          <section className="relative flex min-h-[540px] flex-col" aria-label="Tisch">
            <div className="relative flex flex-1 flex-col items-center justify-between py-[4%]">
              <Mat />
              <Shoe game={game} />

              {/* Bank */}
              <div className="relative flex flex-col items-center gap-2">
                <HandLabel name="Bank" cards={game.dealer} hidden={!game.holeRevealed && game.dealer.length > 0} />
                <CardRow cards={game.dealer} width={cardW} hiddenIndex={game.holeRevealed ? -1 : 1} from="dealer" />
              </div>

              {/* Ergebnis der Runde */}
              <div className="relative grid min-h-16 place-items-center">
                <AnimatePresence mode="wait">
                  {last ? (
                    <motion.div
                      key={last.round}
                      initial={{ opacity: 0, scale: 0.8, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ delay: game.dealer.length > 2 ? 0.25 + (game.dealer.length - 2) * 0.3 : 0.35 }}
                      className="text-center"
                    >
                      <div className={`display text-4xl uppercase sm:text-5xl ${last.delta > 0 ? 'text-gold-300' : last.delta < 0 ? 'text-kontra' : 'text-white/80'}`}>
                        {roundHeadline(game)}
                      </div>
                      <div className="tag mt-1 text-[11px] text-white/60">{signed(last.delta)} Chips</div>
                    </motion.div>
                  ) : game.phase === 'betting' ? (
                    <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tag text-[11px] text-white/40">
                      Blackjack zahlt 3 zu 2 · Bank steht auf 17
                    </motion.p>
                  ) : null}
                </AnimatePresence>
              </div>

              {/* Spieler */}
              <div className="relative flex flex-wrap items-end justify-center gap-6 sm:gap-10">
                {game.hands.length ? (
                  game.hands.map((h, i) => (
                    <PlayerHand key={i} hand={h} width={cardW} active={game.phase === 'player' && i === game.active && game.hands.length > 1} />
                  ))
                ) : (
                  <div style={{ height: cardW * 1.4 + 30 }} className="grid place-items-end">
                    <span className="tag text-[11px] text-white/35">Dein Platz</span>
                  </div>
                )}
              </div>
            </div>

            {/* Steuerung */}
            <div className="panel relative mt-3 flex min-h-[76px] flex-wrap items-center justify-center gap-2 p-3 sm:gap-3">
              {broke ? (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <span className="text-sm text-white/70">Die Bank hat alles. Keine Chips mehr für den Mindesteinsatz.</span>
                  <button className="btn-primary" onClick={newEvening}>
                    Neuer Abend
                  </button>
                </div>
              ) : betting ? (
                <>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {CHIPS.map((v) => (
                      <Chip key={v} value={v} disabled={v > maxBet} onClick={() => addChip(v)} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="min-w-20 text-center">
                      <div className="tag text-[10px] text-white/45">Einsatz</div>
                      <motion.div key={bet} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="text-xl font-bold tabular-nums text-gold-300">
                        {bet}
                      </motion.div>
                    </div>
                    <button className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => setBet(0)} disabled={!bet} title="Einsatz zurücknehmen">
                      Löschen
                    </button>
                    <button className="btn-primary px-5" disabled={!betOk} onClick={deal} title="Enter">
                      {game.phase === 'done' ? 'Nächste Runde' : 'Austeilen'}
                    </button>
                  </div>
                </>
              ) : (
                (['hit', 'stand', 'double', 'split'] as BjAction[]).map((a) => {
                  const ok = actions.includes(a);
                  return (
                    <button
                      key={a}
                      className={`${a === 'hit' || a === 'stand' ? 'btn-primary' : 'btn-secondary'} min-w-24 gap-2 disabled:opacity-30`}
                      disabled={!ok}
                      onClick={() => play(a)}
                    >
                      {ACTION_LABEL[a].label}
                      <kbd className="hidden rounded border border-current/30 px-1 text-[10px] opacity-60 sm:inline">{ACTION_LABEL[a].key}</kbd>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* ---------- Spielstand ---------- */}
          <aside className="panel flex min-h-0 flex-col p-4 sm:p-5">
            <SectionLabel
              n="01"
              action={
                confirmReset ? (
                  <span className="flex gap-1">
                    <button className="btn-ghost tag px-2 py-1 text-[10px] text-kontra" onClick={newEvening}>
                      Ja, neu
                    </button>
                    <button className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => setConfirmReset(false)}>
                      Nein
                    </button>
                  </span>
                ) : (
                  <button className="tag text-[11px] text-gold-300 transition-colors hover:text-gold-400" onClick={() => setConfirmReset(true)}>
                    Neuer Abend
                  </button>
                )
              }
            >
              Spielstand
            </SectionLabel>
            <Bankroll game={game} />
            <Stats game={game} />
            <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
              <RoundSheet game={game} />
            </div>
          </aside>
        </div>
      </div>
      {/* Übergang von der Startseite: aus dem Schwarz des Blackjack-Panels einblenden */}
      {kino && <motion.div aria-hidden className="pointer-events-none fixed inset-0 z-50 bg-[#0b0b0c]" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} />}
    </div>
  );
}

function roundHeadline(g: BjState): string {
  const rs = g.hands.map((h) => h.result);
  if (rs.length === 1) {
    if (rs[0] === 'blackjack') return 'Blackjack!';
    if (rs[0] === 'bust') return 'Überkauft';
    if (rs[0] === 'push') return 'Unentschieden';
    if (rs[0] === 'win') return handValue(g.dealer).total > 21 ? 'Bank überkauft' : 'Gewonnen';
    return handValue(g.dealer).total === 21 && g.dealer.length === 2 ? 'Bank: Blackjack' : 'Verloren';
  }
  const d = g.history[g.history.length - 1]?.delta ?? 0;
  return d > 0 ? 'Gewonnen' : d < 0 ? 'Verloren' : 'Unentschieden';
}

/** Der ovale Filz wie beim Doppelkopf-Stich */
function Mat() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-[2%] inset-y-0 sm:inset-x-[6%]">
      <div
        className="absolute inset-0 rounded-[50%]"
        style={{
          background: 'radial-gradient(ellipse at 50% 38%, var(--mat-1) 0%, var(--mat-2) 48%, var(--mat-3) 78%, var(--mat-4) 100%)',
          boxShadow: 'inset 0 2px 40px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(217,180,90,0.28), 0 30px 80px -24px rgba(0,0,0,0.7)',
        }}
      />
      <div className="absolute inset-[6%] rounded-[50%] border border-dashed border-gold-400/15" />
      <div className="absolute inset-0 grid place-items-center">
        <span className="display text-[min(18vw,9rem)] leading-none text-white/[0.04] select-none">21</span>
      </div>
    </div>
  );
}

/** Kartenschuh oben rechts: wie viel noch drin ist */
function Shoe({ game }: { game: BjState }) {
  const left = game.shoe.length / game.shoeSize;
  return (
    <div className="absolute top-0 right-1 z-10 flex flex-col items-end gap-1 sm:right-4">
      <div className="relative h-12 w-10">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="absolute inset-0 rounded-[4px] border border-white/20 shadow-card"
            style={{ transform: `translate(${-i * 3}px, ${i * 2}px)`, background: 'linear-gradient(135deg,#7a1f2b,#4a0f18)' }}
          />
        ))}
      </div>
      <div className="h-1 w-12 overflow-hidden rounded-full bg-white/10" title={`${game.shoe.length} Karten im Schuh`}>
        <div className="h-full bg-gold-400/70" style={{ width: `${left * 100}%` }} />
      </div>
      <AnimatePresence>
        {game.reshuffled && game.phase !== 'betting' && (
          <motion.span key={game.round} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tag text-[9px] text-gold-300">
            Neu gemischt
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

function totalText(cards: BjCard[], final: boolean) {
  const { total, soft } = handValue(cards);
  return soft && !final && total < 21 ? `${total - 10} / ${total}` : String(total);
}

function HandLabel({ name, cards, hidden }: { name: string; cards: BjCard[]; hidden: boolean }) {
  const shown = hidden ? cards.slice(0, 1) : cards;
  return (
    <div className="flex h-6 items-center gap-2">
      <span className="tag text-[11px] text-white/55">{name}</span>
      {shown.length > 0 && (
        <motion.span key={shown.length} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="rounded-full bg-black/35 px-2 py-0.5 text-sm font-bold tabular-nums text-white">
          {totalText(shown, !hidden)}
        </motion.span>
      )}
    </div>
  );
}

/** Karten einer Hand, leicht überlappend; neue Karten fliegen aus dem Schuh herein */
function CardRow({ cards, width, hiddenIndex = -1, from }: { cards: BjCard[]; width: number; hiddenIndex?: number; from: 'dealer' | 'player' }) {
  return (
    <div className="flex" style={{ height: width * 1.4, paddingRight: width * 0.55 * (cards.length ? 1 : 0) }}>
      {cards.map((c, i) => {
        // erste Runde: Spieler, Bank, Spieler, Bank
        const delay = i < 2 ? (i * 2 + (from === 'dealer' ? 1 : 0)) * 0.16 : from === 'dealer' ? 0.25 + (i - 2) * 0.3 : 0;
        const hidden = i === hiddenIndex;
        return (
          <motion.div
            key={c}
            layoutId={c}
            initial={{ x: 320, y: from === 'dealer' ? -40 : -260, rotate: 18, opacity: 0 }}
            animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            transition={{ delay, type: 'spring', stiffness: 260, damping: 26 }}
            style={{ marginRight: -width * 0.55, zIndex: i, perspective: 800 }}
          >
            <motion.div key={hidden ? 'b' : 'f'} initial={i === 1 && from === 'dealer' && !hidden ? { rotateY: 90 } : false} animate={{ rotateY: 0 }} transition={{ duration: 0.22 }}>
              <PlayingCard card={hidden ? null : c} back={hidden} width={width} />
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}

function PlayerHand({ hand, width, active }: { hand: BjHand; width: number; active: boolean }) {
  const res = hand.result ? RESULT[hand.result] : null;
  return (
    <div className={`flex flex-col items-center gap-2 rounded-2xl p-2 transition-shadow ${active ? 'shadow-[0_0_0_1.5px_rgba(232,205,133,0.75),0_0_40px_2px_rgba(217,180,90,0.25)]' : ''}`}>
      <CardRow cards={hand.cards} width={width} from="player" />
      <div className="flex h-6 items-center gap-2">
        <motion.span key={hand.cards.length} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="rounded-full bg-black/35 px-2 py-0.5 text-sm font-bold tabular-nums text-white">
          {totalText(hand.cards, hand.done)}
        </motion.span>
        <span className="flex items-center gap-1 text-sm tabular-nums text-gold-300">
          <span className="inline-block size-3 rounded-full border-2 border-dashed border-white/60" style={{ background: '#c0392b' }} />
          {hand.bet}
          {hand.doubled && <span className="tag text-[9px] text-white/50">×2</span>}
        </span>
        {res && <span className={`tag text-[10px] ${res.tone}`}>{res.label}</span>}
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
      className="grid size-11 place-items-center rounded-full text-[11px] font-bold tabular-nums shadow-card disabled:opacity-25 sm:size-12"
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

function Bankroll({ game }: { game: BjState }) {
  const diff = game.chips + (game.phase === 'player' ? game.hands.reduce((s, h) => s + h.bet, 0) : 0) - game.rules.startChips;
  return (
    <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-4">
      <div>
        <div className="tag text-[10px] text-white/45">Chips</div>
        <motion.div key={game.chips} initial={{ scale: 1.15, color: '#f6dc8c' }} animate={{ scale: 1, color: '#ffffff' }} className="display origin-left text-5xl tabular-nums">
          {game.chips}
        </motion.div>
      </div>
      <div className="text-right">
        <div className="tag text-[10px] text-white/45">Heute</div>
        <div className={`text-lg font-bold tabular-nums ${diff > 0 ? 'text-gold-300' : diff < 0 ? 'text-kontra' : 'text-white/70'}`}>{signed(diff)}</div>
      </div>
    </div>
  );
}

function Stats({ game }: { game: BjState }) {
  const st = useMemo(() => bjStats(game), [game]);
  const hands = st.wins + st.losses + st.pushes;
  const items: [string, string | number][] = [
    ['Runden', st.rounds],
    ['Siegquote', hands ? `${Math.round((st.wins / hands) * 100)} %` : '–'],
    ['Blackjacks', st.blackjacks],
    ['Bester Gewinn', st.biggestWin ? `+${st.biggestWin}` : '–'],
  ];
  return (
    <dl className="mt-4 grid grid-cols-4 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="tag truncate text-[9px] text-white/40">{k}</dt>
          <dd className="text-base font-semibold tabular-nums text-white/90">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Punkteliste: eine Zeile pro Runde, neueste oben – wie die Doppelkopf-Liste */
function RoundSheet({ game }: { game: BjState }) {
  const rows = [...game.history].reverse();
  if (!rows.length) return <p className="px-1 text-sm text-white/50">Noch keine Runde gespielt.</p>;
  return (
    <table className="w-full text-sm tabular-nums">
      <thead className="sticky top-0 bg-felt-800">
        <tr className="border-b border-white/15 text-white/60">
          <th className="w-8 py-1 text-left font-medium">#</th>
          <th className="px-1 py-1 text-right font-medium">Einsatz</th>
          <th className="px-1 py-1 text-center font-medium">Blatt</th>
          <th className="px-1 py-1 text-right font-medium">±</th>
          <th className="py-1 text-right font-medium">Stand</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <motion.tr key={r.round} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="border-b border-white/5 last:border-0">
            <td className="py-1 text-xs text-white/45">{r.round}</td>
            <td className="px-1 py-1 text-right text-white/70">{r.staked}</td>
            <td className="px-1 py-1 text-center text-xs" title={r.hands.map((h) => RESULT[h.result].label).join(', ')}>
              {r.hands.map((h, i) => (
                <span key={i} className={RESULT[h.result].tone}>
                  {i > 0 && <span className="text-white/30"> · </span>}
                  {h.result === 'blackjack' ? 'BJ' : h.total}
                  {h.doubled && <sup className="text-white/40">×2</sup>}
                </span>
              ))}
              <span className="text-white/35"> : {r.dealer.total > 21 ? `${r.dealer.total}✕` : r.dealer.total}</span>
            </td>
            <td className={`px-1 py-1 text-right font-semibold ${r.delta > 0 ? 'text-gold-300' : r.delta < 0 ? 'text-kontra' : 'text-white/50'}`}>{signed(r.delta)}</td>
            <td className="py-1 text-right text-white/80">{r.chipsAfter}</td>
          </motion.tr>
        ))}
      </tbody>
    </table>
  );
}
