import { motion } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Dust } from '../components/KinoHero';
import { useAuth } from '../lib/auth';
import { useFx } from '../lib/prefs';
import { errorMessage, supabase } from '../lib/supabase';
import { FilmGrain } from './lab/FakeFilm';
import { MODES } from './lab/modes';
import { INK, PANEL, PAPER } from './lab/TitelLab';

// Anmeldung für alle Spiele von Ace of Spades, im Look der Startseite: links die vier Spielfarben
// als schräge Streifen mit einem Pik-Ass im Lampenlicht, rechts das Formular.

/** Häufige Supabase-Auth-Meldungen auf Deutsch */
function translateAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-Mail oder Passwort stimmt nicht.';
  if (m.includes('already registered')) return 'Mit dieser E-Mail gibt es schon ein Konto.';
  if (m.includes('email not confirmed')) return 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in der Mail.';
  if (m.includes('rate limit')) {
    return 'Gerade wurden zu viele Bestätigungsmails verschickt. Bitte versuch es in einer Stunde nochmal – oder sag dem Gastgeber Bescheid.';
  }
  if (m.includes('password should be at least')) return 'Das Passwort muss mindestens 6 Zeichen lang sein.';
  if (m.includes('unable to validate email') || m.includes('invalid format')) return 'Diese E-Mail-Adresse sieht nicht gültig aus.';
  return msg;
}

const SPADE =
  'M100 70 C 60 120, 30 140, 40 180 C 48 210, 85 210, 95 185 C 92 210, 85 228, 70 240 L 130 240 C 115 228, 108 210, 105 185 C 115 210, 152 210, 160 180 C 170 140, 140 120, 100 70 Z';

/** Das Pik-Ass als Scherenschnitt-Karte */
function AceCard() {
  return (
    <svg viewBox="0 0 250 350" className="h-full w-auto overflow-visible" aria-hidden>
      <defs>
        <filter id="cut-login">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="5" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>
      <g filter="url(#cut-login)">
        <rect x="5" y="5" width="240" height="340" rx="14" fill={PAPER} />
        <rect x="18" y="18" width="214" height="314" rx="8" fill="none" stroke={INK} strokeWidth="2" opacity="0.25" />
        <text x="30" y="66" fontSize="46" fontWeight="800" fontFamily='"Big Shoulders Display", sans-serif' fill={INK}>
          A
        </text>
        <path d={SPADE} fill={INK} transform="translate(22 66) scale(0.16)" />
        <g transform="rotate(180 125 175)">
          <text x="30" y="66" fontSize="46" fontWeight="800" fontFamily='"Big Shoulders Display", sans-serif' fill={INK}>
            A
          </text>
          <path d={SPADE} fill={INK} transform="translate(22 66) scale(0.16)" />
        </g>
        <path d={SPADE} fill={INK} transform="translate(35 52) scale(0.9)" />
      </g>
    </svg>
  );
}

export function LoginPage() {
  const { session } = useAuth();
  const effects = useFx('scene');
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Zurück dorthin, wo man herkam – sonst zur Spielauswahl
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  if (session) return <Navigate to={from} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name.trim() },
            emailRedirectTo: window.location.href.split('#')[0],
          },
        });
        if (error) throw error;
        if (!data.session) setInfo('Fast geschafft! Bitte bestätige deine E-Mail-Adresse über den Link, den wir dir geschickt haben.');
      }
    } catch (err) {
      const msg = await errorMessage(err);
      setError(translateAuthError(msg));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative isolate flex min-h-full flex-col overflow-hidden lg:flex-row [&_.input]:border-white/10 [&_.input]:bg-black/40" style={{ background: '#0c0907' }}>
      {/* Links: die Spielfarben als Streifen, darauf das Pik-Ass im Licht */}
      <div className="relative h-[38vh] shrink-0 overflow-hidden lg:h-auto lg:w-[46%]">
        {MODES.map((m, i) => {
          const c = PANEL[m.key];
          const step = 108 / MODES.length;
          const l = i * step - 8;
          return (
            <div
              key={m.key}
              className="absolute inset-0"
              style={{
                background: c.bg,
                clipPath: `polygon(${l + 10}% 0, ${l + step + 10}% 0, ${l + step}% 100%, ${l}% 100%)`,
              }}
            />
          );
        })}
        <div className="absolute inset-0 bg-black/45" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_70%_at_50%_0%,rgba(255,214,160,0.5),transparent_75%)] mix-blend-screen" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_90%_at_50%_45%,transparent_45%,rgba(0,0,0,0.6)_100%)]" />
        <motion.div
          className="absolute inset-0 grid place-items-center"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.9, ease: [0.2, 1, 0.3, 1] }}
        >
          <div
            className="h-[74%] lg:h-[58%]"
            style={{
              filter: 'drop-shadow(10px 26px 18px rgba(0,0,0,.6))',
              animation: effects ? 'aceBob 6s ease-in-out infinite' : undefined,
              transform: 'rotate(-6deg)',
            }}
          >
            <AceCard />
          </div>
        </motion.div>
        {effects && <Dust cx={0.5} />}
      </div>

      {/* Rechts: Name und Formular */}
      <div className="relative flex flex-1 items-center justify-center px-5 py-10 lg:px-12">
        <div className="w-full max-w-sm">
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="display text-6xl leading-[0.85] uppercase sm:text-7xl"
            style={{ color: PAPER }}
          >
            Ace of
            <br />
            Spades
          </motion.h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.85 }}
            className="tag mt-4 text-[11px] leading-relaxed text-white/55"
          >
            Ein Konto für alle Spiele
            <br />
            {MODES.filter((m) => m.key !== 'kingscup')
              .map((m) => m.title)
              .join(' · ')}
            <br />
            King's Cup geht ohne Konto
          </motion.p>

          <motion.form
            onSubmit={submit}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.95 }}
            className="mt-8 space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.03] p-6 backdrop-blur-sm"
          >
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1" role="tablist">
              {(['login', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-lg py-2 text-sm font-semibold transition ${
                    mode === m ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {m === 'login' ? 'Anmelden' : 'Registrieren'}
                </button>
              ))}
            </div>

            {mode === 'signup' && (
              <div>
                <label className="label" htmlFor="name">
                  Name am Tisch
                </label>
                <input
                  id="name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={24}
                  required
                  autoComplete="nickname"
                  placeholder="z. B. Max"
                />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">
                E-Mail
              </label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div>
              <label className="label" htmlFor="password">
                Passwort
              </label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>

            {error && <p className="rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-200">{error}</p>}
            {info && <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">{info}</p>}

            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy ? 'Einen Moment …' : mode === 'login' ? 'Anmelden' : 'Konto erstellen'}
            </button>
          </motion.form>
          <Link to="/uebung" className="mt-5 inline-block text-sm font-medium text-gold-300 hover:text-gold-400">
            Ohne Konto ausprobieren: Doppelkopf gegen Bots →
          </Link>
        </div>
      </div>

      <FilmGrain opacity={0.12} />
      {/* Kinobalken öffnen sich wie auf der Startseite */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-50 bg-black"
        style={{ animation: 'loginBars 1.4s cubic-bezier(.7,0,.2,1) both' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 bg-black"
        style={{ animation: 'loginBars 1.4s cubic-bezier(.7,0,.2,1) both' }}
      />
      <style>{`
        @keyframes loginBars { from { height: 50.5vh } to { height: 0 } }
        @keyframes aceBob { 0%, 100% { transform: translateY(0) rotate(-6deg) } 50% { transform: translateY(-10px) rotate(-4.5deg) } }
      `}</style>
    </div>
  );
}
