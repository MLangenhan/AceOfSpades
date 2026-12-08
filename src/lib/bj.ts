import type { BjAction, BjSettings, BjState } from '@blackjack';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';
import { api as dokoApi, displayOf, errorMessage, type Member, NAMETAG_COLS, supabase, type TableRow } from './supabase';

// Blackjack online: Tische liegen in derselben Tabelle wie bei Doppelkopf (game = 'blackjack'),
// der Spielstand in bj_sessions. Geschrieben wird nur über die Edge Function "blackjack".

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('blackjack', { body });
  if (error) throw new Error(await errorMessage(error));
  return data as { version?: number; waiting?: boolean };
}

export const bjApi = {
  async createTable(settings: Partial<BjSettings>, name?: string): Promise<TableRow> {
    const { data, error } = await supabase.rpc('create_bj_table', { p_settings: settings, p_name: name ?? null });
    if (error) throw new Error(await errorMessage(error));
    return data as TableRow;
  },
  sync: (tableId: string) => call({ type: 'sync', tableId }),
  bet: (tableId: string, amount: number) => call({ type: 'bet', tableId, amount }),
  deal: (tableId: string) => call({ type: 'deal', tableId }),
  act: (tableId: string, action: BjAction) => call({ type: 'action', tableId, action }),
  nudge: (tableId: string) => call({ type: 'nudge', tableId }),
  reset: (tableId: string) => call({ type: 'reset', tableId }),
  join: dokoApi.joinTable,
  leave: dokoApi.leaveTable,
  kick: dokoApi.kickPlayer,
};

export interface BjResultRow {
  id: number;
  table_id: string | null;
  user_id: string;
  round: number;
  mode: string;
  ruleset: string;
  staked: number;
  delta: number;
  chips_after: number;
  hands: { cards: string[]; total: number; result: string; doubled: boolean; split: boolean }[];
  dealer: { cards: string[]; total: number };
  decisions: number;
  mistakes: number;
  banker: boolean;
  created_at: string;
}

/** Ein Blackjack-Tisch: Tisch, Mitspieler und Spielstand, live über Realtime */
export function useBjTable(code: string) {
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [table, setTable] = useState<TableRow | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [state, setState] = useState<BjState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const tableRef = useRef<TableRow | null>(null);
  tableRef.current = table;

  const accept = useCallback((row: { state: BjState; version: number } | null) => {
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
      const { data } = await supabase.from('bj_sessions').select('state, version').eq('table_id', tableId).maybeSingle();
      if (data) accept(data as { state: BjState; version: number });
      else setState(null);
    },
    [accept],
  );

  /** Plätze abgleichen (neue Mitspieler) und Stand frisch laden */
  const sync = useCallback(async () => {
    const t = tableRef.current;
    if (!t) return;
    try {
      await bjApi.sync(t.id);
    } catch {
      // z. B. Duell mit nur einem Spieler: dann wird eben gewartet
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
        if ((t as TableRow & { game?: string }).game !== 'blackjack') throw new Error('Das ist kein Blackjack-Tisch.');
        const { data: seat } = await supabase.from('table_players').select('seat').eq('table_id', t.id).eq('user_id', me).maybeSingle();
        if (!seat) t = await bjApi.join(normalized);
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
      .channel(`bj-db:${tableId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'table_players', filter: `table_id=eq.${tableId}` }, async () => {
        await loadMembers(tableId);
        await sync();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => loadMembers(tableId))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, (p) => setTable(p.new as TableRow))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bj_sessions', filter: `table_id=eq.${tableId}` }, (p) =>
        accept(p.new as { state: BjState; version: number }),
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

  return { me, table, members, state, error, loading, run, reload: () => tableId && loadState(tableId) };
}
