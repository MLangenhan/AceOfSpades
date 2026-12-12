// Edge Function "quizpoker": einzige Stelle, die Quiz-Poker-Spielstände schreibt.
// Aktionen (alle mit tableId):
//   { type: 'sync' }                → Stand anlegen bzw. Plätze und Lobby-Einstellungen abgleichen
//   { type: 'questions' }           → Gastgeber: eigene Fragen lesen
//   { type: 'setQuestions', list }  → Gastgeber, in der Lobby: eigene Fragen speichern
//   { type: 'start' }               → Gastgeber: Spiel starten
//   { type: 'guess', value }        → eigenen Tipp abgeben (änderbar, bis alle getippt haben)
//   { type: 'act', action }         → Fold, Check, Call, Raise (mit to)
//   { type: 'reveal' }              → Gastgeber: nächsten Hinweis bzw. die Antwort aufdecken
//   { type: 'next' }                → Gastgeber: nächste Frage
//   { type: 'nudge' }               → Tipp- und Zugzeit abgelaufen
//   { type: 'reset' }               → Gastgeber (oder jeder nach Spielende): zurück in die Lobby

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  act,
  buildDeck,
  createTable,
  guess,
  MAX_SEATS,
  nextQuestion,
  normalizeCustom,
  normalizeQpSettings,
  nudge,
  publicQp,
  QP_CATALOG,
  type QpAction,
  QpError,
  reveal,
  type QpQuestion,
  type QpRoundRecord,
  type QpState,
  startGame,
  syncSeats,
  updateSettings,
} from '../_shared/quizpoker/index.ts';
import { nextQpCounters, QP_COUNTER_KEYS, type QpCounters, qpRoundAchievements } from '../_shared/quizpoker/achievements.ts';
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

/** So viele Runden bleiben im Spielstand; alles ältere steht in qp_results */
const KEEP_HISTORY = 30;
/** Höchstens so viele eigene Fragen je Tisch */
const MAX_CUSTOM = 100;
const STALE = 'Jemand war schneller – bitte nochmal versuchen.';

interface TableInfo {
  id: string;
  host_id: string;
  settings: unknown;
  game: string;
}

async function loadTable(db: SupabaseClient, tableId: string, userId: string) {
  const { data: table } = await db.from('tables').select('id, host_id, settings, game').eq('id', tableId).maybeSingle();
  if (!table || (table as TableInfo).game !== 'quizpoker') throw new QpError('Diesen Quiz-Poker-Tisch gibt es nicht.');
  const { data: seated } = await db.from('table_players').select('user_id, seat, spectator').eq('table_id', tableId).order('seat');
  const rows = (seated ?? []) as { user_id: string; seat: number; spectator: boolean }[];
  if (!rows.some((r) => r.user_id === userId)) throw new QpError('Du sitzt nicht an diesem Tisch.');
  const players = rows.filter((r) => !r.spectator).map((r) => r.user_id).slice(0, MAX_SEATS);
  // Ist der Gastgeber gegangen, darf jeder am Tisch aufdecken und weiterschalten
  const hostGone = !rows.some((r) => r.user_id === (table as TableInfo).host_id);
  return { table: table as TableInfo, players, hostGone };
}

async function loadState(db: SupabaseClient, tableId: string): Promise<{ state: QpState; custom: QpQuestion[] } | null> {
  const [{ data }, { data: pub }] = await Promise.all([
    db.from('qp_secrets').select('state, custom').eq('table_id', tableId).maybeSingle(),
    db.from('qp_sessions').select('version').eq('table_id', tableId).maybeSingle(),
  ]);
  if (!data?.state) return null;
  // Maßgeblich ist die Version der Zeile (darauf prüft qp_save); der Spielstand trägt dieselbe Nummer
  const state = data.state as QpState;
  if (pub && typeof pub.version === 'number') state.version = pub.version;
  return { state, custom: (Array.isArray(data.custom) ? data.custom : []) as QpQuestion[] };
}

/** Eine Zeile je Spieler und Frage; Tipp und Abweichung nur, wenn aufgedeckt */
function roundRows(s: QpState, r: QpRoundRecord) {
  return r.seats.map((x) => ({
    user_id: x.uid,
    round: r.round,
    level: r.level,
    bb: r.bb,
    players: r.seats.length,
    start_coins: s.settings.startCoins,
    committed: x.committed,
    won: x.won,
    delta: x.delta,
    chips_after: x.chipsAfter,
    folded_on: x.foldedOn,
    all_in: x.allIn,
    all_in_stage: x.allInStage,
    stage: r.stage,
    showdown: r.showdown,
    shown: x.shown,
    won_showdown: x.wonShowdown,
    best: x.shown && x.best,
    guess: x.shown ? x.guess : null,
    error: x.shown ? x.error : null,
    question_id: r.question.id,
    question: r.question.text,
    category: r.question.category,
    answer: r.question.answer,
    unit: r.question.unit,
  }));
}

async function awardAchievements(db: SupabaseClient, tableId: string, after: QpState, records: QpRoundRecord[], over: boolean) {
  for (const seat of after.seats) {
    const { data: rows } = await db.from('user_counters').select('key, value').eq('user_id', seat.uid).in('key', QP_COUNTER_KEYS);
    let c: QpCounters = { qp_rounds: 0, qp_wins: 0, qp_streak: 0 };
    for (const row of rows ?? []) c[row.key as keyof QpCounters] = row.value as number;
    const earned = new Set<string>();
    records.forEach((r, i) => {
      const last = over && i === records.length - 1;
      const wonGame = last && seat.place === 1 && after.seats.length > 1;
      c = nextQpCounters(c, r, seat.uid, wonGame);
      for (const k of qpRoundAchievements(after, r, seat.uid, c, { humans: after.seats.length, wonGame })) earned.add(k);
    });
    await db.from('user_counters').upsert(QP_COUNTER_KEYS.map((key) => ({ user_id: seat.uid, key, value: c[key] })));
    if (!earned.size) continue;
    await db.from('user_achievements').upsert(
      [...earned].map((key) => ({ user_id: seat.uid, key, points: achievementPointsOf(key), table_id: tableId, game: 'quizpoker' })),
      { onConflict: 'user_id,key', ignoreDuplicates: true },
    );
  }
}

/** Speichern mit optimistischer Sperre; Tipps, Rundenergebnisse und Endstand, falls angefallen */
async function persist(db: SupabaseClient, tableId: string, before: QpState | null, after: QpState, custom: QpQuestion[] | null = null) {
  const lastBefore = before?.history[before.history.length - 1]?.round ?? 0;
  const records = before ? after.history.filter((h) => h.round > lastBefore) : [];
  if (after.history.length > KEEP_HISTORY) after = { ...after, history: after.history.slice(-KEEP_HISTORY) };
  const over = before !== null && after.phase === 'over' && before.phase !== 'over';
  // Ein Speichern = genau eine Version weiter, egal wie viele Schritte die Engine gezählt hat
  // (sonst laufen Zeile und Stand auseinander und jeder weitere Zug gilt als veraltet)
  after = { ...after, version: before ? before.version + 1 : 0 };

  // Neue oder geänderte Tipps: jeder sieht nur den eigenen
  const guesses = after.seats
    .filter((x, i) => x.guessed && x.guess !== null && (before?.round !== after.round || before.seats[i]?.guess !== x.guess))
    .map((x) => ({ user_id: x.uid, round: after.round, value: x.guess }));

  const finals = over
    ? after.seats
        .filter((x) => x.place)
        .map((x) => ({
          user_id: x.uid,
          place: x.place,
          players: after.seats.length,
          rounds: after.round,
          start_coins: after.settings.startCoins,
          end_mode: after.settings.end,
        }))
    : null;

  const { data: saved, error } = await db.rpc('qp_save', {
    p_table: tableId,
    p_expected_version: before ? before.version : -1,
    p_public: publicQp(after),
    p_secret: after,
    p_custom: custom,
    p_guesses: guesses.length ? guesses : null,
    p_results: records.length ? records.flatMap((r) => roundRows(after, r)) : null,
    p_finals: finals,
  });
  if (error) throw new Error(error.message);
  if (!saved) throw new QpError(STALE);
  if (records.length) {
    try {
      await awardAchievements(db, tableId, after, records, over);
    } catch (e) {
      console.error('Erfolge konnten nicht vergeben werden', e);
    }
  }
  return { version: after.version };
}

type Body = { type: string; tableId: string; action?: QpAction; value?: unknown; list?: unknown };

function parseAction(a: unknown): QpAction {
  const x = a as { type?: string; to?: unknown } | null;
  if (x?.type === 'fold' || x?.type === 'check' || x?.type === 'call') return { type: x.type };
  if (x?.type === 'raise' && typeof x.to === 'number' && Number.isFinite(x.to)) return { type: 'raise', to: Math.round(x.to) };
  throw new QpError('Unbekannter Zug.');
}

function parseQuestions(list: unknown): QpQuestion[] {
  if (!Array.isArray(list)) throw new QpError('Ungültige Fragenliste.');
  if (list.length > MAX_CUSTOM) throw new QpError(`Höchstens ${MAX_CUSTOM} eigene Fragen.`);
  const out: QpQuestion[] = [];
  list.forEach((raw, i) => {
    const q = normalizeCustom(raw, i);
    if (!q) throw new QpError(`Frage ${i + 1} braucht einen Text und eine Zahl als Antwort.`);
    out.push(q);
  });
  return out;
}

async function handle(db: SupabaseClient, userId: string, body: Body): Promise<unknown> {
  const { table, players, hostGone } = await loadTable(db, body.tableId, userId);
  const stored = await loadState(db, table.id);
  const settings = normalizeQpSettings(table.settings);
  const host = table.host_id === userId;

  if (!stored) {
    const fresh = createTable(players, settings);
    await persist(db, table.id, null, fresh, []);
    if (body.type === 'sync') return { version: 0 };
    return handle(db, userId, body);
  }

  const { state: before, custom } = stored;
  let s = before;
  if (s.phase === 'lobby' && JSON.stringify(s.settings) !== JSON.stringify(settings)) s = updateSettings(s, players, settings);
  s = syncSeats(s, players);
  const seat = s.seats.findIndex((x) => x.uid === userId);
  const now = Date.now();
  let nextCustom: QpQuestion[] | null = null;
  switch (body.type) {
    case 'sync':
      if (s === before) return { version: s.version };
      break;
    case 'questions':
      if (!host) throw new QpError('Nur der Gastgeber sieht die eigenen Fragen.');
      return { questions: custom };
    case 'setQuestions':
      if (!host) throw new QpError('Nur der Gastgeber kann Fragen eintragen.');
      if (s.phase !== 'lobby') throw new QpError('Fragen lassen sich nur in der Lobby ändern.');
      nextCustom = parseQuestions(body.list);
      s = { ...s, version: s.version + 1 };
      break;
    case 'start':
      if (!host) throw new QpError('Nur der Gastgeber kann das Spiel starten.');
      s = startGame(s, buildDeck(s.settings, QP_CATALOG, custom), undefined, now);
      break;
    case 'guess': {
      if (seat < 0) throw new QpError('Du hast an diesem Tisch keinen Platz.');
      const v = typeof body.value === 'number' ? body.value : Number(body.value);
      if (!Number.isFinite(v)) throw new QpError('Bitte eine Zahl eingeben.');
      s = guess(s, seat, v, undefined, now);
      break;
    }
    case 'act':
      if (seat < 0) throw new QpError('Du hast an diesem Tisch keinen Platz.');
      s = act(s, seat, parseAction(body.action), undefined, now);
      break;
    case 'reveal':
      if (!host && !hostGone) throw new QpError('Nur der Gastgeber deckt auf.');
      s = reveal(s, undefined, now);
      break;
    case 'next':
      if (!host && !hostGone) throw new QpError('Nur der Gastgeber startet die nächste Frage.');
      s = nextQuestion(s, undefined, now);
      break;
    case 'nudge':
      s = nudge(s, undefined, now);
      break;
    case 'reset':
      if (!host && s.phase !== 'over') throw new QpError('Nur der Gastgeber kann neu starten.');
      s = { ...createTable(players, settings), version: s.version + 1 };
      break;
    default:
      throw new QpError('Ungültige Anfrage.');
  }
  const res = await persist(db, table.id, before, s, nextCustom);
  return nextCustom ? { ...res, questions: nextCustom } : res;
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
    // Bei gleichzeitigen Zügen einmal neu versuchen (nicht für Anstöße: die erledigt schon ein anderer)
    try {
      return json(await handle(db, auth.user.id, body));
    } catch (e) {
      if (e instanceof QpError && e.message === STALE && body.type !== 'nudge') return json(await handle(db, auth.user.id, body));
      throw e;
    }
  } catch (e) {
    if (e instanceof QpError) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Serverfehler – bitte nochmal versuchen.' }, 500);
  }
});
