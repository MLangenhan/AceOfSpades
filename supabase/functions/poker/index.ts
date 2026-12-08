// Edge Function "poker": einzige Stelle, die Poker-Spielstände schreibt.
// Aktionen (alle mit tableId):
//   { type: 'sync' }              → Stand anlegen bzw. Plätze und Lobby-Einstellungen abgleichen
//   { type: 'start' }             → Gastgeber: Sit & Go starten
//   { type: 'act', action }       → Fold, Check, Call, Raise (mit to)
//   { type: 'nudge' }             → nächste Hand nach der Pause; wer 30 s nicht handelt, checkt bzw. foldet
//   { type: 'botStep' }           → ein Bot ist dran: er entscheidet (jeder am Tisch darf anstoßen)
//   { type: 'reset' }             → Gastgeber (oder jeder nach Turnierende): zurück in die Lobby

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  act,
  botDecision,
  createTable,
  type PkAction,
  PkError,
  type PkHandRecord,
  type PkState,
  publicPk,
  normalizePkSettings,
  nudge,
  startTournament,
  syncSeats,
  updateSettings,
  MAX_SEATS,
} from '../_shared/poker/index.ts';
import { nextPkCounters, PK_COUNTER_KEYS, type PkCounters, pkHandAchievements, winCounts } from '../_shared/poker/achievements.ts';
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

/** So viele Hände bleiben im Spielstand; alles ältere steht in pk_results */
const KEEP_HISTORY = 30;
const STALE = 'Jemand war schneller – bitte nochmal versuchen.';

interface TableInfo {
  id: string;
  host_id: string;
  settings: unknown;
  game: string;
}

async function loadTable(db: SupabaseClient, tableId: string, userId: string) {
  const { data: table } = await db.from('tables').select('id, host_id, settings, game').eq('id', tableId).maybeSingle();
  if (!table || (table as TableInfo).game !== 'poker') throw new PkError('Diesen Pokertisch gibt es nicht.');
  const { data: seated } = await db.from('table_players').select('user_id, seat, spectator').eq('table_id', tableId).order('seat');
  const rows = (seated ?? []) as { user_id: string; seat: number; spectator: boolean }[];
  if (!rows.some((r) => r.user_id === userId)) throw new PkError('Du sitzt nicht an diesem Tisch.');
  const players = rows.filter((r) => !r.spectator).map((r) => r.user_id).slice(0, MAX_SEATS);
  return { table: table as TableInfo, players };
}

async function loadState(db: SupabaseClient, tableId: string): Promise<PkState | null> {
  const { data } = await db.from('pk_secrets').select('state').eq('table_id', tableId).maybeSingle();
  return (data?.state as PkState) ?? null;
}

const botsOf = (s: PkState) => s.seats.filter((x) => x.bot).length;

/** Eine Zeile je Mensch und Hand; Karten und Blatt nur, wenn sie gezeigt wurden */
function handRows(s: PkState, r: PkHandRecord) {
  const bots = r.seats.filter((x) => x.bot).length;
  return r.seats
    .filter((x) => !x.bot)
    .map((x) => ({
      user_id: x.uid,
      hand: r.hand,
      level: r.level,
      bb: r.bb,
      players: r.seats.length,
      bots,
      start_chips: s.settings.startChips,
      committed: x.committed,
      won: x.won,
      delta: x.delta,
      chips_after: x.chipsAfter,
      folded_on: x.foldedOn,
      all_in: x.allIn,
      vpip: x.vpip,
      pfr: x.pfr,
      saw_flop: x.sawFlop,
      showdown: x.showdown,
      won_showdown: x.wonShowdown,
      cards: x.shown ? x.cards : null,
      hand_category: x.shown ? x.hand : null,
      hand_name: x.shown ? x.handName : null,
      board: r.board,
    }));
}

async function awardAchievements(db: SupabaseClient, tableId: string, after: PkState, records: PkHandRecord[], over: boolean) {
  const humans = after.seats.filter((x) => !x.bot);
  const counting = winCounts(after);
  for (const seat of humans) {
    const { data: rows } = await db.from('user_counters').select('key, value').eq('user_id', seat.uid).in('key', PK_COUNTER_KEYS);
    let c: PkCounters = { pk_hands: 0, pk_wins: 0 };
    for (const row of rows ?? []) c[row.key as keyof PkCounters] = row.value as number;
    const earned = new Set<string>();
    records.forEach((r, i) => {
      const last = over && i === records.length - 1;
      const wonTournament = last && seat.place === 1 && counting && after.seats.length > 1;
      c = nextPkCounters(c, r, seat.uid, wonTournament);
      for (const k of pkHandAchievements(after, r, seat.uid, c, {
        humans: humans.length,
        settings: after.settings,
        place: last ? (seat.place ?? undefined) : undefined,
        wonTournament,
      })) earned.add(k);
    });
    await db.from('user_counters').upsert(PK_COUNTER_KEYS.map((key) => ({ user_id: seat.uid, key, value: c[key] })));
    if (!earned.size) continue;
    await db.from('user_achievements').upsert(
      [...earned].map((key) => ({ user_id: seat.uid, key, points: achievementPointsOf(key), table_id: tableId, game: 'poker' })),
      { onConflict: 'user_id,key', ignoreDuplicates: true },
    );
  }
}

/** Speichern mit optimistischer Sperre; Karten, Hand-Ergebnisse und Endstand, falls angefallen */
async function persist(db: SupabaseClient, tableId: string, before: PkState | null, after: PkState) {
  const lastBefore = before?.history[before.history.length - 1]?.hand ?? 0;
  const records = before ? after.history.filter((h) => h.hand > lastBefore) : [];
  if (after.history.length > KEEP_HISTORY) after = { ...after, history: after.history.slice(-KEEP_HISTORY) };
  const over = before !== null && after.phase === 'over' && before.phase !== 'over';

  // Neue Hand ausgeteilt: jeder Mensch bekommt seine Karten (nur für ihn sichtbar)
  const dealt = after.hand > 0 && after.hand !== before?.hand && after.phase !== 'lobby';
  const hands = dealt
    ? after.seats.filter((x) => !x.bot && !x.out && x.cards.length).map((x) => ({ user_id: x.uid, hand: after.hand, cards: x.cards }))
    : null;

  const bots = botsOf(after);
  const finals = over
    ? after.seats
        .filter((x) => !x.bot && x.place)
        .map((x) => ({
          user_id: x.uid,
          place: x.place,
          players: after.seats.length,
          bots,
          bot_level: bots ? after.settings.botLevel : null,
          hands: after.hand,
          start_chips: after.settings.startChips,
        }))
    : null;

  const { data: saved, error } = await db.rpc('pk_save', {
    p_table: tableId,
    p_expected_version: before ? before.version : -1,
    p_public: publicPk(after),
    p_secret: after,
    p_hands: hands,
    p_results: records.length ? records.flatMap((r) => handRows(after, r)) : null,
    p_finals: finals,
  });
  if (error) throw new Error(error.message);
  if (!saved) throw new PkError(STALE);
  if (records.length) {
    try {
      await awardAchievements(db, tableId, after, records, over);
    } catch (e) {
      console.error('Erfolge konnten nicht vergeben werden', e);
    }
  }
  return { version: after.version };
}

type Body = { type: string; tableId: string; action?: PkAction };

function parseAction(a: unknown): PkAction {
  const x = a as { type?: string; to?: unknown } | null;
  if (x?.type === 'fold' || x?.type === 'check' || x?.type === 'call') return { type: x.type };
  if (x?.type === 'raise' && typeof x.to === 'number' && Number.isFinite(x.to)) return { type: 'raise', to: Math.round(x.to) };
  throw new PkError('Unbekannter Zug.');
}

async function handle(db: SupabaseClient, userId: string, body: Body) {
  const { table, players } = await loadTable(db, body.tableId, userId);
  const stored = await loadState(db, table.id);
  const settings = normalizePkSettings(table.settings);

  if (!stored) {
    const fresh = createTable(players, settings);
    await persist(db, table.id, null, fresh);
    if (body.type === 'sync') return { version: 0 };
    return handle(db, userId, body);
  }

  let s = stored;
  // In der Lobby folgen die Einstellungen dem Tisch (Gastgeber ändert sie per RPC)
  if (s.phase === 'lobby' && JSON.stringify(s.settings) !== JSON.stringify(settings)) s = updateSettings(s, players, settings);
  s = syncSeats(s, players);
  const seat = s.seats.findIndex((x) => x.uid === userId);
  const now = Date.now();
  switch (body.type) {
    case 'sync':
      if (s === stored) return { version: s.version };
      break;
    case 'start':
      if (table.host_id !== userId) throw new PkError('Nur der Gastgeber kann das Turnier starten.');
      s = startTournament(s, undefined, now);
      break;
    case 'act':
      if (seat < 0) throw new PkError('Du hast an diesem Tisch keinen Platz.');
      s = act(s, seat, parseAction(body.action), undefined, now);
      break;
    case 'nudge':
      s = nudge(s, undefined, now);
      break;
    case 'botStep': {
      if (s.turn === null || !s.seats[s.turn].bot) throw new PkError('Gerade ist kein Bot dran.');
      s = act(s, s.turn, botDecision(s, s.turn), undefined, now);
      break;
    }
    case 'reset':
      if (table.host_id !== userId && s.phase !== 'over') throw new PkError('Nur der Gastgeber kann neu starten.');
      s = { ...createTable(players, settings), version: s.version + 1 };
      break;
    default:
      throw new PkError('Ungültige Anfrage.');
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
    // Bei gleichzeitigen Zügen einmal neu versuchen (nicht für Bots und Anstöße: die erledigt schon der andere)
    try {
      return json(await handle(db, auth.user.id, body));
    } catch (e) {
      if (e instanceof PkError && e.message === STALE && body.type !== 'botStep' && body.type !== 'nudge') return json(await handle(db, auth.user.id, body));
      throw e;
    }
  } catch (e) {
    if (e instanceof PkError) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Serverfehler – bitte nochmal versuchen.' }, 500);
  }
});
