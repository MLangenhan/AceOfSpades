import { useReactions } from '../lib/reactions';
import { ReactionPicker, Soundboard } from '../components/Reactions';
import { MODE_LABEL, normalizeBjSettings, RULESET_LABEL } from '@blackjack';
import { Copy, LogOut } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AchievementBanner } from '../components/AchievementBanner';
import { BjTable, type BjPlayer } from '../components/bj/BjTable';
import { CameraButton } from '../components/CameraButton';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { VideoTile } from '../components/VideoTile';
import { useAchievementFeed } from '../lib/achievementFeed';
import { bjApi, useBjTable } from '../lib/bj';
import { getPrefs } from '../lib/prefs';
import { useCamera, useVideoMesh } from '../lib/video';

/** Blackjack online: Solo, gemeinsamer Tisch, Turnier oder Duell – mit Kamera wie bei Doppelkopf */
export function BlackjackTablePage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const t = useBjTable(code);
  const camera = useCamera();
  const { remotes, online } = useVideoMesh(t.table?.id, t.me, camera.stream);
  const feed = useAchievementFeed(t.table?.id ?? null);
  const reactions = useReactions(t.table?.id ?? null, t.me);
  const [busy, setBusy] = useState(false);

  const othersHere = t.members.some((m) => m.user_id !== t.me);
  useEffect(() => {
    if (t.table && othersHere && getPrefs().camera && camera.state === 'off') camera.start();
  }, [t.table?.id, othersHere]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vom Gastgeber entfernt → zurück zur Blackjack-Startseite
  const myMember = t.members.find((m) => m.user_id === t.me);
  const wasMember = useRef(false);
  useEffect(() => {
    if (myMember) wasMember.current = true;
    else if (wasMember.current && !t.loading && t.members.length > 0) {
      wasMember.current = false;
      toast('Du wurdest vom Tisch genommen', 'info');
      navigate('/blackjack');
    }
  }, [myMember, t.loading, t.members.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: (tableId: string) => Promise<unknown>) => {
    setBusy(true);
    try {
      await t.run(fn);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const players = useMemo(() => {
    const m = new Map<string, BjPlayer>();
    for (const x of t.members) {
      const isMe = x.user_id === t.me;
      m.set(x.user_id, {
        uid: x.user_id,
        name: x.display_name,
        stream: isMe ? camera.stream : remotes[x.user_id]?.stream,
        online: isMe || online.includes(x.user_id),
        connecting: !isMe && online.includes(x.user_id) && remotes[x.user_id]?.status === 'connecting',
        videoOff: isMe && !camera.enabled,
        title: x.title,
        badges: x.showcase,
        frame: x.frame,
        crown: x.crown,
        avatar: x.avatar,
        avatarColor: x.avatar_color,
        profileId: x.user_id,
      });
    }
    return m;
  }, [t.members, t.me, camera.stream, camera.enabled, remotes, online]);

  if (t.loading || t.error || !t.table) {
    return (
      <div className="flex h-full flex-col">
        <TopBar game="blackjack" />
        <div className="grid flex-1 place-items-center px-4">
          {t.loading ? (
            <span className="animate-pulse text-white/60">Tisch wird geladen …</span>
          ) : (
            <div className="panel max-w-md p-6 text-center">
              <p className="text-lg font-semibold">{t.error ?? 'Tisch nicht gefunden'}</p>
              <Link to="/blackjack" className="btn-primary mt-4">
                Zur Blackjack-Startseite
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  const table = t.table;
  const settings = normalizeBjSettings(table.settings);
  const isHost = table.host_id === t.me;
  const link = `${window.location.origin}${window.location.pathname}#/bj/${table.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Einladungslink kopiert', 'success');
    } catch {
      toast(link, 'info');
    }
  };
  const leave = () =>
    run(async (id) => {
      wasMember.current = false;
      await bjApi.leave(id);
      navigate('/blackjack');
    });

  const topBar = (
    <TopBar game="blackjack">
      <span className="tag hidden truncate text-[11px] text-white/55 md:inline">
        {MODE_LABEL[settings.mode]} · {RULESET_LABEL[settings.ruleset]}
      </span>
      {settings.mode !== 'solo' && (
        <button className="flex items-center gap-1.5 rounded-md bg-black/30 px-2 py-0.5 text-xs tracking-widest text-white/60 tabular-nums hover:text-white" onClick={copy} title="Einladungslink kopieren">
          {table.code} <Copy className="size-3" />
        </button>
      )}
      <span className="flex-1" />
      {/* Emotes und Soundboard wie bei Doppelkopf */}
      <ReactionPicker onReact={reactions.send} />
      <Soundboard onPlay={reactions.sendSound} />
      {othersHere && <CameraButton camera={camera} compact />}
      <button className="btn-ghost p-2" onClick={leave} title="Tisch verlassen" aria-label="Tisch verlassen" disabled={busy}>
        <LogOut className="size-4" />
      </button>
    </TopBar>
  );

  // Noch kein Spielstand: Duell wartet auf den zweiten Spieler
  if (!t.state) {
    return (
      <div className="flex h-full flex-col">
        {topBar}
        <div className="felt grid flex-1 place-items-center overflow-y-auto px-4 py-8">
          <div className="panel w-full max-w-lg p-6 text-center">
            <p className="tag text-[11px] text-white/45">{MODE_LABEL[settings.mode]}</p>
            <h1 className="display mt-1 text-4xl uppercase">Warte auf Mitspieler</h1>
            <p className="mt-2 text-sm text-white/65">Schick den Code oder Link an deinen Gegner. Sobald jemand beitritt, geht es los.</p>
            <button className="btn-primary mt-5 gap-2" onClick={copy}>
              <Copy className="size-4" /> {table.code} · Link kopieren
            </button>
            <div className="mt-6 grid grid-cols-2 gap-3">
              {t.members.map((m) => (
                <VideoTile key={m.user_id} stream={players.get(m.user_id)?.stream ?? null} name={m.display_name} mirror={m.user_id === t.me} className="aspect-[4/3] w-full">
                  <span className="tag absolute bottom-2 left-2 text-[10px]">{m.display_name}</span>
                </VideoTile>
              ))}
            </div>
            <button className="btn-ghost mt-4 text-xs" onClick={() => void t.reload()}>
              Neu laden
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {topBar}
      <BjTable
        state={t.state}
        me={t.me ?? ''}
        players={players}
        plate={!othersHere}
        isHost={isHost}
        busy={busy}
        onBet={(amount) => run((id) => bjApi.bet(id, amount))}
        onAction={(a) => run((id) => bjApi.act(id, a))}
        onDeal={() => run((id) => bjApi.deal(id))}
        onNudge={() => run((id) => bjApi.nudge(id))}
        onReset={() => run((id) => bjApi.reset(id))}
        reactions={reactions}
        sheetAction={
          isHost && t.state.phase !== 'playing' && settings.mode !== 'tournament' && settings.mode !== 'duel' ? (
            <button
              className="tag text-[11px] text-gold-300 transition-colors hover:text-gold-400"
              onClick={() => {
                if (window.confirm('Neuer Abend: Alle starten wieder mit 1.000 Chips. Die bisherigen Runden bleiben in der Statistik.')) void run((id) => bjApi.reset(id));
              }}
            >
              Neuer Abend
            </button>
          ) : undefined
        }
        overlay={<AchievementBanner event={feed.current} name={(uid) => players.get(uid)?.name ?? 'Jemand'} onDone={feed.done} />}
      />
    </div>
  );
}
