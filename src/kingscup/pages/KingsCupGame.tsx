import { useReducedMotion } from 'motion/react';
import { BookOpen, Menu, Plus, Shuffle, Undo2, Users, X, LogOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { sound } from '../../lib/sound';
import { preloadKcCards } from '../cards';
import { AceCountdown } from '../components/AceCountdown';
import { CardReveal } from '../components/CardReveal';
import { EndScreen } from '../components/EndScreen';
import { type Flying, Ring } from '../components/Ring';
import { RulesSheet } from '../components/RulesSheet';
import { Sheet } from '../components/Sheet';
import { Brand, Chip, CardView } from '../components/ui';
import { buzz, useKcHead, useWakeLock } from '../device';
import {
  canUndo,
  cardInfo,
  counts,
  currentPlayer,
  draw,
  drawRandom,
  type FinishInput,
  finish,
  glassLevel,
  type KcGame,
  type KcPlayer,
  newRound,
  nextPlayer,
  nextSuggestion,
  normName,
  reshuffle,
  sameName,
  setPlayers,
  undo,
} from '../engine';
import { MAX_PLAYERS, MIN_PLAYERS, NAME_MAX } from '../rules';
import { loadDeck, loadSetup, newId, saveSetup, useGame } from '../store';

/** A2 Tisch, A3 Karte gezogen, A5 Spielende */
export function KingsCupGame() {
  useKcHead("King's Cup · Ace of Spades");
  useWakeLock();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [game, setGameRaw] = useGame();
  const gameRef = useRef(game);
  const setGame = useCallback(
    (g: KcGame | null) => {
      gameRef.current = g;
      setGameRaw(g);
    },
    [setGameRaw],
  );
  const [flying, setFlying] = useState<Flying | null>(null);
  const [sheet, setSheet] = useState<'rules' | 'menu' | 'players' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => preloadKcCards(), []);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 2600);
    return () => window.clearTimeout(t);
  }, [error]);

  const run = (fn: (g: KcGame) => KcGame) => {
    const g = gameRef.current;
    if (!g) return null;
    try {
      const next = fn(g);
      setGame(next);
      return next;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  };

  const suggest = useCallback(
    (type: string, length: number) => {
      const g = gameRef.current!;
      const [next, idx] = nextSuggestion(g, type, length, Math.random);
      setGame(next);
      return idx;
    },
    [setGame],
  );

  const doDraw = (slot: number | null) => {
    if (flying) return;
    const next = run((g) => (slot === null ? drawRandom(g, Math.random) : draw(g, slot)));
    if (!next || next.current === null) return;
    const d = next.drawn[next.drawn.length - 1];
    const big = d.card.kind === 'std' && (d.card.rank === 'A' || d.card.rank === 'K');
    sound.card();
    buzz(15);
    if (big)
      window.setTimeout(() => {
        sound.slam();
        buzz([30, 40, 30]);
      }, 380);
    if (reduce) return;
    const info = cardInfo(next, d);
    setFlying({ slot: d.slot, card: d.card, info });
    window.setTimeout(() => setFlying(null), 520);
  };

  const onDone = (input: FinishInput) => {
    const next = run((g) => finish(g, input));
    if (next?.over) sound.win();
  };

  const drawnSet = useMemo(() => new Set(game?.drawn.map((d) => d.slot) ?? []), [game]);

  if (!game) return <Navigate to="/kingscup" replace />;

  if (game.over && game.current === null)
    return (
      <EndScreen
        game={game}
        onLobby={() => navigate('/kingscup')}
        onAgain={() => {
          setGame(newRound(game, loadDeck(), Math.random));
          sound.deal(8);
        }}
      />
    );

  const c = counts(game);
  const aceCards = game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'A').map((d) => d.card);
  const newestRule = c.activeRules[c.activeRules.length - 1];
  const open = game.current !== null && !flying ? game.drawn[game.drawn.length - 1] : null;
  const me = currentPlayer(game);

  return (
    <div className="kc-bg-game kc-screen flex h-full justify-center overflow-hidden text-kc-cream">
      <div className="flex h-full w-full max-w-[480px] flex-col">
        <header className="flex h-11 shrink-0 items-center justify-between">
          <Brand />
          <div className="flex gap-2">
            <button type="button" className="kc-icon-btn" aria-label="Regeln & Buddies" onClick={() => setSheet('rules')}>
              <BookOpen size={19} />
            </button>
            <button type="button" className="kc-icon-btn" aria-label="Menü" onClick={() => setSheet('menu')}>
              <Menu size={19} />
            </button>
          </div>
        </header>

        <div className="mt-2 flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="kc-label text-kc-gold">Am Zug</div>
            <div className="truncate font-display leading-[0.95] font-black uppercase" style={{ fontSize: 'clamp(38px, 13vw, 52px)' }}>
              {me.name}
            </div>
            <div className="truncate text-[13px] text-kc-muted">danach {nextPlayer(game).name}</div>
          </div>
          <AceCountdown aces={aceCards} />
        </div>

        <div className="relative min-h-0 flex-1 py-1">
          <Ring size={game.ring.length} drawn={drawnSet} glass={glassLevel(game)} kings={c.kings} onDraw={doDraw} disabled={!!flying || game.current !== null} flying={flying} />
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
          <button type="button" className="kc-btn-primary" onClick={() => doDraw(null)} disabled={!!flying || game.current !== null || c.left === 0}>
            Karte ziehen
          </button>
        </div>
      </div>

      {error && (
        <div role="status" className="fixed top-[max(env(safe-area-inset-top),16px)] left-1/2 z-[70] -translate-x-1/2 rounded-xl bg-kc-drink px-4 py-2 text-[14px] font-semibold text-kc-900">
          {error}
        </div>
      )}

      {open && <CardReveal key={open.slot} game={game} draw={open} onDone={onDone} onUndo={() => run(undo)} suggest={suggest} />}

      <RulesSheet game={game} open={sheet === 'rules'} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title="Menü">
        <div className="mt-2 space-y-2">
          <MenuItem icon={<Undo2 size={18} />} label="Letzte Karte zurücklegen" disabled={!canUndo(game)} onClick={() => (run(undo), setSheet(null))} />
          <MenuItem icon={<Users size={18} />} label="Spieler bearbeiten" onClick={() => setSheet('players')} />
          <MenuItem
            icon={<Shuffle size={18} />}
            label="Neu mischen"
            hint="Die übrigen Karten werden neu verteilt"
            disabled={game.current !== null}
            onClick={() => {
              run((g) => reshuffle(g, Math.random));
              sound.deal(6);
              setSheet(null);
            }}
          />
          <MenuItem
            icon={<LogOut size={18} />}
            label="Spiel beenden"
            hint="Zurück zur Lobby, der Spielstand wird gelöscht"
            danger
            onClick={() => {
              setGame(null);
              navigate('/kingscup');
            }}
          />
        </div>
      </Sheet>
      <Sheet open={sheet === 'players'} onClose={() => setSheet(null)} title="Spieler bearbeiten">
        <EditPlayers
          players={game.players}
          turnId={me.id}
          onChange={(players) => {
            const next = run((g) => setPlayers(g, players));
            if (next) saveSetup({ ...loadSetup(), players: next.players });
          }}
        />
      </Sheet>
    </div>
  );
}

function MenuItem({ icon, label, hint, onClick, disabled, danger }: { icon: React.ReactNode; label: string; hint?: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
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

/** Personen während des Spiels hinzufügen oder entfernen */
function EditPlayers({ players, turnId, onChange }: { players: KcPlayer[]; turnId: string; onChange: (p: KcPlayer[]) => void }) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const add = () => {
    const n = normName(name);
    if (!n) return;
    if (players.some((p) => sameName(p.name, n))) return setMsg(`„${n}“ gibt es schon`);
    if (players.length >= MAX_PLAYERS) return setMsg(`Höchstens ${MAX_PLAYERS} Personen`);
    onChange([...players, { id: newId(), name: n, drinksOn: null }]);
    setName('');
    setMsg(null);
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
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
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
