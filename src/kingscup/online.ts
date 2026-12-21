// King's Cup online: eine Runde mit Code wie bei den anderen Spielen (tables.game = 'kingscup').
// Der ganze Stand (Lobby und Spiel) liegt als JSON in kc_sessions und kommt per Realtime an alle Handys.
// Geschrieben wird über kc_save mit Versionsnummer; war jemand schneller, wird neu geladen und die
// Änderung auf den frischen Stand noch einmal angewendet.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { api as dokoApi, displayOf, errorMessage, type Member, NAMETAG_COLS, supabase, type TableRow } from '../lib/supabase';
import { createGame, type DeckConfig, type KcGame, type KcPlayer, normName, parseGame, type Rng, sameName } from './engine';
import { type AceMode, DEFAULT_ACE_MODE, MAX_PLAYERS } from './rules';

export interface KcGuest {
  id: string;
  name: string;
}

export interface KcOnlineState {
  v: 1;
  aceMode: AceMode;
  /** Sitzreihenfolge im Uhrzeigersinn: Nutzer-IDs und Gast-IDs */
  order: string[];
  /** Leute ohne eigenes Handy */
  guests: KcGuest[];
  /** „trinkt bei Bube/Dame“ */
  marks: Record<string, 'J' | 'Q'>;
  game: KcGame | null;
}

export const emptyOnline = (): KcOnlineState => ({ v: 1, aceMode: DEFAULT_ACE_MODE, order: [], guests: [], marks: {}, game: null });

export function parseOnline(raw: unknown): KcOnlineState {
  const s = raw as Partial<KcOnlineState> | null;
  if (!s || typeof s !== 'object') return emptyOnline();
  return {
    v: 1,
    aceMode: s.aceMode === 'next' ? 'next' : 'end',
    order: Array.isArray(s.order) ? s.order.filter((x) => typeof x === 'string') : [],
    guests: Array.isArray(s.guests) ? s.guests.filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string') : [],
    marks: s.marks && typeof s.marks === 'object' ? s.marks : {},
    game: s.game ? parseGame(s.game) : null,
  };
}

export const isGuest = (id: string) => id.startsWith('g:');

export interface Seat {
  id: string;
  name: string;
  guest: boolean;
}

/** Sitzplan: gespeicherte Reihenfolge, dann neue Leute am Tisch, dann neue Gäste. Doppelte Namen bekommen eine Zahl. */
export function seating(s: KcOnlineState, members: { user_id: string; display_name: string }[]): Seat[] {
  const all = new Map<string, Seat>();
  for (const m of members) all.set(m.user_id, { id: m.user_id, name: normName(m.display_name) || 'Gast', guest: false });
  for (const g of s.guests) all.set(g.id, { id: g.id, name: normName(g.name), guest: true });
  const ids = [...s.order.filter((id) => all.has(id)), ...members.map((m) => m.user_id), ...s.guests.map((g) => g.id)];
  const out: Seat[] = [];
  for (const id of ids) {
    if (out.some((x) => x.id === id)) continue;
    const seat = { ...all.get(id)! };
    let n = 2;
    const base = seat.name;
    while (out.some((x) => sameName(x.name, seat.name))) seat.name = `${base.slice(0, 17)} ${n++}`;
    out.push(seat);
  }
  return out.slice(0, MAX_PLAYERS);
}

/** Spiel aus dem Sitzplan starten */
export function startOnline(s: KcOnlineState, members: { user_id: string; display_name: string }[], deck: DeckConfig, rng: Rng): KcOnlineState {
  const seats = seating(s, members);
  const players: KcPlayer[] = seats.map((x) => ({ id: x.id, name: x.name, drinksOn: s.marks[x.id] ?? null }));
  return { ...s, order: seats.map((x) => x.id), game: createGame({ players, aceMode: s.aceMode }, deck, rng) };
}

/** Gast hinzufügen (Name muss am Tisch eindeutig sein) */
export function addGuest(s: KcOnlineState, members: { user_id: string; display_name: string }[], name: string, id: string): KcOnlineState {
  const n = normName(name);
  if (!n) throw new Error('Bitte einen Namen eingeben');
  if (seating(s, members).some((x) => sameName(x.name, n))) throw new Error(`„${n}“ gibt es schon`);
  if (seating(s, members).length >= MAX_PLAYERS) throw new Error(`Höchstens ${MAX_PLAYERS} Personen`);
  return { ...s, guests: [...s.guests, { id, name: n }] };
}

export function removeGuest(s: KcOnlineState, id: string): KcOnlineState {
  const { [id]: _mark, ...marks } = s.marks;
  void _mark;
  return { ...s, guests: s.guests.filter((g) => g.id !== id), order: s.order.filter((x) => x !== id), marks };
}

// ---------------------------------------------------------------------------------------------
// Server

export const kcApi = {
  async createTable(name?: string): Promise<TableRow> {
    const { data, error } = await supabase.rpc('create_kc_table', { p_name: name ?? null });
    if (error) throw new Error(await errorMessage(error));
    return data as TableRow;
  },
  async save(tableId: string, expected: number, state: KcOnlineState): Promise<boolean> {
    const { data, error } = await supabase.rpc('kc_save', { p_table: tableId, p_expected_version: expected, p_state: state });
    if (error) throw new Error(await errorMessage(error));
    return data === true;
  },
  join: dokoApi.joinTable,
  leave: dokoApi.leaveTable,
  kick: dokoApi.kickPlayer,
};

interface Row {
  state: KcOnlineState;
  version: number;
}

/** Ein King's-Cup-Tisch: Tisch, Leute am Tisch und Spielstand, live über Realtime */
export function useKcTable(code: string) {
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [table, setTable] = useState<TableRow | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const rowRef = useRef<Row | null>(null);
  const tableRef = useRef<TableRow | null>(null);
  tableRef.current = table;

  const accept = useCallback((r: { state: unknown; version: number } | null) => {
    if (!r) return;
    const next = { state: parseOnline(r.state), version: r.version };
    if (rowRef.current && rowRef.current.version > next.version) return;
    rowRef.current = next;
    setRow(next);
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
      const { data } = await supabase.from('kc_sessions').select('state, version').eq('table_id', tableId).maybeSingle();
      if (data) return accept(data as Row);
      // Neuer Tisch: leeren Stand anlegen
      await kcApi.save(tableId, -1, emptyOnline()).catch(() => false);
      const { data: again } = await supabase.from('kc_sessions').select('state, version').eq('table_id', tableId).maybeSingle();
      if (again) accept(again as Row);
    },
    [accept],
  );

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
        if ((t as { game?: string }).game !== 'kingscup') throw new Error("Das ist kein King's-Cup-Tisch.");
        const { data: seat } = await supabase.from('table_players').select('seat').eq('table_id', t.id).eq('user_id', me).maybeSingle();
        if (!seat) t = await kcApi.join(normalized);
        if (cancelled) return;
        setTable(t as TableRow);
        tableRef.current = t as TableRow;
        await loadMembers(t!.id);
        await loadState(t!.id);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, me, loadMembers, loadState]);

  const tableId = table?.id;
  useEffect(() => {
    if (!tableId || !me) return;
    let first = true;
    const ch = supabase
      .channel(`kc-db:${tableId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'table_players', filter: `table_id=eq.${tableId}` }, () => loadMembers(tableId))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => loadMembers(tableId))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, (p) => setTable(p.new as TableRow))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kc_sessions', filter: `table_id=eq.${tableId}` }, (p) => accept(p.new as Row))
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
  }, [tableId, me, loadMembers, loadState, accept]);

  /**
   * Stand ändern. fn läuft auf dem neuesten Stand; war jemand schneller, wird frisch geladen und fn
   * noch einmal angewendet. Fehler aus fn (z. B. „Karte schon gezogen“) werden geworfen.
   */
  const mutate = useCallback(
    async (fn: (s: KcOnlineState) => KcOnlineState): Promise<KcOnlineState | null> => {
      const t = tableRef.current;
      if (!t) return null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const cur = rowRef.current;
        if (!cur) return null;
        const next = fn(cur.state);
        if (next === cur.state) return cur.state;
        // Sofort zeigen, der Server bestätigt gleich
        const optimistic = { state: next, version: cur.version + 1 };
        rowRef.current = optimistic;
        setRow(optimistic);
        const ok = await kcApi.save(t.id, cur.version, next).catch((e) => {
          rowRef.current = cur;
          setRow(cur);
          throw e;
        });
        if (ok) return next;
        rowRef.current = null;
        const { data } = await supabase.from('kc_sessions').select('state, version').eq('table_id', t.id).maybeSingle();
        if (!data) return null;
        rowRef.current = { state: parseOnline((data as Row).state), version: (data as Row).version };
        setRow(rowRef.current);
      }
      throw new Error('Gerade ist am Tisch viel los – bitte nochmal');
    },
    [],
  );

  return { me, table, members, state: row?.state ?? null, error, loading, mutate, reload: () => tableId && loadState(tableId) };
}
