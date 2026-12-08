// Edge Function "blackjack": einzige Stelle, die Blackjack-Spielstände schreibt.
// Aktionen (alle mit tableId):
//   { type: 'sync' }                 → Stand anlegen bzw. Plätze abgleichen
//   { type: 'bet', amount }          → Einsatz setzen (0 = aussetzen); haben alle gesetzt, wird ausgeteilt
//   { type: 'deal' }                 → Gastgeber: austeilen, auch wenn nicht alle gesetzt haben
//   { type: 'action', action }       → Karte, Halten, Verdoppeln, Teilen, Aufgeben
//   { type: 'nudge' }                → wer 30 s nicht zieht, hält automatisch
//   { type: 'reset' }                → Gastgeber: neuer Abend mit den aktuellen Tisch-Einstellungen

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  act,
  type BjAction,
  BjError,
  type BjRoundRecord,
  type BjState,
  createTable,
  forceDeal,
  normalizeBjSettings,
  nudge,
  placeBet,
  publicBj,
  resetTable,
  standings,
  syncSeats,
} from '../_shared/blackjack/index.ts';
import { BJ_COUNTER_KEYS, type BjCounters, bjRoundAchievements, nextCounters } from '../_shared/blackjack/achievements.ts';
import { achievementPointsOf } from '../_shared/engine/achievements.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function serviceKey(): string {
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeys) {
    try {
      const parsed = JSON.parse(secretKeys) as Record<string, string>;
      const key = parsed.default ?? Object.values(parsed)[0];
      if (key) return key;
    } catch {
      // auf Legacy-Key zurückfallen
    }
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!legacy) throw new Error('Kein Service-Key in der Edge Function verfügbar');
  return legacy;
}

const ACTIONS: BjAction[] = ['hit', 'stand', 'double', 'split', 'surrender'];
/** So viele Runden bleiben im Spielstand; alles ältere steht in bj_results */
const KEEP_HISTORY = 60;

interface TableInfo {
  id: string;
  host_id: string;
  settings: unknown;
  game: string;
  status: string;
}

async function loadTable(db: SupabaseClient, tableId: string, userId: string) {
  const { data: table } = await db.from('tables').select('id, host_id, settings, game, status').eq('id', tableId).maybeSingle();
  if (!table || (table as TableInfo).game !== 'blackjack') throw new BjError('Diesen Blackjack-Tisch gibt es nicht.');
  const { data: seated } = await db.from('table_players').select('user_id, seat, spectator').eq('table_id', tableId).order('seat');
  const rows = (seated ?? []) as { user_id: string; seat: number; spectator: boolean }[];
  if (!rows.some((r) => r.user_id === userId)) throw new BjError('Du sitzt nicht an diesem Tisch.');
  const players = rows.filter((r) => !r.spectator).map((r) => r.user_id).slice(0, 4);
  return { table: table as TableInfo, players };
}

async function loadState(db: SupabaseClient, tableId: string): Promise<BjState | null> {
  const { data } = await db.from('bj_secrets').select('state').eq('table_id', tableId).maybeSingle();
  return (data?.state as BjState) ?? null;
}

function counterDefaults(): BjCounters {
  return { bj_streak: 0, bj_bjStreak: 0, bj_book: 0, bj_rounds: 0 };
}

/** Ergebnisse, Endstände und Erfolge einer abgeschlossenen Runde */
function roundRows(after: BjState, r: BjRoundRecord) {
  const base = { round: r.round, mode: after.settings.mode, ruleset: after.settings.ruleset };
  const results: Record<string, unknown>[] = r.seats.map((x) => ({
    ...base,
    user_id: x.uid,
    staked: x.staked,
    delta: x.delta,
    chips_after: x.chipsAfter,
    hands: x.hands,
    dealer: r.dealer,
    decisions: x.decisions,
    mistakes: x.mistakes,
    banker: false,
  }));
  if (r.banker) {
    const b = after.seats.find((x) => x.uid === r.banker)!;
    results.push({ ...base, user_id: r.banker, staked: 0, delta: r.bankerDelta ?? 0, chips_after: b.chips, hands: [], dealer: r.dealer, banker: true });
  }
  return results;
}

async function awardAchievements(db: SupabaseClient, tableId: string, after: BjState, r: BjRoundRecord, finals: Map<string, { rank: number; chips: number }> | null) {
  const uids = new Set([...r.seats.map((x) => x.uid), ...(r.banker ? [r.banker] : []), ...(finals ? finals.keys() : [])]);
  for (const uid of uids) {
    const { data: rows } = await db.from('user_counters').select('key, value').eq('user_id', uid).in('key', BJ_COUNTER_KEYS);
    const c = counterDefaults();
    for (const row of rows ?? []) c[row.key as keyof BjCounters] = row.value as number;
    const next = nextCounters(c, r, uid);
    await db.from('user_counters').upsert(BJ_COUNTER_KEYS.map((key) => ({ user_id: uid, key, value: next[key] })));
    const earned = bjRoundAchievements(after, r, uid, next, {
      players: after.seats.length,
      settings: after.settings,
      final: finals?.get(uid),
    });
    if (!earned.length) continue;
    await db.from('user_achievements').upsert(
      earned.map((key) => ({ user_id: uid, key, points: achievementPointsOf(key), table_id: tableId, game: 'blackjack' })),
      { onConflict: 'user_id,key', ignoreDuplicates: true },
    );
  }
}

/** Speichern mit optimistischer Sperre; Ergebnisse der Runde, falls eine fertig wurde */
async function persist(db: SupabaseClient, tableId: string, before: BjState | null, after: BjState) {
  if (after.history.length > KEEP_HISTORY) after = { ...after, history: after.history.slice(-KEEP_HISTORY) };
  // Eine Runde ist fertig geworden (auch direkt beim Austeilen, z. B. bei Blackjack der Bank)
  const lastBefore = before?.history[before.history.length - 1]?.round ?? 0;
  const newest = after.history[after.history.length - 1];
  const record = before && newest && newest.round > lastBefore && after.round === newest.round ? newest : null;
  const over = before !== null && after.phase === 'over' && before.phase !== 'over';
  const finalMap = over ? new Map(standings(after).map((x) => [x.uid, { rank: x.rank, chips: x.chips }])) : null;
  const finals = finalMap
    ? [...finalMap.entries()].map(([uid, f]) => ({
        user_id: uid,
        mode: after.settings.mode,
        ruleset: after.settings.ruleset,
        rank: f.rank,
        chips: f.chips,
        players: after.seats.length,
      }))
    : null;

  const { data: saved, error } = await db.rpc('bj_save', {
    p_table: tableId,
    p_expected_version: before ? before.version : -1,
    p_public: publicBj(after),
    p_secret: after,
    p_results: record ? roundRows(after, record) : null,
    p_finals: finals,
  });
  if (error) throw new Error(error.message);
  if (!saved) throw new BjError('Jemand war schneller – bitte nochmal versuchen.');
  if (record) {
    try {
      await awardAchievements(db, tableId, after, record, finalMap);
    } catch (e) {
      console.error('Erfolge konnten nicht vergeben werden', e);
    }
  }
  return { version: after.version };
}

type Body = { type: string; tableId: string; amount?: number; action?: BjAction };

async function handle(db: SupabaseClient, userId: string, body: Body) {
  const { table, players } = await loadTable(db, body.tableId, userId);
  const stored = await loadState(db, table.id);
  const settings = normalizeBjSettings(table.settings);
  const needed = settings.mode === 'duel' ? 2 : 1;

  if (!stored) {
    if (players.length < needed) return { waiting: true };
    const fresh = createTable(players, settings);
    await persist(db, table.id, null, fresh);
    if (body.type === 'sync') return { version: 0 };
    return handle(db, userId, body);
  }

  let s = syncSeats(stored, players);
  const seat = s.seats.findIndex((x) => x.uid === userId);
  const now = Date.now();
  switch (body.type) {
    case 'sync':
      if (s === stored) return { version: s.version };
      break;
    case 'bet':
      if (seat < 0) throw new BjError('Du hast an diesem Tisch keinen Platz.');
      if (typeof body.amount !== 'number') throw new BjError('Ungültiger Einsatz.');
      s = placeBet(s, seat, Math.round(body.amount), undefined, now);
      break;
    case 'deal':
      if (table.host_id !== userId) throw new BjError('Nur der Gastgeber kann vorzeitig austeilen.');
      s = forceDeal(s, undefined, now);
      break;
    case 'action':
      if (seat < 0) throw new BjError('Du hast an diesem Tisch keinen Platz.');
      if (!body.action || !ACTIONS.includes(body.action)) throw new BjError('Unbekannter Zug.');
      s = act(s, seat, body.action, now);
      break;
    case 'nudge':
      s = nudge(s, now);
      break;
    case 'reset':
      if (table.host_id !== userId && s.phase !== 'over') throw new BjError('Nur der Gastgeber kann einen neuen Abend starten.');
      if (s.phase === 'playing') throw new BjError('Erst die laufende Runde zu Ende spielen.');
      if (players.length < needed) throw new BjError('Für ein Duell braucht es zwei Spieler.');
      s = resetTable(s, players, settings);
      break;
    default:
      throw new BjError('Ungültige Anfrage.');
  }
  return persist(db, table.id, stored, s);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Nur POST' }, 405);
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Nicht angemeldet' }, 401);
    const { data: auth, error: authErr } = await db.auth.getUser(token);
    if (authErr || !auth.user) return json({ error: 'Nicht angemeldet' }, 401);
    const body = (await req.json()) as Body;
    if (typeof body?.type !== 'string' || typeof body.tableId !== 'string') return json({ error: 'Ungültige Anfrage' }, 400);
    // Bei gleichzeitigen Zügen einmal neu versuchen
    try {
      return json(await handle(db, auth.user.id, body));
    } catch (e) {
      if (e instanceof BjError && e.message.startsWith('Jemand war schneller')) return json(await handle(db, auth.user.id, body));
      throw e;
    }
  } catch (e) {
    if (e instanceof BjError) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Serverfehler – bitte nochmal versuchen.' }, 500);
  }
});
