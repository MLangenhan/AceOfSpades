import { NEXT_ROUND_FOLD_MS, NEXT_ROUND_MS, type QpAction, type QpQuestion, type QpSettings, type QpState, TURN_MS } from '@quizpoker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';
import { api as dokoApi, displayOf, errorMessage, type Member, NAMETAG_COLS, supabase, type TableRow } from './supabase';

// Quiz-Poker online: Tische liegen in derselben Tabelle wie bei Doppelkopf (game = 'quizpoker'),
// der öffentliche Stand in qp_sessions, der eigene Tipp in qp_guesses (nur für einen selbst lesbar).
// Geschrieben wird nur über die Edge Function "quizpoker".

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('quizpoker', {
    body,
  });
  if (error) throw new Error(await errorMessage(error));
  return data as { version?: number; questions?: QpQuestion[] };
}

export const qpApi = {
  async createTable(settings: Partial<QpSettings>, name?: string): Promise<TableRow> {
    const { data, error } = await supabase.rpc('create_qp_table', {
      p_settings: settings,
      p_name: name ?? null,
    });
    if (error) throw new Error(await errorMessage(error));
    return data as TableRow;
  },
  async updateSettings(tableId: string, settings: QpSettings) {
    const { error } = await supabase.rpc('update_qp_settings', {
      p_table: tableId,
      p_settings: settings,
    });
    if (error) throw new Error(await errorMessage(error));
    return call({ type: 'sync', tableId });
  },
  sync: (tableId: string) => call({ type: 'sync', tableId }),
  start: (tableId: string) => call({ type: 'start', tableId }),
  guess: (tableId: string, value: number) => call({ type: 'guess', tableId, value }),
  act: (tableId: string, action: QpAction) => call({ type: 'act', tableId, action }),
  nudge: (tableId: string) => call({ type: 'nudge', tableId }),
  questions: async (tableId: string) => (await call({ type: 'questions', tableId })).questions ?? [],
  setQuestions: (tableId: string, list: CustomQuestionInput[]) => call({ type: 'setQuestions', tableId, list }),
  reset: (tableId: string) => call({ type: 'reset', tableId }),
  join: dokoApi.joinTable,
  leave: dokoApi.leaveTable,
  kick: dokoApi.kickPlayer,
};

/** Eigene Frage, wie sie der Gastgeber einträgt */
export interface CustomQuestionInput {
  text: string;
  answer: number;
  unit?: string;
  category?: string;
  hints?: string[];
}

export interface QpResultRow {
  id: number;
  table_id: string | null;
  user_id: string;
  round: number;
  level: number;
  bb: number;
  players: number;
  start_coins: number;
  committed: number;
  won: number;
  delta: number;
  chips_after: number;
  folded_on: number | null;
  all_in: boolean;
  all_in_stage: number | null;
  stage: number;
  showdown: boolean;
  shown: boolean;
  won_showdown: boolean;
  best: boolean;
  guess: number | null;
  error: number | null;
  question_id: string;
  question: string;
  category: string | null;
  answer: number;
  unit: string | null;
  created_at: string;
}

export interface QpFinalRow {
  table_id: string | null;
  user_id: string;
  place: number;
  players: number;
  rounds: number;
  start_coins: number;
  end_mode: string;
  created_at: string;
}

/** Den eigenen Tipp in den öffentlichen Stand einsetzen */
export function withMyGuess(s: QpState, me: string | null, mine: { round: number; value: number } | null): QpState {
  if (!me || !mine || mine.round !== s.round) return s;
  return {
    ...s,
    seats: s.seats.map((x) => (x.uid === me && x.guessed ? { ...x, guess: mine.value } : x)),
  };
}

/** Ein Quiz-Poker-Tisch: Tisch, Mitspieler, Spielstand und eigener Tipp, live über Realtime */
export function useQpTable(code: string) {
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [table, setTable] = useState<TableRow | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [state, setState] = useState<QpState | null>(null);
  const [mine, setMine] = useState<{ round: number; value: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const tableRef = useRef<TableRow | null>(null);
  tableRef.current = table;

  const accept = useCallback((row: { state: QpState; version: number } | null) => {
    if (!row) return;
    // Die Version der Zeile zählt (der Stand darin kann aus älteren Spielen abweichen)
    const version = typeof row.version === 'number' ? row.version : row.state.version;
    setState((cur) => (cur && cur.version > version ? cur : { ...row.state, version }));
  }, []);

  const loadMembers = useCallback(async (tableId: string) => {
    const { data } = await supabase.from('table_players').select(`user_id, seat, spectator, profiles(display_name, ${NAMETAG_COLS})`).eq('table_id', tableId).order('seat');
    setMembers(
      (data ?? []).map((m) => ({
        user_id: m.user_id as string,
        seat: m.seat as number,
        spectator: !!m.spectator,
        display_name: (m.profiles as unknown as { display_name: string } | null)?.display_name ?? '?',
        ...displayOf(m.profiles as unknown as Parameters<typeof displayOf>[0]),
      })),
    );
  }, []);

  const loadState = useCallback(
    async (tableId: string) => {
      const [{ data }, { data: g }] = await Promise.all([
        supabase.from('qp_sessions').select('state, version').eq('table_id', tableId).maybeSingle(),
        me ? supabase.from('qp_guesses').select('round, value').eq('table_id', tableId).eq('user_id', me).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (data) accept(data as { state: QpState; version: number });
      else setState(null);
      if (g) setMine(g as { round: number; value: number });
    },
    [accept, me],
  );

  /** Plätze abgleichen (neue Mitspieler) und Stand frisch laden */
  const sync = useCallback(async () => {
    const t = tableRef.current;
    if (!t) return;
    try {
      await qpApi.sync(t.id);
    } catch {
      // egal: dann eben nur nachladen
    }
    await loadState(t.id);
  }, [loadState]);

  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const normalized = code.trim().toUpperCase();
        let { data: t } = await supabase.from('tables').select('*').eq('code', normalized).maybeSingle();
        if (!t) throw new Error('Diesen Tisch gibt es nicht.');
        if ((t as TableRow & { game?: string }).game !== 'quizpoker') throw new Error('Das ist kein Quiz-Poker-Tisch.');
        const { data: seat } = await supabase.from('table_players').select('seat').eq('table_id', t.id).eq('user_id', me).maybeSingle();
        if (!seat) t = await qpApi.join(normalized);
        if (cancelled) return;
        setTable(t as TableRow);
        tableRef.current = t as TableRow;
        await loadMembers(t!.id);
        await sync();
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, me, loadMembers, sync]);

  const tableId = table?.id;
  useEffect(() => {
    if (!tableId || !me) return;
    let first = true;
    const ch = supabase
      .channel(`qp-db:${tableId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'table_players',
          filter: `table_id=eq.${tableId}`,
        },
        async () => {
          await loadMembers(tableId);
          await sync();
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => loadMembers(tableId))
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tables',
          filter: `id=eq.${tableId}`,
        },
        (p) => setTable(p.new as TableRow),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'qp_sessions',
          filter: `table_id=eq.${tableId}`,
        },
        (p) => accept(p.new as { state: QpState; version: number }),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'qp_guesses',
          filter: `table_id=eq.${tableId}`,
        },
        (p) => {
          const row = p.new as {
            user_id?: string;
            round?: number;
            value?: number;
          };
          if (row.user_id === me && row.round && typeof row.value === 'number') setMine({ round: row.round, value: row.value });
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (!first) void loadState(tableId);
          first = false;
        }
      });
    const onVisible = () => document.visibilityState === 'visible' && void loadState(tableId);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(ch);
    };
  }, [tableId, me, loadMembers, loadState, accept, sync]);

  /** Aktion ausführen und danach sofort nachladen (falls Realtime hängt) */
  const run = useCallback(
    async (fn: (tableId: string) => Promise<unknown>) => {
      const t = tableRef.current;
      if (!t) return;
      await fn(t.id);
      await loadState(t.id);
    },
    [loadState],
  );

  const view = state ? withMyGuess(state, me, mine) : null;
  /** Eigenen Tipp sofort zeigen, bevor Realtime ihn bestätigt */
  const setMyGuess = useCallback((round: number, value: number) => setMine({ round, value }), []);
  return {
    me,
    table,
    members,
    state: view,
    error,
    loading,
    run,
    setMyGuess,
    reload: () => tableId && loadState(tableId),
  };
}

/** Was als Nächstes automatisch passieren muss: nächste Frage, Tippzeit oder Zugzeit abgelaufen */
export function pendingStep(s: QpState, now: number): { at: number } | null {
  if (s.phase === 'done') {
    const last = s.history[s.history.length - 1];
    return {
      at: s.roundEndedAt + (last?.showdown ? NEXT_ROUND_MS : NEXT_ROUND_FOLD_MS),
    };
  }
  if (s.phase === 'guess') {
    const missing = s.seats.filter((x) => !x.out && !x.guessed);
    if (missing.length && missing.every((x) => x.away)) return { at: now };
    return { at: s.guessSince + s.settings.guessSeconds * 1000 };
  }
  if (s.phase !== 'bet' || s.turn === null) return null;
  const x = s.seats[s.turn];
  return { at: x.away ? now : s.turnSince + TURN_MS };
}

/**
 * Treibt den Tisch an: nächste Frage, Zeitüberschreitungen. `primary` ist der Browser, der zuerst
 * anstößt; alle anderen springen erst nach `fallback` ms ein. Doppelte Anstöße lehnt der Server ab.
 */
export function useQpDriver(state: QpState | null, step: () => Promise<unknown> | void, { primary = true, fallback = 3500 }: { primary?: boolean; fallback?: number } = {}) {
  const [retry, setRetry] = useState(0);
  const stepRef = useRef(step);
  stepRef.current = step;
  const key = state ? `${state.version}:${state.phase}:${state.turn}:${retry}` : '';
  useEffect(() => {
    if (!state) return;
    const p = pendingStep(state, Date.now());
    if (!p) return;
    const wait = Math.max(0, p.at - Date.now()) + (primary ? 0 : fallback) + 150;
    const t = setTimeout(async () => {
      try {
        await stepRef.current();
      } catch (e) {
        console.debug('Quiz-Poker-Anstoß', (e as Error).message);
        setTimeout(() => setRetry((r) => r + 1), 800);
      }
    }, wait);
    return () => clearTimeout(t);
  }, [key, primary, fallback]); // eslint-disable-line react-hooks/exhaustive-deps
}
