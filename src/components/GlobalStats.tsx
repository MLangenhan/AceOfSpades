import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export interface GlobalStatsData {
  players: number;
  tables: number;
  achievements: number;
  season?: { id: number; ends_at: string } | null;
  doppelkopf: {
    games: number;
    players: number;
    evenings: number;
    solos: number;
    top: { name: string; points: number } | null;
    most: { name: string; games: number } | null;
  };
  blackjack: {
    rounds: number;
    players: number;
    wagered: number;
    net: number;
    blackjacks: number;
    tournaments: number;
    top: { name: string; net: number } | null;
    biggest: { name: string; delta: number } | null;
  };
  poker?: {
    hands: number;
    players: number;
    tournaments: number;
    showdowns: number;
    biggest: { name: string; won: number } | null;
    top: { name: string; wins: number } | null;
  };
  quizpoker?: {
    rounds: number;
    players: number;
    games: number;
    exact: number;
    biggest: { name: string; won: number } | null;
    top: { name: string; wins: number } | null;
  };
}

const de = (n: number) => Number(n).toLocaleString('de-DE');
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${de(Math.abs(n))}`;

/** Globale Zahlen über beide Spiele – einmal geladen, ohne Anmeldung lesbar */
export function useGlobalStats() {
  const [data, setData] = useState<GlobalStatsData | null>(null);
  useEffect(() => {
    let live = true;
    void supabase.rpc('global_stats').then(({ data }) => live && data && setData(data as GlobalStatsData));
    return () => {
      live = false;
    };
  }, []);
  return data;
}

/** Laufband für den unteren Kinobalken */
export function statsTicker(d: GlobalStatsData): string[] {
  const out = [
    ...(d.season ? [`Season ${d.season.id} · noch ${Math.max(0, Math.ceil((new Date(d.season.ends_at).getTime() - Date.now()) / 86_400_000))} Tage`] : []),
    `${de(d.players)} Spieler`,
    `Doppelkopf ${de(d.doppelkopf.games)} Spiele`,
    `${de(d.doppelkopf.solos)} Soli`,
    `Blackjack ${de(d.blackjack.rounds)} Runden`,
    `${de(d.blackjack.blackjacks)} Blackjacks`,
    ...(d.poker ? [`Poker ${de(d.poker.hands)} Hände`, `${de(d.poker.tournaments)} Sit & Gos`] : []),
    ...(d.quizpoker ? [`Quiz-Poker ${de(d.quizpoker.rounds)} Fragen`, `${de(d.quizpoker.exact)} Volltreffer`] : []),
  ];
  if (d.poker?.top) out.push(`Meiste Poker-Siege: ${d.poker.top.name} (${de(d.poker.top.wins)})`);
  if (d.blackjack.top && d.blackjack.top.net > 0) out.push(`Meiste Chips: ${d.blackjack.top.name} ${signed(d.blackjack.top.net)}`);
  if (d.doppelkopf.top && d.doppelkopf.top.points > 0) out.push(`Doppelkopf-Spitze: ${d.doppelkopf.top.name} ${signed(d.doppelkopf.top.points)}`);
  out.push(`${de(d.achievements)} Erfolge verdient`);
  return out;
}

/** Vollbild-Übersicht im Kino-Look */
export function GlobalStatsOverlay({ open, onClose, data }: { open: boolean; onClose: () => void; data: GlobalStatsData | null }) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] overflow-y-auto bg-black/85 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-title"
        >
          <motion.div
            className="mx-auto flex min-h-full max-w-5xl flex-col justify-center px-5 py-16 text-white"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-10 flex items-start justify-between gap-4">
              <div>
                <p className="tag text-[11px] tracking-[0.3em] text-white/45">
                  ACE OF SPADES · ALLE SPIELER{data?.season ? ` · SEASON ${data.season.id} LÄUFT BIS ${new Date(data.season.ends_at).toLocaleDateString('de-DE').toUpperCase()}` : ''}
                </p>
                <h2 id="global-title" className="display mt-2 text-6xl leading-none uppercase sm:text-8xl">
                  In Zahlen
                </h2>
              </div>
              <button className="btn-ghost p-2" onClick={onClose} aria-label="Schließen">
                <X className="size-6" />
              </button>
            </div>

            {!data ? (
              <p className="tag text-[11px] text-white/45">Lädt …</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-6">
                  <Big label="Spieler" value={de(data.players)} />
                  <Big label="Tische eröffnet" value={de(data.tables)} />
                  <Big label="Erfolge verdient" value={de(data.achievements)} />
                </div>

                <div className="mt-10 grid gap-10 md:grid-cols-2">
                  <Game
                    title="Doppelkopf"
                    to="/doppelkopf"
                    accent="text-[#e8cd85]"
                    rows={[
                      ['Spiele', de(data.doppelkopf.games)],
                      ['Spieleabende', de(data.doppelkopf.evenings)],
                      ['Soli', de(data.doppelkopf.solos)],
                      ['Aktive Spieler', de(data.doppelkopf.players)],
                    ]}
                    leaders={[
                      data.doppelkopf.top && ['Meiste Punkte', data.doppelkopf.top.name, signed(data.doppelkopf.top.points)],
                      data.doppelkopf.most && ['Meiste Spiele', data.doppelkopf.most.name, de(data.doppelkopf.most.games)],
                    ]}
                  />
                  <Game
                    title="Blackjack"
                    to="/blackjack"
                    accent="text-[#ee8a6b]"
                    rows={[
                      ['Runden', de(data.blackjack.rounds)],
                      ['Blackjacks', de(data.blackjack.blackjacks)],
                      ['Chips gesetzt', de(data.blackjack.wagered)],
                      ['Spieler gegen Bank', signed(data.blackjack.net)],
                    ]}
                    leaders={[
                      data.blackjack.top && ['Meiste Chips gewonnen', data.blackjack.top.name, signed(data.blackjack.top.net)],
                      data.blackjack.biggest && ['Größter Einzelgewinn', data.blackjack.biggest.name, signed(data.blackjack.biggest.delta)],
                    ]}
                  />
                  {data.poker && (
                    <Game
                      title="Poker"
                      to="/poker"
                      accent="text-[#e8b84a]"
                      rows={[
                        ['Hände', de(data.poker.hands)],
                        ['Sit & Gos', de(data.poker.tournaments)],
                        ['Gewonnene Showdowns', de(data.poker.showdowns)],
                        ['Aktive Spieler', de(data.poker.players)],
                      ]}
                      leaders={[
                        data.poker.top && ['Meiste Turniersiege', data.poker.top.name, de(data.poker.top.wins)],
                        data.poker.biggest && ['Größter Pot', data.poker.biggest.name, de(data.poker.biggest.won)],
                      ]}
                    />
                  )}
                  {data.quizpoker && (
                    <Game
                      title="Quiz-Poker"
                      to="/quizpoker"
                      accent="text-[#c084fc]"
                      rows={[
                        ['Fragen', de(data.quizpoker.rounds)],
                        ['Spiele', de(data.quizpoker.games)],
                        ['Volltreffer', de(data.quizpoker.exact)],
                        ['Aktive Spieler', de(data.quizpoker.players)],
                      ]}
                      leaders={[
                        data.quizpoker.top && ['Meiste Siege', data.quizpoker.top.name, de(data.quizpoker.top.wins)],
                        data.quizpoker.biggest && ['Größter Pot', data.quizpoker.biggest.name, de(data.quizpoker.biggest.won)],
                      ]}
                    />
                  )}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Big({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="display truncate text-4xl tabular-nums sm:text-6xl">{value}</div>
      <div className="tag mt-1 text-[10px] tracking-[0.2em] text-white/45">{label}</div>
    </div>
  );
}

function Game({
  title,
  to,
  accent,
  rows,
  leaders,
}: {
  title: string;
  to: string;
  accent: string;
  rows: [string, string][];
  leaders: ([string, string, string] | null)[];
}) {
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between">
        <h3 className={`display text-4xl uppercase ${accent}`}>{title}</h3>
        <Link to={to} className="tag text-[10px] tracking-[0.2em] text-white/50 hover:text-white">
          SPIELEN →
        </Link>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
            <dt className="tag text-[10px] text-white/45">{k}</dt>
          </div>
        ))}
      </dl>
      <ul className="mt-6 divide-y divide-white/10 border-t border-white/10">
        {leaders
          .filter((l): l is [string, string, string] => !!l)
          .map(([k, name, v]) => (
            <li key={k} className="flex items-baseline justify-between gap-3 py-2.5">
              <span className="tag text-[10px] text-white/45">{k}</span>
              <span className="min-w-0 truncate text-sm">
                {name} <b className="ml-2 tabular-nums">{v}</b>
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}
