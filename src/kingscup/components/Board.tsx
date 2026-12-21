import { useReducedMotion } from 'motion/react';
import { BookOpen, LogOut, Menu, Plus, Shuffle, Undo2, Users, X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../../lib/sound';
import { preloadKcCards } from '../cards';
import { buzz } from '../device';
import {
  canUndo,
  cardInfo,
  counts,
  currentPlayer,
  draw,
  drawRandom,
  finish,
  glassLevel,
  type KcGame,
  type KcPlayer,
  nextPlayer,
  normName,
  reshuffle,
  sameName,
  undo,
} from '../engine';
import { MAX_PLAYERS, MIN_PLAYERS, NAME_MAX } from '../rules';
import { newId } from '../store';
import { AceCountdown } from './AceCountdown';
import { CardReveal } from './CardReveal';
import { EndScreen } from './EndScreen';
import { type Flying, Ring } from './Ring';
import { RulesSheet } from './RulesSheet';
import { Sheet } from './Sheet';
import { Brand, CardView, Chip } from './ui';

/** Ändert den Spielstand; liefert den neuen Stand oder null (Fehler wurde schon gemeldet) */
export type Apply = (fn: (g: KcGame) => KcGame) => Promise<KcGame | null> | KcGame | null;

export interface BoardProps {
  game: KcGame;
  apply: Apply;
  /** Kamera-Leiste (online) */
  camStrip?: ReactNode;
  /** Zusätzliche Knöpfe im Kopf (Code, Kamera) */
  headerExtra?: ReactNode;
  /** Kleine Kamera einer Person (online) */
  tileFor?: (playerId: string) => ReactNode;
  /** Darf Spieler bearbeiten, neu mischen und das Spiel beenden */
  canManage?: boolean;
  /** Inhalt des Sheets „Spieler bearbeiten“ */
  editPlayers: ReactNode;
  onEndGame: () => void;
  onAgain: () => void;
  onLobby: () => void;
  /** Zusätzliche Einträge im Menü */
  menuExtra?: ReactNode;
  /** Online: mehrere Handys am selben Spiel */
  online?: boolean;
}

/** Tisch (A2), Karten-Overlay (A3), Spielende (A5) – offline und online gleich */
export function Board({ game, apply, camStrip, headerExtra, tileFor, canManage = true, editPlayers, onEndGame, onAgain, onLobby, menuExtra, online }: BoardProps) {
  const reduce = useReducedMotion();
  const [flying, setFlying] = useState<Flying | null>(null);
  const [sheet, setSheet] = useState<'rules' | 'menu' | 'players' | null>(null);
  /** Ringplatz, den dieses Handy zuletzt gezogen hat (legt die ersten Vorschläge fest) */
  const [mySlot, setMySlot] = useState<number | null>(null);
  const busy = useRef(false);

  useEffect(() => preloadKcCards(), []);

  // Neue Karte (von diesem oder einem anderen Handy): Flug, Ton, Vibration
  const seen = useRef(game.drawn.length);
  const wasOver = useRef(game.over);
  useEffect(() => {
    const n = game.drawn.length;
    if (n > seen.current && game.current !== null) {
      const d = game.drawn[n - 1];
      const big = d.card.kind === 'std' && (d.card.rank === 'A' || d.card.rank === 'K');
      sound.card();
      buzz(15);
      if (big)
        window.setTimeout(() => {
          sound.slam();
          buzz([30, 40, 30]);
        }, 380);
      if (!reduce) {
        setFlying({ slot: d.slot, card: d.card, info: cardInfo(game, d) });
        const t = window.setTimeout(() => setFlying(null), 520);
        seen.current = n;
        return () => window.clearTimeout(t);
      }
    }
    seen.current = n;
  }, [game.drawn.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (game.over && !wasOver.current) sound.win();
    wasOver.current = game.over;
  }, [game.over]);

  const doDraw = async (slot: number | null) => {
    if (flying || busy.current) return;
    busy.current = true;
    try {
      const next = await apply((g) => (slot === null ? drawRandom(g, Math.random) : draw(g, slot)));
      if (next?.current != null) setMySlot(next.current);
    } finally {
      busy.current = false;
    }
  };

  const drawnSet = useMemo(() => new Set(game.drawn.map((d) => d.slot)), [game.drawn]);

  if (game.over && game.current === null) return <EndScreen game={game} onLobby={onLobby} onAgain={onAgain} />;

  const c = counts(game);
  const aceCards = game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'A').map((d) => d.card);
  const newestRule = c.activeRules[c.activeRules.length - 1];
  const open = game.current !== null && !flying ? game.drawn[game.drawn.length - 1] : null;
  const me = currentPlayer(game);

  return (
    <div className="kc-bg-game kc-screen flex h-full justify-center overflow-hidden text-kc-cream">
      <div className="flex h-full w-full max-w-[480px] flex-col">
        <header className="flex h-11 shrink-0 items-center justify-between gap-2">
          <Brand />
          <div className="flex items-center gap-2">
            {headerExtra}
            <button type="button" className="kc-icon-btn" aria-label="Regeln & Buddies" onClick={() => setSheet('rules')}>
              <BookOpen size={19} />
            </button>
            <button type="button" className="kc-icon-btn" aria-label="Menü" onClick={() => setSheet('menu')}>
              <Menu size={19} />
            </button>
          </div>
        </header>

        {camStrip}

        <div className="mt-2 flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="kc-label text-kc-gold">Am Zug</div>
            <div className="truncate font-display leading-[0.95] font-black uppercase" style={{ fontSize: camStrip ? 'clamp(32px, 11vw, 46px)' : 'clamp(38px, 13vw, 52px)' }}>
              {me.name}
            </div>
            <div className="truncate text-[13px] text-kc-muted">danach {nextPlayer(game).name}</div>
          </div>
          <AceCountdown aces={aceCards} />
        </div>

        <div className="relative min-h-0 flex-1 py-1">
          <Ring size={game.ring.length} drawn={drawnSet} glass={glassLevel(game)} kings={c.kings} onDraw={(s) => void doDraw(s)} disabled={!!flying || game.current !== null} flying={flying} />
        </div>

        <div className="flex shrink-0 flex-wrap justify-center gap-2">
          <Chip n={c.activeRules.length} label={c.activeRules.length === 1 ? 'Regel' : 'Regeln'} onClick={() => setSheet('rules')} />
          <Chip n={game.buddies.length} label={game.buddies.length === 1 ? 'Trinkbuddy' : 'Trinkbuddies'} onClick={() => setSheet('rules')} />
          <Chip n={c.left} label="übrig" />
        </div>

        {newestRule && (
          <button type="button" onClick={() => setSheet('rules')} className="kc-panel mt-2 flex shrink-0 items-center gap-3 px-3 py-2 text-left">
            <CardView card={aceCards[newestRule.ace - 1]} width={24} />
            <div className="min-w-0">
              <div className="kc-label text-[10px] text-kc-gold">Aktive Regel · Ass {newestRule.ace}</div>
              <div className="truncate text-[14px] text-kc-cream">{newestRule.text}</div>
            </div>
            {c.activeRules.length > 1 && <span className="ml-auto shrink-0 text-[12px] text-kc-muted">+{c.activeRules.length - 1}</span>}
          </button>
        )}

        <div className="shrink-0 pt-2">
          <p className="mb-2 text-center text-[13px] text-kc-muted">Tippe eine Karte im Ring – oder lass das Handy wählen</p>
          <button type="button" className="kc-btn-primary" onClick={() => void doDraw(null)} disabled={!!flying || game.current !== null || c.left === 0}>
            Karte ziehen
          </button>
        </div>
      </div>

      {open && (
        <CardReveal
          key={`${game.drawn.length}:${open.slot}`}
          game={game}
          draw={open}
          actor={!online || mySlot === open.slot}
          update={(fn) => void apply(fn)}
          onDone={(ruleText) => void apply((g) => finish(g, { picked: g.cardUi?.picked as string[] | undefined, ruleText: ruleText ?? (g.cardUi?.rule as string | undefined) }))}
          onUndo={() => void apply(undo)}
          drawerTile={tileFor?.(open.by)}
        />
      )}

      <RulesSheet game={game} open={sheet === 'rules'} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title="Menü">
        <div className="mt-2 space-y-2">
          <MenuItem icon={<Undo2 size={18} />} label="Letzte Karte zurücklegen" disabled={!canUndo(game)} onClick={() => (void apply(undo), setSheet(null))} />
          {menuExtra}
          {canManage && (
            <>
              <MenuItem icon={<Users size={18} />} label="Spieler bearbeiten" onClick={() => setSheet('players')} />
              <MenuItem
                icon={<Shuffle size={18} />}
                label="Neu mischen"
                hint="Die übrigen Karten werden neu verteilt"
                disabled={game.current !== null}
                onClick={() => {
                  void apply((g) => reshuffle(g, Math.random));
                  sound.deal(6);
                  setSheet(null);
                }}
              />
              <MenuItem icon={<LogOut size={18} />} label="Spiel beenden" hint="Zurück zur Lobby, der Spielstand wird gelöscht" danger onClick={onEndGame} />
            </>
          )}
        </div>
      </Sheet>
      <Sheet open={sheet === 'players'} onClose={() => setSheet(null)} title="Spieler bearbeiten">
        {editPlayers}
      </Sheet>
    </div>
  );
}

export function MenuItem({ icon, label, hint, onClick, disabled, danger }: { icon: ReactNode; label: string; hint?: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border border-kc-gold/15 bg-white/[0.03] px-4 py-2.5 text-left transition-colors hover:bg-white/[0.06] disabled:opacity-40 ${danger ? 'text-kc-drink' : 'text-kc-cream'}`}
    >
      <span className={danger ? 'text-kc-drink' : 'text-kc-gold'}>{icon}</span>
      <span>
        <span className="block text-[15px] font-semibold">{label}</span>
        {hint && <span className="block text-[12px] text-kc-muted">{hint}</span>}
      </span>
    </button>
  );
}

/** Personen während des Spiels hinzufügen oder entfernen. `waiting`: Leute am Tisch, die noch nicht mitspielen (online). */
export function EditPlayers({
  players,
  turnId,
  onChange,
  waiting = [],
}: {
  players: KcPlayer[];
  turnId: string;
  onChange: (p: KcPlayer[]) => void;
  waiting?: { id: string; name: string }[];
}) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const add = (p: KcPlayer) => {
    if (players.some((x) => sameName(x.name, p.name))) return setMsg(`„${p.name}“ gibt es schon`);
    if (players.length >= MAX_PLAYERS) return setMsg(`Höchstens ${MAX_PLAYERS} Personen`);
    onChange([...players, p]);
    setMsg(null);
    return true;
  };
  return (
    <div className="mt-2">
      <p className="mb-3 text-[13px] text-kc-muted">Neue Personen setzen sich ans Ende der Runde (rechts von der letzten). Die Reihenfolge rückt passend nach.</p>
      <ul className="space-y-1.5">
        {players.map((p, i) => (
          <li key={p.id} className="flex h-12 items-center gap-3 rounded-xl border border-kc-gold/15 bg-white/[0.03] pl-3">
            <span className="w-5 text-right font-mono text-[12px] text-kc-dim">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-[15px]">{p.name}</span>
            {p.id === turnId && <span className="kc-label text-[10px] text-kc-gold">am Zug</span>}
            <button
              type="button"
              aria-label={`${p.name} entfernen`}
              disabled={players.length <= MIN_PLAYERS}
              onClick={() => onChange(players.filter((x) => x.id !== p.id))}
              className="grid size-11 place-items-center text-kc-muted hover:text-kc-drink disabled:opacity-30"
            >
              <X size={17} />
            </button>
          </li>
        ))}
      </ul>
      {waiting.length > 0 && (
        <div className="mt-4">
          <div className="kc-label mb-2 text-kc-gold">Am Tisch, spielt noch nicht mit</div>
          <div className="flex flex-wrap gap-2">
            {waiting.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => add({ id: w.id, name: w.name, drinksOn: null })}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-kc-gold/30 px-4 text-[15px] text-kc-cream hover:bg-white/[0.06]"
              >
                <Plus size={15} className="text-kc-gold" /> {w.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = normName(name);
          if (n && add({ id: newId(), name: n, drinksOn: null })) setName('');
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX}
          placeholder="Name hinzufügen"
          aria-label="Name hinzufügen"
          className="h-12 min-w-0 flex-1 rounded-xl border border-kc-gold/25 bg-white/[0.04] px-3.5 text-[16px] text-kc-cream placeholder:text-kc-dim focus:border-kc-gold focus:outline-none"
        />
        <button type="submit" className="kc-icon-btn size-12" aria-label="Hinzufügen">
          <Plus size={20} />
        </button>
      </form>
      {msg && <p className="mt-2 text-[13px] text-kc-drink">{msg}</p>}
    </div>
  );
}
