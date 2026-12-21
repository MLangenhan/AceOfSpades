import { Reorder } from 'motion/react';
import { ArrowLeft, Check, ChevronRight, Copy, GripVertical, LogOut, Plus, Video, VideoOff, X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { VideoTile } from '../../components/VideoTile';
import { getPrefs } from '../../lib/prefs';
import { sound } from '../../lib/sound';
import { useCamera, useVideoMesh } from '../../lib/video';
import { Board, EditPlayers, MenuItem } from '../components/Board';
import { Brand, Crown, Segment } from '../components/ui';
import { useKcHead, useWakeLock } from '../device';
import { activeExtras, currentPlayer, deckSize, type KcGame, newRound, setPlayers } from '../engine';
import { addGuest, isGuest, type KcOnlineState, kcApi, removeGuest, type Seat, seating, startOnline, useKcTable } from '../online';
import { ACE_MODE_LABEL, type AceMode, MIN_PLAYERS, NAME_MAX } from '../rules';
import { loadDeck, newId } from '../store';
import { KcToast } from './KingsCupGame';

type Cam = ReturnType<typeof useCamera>;

/** King's Cup online: Runde mit Code, alle sehen den Tisch live, mit Kameras */
export function KingsCupTable() {
  const { code = '' } = useParams();
  useKcHead("King's Cup · Ace of Spades");
  useWakeLock();
  const navigate = useNavigate();
  const t = useKcTable(code);
  const camera = useCamera();
  const { remotes, online } = useVideoMesh(t.table?.id, t.me, camera.stream);
  const [toast, setToast] = useState<string | null>(null);

  const say = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((m) => (m === msg ? null : m)), 2600);
  };

  const othersHere = t.members.some((m) => m.user_id !== t.me);
  useEffect(() => {
    if (t.table && othersHere && getPrefs().camera && camera.state === 'off') camera.start();
  }, [t.table?.id, othersHere]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vom Gastgeber entfernt → zurück zur Lobby
  const mine = t.members.some((m) => m.user_id === t.me);
  const wasMember = useRef(false);
  useEffect(() => {
    if (mine) wasMember.current = true;
    else if (wasMember.current && !t.loading && t.members.length > 0) {
      wasMember.current = false;
      navigate('/kingscup');
    }
  }, [mine, t.loading, t.members.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutate = async (fn: (s: KcOnlineState) => KcOnlineState) => {
    try {
      return await t.mutate(fn);
    } catch (e) {
      say((e as Error).message);
      return null;
    }
  };

  const tile = (id: string, opts: { size: 'strip' | 'mini' | 'lobby'; turn?: boolean }) => {
    const m = t.members.find((x) => x.user_id === id);
    if (!m) return null;
    const isMe = id === t.me;
    const cls = opts.size === 'mini' ? 'size-10 shrink-0 rounded-lg' : opts.size === 'strip' ? 'h-[62px] w-[62px] shrink-0 sm:h-20 sm:w-20' : 'aspect-[4/3] w-full';
    return (
      <VideoTile
        key={id}
        stream={isMe ? camera.stream : remotes[id]?.stream}
        name={m.display_name}
        mirror={isMe}
        videoOff={isMe && !camera.enabled}
        connecting={!isMe && online.includes(id) && remotes[id]?.status === 'connecting'}
        small={opts.size !== 'lobby'}
        avatar={m.avatar}
        avatarColor={m.avatar_color}
        className={`${cls} ${opts.turn ? 'shadow-[0_0_0_2px_#e2c275]' : ''}`}
      />
    );
  };

  if (t.loading || t.error || !t.table || !t.state) {
    return (
      <div className="kc-bg-lobby kc-screen grid h-full place-items-center text-kc-cream">
        {t.loading || (!t.error && t.table) ? (
          <span className="animate-pulse text-kc-muted">Tisch wird geladen …</span>
        ) : (
          <div className="kc-panel max-w-sm p-6 text-center">
            <p className="text-[17px] font-semibold">{t.error ?? 'Tisch nicht gefunden'}</p>
            <Link to="/kingscup" className="kc-btn-primary mt-4">
              Zur Lobby
            </Link>
          </div>
        )}
      </div>
    );
  }

  const table = t.table;
  const state = t.state;
  const hostHere = t.members.some((m) => m.user_id === table.host_id);
  const lead = table.host_id === t.me || !hostHere;
  const link = `${window.location.origin}${window.location.pathname}#/kc/${table.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      say('Einladungslink kopiert');
    } catch {
      say(link);
    }
  };
  const leave = async () => {
    wasMember.current = false;
    try {
      await kcApi.leave(table.id);
    } catch (e) {
      say((e as Error).message);
    }
    navigate('/kingscup');
  };

  const camBtn = othersHere ? <CamButton camera={camera} /> : null;
  const codeChip = (
    <button type="button" onClick={copy} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-kc-gold/[0.22] px-2.5 font-mono text-[13px] tracking-widest text-kc-gold" aria-label="Einladungslink kopieren">
      {table.code} <Copy size={13} aria-hidden />
    </button>
  );

  if (!state.game)
    return (
      <>
        <OnlineLobby
          state={state}
          members={t.members}
          me={t.me ?? ''}
          lead={lead}
          tile={(id) => tile(id, { size: 'lobby' })}
          header={
            <>
              {codeChip}
              {camBtn}
            </>
          }
          onLeave={leave}
          onCopy={copy}
          mutate={mutate}
          onStart={async () => {
            const next = await mutate((s) => startOnline(s, t.members, loadDeck(), Math.random));
            if (next) sound.deal(10);
          }}
        />
        {toast && <KcToast text={toast} />}
      </>
    );

  const game = state.game;
  const apply = async (fn: (g: KcGame) => KcGame) => {
    const next = await mutate((s) => (s.game ? { ...s, game: fn(s.game) } : s));
    return next?.game ?? null;
  };
  const turnId = currentPlayer(game).id;
  const camIds = game.players.map((p) => p.id).filter((id) => t.members.some((m) => m.user_id === id));
  const waiting = t.members.filter((m) => !game.players.some((p) => p.id === m.user_id)).map((m) => ({ id: m.user_id, name: m.display_name }));
  const toLobby = () => void mutate((s) => ({ ...s, game: null }));

  return (
    <>
      <Board
        online
        game={game}
        apply={apply}
        canManage={lead}
        headerExtra={
          <>
            {codeChip}
            {camBtn}
          </>
        }
        camStrip={
          othersHere && camIds.length > 0 ? (
            <div className="-mx-4 mt-2 flex shrink-0 gap-2 overflow-x-auto px-4 pb-1" aria-label="Kameras">
              {camIds.map((id) => (
                <div key={id} className="flex shrink-0 flex-col items-center gap-1">
                  {tile(id, { size: 'strip', turn: id === turnId })}
                  <span className={`max-w-[62px] truncate text-[10px] ${id === turnId ? 'text-kc-gold' : 'text-kc-muted'}`}>{game.players.find((p) => p.id === id)?.name}</span>
                </div>
              ))}
            </div>
          ) : undefined
        }
        tileFor={(id) => tile(id, { size: 'mini' })}
        menuExtra={<MenuItem icon={<LogOut size={18} />} label="Tisch verlassen" hint="Du kannst mit dem Code wieder rein" onClick={() => void leave()} />}
        onLobby={toLobby}
        onAgain={() => {
          void mutate((s) => (s.game ? { ...s, game: newRound(s.game, loadDeck(), Math.random) } : s));
          sound.deal(8);
        }}
        onEndGame={() => {
          if (window.confirm('Spiel für alle beenden und zurück in die Lobby?')) toLobby();
        }}
        editPlayers={
          <EditPlayers
            players={game.players}
            turnId={turnId}
            waiting={waiting}
            onChange={(players) => {
              // Neue Leute ohne Konto werden Gäste
              const named = players.map((p) => (t.members.some((m) => m.user_id === p.id) || isGuest(p.id) ? p : { ...p, id: `g:${p.id}` }));
              void mutate((s) => {
                if (!s.game) return s;
                const guests = [...s.guests.filter((g) => named.some((p) => p.id === g.id)), ...named.filter((p) => isGuest(p.id) && !s.guests.some((g) => g.id === p.id)).map((p) => ({ id: p.id, name: p.name }))];
                return { ...s, guests, order: named.map((p) => p.id), game: setPlayers(s.game, named) };
              });
            }}
          />
        }
      />
      {toast && <KcToast text={toast} />}
    </>
  );
}

function CamButton({ camera }: { camera: Cam }) {
  const on = camera.state === 'on' && camera.enabled;
  return (
    <button
      type="button"
      className="kc-icon-btn"
      aria-label={on ? 'Kamera aus' : 'Kamera an'}
      aria-pressed={on}
      onClick={() => (camera.state !== 'on' ? camera.start() : camera.toggle())}
    >
      {on ? <Video size={18} /> : <VideoOff size={18} />}
    </button>
  );
}

/** Lobby der Online-Runde: wer sitzt wo, Gäste ohne Handy, Ass-Regel, Start */
function OnlineLobby({
  state,
  members,
  me,
  lead,
  tile,
  header,
  onLeave,
  onCopy,
  mutate,
  onStart,
}: {
  state: KcOnlineState;
  members: { user_id: string; display_name: string }[];
  me: string;
  lead: boolean;
  tile: (id: string) => ReactNode;
  header: ReactNode;
  onLeave: () => void;
  onCopy: () => void;
  mutate: (fn: (s: KcOnlineState) => KcOnlineState) => Promise<KcOnlineState | null>;
  onStart: () => void;
}) {
  const navigate = useNavigate();
  const seats = useMemo(() => seating(state, members), [state, members]);
  const [guest, setGuest] = useState('');
  const [order, setOrder] = useState<Seat[]>(seats);
  useEffect(() => setOrder(seats), [seats]);
  const deck = loadDeck();
  const extrasOn = activeExtras(deck).length;
  const withCam = members.filter((m) => m.user_id !== me).length > 0;

  const mark = (id: string, m: 'J' | 'Q' | null) =>
    mutate((s) => {
      const marks = { ...s.marks };
      if (m) marks[id] = m;
      else delete marks[id];
      return { ...s, marks };
    });

  return (
    <div className="kc-bg-lobby kc-screen h-full overflow-y-auto text-kc-cream">
      <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col">
        <header className="flex h-11 items-center justify-between gap-2">
          <Link to="/kingscup" className="-ml-2 inline-flex h-11 items-center gap-1.5 px-2 text-[14px] text-kc-muted hover:text-kc-cream">
            <ArrowLeft size={16} aria-hidden /> Lobby
          </Link>
          <div className="flex items-center gap-2">{header}</div>
        </header>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Brand />
            <h1 className="mt-2 font-display leading-[0.9] font-black uppercase" style={{ fontSize: 'clamp(34px, 11vw, 44px)' }}>
              Online-Runde
            </h1>
            <p className="mt-2 text-[14px] leading-snug text-kc-muted">Alle mit Handy treten mit dem Code bei. Wer keins hat, kommt als Gast dazu.</p>
          </div>
        </div>

        {withCam && <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">{members.map((m) => <div key={m.user_id}>{tile(m.user_id)}</div>)}</div>}

        <button type="button" onClick={onCopy} className="kc-panel mt-4 flex min-h-12 items-center gap-3 px-4 text-left text-[14px] hover:bg-white/[0.06]">
          <Copy size={16} className="text-kc-gold" aria-hidden />
          <span className="flex-1">Einladungslink kopieren</span>
        </button>

        <div className="mt-5 mb-2 flex items-end justify-between">
          <span className="kc-label text-kc-gold">{seats.length} Spieler · im Uhrzeigersinn</span>
          <span className="kc-label mr-11 text-[10px] text-kc-muted">trinkt bei</span>
        </div>
        <Reorder.Group
          axis="y"
          values={order}
          onReorder={lead ? setOrder : () => undefined}
          className="space-y-1.5"
        >
          {order.map((p, i) => (
            <Reorder.Item
              key={p.id}
              value={p}
              drag={lead ? 'y' : false}
              onDragEnd={() => lead && void mutate((s) => ({ ...s, order: order.map((x) => x.id) }))}
              className="flex h-12 items-center gap-1 rounded-xl border border-kc-gold/15 bg-kc-900/80 pr-1"
            >
              <span className={`grid h-full w-8 shrink-0 place-items-center ${lead ? 'cursor-grab touch-none text-kc-dim' : 'text-transparent'}`} aria-hidden>
                <GripVertical size={16} />
              </span>
              <span className="w-5 shrink-0 font-mono text-[12px] text-kc-dim">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[16px]">
                {p.name}
                {p.guest && <span className="ml-1.5 text-[12px] text-kc-muted">Gast</span>}
                {p.id === me && <span className="ml-1.5 text-[12px] text-kc-gold">du</span>}
              </span>
              <div className="w-[92px] shrink-0">
                <Segment
                  small
                  label={`${p.name} trinkt bei`}
                  value={state.marks[p.id] ?? null}
                  options={[
                    { value: 'J', label: 'Bube' },
                    { value: 'Q', label: 'Dame' },
                  ]}
                  onChange={(v) => (lead || p.id === me || p.guest) && void mark(p.id, state.marks[p.id] === v ? null : v)}
                />
              </div>
              {p.guest ? (
                <button type="button" aria-label={`${p.name} entfernen`} onClick={() => void mutate((s) => removeGuest(s, p.id))} className="grid size-10 shrink-0 place-items-center text-kc-muted hover:text-kc-drink">
                  <X size={17} />
                </button>
              ) : (
                <span className="w-10 shrink-0" />
              )}
            </Reorder.Item>
          ))}
        </Reorder.Group>

        <form
          className="mt-2 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await mutate((s) => addGuest(s, members, guest, `g:${newId()}`));
            if (ok) setGuest('');
          }}
        >
          <input
            value={guest}
            onChange={(e) => setGuest(e.target.value)}
            maxLength={NAME_MAX}
            placeholder="Gast ohne Handy hinzufügen"
            aria-label="Gast hinzufügen"
            className="h-12 min-w-0 flex-1 rounded-xl border border-kc-gold/25 bg-white/[0.04] px-3.5 text-[16px] text-kc-cream placeholder:text-kc-dim focus:border-kc-gold focus:outline-none"
          />
          <button type="submit" className="kc-icon-btn size-12" aria-label="Gast hinzufügen">
            <Plus size={20} />
          </button>
        </form>

        <div className="mt-6">
          <div className="kc-label mb-2 text-kc-gold">Ass-Regel gilt</div>
          <Segment<AceMode>
            value={state.aceMode}
            label="Ass-Regel gilt"
            options={[
              { value: 'end', label: ACE_MODE_LABEL.end },
              { value: 'next', label: ACE_MODE_LABEL.next },
            ]}
            onChange={(v) => lead && void mutate((s) => ({ ...s, aceMode: v }))}
          />
        </div>

        {lead && (
          <button type="button" onClick={() => navigate('/kingscup/deck')} className="kc-panel mt-4 flex min-h-14 items-center gap-3 px-4 text-left hover:bg-white/[0.06]">
            <Crown size={16} className="text-kc-gold" />
            <span className="flex-1 text-[15px]">
              <span className="font-semibold">Dein Deck</span>
              <span className="text-kc-muted">
                {' '}
                · {deckSize(deck)} Karten{extrasOn ? `, davon ${extrasOn} Extras` : ''}
              </span>
            </span>
            <ChevronRight size={18} className="text-kc-gold" />
          </button>
        )}

        <div className="mt-auto space-y-2.5 pt-8">
          {lead ? (
            <button type="button" className="kc-btn-primary" onClick={onStart} disabled={seats.length < MIN_PLAYERS}>
              Ring auslegen
            </button>
          ) : (
            <div className="kc-panel flex min-h-14 items-center justify-center gap-2 px-4 text-[14px] text-kc-muted">
              <Check size={16} className="text-kc-gold" aria-hidden /> Du bist dabei. Der Gastgeber legt den Ring aus.
            </div>
          )}
          <button type="button" className="kc-btn-secondary" onClick={onLeave}>
            Tisch verlassen
          </button>
          <p className="pt-1 text-center text-[12px] text-kc-dim">Ab 18. Wasser zählt auch.</p>
        </div>
      </div>
    </div>
  );
}
