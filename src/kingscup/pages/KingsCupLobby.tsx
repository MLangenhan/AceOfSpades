import { Reorder, useDragControls } from 'motion/react';
import { ArrowLeft, ChevronRight, GripVertical, LogIn, Plus, Share, Wifi, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackToStart } from '../../components/KinoTransition';
import { useAuth } from '../../lib/auth';
import { sound } from '../../lib/sound';
import { preloadKcCards } from '../cards';
import { Brand, Crown, Segment } from '../components/ui';
import { isPhone, isStandalone, useKcHead } from '../device';
import { activeExtras, createGame, deckSize, type KcPlayer, normName, sameName } from '../engine';
import { ACE_MODE_LABEL, type AceMode, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX } from '../rules';
import { kcApi } from '../online';
import { hideHint, hintHidden, loadGame, newId, saveGame, useDeck, useSetup } from '../store';

/** Kleiner Sitzplan: Initialen im Uhrzeigersinn um das Glas, die erste Person gold */
function SeatPlan({ players }: { players: KcPlayer[] }) {
  const n = players.length;
  return (
    <svg viewBox="0 0 112 112" width="112" height="112" className="shrink-0" aria-label="Sitzplan" role="img">
      <circle cx="56" cy="56" r="42" fill="none" stroke="rgba(226,194,117,.35)" strokeDasharray="3 4" />
      <path d="M47 46L65 46L63 66Q62.8 68 61 68L51 68Q49.2 68 49 66Z" fill="rgba(217,168,67,.5)" stroke="#e2c275" strokeWidth="1.4" />
      {players.map((p, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1);
        const x = 56 + 42 * Math.cos(a);
        const y = 56 + 42 * Math.sin(a);
        const first = i === 0;
        const r = n > 10 ? 7 : 9;
        return (
          <g key={p.id}>
            <circle cx={x} cy={y} r={r} fill={first ? '#e2c275' : '#1d2650'} stroke="#e2c275" strokeWidth="1" />
            <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={n > 10 ? 7 : 9} fontWeight="700" fill={first ? '#0a0f24' : '#f4ecd8'} fontFamily="Geist Variable, sans-serif">
              {p.name.slice(0, 1).toUpperCase()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function PlayerRow({
  p,
  i,
  onRename,
  onRemove,
  onMark,
}: {
  p: KcPlayer;
  i: number;
  onRename: (n: string) => boolean;
  onRemove: () => void;
  onMark: (m: 'J' | 'Q' | null) => void;
}) {
  const controls = useDragControls();
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(p.name);
  return (
    <Reorder.Item
      value={p}
      dragListener={false}
      dragControls={controls}
      className="flex h-12 items-center gap-1 rounded-xl border border-kc-gold/15 bg-kc-900/80 pr-1 backdrop-blur-sm"
      whileDrag={{ scale: 1.02, boxShadow: '0 10px 30px rgba(0,0,0,.5)' }}
    >
      <button
        type="button"
        aria-label={`${p.name} verschieben`}
        onPointerDown={(e) => controls.start(e)}
        className="grid h-full w-9 shrink-0 cursor-grab touch-none place-items-center text-kc-dim active:cursor-grabbing"
      >
        <GripVertical size={17} />
      </button>
      <span className="w-5 shrink-0 font-mono text-[12px] text-kc-dim">{i + 1}</span>
      {edit ? (
        <input
          autoFocus
          value={val}
          maxLength={NAME_MAX}
          aria-label="Name ändern"
          onChange={(e) => setVal(e.target.value)}
          onBlur={() => {
            if (!onRename(val)) setVal(p.name);
            setEdit(false);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="h-9 min-w-0 flex-1 rounded-lg border border-kc-gold/40 bg-white/[0.05] px-2 text-[16px] text-kc-cream focus:outline-none"
        />
      ) : (
        <button type="button" onClick={() => setEdit(true)} className="h-full min-w-0 flex-1 truncate text-left text-[16px] text-kc-cream" aria-label={`${p.name} umbenennen`}>
          {p.name}
        </button>
      )}
      <div className="w-[92px] shrink-0">
        <Segment
          small
          label={`${p.name} trinkt bei`}
          value={p.drinksOn}
          options={[
            { value: 'J', label: 'Bube' },
            { value: 'Q', label: 'Dame' },
          ]}
          onChange={(v) => onMark(p.drinksOn === v ? null : v)}
        />
      </div>
      <button type="button" aria-label={`${p.name} entfernen`} onClick={onRemove} className="grid size-10 shrink-0 place-items-center text-kc-muted hover:text-kc-drink">
        <X size={17} />
      </button>
    </Reorder.Item>
  );
}

/** A1 Lobby */
export function KingsCupLobby() {
  useKcHead("King's Cup · Ace of Spades");
  const navigate = useNavigate();
  const back = useBackToStart();
  const [setup, setSetup] = useSetup();
  const [deck] = useDeck();
  const [running] = useState(() => {
    const g = loadGame();
    return g && !g.over ? g : null;
  });
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [hint, setHint] = useState(() => isPhone() && !isStandalone() && !hintHidden());

  useEffect(() => preloadKcCards(), []);

  const players = setup.players;
  const setPlayers = (p: KcPlayer[]) => setSetup((s) => ({ ...s, players: p }));

  const add = () => {
    const n = normName(name);
    if (!n) return;
    if (players.some((p) => sameName(p.name, n))) return setMsg(`„${n}“ gibt es schon`);
    if (players.length >= MAX_PLAYERS) return setMsg(`Höchstens ${MAX_PLAYERS} Personen`);
    setPlayers([...players, { id: newId(), name: n, drinksOn: null }]);
    setName('');
    setMsg(null);
  };

  const start = () => {
    try {
      saveGame(createGame(setup, deck, Math.random));
      sound.deal(10);
      navigate('/kingscup/spiel');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const extrasOn = activeExtras(deck).length;
  const total = deckSize(deck);
  const stdCount = total - extrasOn - deck.custom.reduce((a, c) => a + c.count, 0);
  const customCount = total - stdCount - extrasOn;

  return (
    <div className="kc-bg-lobby kc-screen h-full overflow-y-auto text-kc-cream">
      {back.overlay}
      <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col">
        <header className="flex h-11 items-center justify-between">
          <a href="#/" onClick={back.go} className="-ml-2 inline-flex h-11 items-center gap-1.5 px-2 text-[14px] text-kc-muted hover:text-kc-cream">
            <ArrowLeft size={16} aria-hidden /> Spiele
          </a>
          <Brand />
        </header>

        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display leading-[0.9] font-black uppercase" style={{ fontSize: 'clamp(38px, 12vw, 46px)' }}>
              Wer spielt mit?
            </h1>
            <p className="mt-2 text-[14px] leading-snug text-kc-muted">Im Uhrzeigersinn eintragen – so wird reihum gezogen.</p>
          </div>
          <SeatPlan players={players} />
        </div>

        {hint && (
          <div className="kc-panel mt-4 flex items-start gap-3 px-3.5 py-3 text-[13px] text-kc-body">
            <Share size={16} className="mt-0.5 shrink-0 text-kc-gold" aria-hidden />
            <span className="flex-1">Tipp: Über Teilen → Zum Home-Bildschirm wird King's Cup zur App.</span>
            <button
              type="button"
              aria-label="Hinweis ausblenden"
              onClick={() => {
                hideHint();
                setHint(false);
              }}
              className="-m-2 grid size-10 shrink-0 place-items-center text-kc-muted"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="mt-5 mb-2 flex items-end justify-between">
          <span className="kc-label text-kc-gold">
            {players.length} Spieler
          </span>
          <span className="kc-label mr-12 text-[10px] text-kc-muted">trinkt bei</span>
        </div>
        <Reorder.Group axis="y" values={players} onReorder={setPlayers} className="space-y-1.5">
          {players.map((p, i) => (
            <PlayerRow
              key={p.id}
              p={p}
              i={i}
              onRename={(v) => {
                const n = normName(v);
                if (!n || players.some((o) => o.id !== p.id && sameName(o.name, n))) {
                  if (n) setMsg(`„${n}“ gibt es schon`);
                  return false;
                }
                setPlayers(players.map((o) => (o.id === p.id ? { ...o, name: n } : o)));
                return true;
              }}
              onRemove={() => setPlayers(players.filter((o) => o.id !== p.id))}
              onMark={(m) => setPlayers(players.map((o) => (o.id === p.id ? { ...o, drinksOn: m } : o)))}
            />
          ))}
        </Reorder.Group>

        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setMsg(null);
            }}
            maxLength={NAME_MAX}
            placeholder="Name hinzufügen"
            aria-label="Name hinzufügen"
            enterKeyHint="done"
            className="h-12 min-w-0 flex-1 rounded-xl border border-kc-gold/25 bg-white/[0.04] px-3.5 text-[16px] text-kc-cream placeholder:text-kc-dim focus:border-kc-gold focus:outline-none"
          />
          <button type="submit" className="kc-icon-btn size-12" aria-label="Hinzufügen" disabled={players.length >= MAX_PLAYERS}>
            <Plus size={20} />
          </button>
        </form>
        {msg && <p className="mt-2 text-[13px] text-kc-drink">{msg}</p>}

        <div className="mt-6">
          <div className="kc-label mb-2 text-kc-gold">Ass-Regel gilt</div>
          <Segment<AceMode>
            value={setup.aceMode}
            label="Ass-Regel gilt"
            options={[
              { value: 'end', label: ACE_MODE_LABEL.end },
              { value: 'next', label: ACE_MODE_LABEL.next },
            ]}
            onChange={(v) => setSetup((s) => ({ ...s, aceMode: v }))}
          />
        </div>

        <button type="button" onClick={() => navigate('/kingscup/deck')} className="kc-panel mt-4 flex min-h-14 items-center gap-3 px-4 text-left hover:bg-white/[0.06]">
          <Crown size={16} className="text-kc-gold" />
          <span className="flex-1 text-[15px]">
            <span className="font-semibold">Deck</span>
            <span className="text-kc-muted">
              {' '}
              · {stdCount} Karten{extrasOn ? ` + ${extrasOn} Extras` : ''}
              {customCount ? ` + ${customCount} eigene` : ''}
            </span>
          </span>
          <ChevronRight size={18} className="text-kc-gold" />
        </button>

        <div className="mt-auto space-y-2.5 pt-8">
          {running ? (
            <>
              <button type="button" className="kc-btn-primary" onClick={() => navigate('/kingscup/spiel')}>
                Spiel fortsetzen
              </button>
              <button type="button" className="kc-btn-secondary" onClick={start} disabled={players.length < MIN_PLAYERS}>
                Neues Spiel
              </button>
            </>
          ) : (
            <button type="button" className="kc-btn-primary" onClick={start} disabled={players.length < MIN_PLAYERS}>
              Ring auslegen
            </button>
          )}
          <OnlineEntry />
          <p className="pt-1 text-center text-[12px] text-kc-dim">Ab 18. Wasser zählt auch.</p>
        </div>
      </div>
    </div>
  );
}

/** Online-Runde: Tisch mit Code eröffnen oder beitreten, alle sehen den Tisch auf dem eigenen Handy */
function OnlineEntry() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const needLogin = () => navigate('/login', { state: { from: '/kingscup' } });
  const open = async () => {
    if (!session) return needLogin();
    setBusy(true);
    try {
      const t = await kcApi.createTable();
      navigate(`/kc/${t.code}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="kc-panel mt-6 space-y-3 px-4 py-4">
      <div className="flex items-center gap-2">
        <Wifi size={16} className="text-kc-gold" aria-hidden />
        <span className="kc-label text-kc-gold">Online-Runde</span>
      </div>
      <p className="text-[13px] leading-snug text-kc-muted">Jede:r sieht den Tisch live auf dem eigenen Handy, mit Kamera. Braucht eine Anmeldung.</p>
      <button type="button" className="kc-btn-secondary" onClick={() => void open()} disabled={busy}>
        {session ? 'Runde eröffnen' : 'Anmelden und Runde eröffnen'}
      </button>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const c = code.trim().toUpperCase();
          const fromLink = c.match(/\/KC\/([A-Z0-9]+)/)?.[1];
          if (!c) return;
          if (!session) return needLogin();
          navigate(`/kc/${fromLink ?? c}`);
        }}
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Code oder Link"
          aria-label="Code oder Link zum Beitreten"
          autoCapitalize="characters"
          className="h-12 min-w-0 flex-1 rounded-xl border border-kc-gold/25 bg-white/[0.04] px-3.5 font-mono text-[16px] tracking-widest text-kc-cream uppercase placeholder:font-sans placeholder:tracking-normal placeholder:normal-case placeholder:text-kc-dim focus:border-kc-gold focus:outline-none"
        />
        <button type="submit" className="kc-icon-btn size-12" aria-label="Beitreten">
          <LogIn size={19} />
        </button>
      </form>
      {err && <p className="text-[13px] text-kc-drink">{err}</p>}
    </div>
  );
}
