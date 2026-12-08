import { MAX_SEATS, normalizePkSettings, PK_BOT_LEVEL_LABEL, type PkSettings, SPEED_LABEL } from '@poker';
import { Copy, LogOut } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AchievementBanner } from '../components/AchievementBanner';
import { CameraButton } from '../components/CameraButton';
import { PkTable, type PkPlayer } from '../components/pk/PkTable';
import { ReactionPicker, Soundboard } from '../components/Reactions';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { useAchievementFeed } from '../lib/achievementFeed';
import { pkApi, usePkDriver, usePkTable } from '../lib/pk';
import { getPrefs } from '../lib/prefs';
import { useReactions } from '../lib/reactions';
import { useCamera, useVideoMesh } from '../lib/video';
import { PkSettingsForm } from './PokerLocalPage';

/** Poker online: Sit & Go mit Freunden und Bots, mit Kamera wie bei Doppelkopf */
export function PokerTablePage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const t = usePkTable(code);
  const camera = useCamera();
  const { remotes, online } = useVideoMesh(t.table?.id, t.me, camera.stream);
  const feed = useAchievementFeed(t.table?.id ?? null);
  const reactions = useReactions(t.table?.id ?? null, t.me);
  const [busy, setBusy] = useState(false);

  const othersHere = t.members.some((m) => m.user_id !== t.me);
  useEffect(() => {
    if (t.table && othersHere && getPrefs().camera && camera.state === 'off') camera.start();
  }, [t.table?.id, othersHere]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vom Gastgeber entfernt → zurück zur Poker-Startseite
  const myMember = t.members.find((m) => m.user_id === t.me);
  const wasMember = useRef(false);
  useEffect(() => {
    if (myMember) wasMember.current = true;
    else if (wasMember.current && !t.loading && t.members.length > 0) {
      wasMember.current = false;
      toast('Du wurdest vom Tisch genommen', 'info');
      navigate('/poker');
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

  // Bots, nächste Hand, Zeitüberschreitung: der erste anwesende Mensch stößt an, die anderen als Reserve
  const humans = t.state ? t.state.seats.filter((x) => !x.bot).map((x) => x.uid) : [];
  const driver = humans.find((u) => u === t.me || online.includes(u)) ?? t.me;
  usePkDriver(t.state, (kind) => t.run((id) => (kind === 'bot' ? pkApi.botStep(id) : pkApi.nudge(id))), { primary: driver === t.me });

  const players = useMemo(() => {
    const m = new Map<string, PkPlayer>();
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

  if (t.loading || t.error || !t.table || !t.state) {
    return (
      <div className="flex h-full flex-col">
        <TopBar game="poker" />
        <div className="grid flex-1 place-items-center px-4">
          {t.loading || (!t.error && t.table) ? (
            <span className="animate-pulse text-white/60">Tisch wird geladen …</span>
          ) : (
            <div className="panel max-w-md p-6 text-center">
              <p className="text-lg font-semibold">{t.error ?? 'Tisch nicht gefunden'}</p>
              <Link to="/poker" className="btn-primary mt-4">
                Zur Poker-Startseite
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  const table = t.table;
  const state = t.state;
  const settings = normalizePkSettings(table.settings);
  const isHost = table.host_id === t.me;
  const link = `${window.location.origin}${window.location.pathname}#/pk/${table.code}`;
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
      await pkApi.leave(id);
      navigate('/poker');
    });
  const humanCount = t.members.filter((m) => !m.spectator).length;
  const changeSettings = (s: PkSettings) => run((id) => pkApi.updateSettings(id, { ...s, mode: 'sng', bots: Math.min(s.bots, MAX_SEATS - humanCount) }));

  return (
    <div className="flex h-full flex-col">
      <TopBar game="poker">
        <span className="tag hidden truncate text-[11px] text-white/55 md:inline">
          Sit &amp; Go · {SPEED_LABEL[settings.speed]}
          {settings.bots ? ` · ${settings.bots} Bots (${PK_BOT_LEVEL_LABEL[settings.botLevel]})` : ''}
        </span>
        <button className="flex items-center gap-1.5 rounded-md bg-black/30 px-2 py-0.5 text-xs tracking-widest text-white/60 tabular-nums hover:text-white" onClick={copy} title="Einladungslink kopieren">
          {table.code} <Copy className="size-3" />
        </button>
        <span className="flex-1" />
        <ReactionPicker onReact={reactions.send} />
        <Soundboard onPlay={reactions.sendSound} />
        {othersHere && <CameraButton camera={camera} compact />}
        <button className="btn-ghost p-2" onClick={leave} title="Tisch verlassen" aria-label="Tisch verlassen" disabled={busy}>
          <LogOut className="size-4" />
        </button>
      </TopBar>
      <PkTable
        state={state}
        me={t.me ?? ''}
        players={players}
        plate={!othersHere}
        busy={busy}
        onAct={(a) => run((id) => pkApi.act(id, a))}
        reactions={reactions}
        lobby={
          <div className="flex w-full flex-col items-center gap-3">
            <PkSettingsForm settings={settings} onChange={changeSettings} disabled={!isHost || busy} maxBots={MAX_SEATS - humanCount} />
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="text-sm text-white/60">
                {state.seats.length} von {MAX_SEATS} Plätzen · {isHost ? 'Lade Freunde mit dem Code ein oder füll mit Bots auf.' : 'Der Gastgeber startet das Turnier.'}
              </span>
              <button className="btn-secondary gap-2 px-3 py-1.5 text-xs" onClick={copy}>
                <Copy className="size-3.5" /> Link kopieren
              </button>
              {isHost && (
                <button className="btn-primary px-6" disabled={busy || state.seats.length < 2} onClick={() => run((id) => pkApi.start(id))}>
                  Sit &amp; Go starten
                </button>
              )}
            </div>
          </div>
        }
        overScreen={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-white/70">Noch ein Turnier am selben Tisch?</span>
            <button className="btn-primary" onClick={() => run((id) => pkApi.reset(id))} disabled={busy}>
              Neues Turnier
            </button>
          </div>
        }
        sheetAction={
          isHost && state.phase !== 'lobby' && state.phase !== 'over' ? (
            <button
              className="tag text-[11px] text-white/50 transition-colors hover:text-white"
              onClick={() => {
                if (window.confirm('Turnier abbrechen und zurück in die Lobby? Gespielte Hände bleiben in der Statistik.')) void run((id) => pkApi.reset(id));
              }}
            >
              Abbrechen
            </button>
          ) : undefined
        }
        overlay={<AchievementBanner event={feed.current} name={(uid) => players.get(uid)?.name ?? 'Jemand'} onDone={feed.done} />}
      />
    </div>
  );
}
