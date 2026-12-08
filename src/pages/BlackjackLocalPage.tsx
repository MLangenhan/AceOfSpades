import { useReactions } from '../lib/reactions';
import { ReactionPicker, Soundboard } from '../components/Reactions';
import { act, type BjState, createTable, placeBet, publicBj, type RuleSet, RULESET_LABEL } from '@blackjack';
import { useEffect, useMemo, useState } from 'react';
import { BjTable, type BjPlayer } from '../components/bj/BjTable';
import { TopBar } from '../components/TopBar';
import { useToast } from '../components/Toast';
import { useAuth } from '../lib/auth';
import { displayOf } from '../lib/supabase';

const STORE = 'bj:local:v2';
const ME = 'me';

function load(): BjState {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw) as BjState;
      if (s?.rules && Array.isArray(s.shoe) && Array.isArray(s.seats) && s.seats[0]?.uid === ME) return s;
    }
  } catch {
    // kaputter Speicher: neu anfangen
  }
  return createTable([ME], { mode: 'local', ruleset: 'freundlich' });
}

/**
 * Blackjack lokal: allein gegen die Bank, komplett im Browser und ohne Anmeldung.
 * Zum Üben – für Statistik, Erfolge und Rangliste zählen nur Online-Spiele.
 */
export function BlackjackLocalPage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [state, setState] = useState(load);
  const [confirm, setConfirm] = useState<RuleSet | 'reset' | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...state, history: state.history.slice(-200) }));
    } catch {
      // ohne Speicher geht es trotzdem
    }
  }, [state]);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Blackjack · Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);

  const run = (fn: () => BjState) => {
    try {
      setState(fn());
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const fresh = (ruleset: RuleSet) => {
    setState(createTable([ME], { mode: 'local', ruleset }));
    setConfirm(null);
  };

  const players = useMemo(() => {
    const look = profile ? displayOf(profile as unknown as Parameters<typeof displayOf>[0]) : null;
    const p: BjPlayer = {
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

  // Wie online: die verdeckte Karte der Bank bleibt verdeckt, bis die Bank dran ist
  const view = useMemo(() => publicBj(state), [state]);
  // Emotes und Soundboard: hier nur lokal sichtbar
  const reactions = useReactions(null, ME);
  const between = state.phase !== 'playing';
  const other: RuleSet = state.settings.ruleset === 'freundlich' ? 'casino' : 'freundlich';

  return (
    <div className="flex h-full flex-col">
      <TopBar game="blackjack">
        <span className="tag hidden truncate text-[11px] text-white/55 md:inline">Lokal gegen die Bank · zählt nicht für Statistik</span>
        <span className="flex-1" />
        <ReactionPicker onReact={reactions.send} />
        <Soundboard onPlay={reactions.sendSound} />
      </TopBar>
      <BjTable
        state={view}
        me={ME}
        players={players}
        plate
        isHost
        busy={false}
        onBet={(amount) => run(() => placeBet(state, 0, amount))}
        onAction={(a) => run(() => act(state, 0, a))}
        onReset={() => fresh(state.settings.ruleset)}
        reactions={reactions}
        sheetAction={
          confirm ? (
            <span className="flex items-center gap-1">
              <span className="tag text-[10px] text-white/50">{confirm === 'reset' ? 'Neu anfangen?' : `${RULESET_LABEL[confirm]}: neuer Abend?`}</span>
              <button className="btn-ghost tag px-2 py-1 text-[10px] text-kontra" onClick={() => fresh(confirm === 'reset' ? state.settings.ruleset : confirm)}>
                Ja
              </button>
              <button className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => setConfirm(null)}>
                Nein
              </button>
            </span>
          ) : (
            <span className="flex items-center gap-3">
              <button
                className="tag text-[11px] text-white/55 transition-colors hover:text-white disabled:opacity-40"
                disabled={!between}
                onClick={() => setConfirm(other)}
                title="Regelsatz wechseln (startet einen neuen Abend)"
              >
                → {RULESET_LABEL[other]}
              </button>
              <button className="tag text-[11px] text-gold-300 transition-colors hover:text-gold-400 disabled:opacity-40" disabled={!between} onClick={() => setConfirm('reset')}>
                Neuer Abend
              </button>
            </span>
          )
        }
      />
    </div>
  );
}
