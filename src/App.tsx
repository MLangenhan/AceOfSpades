import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { useGamepad } from './lib/gamepad';
import { usePersonalSync } from './lib/personalSync';
import { HoloLab } from './pages/lab/HoloLab';
import { LabIndex } from './pages/lab/LabIndex';
import { LeinwandLab } from './pages/lab/LeinwandLab';
import { TitelLab } from './pages/lab/TitelLab';
import { StartPage } from './pages/StartPage';
import { OrbitLab } from './pages/lab/OrbitLab';
import { SalonLab } from './pages/lab/SalonLab';
import { SaloonLab } from './pages/lab/SaloonLab';
import { StormLab } from './pages/lab/StormLab';
import { TableLab } from './pages/lab/TableLab';
import { SpecialAchievementPop } from './lib/specialPop';
import { SeasonRecap } from './components/SeasonRecap';
import { usePrefs } from './lib/prefs';
import { configureSound } from './lib/sound';
import { configureMusic, isMusicRoute, setMusicWanted } from './lib/music';
import { useUiSounds } from './lib/uiSounds';
import { Cursor } from './components/Cursor';
import { ToastProvider } from './components/Toast';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PracticePage } from './pages/PracticePage';
import { StatsPage } from './pages/StatsPage';
import { BlackjackHome } from './pages/BlackjackHome';
import { BlackjackLocalPage } from './pages/BlackjackLocalPage';
import { BlackjackStatsPage } from './pages/BlackjackStatsPage';
import { BlackjackTablePage } from './pages/BlackjackTablePage';
import { PokerHome } from './pages/PokerHome';
import { PokerLocalPage } from './pages/PokerLocalPage';
import { PokerTablePage } from './pages/PokerTablePage';
import { PokerStatsPage } from './pages/PokerStatsPage';
import { QuizPokerHome } from './pages/QuizPokerHome';
import { QuizPokerStatsPage } from './pages/QuizPokerStatsPage';
import { QuizPokerTablePage } from './pages/QuizPokerTablePage';
import { AchievementsPage } from './pages/AchievementsPage';
import { ProfileDialogHost } from './lib/profileDialog';
import { TablePage } from './pages/TablePage';
import { KingsCupDeck } from './kingscup/pages/KingsCupDeck';
import { KingsCupGame } from './kingscup/pages/KingsCupGame';
import { KingsCupLobby } from './kingscup/pages/KingsCupLobby';
import { KingsCupTable } from './kingscup/pages/KingsCupTable';

function GamepadSupport() {
  useGamepad();
  useUiSounds();
  return null;
}

/** Musik nur im Hauptmenü, nicht an Tischen */
function MusicSync() {
  const { pathname } = useLocation();
  const [prefs] = usePrefs();
  useEffect(() => configureMusic(prefs.music, prefs.musicVolume), [prefs.music, prefs.musicVolume]);
  useEffect(() => setMusicWanted(isMusicRoute(pathname)), [pathname]);
  return null;
}

function PersonalSync() {
  usePersonalSync();
  return null;
}

/** Überträgt die Sound-Einstellungen an die Audio-Engine */
function SoundSync() {
  const [prefs] = usePrefs();
  // Eigene Filzfarbe (nur für dich sichtbar)
  useEffect(() => {
    document.documentElement.dataset.felt = prefs.felt;
  }, [prefs.felt]);
  useEffect(
    () => configureSound(prefs.sound, prefs.volume, prefs.voice, prefs.voiceName, prefs.sfx),
    [prefs.sound, prefs.volume, prefs.voice, prefs.voiceName, prefs.sfx],
  );
  return null;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid h-full place-items-center text-white/60">
        <span className="animate-pulse">Lädt …</span>
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SoundSync />
      <GamepadSupport />
      <Cursor />
      <AuthProvider>
        <PersonalSync />
        <SpecialAchievementPop />
        <SeasonRecap />
        <ToastProvider>
          {/* HashRouter, damit GitHub Pages bei Direktaufrufen keine 404 liefert */}
          <HashRouter>
            <ProfileDialogHost />
            <MusicSync />
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/uebung" element={<PracticePage />} />
              <Route path="/blackjack" element={<BlackjackHome />} />
              <Route path="/blackjack/lokal" element={<BlackjackLocalPage />} />
              <Route
                path="/bj/:code"
                element={
                  <RequireAuth>
                    <BlackjackTablePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/blackjack/statistik"
                element={
                  <RequireAuth>
                    <BlackjackStatsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/blackjack/erfolge"
                element={
                  <RequireAuth>
                    <AchievementsPage game="blackjack" />
                  </RequireAuth>
                }
              />
              <Route path="/poker" element={<PokerHome />} />
              <Route path="/poker/lokal" element={<PokerLocalPage />} />
              <Route
                path="/pk/:code"
                element={
                  <RequireAuth>
                    <PokerTablePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/poker/statistik"
                element={
                  <RequireAuth>
                    <PokerStatsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/poker/erfolge"
                element={
                  <RequireAuth>
                    <AchievementsPage game="poker" />
                  </RequireAuth>
                }
              />
              <Route path="/quizpoker" element={<QuizPokerHome />} />
              <Route
                path="/qp/:code"
                element={
                  <RequireAuth>
                    <QuizPokerTablePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/quizpoker/statistik"
                element={
                  <RequireAuth>
                    <QuizPokerStatsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/quizpoker/erfolge"
                element={
                  <RequireAuth>
                    <AchievementsPage game="quizpoker" />
                  </RequireAuth>
                }
              />
              {/* King's Cup: komplett im Browser, ohne Anmeldung */}
              <Route path="/kingscup" element={<KingsCupLobby />} />
              <Route path="/kingscup/spiel" element={<KingsCupGame />} />
              <Route path="/kingscup/deck" element={<KingsCupDeck />} />
              <Route
                path="/kc/:code"
                element={
                  <RequireAuth>
                    <KingsCupTable />
                  </RequireAuth>
                }
              />
              {/* Entwürfe für die neue Kartenspiel-Startseite */}
              <Route path="/lab" element={<LabIndex />} />
              <Route path="/lab/orbit" element={<OrbitLab />} />
              <Route path="/lab/tisch" element={<TableLab />} />
              <Route path="/lab/sturm" element={<StormLab />} />
              <Route path="/lab/salon" element={<SalonLab />} />
              <Route path="/lab/saloon" element={<SaloonLab />} />
              <Route path="/lab/leinwand" element={<LeinwandLab />} />
              <Route path="/lab/titel" element={<TitelLab />} />
              <Route path="/lab/kino" element={<StartPage />} />
              <Route path="/lab/holo" element={<HoloLab />} />
              {/* Startseite: Auswahl der Spiele; Doppelkopf liegt unter /doppelkopf */}
              <Route path="/" element={<StartPage />} />
              <Route
                path="/doppelkopf"
                element={
                  <RequireAuth>
                    <HomePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/t/:code"
                element={
                  <RequireAuth>
                    <TablePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/erfolge"
                element={
                  <RequireAuth>
                    <AchievementsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/statistik"
                element={
                  <RequireAuth>
                    <StatsPage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
