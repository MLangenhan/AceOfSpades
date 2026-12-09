import { BarChart3, ChevronLeft, LogOut, Settings, Trophy } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { openProfile } from '../lib/profileDialog';
import { useBackToStart } from './KinoTransition';
import { supabase } from '../lib/supabase';
import { SettingsDialog } from './SettingsDialog';
import { StatsDialog } from './StatsDialog';

const GAMES = {
  doppelkopf: { to: '/doppelkopf', label: 'Doppelkopf' },
  blackjack: { to: '/blackjack', label: 'Blackjack' },
  poker: { to: '/poker', label: 'Poker' },
  quizpoker: { to: '/quizpoker', label: 'Quiz-Poker' },
} as const;

export function TopBar({ children, game = 'doppelkopf' }: { children?: ReactNode; game?: keyof typeof GAMES }) {
  const { profile, session } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  // Im Spiel öffnet die Statistik als Popup, damit man nicht vom Tisch weg muss
  const { pathname } = useLocation();
  const back = useBackToStart();
  const inGame = pathname.startsWith('/t/') || pathname.startsWith('/uebung');
  const statsClass = 'btn-ghost tag p-2 text-[11px] sm:px-3 sm:py-1.5';
  const statsLabel = (
    <>
      <BarChart3 className="size-5 sm:hidden" />
      <span className="hidden sm:inline">Statistik</span>
    </>
  );
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 px-3 sm:gap-3 sm:px-4">
      {/* Ace of Spades / Doppelkopf: zurück zur Spielauswahl oder zur Doppelkopf-Startseite */}
      <nav className="flex items-center gap-2 text-white" aria-label="Bereich">
        <Link to="/" onClick={back.go} className="flex items-center text-white/60 transition-colors hover:text-white" title="Zur Spielauswahl" aria-label="Zur Spielauswahl">
          <ChevronLeft className="size-5 sm:hidden" />
          <span className="tag hidden text-[11px] tracking-[0.3em] sm:inline">ACE OF SPADES</span>
        </Link>
        {back.overlay}
        <span className="hidden text-white/30 sm:inline">/</span>
        <Link to={GAMES[game].to} className="flex items-center gap-2" data-tour="home">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt={GAMES[game].label} className="h-6 w-6 sm:hidden" />
          <span className="display hidden text-2xl uppercase sm:inline">{GAMES[game].label}</span>
        </Link>
      </nav>
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">{children}</div>
      <button className="btn-ghost p-2" onClick={() => setSettingsOpen(true)} aria-label="Einstellungen" title="Einstellungen" data-tour="settings">
        <Settings className="h-5 w-5" />
      </button>
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} scope={game} />
      <StatsDialog open={statsOpen} onClose={() => setStatsOpen(false)} />
      <StatsDialog open={achievementsOpen} onClose={() => setAchievementsOpen(false)} view="achievements" />
      {session ? (
        <nav className="flex shrink-0 items-center gap-1" data-tour="nav">
          {game !== 'doppelkopf' ? (
            <>
              <Link to={`/${game}/statistik`} className={statsClass} aria-label="Statistik">
                {statsLabel}
              </Link>
              <Link to={`/${game}/erfolge`} className={statsClass} aria-label="Erfolge">
                <Trophy className="size-5 sm:hidden" />
                <span className="hidden sm:inline">Erfolge</span>
              </Link>
            </>
          ) : inGame ? (
            <>
              <button className={statsClass} onClick={() => setStatsOpen(true)} aria-label="Statistik">
                {statsLabel}
              </button>
              <button className={statsClass} onClick={() => setAchievementsOpen(true)} aria-label="Erfolge">
                <Trophy className="size-5 sm:hidden" />
                <span className="hidden sm:inline">Erfolge</span>
              </button>
            </>
          ) : (
            <>
              <Link to="/statistik" className={statsClass} aria-label="Statistik">
                {statsLabel}
              </Link>
              <Link to="/erfolge" className={statsClass} aria-label="Erfolge">
                <Trophy className="size-5 sm:hidden" />
                <span className="hidden sm:inline">Erfolge</span>
              </Link>
            </>
          )}
          <button onClick={openProfile} className="tag hidden px-2 text-[11px] text-white/45 transition-colors hover:text-white md:inline" title="Profil und Vitrine">
            {profile?.display_name}
          </button>
          <button
            className="btn-ghost tag p-2 text-[11px] sm:px-3 sm:py-1.5"
            onClick={() => supabase.auth.signOut()}
            aria-label="Abmelden"
          >
            <LogOut className="size-5 sm:hidden" />
            <span className="hidden sm:inline">Abmelden</span>
          </button>
        </nav>
      ) : (
        <Link to="/login" state={{ from: pathname }} className="btn-ghost tag px-3 py-1.5 text-[11px]" data-tour="nav">
          Anmelden
        </Link>
      )}
    </header>
  );
}
