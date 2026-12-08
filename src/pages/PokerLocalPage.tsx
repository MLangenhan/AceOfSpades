import {
  act,
  botDecision,
  createTable,
  nudge,
  PK_BOT_LEVEL_LABEL,
  type PkBotLevel,
  type PkSettings,
  type PkState,
  publicPk,
  type BlindSpeed,
  SPEED_LABEL,
  START_CHIPS,
  startTournament,
  updateSettings,
} from '@poker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PkTable, type PkPlayer } from '../components/pk/PkTable';
import { ReactionPicker, Soundboard } from '../components/Reactions';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { usePkDriver, withMyCards } from '../lib/pk';
import { useReactions } from '../lib/reactions';
import { displayOf } from '../lib/supabase';

const STORE = 'pk:local:v1';
const ME = 'me';

function load(): PkState {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw) as PkState;
      if (s?.settings && Array.isArray(s.seats) && s.seats[0]?.uid === ME) return s;
    }
  } catch {
    // kaputter Speicher: neu anfangen
  }
  return createTable([ME], { mode: 'local', bots: 3, botLevel: 'medium', startChips: 1500, speed: 'normal' });
}

/** Einstellungen für ein Sit & Go (Lobby, lokal wie online) */
export function PkSettingsForm({ settings, onChange, disabled, maxBots = 7, minBots = 0 }: { settings: PkSettings; onChange: (s: PkSettings) => void; disabled?: boolean; maxBots?: number; minBots?: number }) {
  const pill = (on: boolean) => `tag rounded-md px-2.5 py-1 text-[10px] ${on ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/50 hover:text-white'} disabled:opacity-50`;
  return (
    <div className="grid w-full gap-x-6 gap-y-2 text-left sm:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className="tag text-[10px] text-white/45">Bots</span>
        <span className="flex flex-wrap gap-1">
          {Array.from({ length: Math.max(0, maxBots - minBots + 1) }, (_, n) => n + minBots).map((n) => (
            <button key={n} className={pill(settings.bots === n)} disabled={disabled} onClick={() => onChange({ ...settings, bots: n })}>
              {n}
            </button>
          ))}
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="tag text-[10px] text-white/45">Bot-Stufe</span>
        <span className="flex gap-1">
          {(['easy', 'medium', 'hard'] as PkBotLevel[]).map((l) => (
            <button key={l} className={pill(settings.botLevel === l)} disabled={disabled} onClick={() => onChange({ ...settings, botLevel: l })}>
              {PK_BOT_LEVEL_LABEL[l]}
            </button>
          ))}
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="tag text-[10px] text-white/45">Startchips</span>
        <span className="flex gap-1">
          {START_CHIPS.map((c) => (
            <button key={c} className={pill(settings.startChips === c)} disabled={disabled} onClick={() => onChange({ ...settings, startChips: c })}>
              {c.toLocaleString('de-DE')}
            </button>
          ))}
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="tag text-[10px] text-white/45">Blinds steigen</span>
        <span className="flex gap-1">
          {(['langsam', 'normal', 'turbo'] as BlindSpeed[]).map((sp) => (
            <button key={sp} className={pill(settings.speed === sp)} disabled={disabled} onClick={() => onChange({ ...settings, speed: sp })}>
              {SPEED_LABEL[sp]}
            </button>
          ))}
        </span>
      </label>
    </div>
  );
}

/**
 * Poker lokal: Sit & Go gegen Bots, komplett im Browser und ohne Anmeldung.
 * Zum Üben – für Statistik, Erfolge und Rangliste zählen nur Online-Spiele.
 */
export function PokerLocalPage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [state, setState] = useState(load);
  const ref = useRef(state);
  ref.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...state, history: state.history.slice(-40) }));
    } catch {
      // ohne Speicher geht es trotzdem
    }
  }, [state]);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Poker · Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);

  const run = (fn: (s: PkState) => PkState) => {
    try {
      setState(fn(ref.current));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  // Bots und nächste Hand; auf mich wartet der Tisch ohne Zeitlimit
  usePkDriver(
    state,
    (kind) => {
      const s = ref.current;
      if (kind === 'bot' && s.turn !== null) setState(act(s, s.turn, botDecision(s, s.turn)));
      else if (kind === 'nudge') setState(nudge(s));
    },
    { skipHumanTimeout: true },
  );

  const players = useMemo(() => {
    const look = profile ? displayOf(profile as unknown as Parameters<typeof displayOf>[0]) : null;
    const p: PkPlayer = {
      uid: ME,
      name: profile?.display_name ?? 'Du',
      title: look?.title,
      badges: look?.showcase,
      frame: look?.frame,
      crown: look?.crown,
      avatar: look?.avatar,
      avatarColor: look?.avatar_color,
    };
    return new Map([[ME, p]]);
  }, [profile]);

  // Wie online: fremde Karten bleiben verdeckt
  const view = useMemo(() => withMyCards(publicPk(state), ME, { hand: state.hand, cards: state.seats[0].cards }), [state]);
  const reactions = useReactions(null, ME);
  const fresh = (settings: PkSettings = state.settings) => setState(createTable([ME], { ...settings, mode: 'local' }));

  return (
    <div className="flex h-full flex-col">
      <TopBar game="poker">
        <span className="tag hidden truncate text-[11px] text-white/55 md:inline">Lokal gegen Bots · zählt nicht für Statistik</span>
        <span className="flex-1" />
        <ReactionPicker onReact={reactions.send} />
        <Soundboard onPlay={reactions.sendSound} />
      </TopBar>
      <PkTable
        state={view}
        me={ME}
        players={players}
        plate
        busy={false}
        onAct={(a) => run((s) => act(s, 0, a))}
        reactions={reactions}
        lobby={
          <div className="flex w-full flex-col items-center gap-3">
            <PkSettingsForm minBots={1} settings={{ ...state.settings, bots: Math.max(1, state.settings.bots) }} onChange={(s) => run((cur) => updateSettings(cur, [ME], { ...s, bots: Math.max(1, s.bots), mode: 'local' }))} />
            <button className="btn-primary px-6" onClick={() => run((s) => startTournament(s.settings.bots ? s : updateSettings(s, [ME], { ...s.settings, bots: 1 })))}>
              Sit &amp; Go starten
            </button>
          </div>
        }
        overScreen={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-white/70">{state.seats[0].place === 1 ? 'Gewonnen! Noch eins?' : `Platz ${state.seats[0].place ?? '–'}. Noch eins?`}</span>
            <button className="btn-primary" onClick={() => fresh()}>
              Neues Turnier
            </button>
          </div>
        }
        sheetAction={
          state.phase !== 'lobby' ? (
            <button
              className="tag text-[11px] text-gold-300 transition-colors hover:text-gold-400"
              onClick={() => {
                if (state.phase === 'over' || window.confirm('Turnier abbrechen und zurück zu den Einstellungen?')) fresh();
              }}
            >
              Neu anfangen
            </button>
          ) : undefined
        }
      />
    </div>
  );
}
