import { NEXT_HAND_MS, NEXT_HAND_SHOWDOWN_MS, type PkAction, type PkSettings, type PkState, TURN_MS } from '@poker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';
import { api as dokoApi, displayOf, errorMessage, type Member, NAMETAG_COLS, supabase, type TableRow } from './supabase';

// Poker online: Tische liegen in derselben Tabelle wie bei Doppelkopf (game = 'poker'),
// der öffentliche Stand in pk_sessions, die eigenen Karten in pk_hands (nur für einen selbst lesbar).
// Geschrieben wird nur über die Edge Function "poker".

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('poker', { body });
  if (error) throw new Error(await errorMessage(error));
  return data as { version?: number };
}

export const pkApi = {
  async createTable(settings: Partial<PkSettings>, name?: string): Promise<TableRow> {
    const { data, error } = await supabase.rpc('create_pk_table', { p_settings: settings, p_name: name ?? null });
    if (error) throw new Error(await errorMessage(error));
    return data as TableRow;
  },
  async updateSettings(tableId: string, settings: PkSettings) {
    const { error } = await supabase.rpc('update_pk_settings', { p_table: tableId, p_settings: settings });
    if (error) throw new Error(await errorMessage(error));
    return call({ type: 'sync', tableId });
  },
  sync: (tableId: string) => call({ type: 'sync', tableId }),
  start: (tableId: string) => call({ type: 'start', tableId }),
  act: (tableId: string, action: PkAction) => call({ type: 'act', tableId, action }),
  nudge: (tableId: string) => call({ type: 'nudge', tableId }),
  botStep: (tableId: string) => call({ type: 'botStep', tableId }),
  reset: (tableId: string) => call({ type: 'reset', tableId }),
  join: dokoApi.joinTable,
  leave: dokoApi.leaveTable,
  kick: dokoApi.kickPlayer,
};

export interface PkResultRow {
  id: number;
  table_id: string | null;
  user_id: string;
  hand: number;
  level: number;
  bb: number;
  players: number;
  bots: number;
  start_chips: number;
  committed: number;
  won: number;
  delta: number;
  chips_after: number;
  folded_on: string | null;
  all_in: boolean;
  vpip: boolean;
  pfr: boolean;
  saw_flop: boolean;
  showdown: boolean;
  won_showdown: boolean;
  cards: string[] | null;
  hand_category: string | null;
  hand_name: string | null;
  board: string[];
  created_at: string;
}

export interface PkFinalRow {
  table_id: string | null;
  user_id: string;
  place: number;
  players: number;
  bots: number;
  bot_level: string | null;
  hands: number;
  start_chips: number;
  created_at: string;
}

/** Die eigenen Karten in den öffentlichen Stand einsetzen */
export function withMyCards(s: PkState, me: string | null, mine: { hand: number; cards: string[] } | null): PkState {
  if (!me || !mine || mine.hand !== s.hand) return s;
  return { ...s, seats: s.seats.map((x) => (x.uid === me && x.cards.length ? { ...x, cards: mine.cards } : x)) };
}

/** Ein Pokertisch: Tisch, Mitspieler, Spielstand und eigene Karten, live über Realtime */
export function usePkTable(code: string) {
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [table, setTable] = useState<TableRow | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [state, setState] = useState<PkState | null>(null);
  const [mine, setMine] = useState<{ hand: number; cards: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const tableRef = useRef<TableRow | null>(null);
  tableRef.current = table;

  const accept = useCallback((row: { state: PkState; version: number } | null) => {
    if (!row) return;
    setState((cur) => (cur && cur.version > row.state.version ? cur : row.state));
  }, []);

  const loadMembers = useCallback(async (tableId: string) => {
    const { data } = await supabase
      .from('table_players')
      .select(`user_id, seat, spectator, profiles(display_name, ${NAMETAG_COLS})`)
      .eq('table_id', tableId)
      .order('seat');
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
      const [{ data }, { data: hand }] = await Promise.all([
        supabase.from('pk_sessions').select('state, version').eq('table_id', tableId).maybeSingle(),
        me ? supabase.from('pk_hands').select('hand, cards').eq('table_id', tableId).eq('user_id', me).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (data) accept(data as { state: PkState; version: number });
      else setState(null);
      if (hand) setMine(hand as { hand: number; cards: string[] });
    },
    [accept, me],
  );

  /** Plätze abgleichen (neue Mitspieler) und Stand frisch laden */
  const sync = useCallback(async () => {
    const t = tableRef.current;
    if (!t) return;
    try {
      await pkApi.sync(t.id);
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
        if ((t as TableRow & { game?: string }).game !== 'poker') throw new Error('Das ist kein Pokertisch.');
        const { data: seat } = await supabase.from('table_players').select('seat').eq('table_id', t.id).eq('user_id', me).maybeSingle();
        if (!seat) t = await pkApi.join(normalized);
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
      .channel(`pk-db:${tableId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'table_players', filter: `table_id=eq.${tableId}` }, async () => {
        await loadMembers(tableId);
        await sync();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => loadMembers(tableId))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, (p) => setTable(p.new as TableRow))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pk_sessions', filter: `table_id=eq.${tableId}` }, (p) =>
        accept(p.new as { state: PkState; version: number }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pk_hands', filter: `table_id=eq.${tableId}` }, (p) => {
        const row = p.new as { user_id?: string; hand?: number; cards?: string[] };
        if (row.user_id === me && row.hand && row.cards) setMine({ hand: row.hand, cards: row.cards });
      })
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

  // Neue Hand, aber die Karten kamen (noch) nicht per Realtime: einmal nachladen
  const hand = state?.hand ?? 0;
  useEffect(() => {
    if (!tableId || !me || !hand || mine?.hand === hand) return;
    const id = setTimeout(() => void loadState(tableId), 1200);
    return () => clearTimeout(id);
  }, [tableId, me, hand, mine?.hand, loadState]);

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

  const view = state ? withMyCards(state, me, mine) : null;
  return { me, table, members, state: view, error, loading, run, reload: () => tableId && loadState(tableId) };
}

/** Pause, bevor ein Bot handelt (wirkt natürlicher) */
export const BOT_DELAY = 1100;

/** Was als Nächstes automatisch passieren muss: Bot zieht, nächste Hand, Zeitüberschreitung */
export function pendingStep(s: PkState, now: number): { kind: 'bot' | 'nudge'; at: number } | null {
  if (s.phase === 'done') {
    const last = s.history[s.history.length - 1];
    return { kind: 'nudge', at: s.handEndedAt + (last?.showdown ? NEXT_HAND_SHOWDOWN_MS : NEXT_HAND_MS) };
  }
  if (s.turn === null || s.phase === 'lobby' || s.phase === 'over') return null;
  const x = s.seats[s.turn];
  if (x.bot) return { kind: 'bot', at: Math.max(now, s.turnSince + BOT_DELAY) };
  if (x.away) return { kind: 'nudge', at: now };
  return { kind: 'nudge', at: s.turnSince + TURN_MS };
}

/**
 * Treibt den Tisch an: Bots, nächste Hand, Zeitüberschreitung. `primary` ist der Browser, der zuerst
 * anstößt; alle anderen springen erst nach `fallback` ms ein. Doppelte Anstöße lehnt der Server ab.
 */
export function usePkDriver(
  state: PkState | null,
  step: (kind: 'bot' | 'nudge') => Promise<unknown> | void,
  { primary = true, fallback = 3500, skipHumanTimeout = false }: { primary?: boolean; fallback?: number; skipHumanTimeout?: boolean } = {},
) {
  const [retry, setRetry] = useState(0);
  const stepRef = useRef(step);
  stepRef.current = step;
  const key = state ? `${state.version}:${state.phase}:${state.turn}:${retry}` : '';
  useEffect(() => {
    if (!state) return;
    const p = pendingStep(state, Date.now());
    if (!p) return;
    const x = state.turn !== null ? state.seats[state.turn] : null;
    if (skipHumanTimeout && p.kind === 'nudge' && x && !x.bot && !x.away && state.phase !== 'done') return;
    const wait = Math.max(0, p.at - Date.now()) + (primary ? 0 : fallback);
    const t = setTimeout(async () => {
      try {
        await stepRef.current(p.kind);
      } catch (e) {
        console.debug('Poker-Anstoß', (e as Error).message);
        setTimeout(() => setRetry((r) => r + 1), 800);
      }
    }, wait);
    return () => clearTimeout(t);
  }, [key, primary, fallback, skipHumanTimeout]); // eslint-disable-line react-hooks/exhaustive-deps
}
