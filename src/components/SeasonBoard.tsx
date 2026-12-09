import { ChevronLeft, ChevronRight, Crown, Medal, Star, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { seasonHue } from '../lib/cosmetics';
import { daysLeft, fmtDate, MIN_PLAYED, type SeasonGame, type SeasonTier, TIER_LABEL, tierOf, UNIT, useSeasons, useSeasonStandings } from '../lib/seasons';

const TIER_ICONS = { champion: Crown, podium: Trophy, top10: Medal, teilnahme: Star } as const;

const REWARDS: [SeasonTier, string][] = [
  ['champion', 'Platz 1: Abzeichen, Season-Rahmen, Titel „Champion“ und eine Krone am Namen bis Ende der nächsten Season'],
  ['podium', 'Platz 2–3: Abzeichen und Season-Rahmen'],
  ['top10', 'Platz 4–10: Abzeichen'],
  ['teilnahme', 'In der Wertung: Abzeichen'],
];

/** Münze in der Farbe der Season mit dem Symbol der Stufe */
export function SeasonCoin({ season, tier, size = 28 }: { season: number; tier: SeasonTier; size?: number }) {
  const h = seasonHue(season);
  const Icon = TIER_ICONS[tier];
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full ring-1 ring-white/30"
      style={{ width: size, height: size, background: `radial-gradient(circle at 35% 30%, hsl(${h} 85% 70%), hsl(${(h + 30) % 360} 70% 30%))` }}
      title={`${TIER_LABEL[tier]} · Season ${season}`}
    >
      <Icon className="text-white drop-shadow" style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={2} />
    </span>
  );
}

/** Season-Rangliste eines Spiels: laufende Season, ältere per Pfeil */
export function SeasonBoard({ game, me, limit = 10 }: { game: SeasonGame; me: string | null; limit?: number }) {
  const { all, current } = useSeasons();
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    if (current && pick === null) setPick(current.id);
  }, [current, pick]);
  const season = all?.find((s) => s.id === pick) ?? null;
  const rows = useSeasonStandings(game, pick);
  const unit = UNIT[game];
  const ranked = (rows ?? []).filter((r) => r.rank !== null);
  const pending = (rows ?? []).filter((r) => r.rank === null);
  const mine = rows?.find((r) => r.user_id === me);
  const shown = ranked.slice(0, limit);
  const live = season && !season.closed_at;

  if (!all) return <p className="tag text-[11px] text-white/40">Lädt …</p>;
  if (!season) return <p className="text-sm text-white/50">Noch keine Season.</p>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button className="btn-ghost p-1" onClick={() => setPick((p) => (p ?? 1) - 1)} disabled={season.id <= 1} aria-label="Vorige Season">
            <ChevronLeft className="size-4" />
          </button>
          <span className="display text-3xl leading-none uppercase" style={{ color: `hsl(${seasonHue(season.id)} 80% 72%)` }}>
            Season {season.id}
          </span>
          <button className="btn-ghost p-1" onClick={() => setPick((p) => (p ?? 1) + 1)} disabled={!!live} aria-label="Nächste Season">
            <ChevronRight className="size-4" />
          </button>
        </div>
        <span className="tag text-[10px] text-white/50">
          {live
            ? `läuft bis ${fmtDate(season.ends_at)} · noch ${daysLeft(season)} ${daysLeft(season) === 1 ? 'Tag' : 'Tage'}`
            : season.id === 1
              ? `bis ${fmtDate(season.ends_at)} · abgeschlossen`
              : `${fmtDate(season.starts_at)} – ${fmtDate(season.ends_at)} · abgeschlossen`}
        </span>
        {live && mine && (
          <span className="tag ml-auto text-[10px] text-gold-300">
            {mine.rank ? `Du: Platz ${mine.rank}` : `Du: noch ${MIN_PLAYED[game] - mine.played} ${unit.played} bis zur Wertung`}
          </span>
        )}
      </div>

      {rows === null ? (
        <p className="tag text-[11px] text-white/40">Lädt …</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-white/50">{live ? `In dieser Season wurde noch nicht gespielt. Ab ${MIN_PLAYED[game]} ${unit.played} bist du in der Wertung.` : 'In dieser Season war niemand in der Wertung.'}</p>
      ) : (
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-white/15 text-white/55">
              <th className="w-10 py-2 text-left font-medium">#</th>
              <th className="py-2 text-left font-medium">Spieler</th>
              <th className="px-2 py-2 text-right font-medium">{unit.points}</th>
              <th className="py-2 text-right font-medium">{unit.played}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.user_id} className={`border-b border-white/5 ${r.user_id === me ? 'text-gold-300' : ''}`}>
                <td className="py-2">
                  {r.rank! <= 3 ? <SeasonCoin season={season.id} tier={tierOf(r.rank!)} size={22} /> : <span className="text-white/45">{r.rank}</span>}
                </td>
                <td className="truncate py-2">{r.display_name}</td>
                <td className={`px-2 py-2 text-right font-semibold ${r.points > 0 ? 'text-gold-300' : r.points < 0 ? 'text-kontra' : ''}`}>
                  {r.points > 0 ? '+' : ''}
                  {r.points.toLocaleString('de-DE')}
                </td>
                <td className="py-2 text-right text-white/60">{r.played}</td>
              </tr>
            ))}
            {mine && mine.rank && mine.rank > limit && (
              <tr className="border-b border-white/5 text-gold-300">
                <td className="py-2">{mine.rank}</td>
                <td className="py-2">{mine.display_name}</td>
                <td className="px-2 py-2 text-right font-semibold">{mine.points.toLocaleString('de-DE')}</td>
                <td className="py-2 text-right">{mine.played}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {live && pending.length > 0 && (
        <p className="mt-2 text-xs text-white/40">
          Noch nicht in der Wertung (ab {MIN_PLAYED[game]} {unit.played}): {pending.map((r) => `${r.display_name} (${r.played})`).join(', ')}
        </p>
      )}

      {game === 'poker' && <p className="mt-2 text-xs text-white/40">Gewertet werden Sit &amp; Gos ohne Bots: 10 Punkte je geschlagenem Gegner, 10 extra für den Sieg.</p>}
      {game === 'quizpoker' && <p className="mt-2 text-xs text-white/40">Gewertet werden Spiele mit mindestens zwei Spielern: 10 Punkte je geschlagenem Gegner, 10 extra für den Sieg.</p>}
      {game === 'doppelkopf' && <p className="mt-2 text-xs text-white/40">Spiele mit Bots zählen nicht für die Season.</p>}
      <ul className="mt-5 grid gap-2 sm:grid-cols-2">
        {REWARDS.map(([tier, text]) => (
          <li key={tier} className="flex items-center gap-2.5 text-xs text-white/60">
            <SeasonCoin season={season.id} tier={tier} size={24} />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
