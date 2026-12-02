import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { useGamepad } from './lib/gamepad';
import { usePersonalSync } from './lib/personalSync';
import { SpecialAchievementPop } from './lib/specialPop';
import { usePrefs } from './lib/prefs';
import { configureSound } from './lib/sound';
import { Cursor } from './components/Cursor';
import { ToastProvider } from './components/Toast';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PracticePage } from './pages/PracticePage';
import { StatsPage } from './pages/StatsPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { TablePage } from './pages/TablePage';

function GamepadSupport() {
  useGamepad();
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
    () => configureSound(prefs.sound, prefs.volume, prefs.voice, prefs.voiceName),
    [prefs.sound, prefs.volume, prefs.voice, prefs.voiceName],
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
        <ToastProvider>
          {/* HashRouter, damit GitHub Pages bei Direktaufrufen keine 404 liefert */}
          <HashRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/uebung" element={<PracticePage />} />
              <Route
                path="/"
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
