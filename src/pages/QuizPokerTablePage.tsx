import {
  GUESS_SECONDS,
  MAX_SEATS,
  normalizeQpSettings,
  QUESTION_COUNTS,
  type QpQuestion,
  type QpSettings,
  type QpSource,
  type QpSpeed,
  SOURCE_LABEL,
  SPEED_LABEL,
  START_COINS,
} from '@quizpoker';
import { Copy, ListPlus, LogOut, X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AchievementBanner } from '../components/AchievementBanner';
import { CameraButton } from '../components/CameraButton';
import { parseGuess, type QpPlayer, QpTable } from '../components/qp/QpTable';
import { ReactionPicker, Soundboard } from '../components/Reactions';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { useAchievementFeed } from '../lib/achievementFeed';
import { getPrefs } from '../lib/prefs';
import { type CustomQuestionInput, qpApi, useQpDriver, useQpTable } from '../lib/qp';
import { useReactions } from '../lib/reactions';
import { useCamera, useVideoMesh } from '../lib/video';

const pill = (on: boolean) => `tag rounded-md px-2.5 py-1 text-[10px] ${on ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/50 hover:text-white'} disabled:opacity-50`;

export function QpSettingsForm({
  settings,
  onChange,
  disabled,
  customCount,
}: {
  settings: QpSettings;
  onChange: (s: QpSettings) => void;
  disabled?: boolean;
  customCount?: number;
}) {
  const row = (label: string, children: ReactNode) => (
    <div className="flex flex-col gap-1">
      <span className="tag text-[10px] text-white/45">{label}</span>
      <span className="flex flex-wrap gap-1">{children}</span>
    </div>
  );
  return (
    <div className="grid w-full gap-x-6 gap-y-2 text-left sm:grid-cols-2">
      {row(
        'Startcoins',
        START_COINS.map((c) => (
          <button key={c} className={pill(settings.startCoins === c)} disabled={disabled} onClick={() => onChange({ ...settings, startCoins: c })}>
            {c.toLocaleString('de-DE')}
          </button>
        )),
      )}
      {row(
        'Spielende',
        <>
          <button className={pill(settings.end === 'knockout')} disabled={disabled} onClick={() => onChange({ ...settings, end: 'knockout' })}>
            Bis einer alles hat
          </button>
          {QUESTION_COUNTS.map((q) => (
            <button
              key={q}
              className={pill(settings.end === 'questions' && settings.questions === q)}
              disabled={disabled}
              onClick={() => onChange({ ...settings, end: 'questions', questions: q })}
            >
              {q} Fragen
            </button>
          ))}
        </>,
      )}
      {row(
        'Blinds steigen',
        (['langsam', 'normal', 'turbo'] as QpSpeed[]).map((sp) => (
          <button key={sp} className={pill(settings.speed === sp)} disabled={disabled} onClick={() => onChange({ ...settings, speed: sp })}>
            {SPEED_LABEL[sp]}
          </button>
        )),
      )}
      {row(
        'Zeit zum Tippen',
        GUESS_SECONDS.map((g) => (
          <button key={g} className={pill(settings.guessSeconds === g)} disabled={disabled} onClick={() => onChange({ ...settings, guessSeconds: g })}>
            {g} s
          </button>
        )),
      )}
      {row(
        `Fragen${customCount !== undefined ? ` · ${customCount} eigene` : ''}`,
        (['katalog', 'gemischt', 'eigene'] as QpSource[]).map((src) => (
          <button key={src} className={pill(settings.source === src)} disabled={disabled} onClick={() => onChange({ ...settings, source: src })}>
            {SOURCE_LABEL[src]}
          </button>
        )),
      )}
    </div>
  );
}

/** Eine Zeile je Frage: „Frage ; Antwort ; Einheit ; Hinweis 1 ; Hinweis 2“ */
function parseLines(text: string): {
  ok: CustomQuestionInput[];
  bad: number[];
} {
  const ok: CustomQuestionInput[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const [q, a, unit, h1, h2] = line.split(';').map((s) => s.trim());
    const answer = a ? parseGuess(a) : null;
    if (!q || answer === null) bad.push(i + 1);
    else
      ok.push({
        text: q,
        answer,
        unit: unit ?? '',
        hints: [h1 ?? '', h2 ?? ''].filter(Boolean),
      });
  });
  return { ok, bad };
}

const toLine = (q: QpQuestion) =>
  [q.text, String(q.answer).replace('.', ','), q.unit ?? '', q.hints[0] === 'Kein Hinweis.' ? '' : q.hints[0], q.hints[1] === 'Kein weiterer Hinweis.' ? '' : q.hints[1]]
    .join(' ; ')
    .replace(/(\s;\s)+$/, '');

function QuestionEditor({ tableId, onClose, onSaved }: { tableId: string; onClose: () => void; onSaved: (n: number) => void }) {
  const toast = useToast();
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    qpApi
      .questions(tableId)
      .then((qs) => setText(qs.map(toLine).join('\n')))
      .catch((e) => {
        toast((e as Error).message, 'error');
        setText('');
      });
  }, [tableId]); // eslint-disable-line react-hooks/exhaustive-deps
  const parsed = parseLines(text ?? '');
  const save = async () => {
    setBusy(true);
    try {
      await qpApi.setQuestions(tableId, parsed.ok);
      toast(`${parsed.ok.length} eigene Fragen gespeichert`, 'success');
      onSaved(parsed.ok.length);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Eigene Fragen">
      <div className="panel flex max-h-[90vh] w-full max-w-2xl flex-col gap-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="display text-2xl text-white uppercase">Eigene Fragen</h2>
          <button className="btn-ghost p-2" onClick={onClose} aria-label="Schließen">
            <X className="size-4" />
          </button>
        </div>
        <p className="text-sm text-white/65">
          Eine Frage pro Zeile, Teile mit Semikolon getrennt: <b className="text-white/85">Frage ; Antwort ; Einheit ; Hinweis 1 ; Hinweis 2</b>. Einheit und Hinweise sind
          freiwillig. Nur du siehst die Antworten.
        </p>
        <textarea
          value={text ?? ''}
          disabled={text === null}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder="Wie viele Stufen hat der Kölner Dom bis zur Aussichtsplattform? ; 533 ; Stufen ; Mehr als 500 ; Unter 550"
          className="min-h-48 w-full flex-1 rounded-lg bg-black/40 p-3 font-mono text-[13px] text-white ring-1 ring-white/15 outline-none placeholder:text-white/30 focus:ring-gold-300"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className={parsed.bad.length ? 'text-kontra' : 'text-white/55'}>
            {text === null ? 'Lädt …' : `${parsed.ok.length} Fragen erkannt`}
            {parsed.bad.length ? ` · Zeile ${parsed.bad.slice(0, 5).join(', ')} ohne Frage oder Zahl` : ''}
          </span>
          <button className="btn-primary" disabled={busy || text === null || parsed.bad.length > 0 || parsed.ok.length > 100} onClick={save}>
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
}

/** Quiz-Poker online: Schätzfragen mit Einsätzen, mit Kamera wie bei Doppelkopf */
export function QuizPokerTablePage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const t = useQpTable(code);
  const camera = useCamera();
  const { remotes, online } = useVideoMesh(t.table?.id, t.me, camera.stream);
  const feed = useAchievementFeed(t.table?.id ?? null);
  const reactions = useReactions(t.table?.id ?? null, t.me);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(false);
  const [customCount, setCustomCount] = useState<number | undefined>(undefined);

  const othersHere = t.members.some((m) => m.user_id !== t.me);
  useEffect(() => {
    if (t.table && othersHere && getPrefs().camera && camera.state === 'off') camera.start();
  }, [t.table?.id, othersHere]); // eslint-disable-line react-hooks/exhaustive-deps

  const isHost = !!t.table && t.table.host_id === t.me;
  useEffect(() => {
    if (!isHost || !t.table) return;
    qpApi
      .questions(t.table.id)
      .then((qs) => setCustomCount(qs.length))
      .catch(() => undefined);
  }, [isHost, t.table?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vom Gastgeber entfernt → zurück zur Startseite
  const myMember = t.members.find((m) => m.user_id === t.me);
  const wasMember = useRef(false);
  useEffect(() => {
    if (myMember) wasMember.current = true;
    else if (wasMember.current && !t.loading && t.members.length > 0) {
      wasMember.current = false;
      toast('Du wurdest vom Tisch genommen', 'info');
      navigate('/quizpoker');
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

  // Nächste Frage, Zeitüberschreitung: der erste anwesende Spieler stößt an, die anderen als Reserve
  const uids = t.state ? t.state.seats.map((x) => x.uid) : [];
  const driver = uids.find((u) => u === t.me || online.includes(u)) ?? t.me;
  useQpDriver(t.state, () => t.run((id) => qpApi.nudge(id)), {
    primary: driver === t.me,
  });

  const players = useMemo(() => {
    const m = new Map<string, QpPlayer>();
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
        <TopBar game="quizpoker" />
        <div className="grid flex-1 place-items-center px-4">
          {t.loading || (!t.error && t.table) ? (
            <span className="animate-pulse text-white/60">Tisch wird geladen …</span>
          ) : (
            <div className="panel max-w-md p-6 text-center">
              <p className="text-lg font-semibold">{t.error ?? 'Tisch nicht gefunden'}</p>
              <Link to="/quizpoker" className="btn-primary mt-4">
                Zur Quiz-Poker-Startseite
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  const table = t.table;
  const state = t.state;
  const settings = normalizeQpSettings(table.settings);
  const link = `${window.location.origin}${window.location.pathname}#/qp/${table.code}`;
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
      await qpApi.leave(id);
      navigate('/quizpoker');
    });
  const changeSettings = (s: QpSettings) => run((id) => qpApi.updateSettings(id, s));
  const needsCustom = settings.source === 'eigene' && customCount === 0;

  return (
    <div className="flex h-full flex-col">
      <TopBar game="quizpoker">
        <span className="tag hidden truncate text-[11px] text-white/55 md:inline">
          {settings.end === 'questions' ? `${settings.questions} Fragen` : 'K.-o.'} · {settings.startCoins.toLocaleString('de-DE')} Coins · {SOURCE_LABEL[settings.source]}
        </span>
        <button
          className="flex items-center gap-1.5 rounded-md bg-black/30 px-2 py-0.5 text-xs tracking-widest text-white/60 tabular-nums hover:text-white"
          onClick={copy}
          title="Einladungslink kopieren"
        >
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
      <QpTable
        state={state}
        me={t.me ?? ''}
        players={players}
        plate={!othersHere}
        busy={busy}
        onAct={(a) => run((id) => qpApi.act(id, a))}
        lead={{
          mine: isHost || !t.members.some((m) => m.user_id === table.host_id),
          host: t.members.find((m) => m.user_id === table.host_id)?.display_name ?? 'den Gastgeber',
          run: (k) => run((id) => (k === 'reveal' ? qpApi.reveal(id) : qpApi.next(id))),
        }}
        onGuess={(v) => {
          t.setMyGuess(state.round, v);
          void run((id) => qpApi.guess(id, v));
        }}
        reactions={reactions}
        lobby={
          <div className="flex w-full flex-col items-center gap-3">
            <QpSettingsForm settings={settings} onChange={changeSettings} disabled={!isHost || busy} customCount={isHost ? customCount : undefined} />
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="text-sm text-white/60">
                {state.seats.length} von {MAX_SEATS} Plätzen · {isHost ? 'Lade Freunde mit dem Code ein.' : 'Der Gastgeber startet das Spiel.'}
              </span>
              <button className="btn-secondary gap-2 px-3 py-1.5 text-xs" onClick={copy}>
                <Copy className="size-3.5" /> Link kopieren
              </button>
              {isHost && (
                <button className="btn-secondary gap-2 px-3 py-1.5 text-xs" onClick={() => setEditor(true)}>
                  <ListPlus className="size-3.5" /> Eigene Fragen
                </button>
              )}
              {isHost && (
                <button
                  className="btn-primary px-6"
                  disabled={busy || state.seats.length < 2 || needsCustom}
                  title={state.seats.length < 2 ? 'Es braucht mindestens zwei Spieler' : needsCustom ? 'Trag zuerst eigene Fragen ein' : undefined}
                  onClick={() => run((id) => qpApi.start(id))}
                >
                  Spiel starten
                </button>
              )}
            </div>
          </div>
        }
        overScreen={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-white/70">Noch eine Runde am selben Tisch?</span>
            <button className="btn-primary" onClick={() => run((id) => qpApi.reset(id))} disabled={busy}>
              Neues Spiel
            </button>
          </div>
        }
        sheetAction={
          isHost && state.phase !== 'lobby' && state.phase !== 'over' ? (
            <button
              className="tag text-[11px] text-white/50 transition-colors hover:text-white"
              onClick={() => {
                if (window.confirm('Spiel abbrechen und zurück in die Lobby? Gespielte Fragen bleiben in der Statistik.')) void run((id) => qpApi.reset(id));
              }}
            >
              Abbrechen
            </button>
          ) : undefined
        }
        overlay={<AchievementBanner event={feed.current} name={(uid) => players.get(uid)?.name ?? 'Jemand'} onDone={feed.done} />}
      />
      {editor && <QuestionEditor tableId={table.id} onClose={() => setEditor(false)} onSaved={setCustomCount} />}
    </div>
  );
}
