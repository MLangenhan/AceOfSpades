import { useEffect, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { GlobalStatsOverlay, statsTicker, useGlobalStats } from '../components/GlobalStats';
import { SettingsDialog } from '../components/SettingsDialog';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { openProfile } from '../lib/profileDialog';
import { supabase } from '../lib/supabase';
import { MODES } from './lab/modes';
import { Motif, PANEL } from './lab/TitelLab';
import { FilmGrain } from './lab/FakeFilm';

// Startseite „Ace of Spades“ (aus Lab-Entwurf B2): Scherenschnitt-Felder wie in B, aber gefilmt.
// Ein Projektor-Lichtkegel fällt auf das gewählte Feld, der Rest liegt im Schatten
// (Teal-Orange-Grading über eine Multiply-Ebene). Staub schwebt im Licht, Funken steigen
// vom Motiv auf, beim Start „belichtet“ das Bild über, beim Klick blitzt es weiß ab.
// Alles prozedural – keine Bilder, keine Videos.

// Feldgrenzen in %: das erste Feld ist etwas breiter, weil es unten am stärksten angeschnitten wird
const B = MODES.length === 5 ? [0, 23, 43, 62, 81, 100] : Array.from({ length: MODES.length + 1 }, (_, i) => (i * 100) / MODES.length);
const LAST = MODES.length - 1;
/** Mitte des ersten Feldes (links angeschnitten) */
const FIRST_MID = B[1] / 2;
const S = 4; // Schräge der Felder in %

/** Mitte eines Feldes oben/unten (0..1), Feld 0 ist links angeschnitten */
function panelAxis(i: number) {
  const mid = i === 0 ? FIRST_MID : (B[i] + B[i + 1]) / 2;
  return { top: (mid + S) / 100, bot: (mid - S) / 100 };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Weicher Leuchtpunkt als Vorlage für Staub und Funken */
function glowSprite(rgb: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.25, `rgba(${rgb},0.55)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/**
 * Safari setzt Überblendmodi (multiply/screen über bewegten Ebenen) und ständig skalierte Ebenen
 * sehr teuer zusammen. Dort läuft deshalb ein leichterer Weg mit gleichem Aufbau: Schatten als
 * halbtransparente dunkle Ebene, Licht normal darüber, keine Kamerafahrt, kein Filmkorn.
 * Mit „?lite“ in der Adresse lässt er sich überall erzwingen (zum Vergleichen).
 */
const LITE =
  typeof navigator !== 'undefined' &&
  (/^((?!chrome|chromium|crios|fxios|android|edg).)*safari/i.test(navigator.userAgent) || new URLSearchParams(window.location.search).has('lite'));

/** Schwarze Fassung eines Motivs: Schatten ohne Filter */
const SILHOUETTE = { bg: '#000', fg: '#000', accent: '#000' };

interface Dust { x: number; y: number; z: number; vx: number; vy: number; ph: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number; warm: boolean }

export function StartPage() {
  const [hover, setHover] = useState<number | null>(null);
  const navigate = useNavigate();
  const { session, profile } = useAuth();
  const stats = useGlobalStats();
  const [statsOpen, setStatsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Breite der Konto-Leiste oben rechts: dort endet das obere Laufband
  const accountRef = useRef<HTMLDivElement>(null);
  const [accountW, setAccountW] = useState(260);
  useEffect(() => {
    const el = accountRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAccountW(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Browser-Tab: auf der Spielauswahl heißt die Seite wie die Sammlung, sonst wie das Spiel
  useEffect(() => {
    const prev = document.title;
    document.title = 'Ace of Spades';
    return () => {
      document.title = prev;
    };
  }, []);
  const rootRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLCanvasElement>(null);
  const lightRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef<number | null>(null);
  const litRef = useRef<number | null>(null);
  const flashRef = useRef(0);
  // Übergang zu einem Spiel: sein Feld füllt den Bildschirm, das Licht wird gleichmäßig
  const [opening, setOpening] = useState<number | null>(null);
  // Hochformat (Handy): Bänder übereinander statt Felder nebeneinander
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  useEffect(() => {
    const on = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const openRef = useRef(0);
  const burstRef = useRef<{ x: number; y: number } | null>(null);
  const mouseRef = useRef({ x: -999, y: -999 });
  // Leerlauf: ohne Maus wandert das Licht von Feld zu Feld und spielt dort das Motiv ab
  const [idle, setIdle] = useState<number | null>(null);
  useEffect(() => {
    if (hover !== null) {
      setIdle(null);
      return;
    }
    let n = -1;
    let iv = 0;
    const start = window.setTimeout(() => {
      const step = () => {
        n = (n + 1) % MODES.length;
        setIdle(n);
      };
      step();
      iv = window.setInterval(step, 3400);
    }, 1800);
    return () => {
      clearTimeout(start);
      clearInterval(iv);
    };
  }, [hover]);
  const lit = hover ?? idle;
  hoverRef.current = hover;
  litRef.current = lit;

  useEffect(() => {
    const root = rootRef.current!;
    const shade = shadeRef.current!;
    const light = lightRef.current!;
    const sg = shade.getContext('2d')!;
    const lg = light.getContext('2d')!;
    // Licht und Schatten werden klein gerechnet und weich hochskaliert
    const GW = 128, GH = 80;
    const shadeLo = document.createElement('canvas');
    const hazeLo = document.createElement('canvas');
    shadeLo.width = hazeLo.width = GW;
    shadeLo.height = hazeLo.height = GH;
    const sLo = shadeLo.getContext('2d')!;
    const hLo = hazeLo.getContext('2d')!;
    const sImg = sLo.createImageData(GW, GH);
    const hImg = hLo.createImageData(GW, GH);
    const dustSprite = glowSprite('255,236,205');
    const warmSprite = glowSprite('255,170,90');
    const paleSprite = glowSprite('255,245,225');

    // Gemalt wird in halber Auflösung (der Inhalt ist ohnehin weich), per CSS hochskaliert
    const RES = 0.5;
    let W = 0, H = 0;
    const resize = () => {
      W = Math.round(root.clientWidth * RES);
      H = Math.round(root.clientHeight * RES);
      for (const c of [shade, light]) {
        c.width = W;
        c.height = H;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const dust: Dust[] = Array.from({ length: 320 }, () => ({
      x: Math.random(), y: Math.random(), z: Math.random(),
      vx: (Math.random() - 0.5) * 0.00006, vy: (Math.random() - 0.5) * 0.00006, ph: Math.random() * 6.28,
    }));
    const bokeh = Array.from({ length: 7 }, () => ({ x: Math.random(), y: Math.random(), r: 40 + Math.random() * 90, v: (Math.random() - 0.5) * 0.00003 }));
    const sparks: Spark[] = [];

    // Lichtkegel: Achse oben/unten, Stärke – alles weich nachgeführt
    const cone = { top: 0.5, bot: 0.5, str: 0.4, width: 1 };
    let t0 = performance.now();
    let last = t0;
    let lastFlick = -1;
    let flick = 1;
    let raf = 0;

    // Querformat: Licht fällt von oben. Hochformat: Bänder liegen übereinander, Licht kommt von links
    // – dieselbe Rechnung mit vertauschten Achsen.
    const coneCore = (u: number, v: number) => {
      const cx = cone.top + (cone.bot - cone.top) * v;
      const hw = (0.05 + 0.13 * v) * cone.width;
      return smooth(1.15, 0.15, Math.abs(u - cx) / hw);
    };
    const coneAt = (x: number, y: number) => (H > W ? coneCore(y, x) : coneCore(x, y));

    // Höchstens 30 Bilder pro Sekunde: spart auf 120-Hz-Displays drei Viertel der Arbeit
    const FRAME = 1000 / 30;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME - 2) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      const h = litRef.current;
      const chosen = hoverRef.current !== null;
      const k = 1 - Math.exp(-dt * 4);

      // Ziel des Lichtkegels: gewähltes Feld, sonst langsam suchend über alle vier
      let tgt: { top: number; bot: number };
      if (h !== null) tgt = panelAxis(h);
      else {
        const w = 0.5 + Math.sin(t * 0.23) * 0.3;
        tgt = { top: w + 0.04, bot: w - 0.04 };
      }
      cone.top += (tgt.top - cone.top) * k;
      cone.bot += (tgt.bot - cone.bot) * k;
      cone.str += ((chosen ? 1 : h !== null ? 0.8 : 0.55) - cone.str) * k;
      cone.width += ((h !== null ? 1 : 1.6) - cone.width) * k;
      // Projektor-Flackern im 24-fps-Takt, unabhängig von der Bildrate des Monitors
      const tick = Math.floor(t * 24);
      if (tick !== lastFlick) {
        lastFlick = tick;
        flick = 1 + (Math.random() - 0.5) * 0.05 + Math.sin(t * 31) * 0.01;
      }
      flashRef.current *= Math.exp(-dt * 3.2);
      const flash = flashRef.current;
      const op = openRef.current;
      // Einblendung: aus dem Schwarz heraus überbelichten, dann setzen
      const intro = t < 2.4 ? smooth(0, 0.5, t) * (1 + 1.6 * Math.exp(-((t - 0.9) ** 2) / 0.06)) : 1;

      // --- Schatten (Multiply): Grundlicht + Kegel, Teal in den Schatten, warm im Licht
      const ambient = chosen ? 0.5 : 0.6;
      const sd = sImg.data, hd = hImg.data;
      for (let gy = 0; gy < GH; gy++) {
        const v = gy / (GH - 1);
        for (let gx = 0; gx < GW; gx++) {
          const u = gx / (GW - 1);
          const c = coneAt(u, v) * cone.str * flick;
          const vig = 1 - 0.6 * ((u - 0.5) ** 2 * 1.3 + (v - 0.45) ** 2 * 1.1);
          const L0 = Math.min(1, ((ambient + c * 0.7) * vig) * intro + flash);
          const L = L0 + (1 - L0) * op;
          const warm = Math.min(1, c * 1.2);
          const o = (gy * GW + gx) * 4;
          if (LITE) {
            // Statt Multiplizieren: dunkle, leicht petrolfarbene Ebene mit Deckkraft 1 − Licht
            sd[o] = 4;
            sd[o + 1] = 14;
            sd[o + 2] = 18;
            sd[o + 3] = 255 * Math.max(0, 1 - Math.min(1, L));
          } else {
            sd[o] = 255 * Math.min(1, L * (0.8 + 0.2 * warm));
            sd[o + 1] = 255 * Math.min(1, L * (0.9 + 0.08 * warm));
            sd[o + 2] = 255 * Math.min(1, L * (1 - 0.12 * warm));
            sd[o + 3] = 255;
          }
          // Dunst im Kegel, oben dichter (Projektor-Strahl)
          const haze = c * (0.32 - 0.16 * v) * intro;
          hd[o] = 255; hd[o + 1] = 205; hd[o + 2] = 150;
          hd[o + 3] = 255 * Math.min(1, haze * (1 - op) + flash * 0.9);
        }
      }
      sLo.putImageData(sImg, 0, 0);
      hLo.putImageData(hImg, 0, 0);
      sg.imageSmoothingEnabled = lg.imageSmoothingEnabled = true;
      sg.clearRect(0, 0, W, H);
      sg.drawImage(shadeLo, 0, 0, W, H);

      // --- Licht (Screen): Dunst, Bokeh, Staub, Funken, Anamorph-Streifen
      lg.clearRect(0, 0, W, H);
      lg.globalCompositeOperation = 'source-over';
      lg.drawImage(hazeLo, 0, 0, W, H);
      lg.globalCompositeOperation = 'lighter';

      for (const b of bokeh) {
        b.x += b.v;
        if (b.x < -0.2) b.x = 1.2;
        if (b.x > 1.2) b.x = -0.2;
        const c = coneAt(b.x, b.y);
        lg.globalAlpha = (0.025 + c * 0.07 * cone.str) * intro;
        lg.drawImage(paleSprite, b.x * W - b.r * RES, b.y * H - b.r * RES, b.r * 2 * RES, b.r * 2 * RES);
      }

      const mx = (mouseRef.current.x * RES) / W, my = (mouseRef.current.y * RES) / H;
      for (const p of dust) {
        p.ph += dt * (0.4 + p.z);
        p.vx += (Math.random() - 0.5) * 0.000004 + Math.sin(p.ph) * 0.0000015;
        p.vy += (Math.random() - 0.5) * 0.000004 - 0.0000006;
        // Mit der Maus durch den Staub wischen (wirbelt nur, wählt nichts)
        const dx = p.x - mx, dy = (p.y - my) * (H / W);
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.006) {
          const f = (0.006 - d2) * 0.012;
          p.vx += dx * f - dy * f * 1.6;
          p.vy += dy * f + dx * f * 1.6;
        }
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;
        if (p.x < -0.02) p.x = 1.02; else if (p.x > 1.02) p.x = -0.02;
        if (p.y < -0.02) p.y = 1.02; else if (p.y > 1.02) p.y = -0.02;
        const c = coneAt(p.x, p.y) * cone.str;
        const a = (0.04 + c * 0.95) * (0.6 + 0.4 * Math.sin(p.ph * 3)) * intro * (1 - op * 0.7);
        if (a < 0.02) continue;
        const near = p.z > 0.93; // nah vor der Linse: groß und unscharf
        const s = (near ? 14 + p.z * 18 : 1.2 + p.z * 4.5) * RES;
        lg.globalAlpha = near ? a * 0.18 : a;
        lg.drawImage(dustSprite, p.x * W - s, p.y * H - s, s * 2, s * 2);
      }

      // Funken: steigen vom beleuchteten Motiv auf
      if (h !== null && Math.random() < dt * (chosen ? 22 : 12)) {
        const ax = panelAxis(h);
        const P = H > W;
        const v = P ? 0.12 + Math.random() * 0.25 : 0.3 + Math.random() * 0.25;
        const u = ax.top + (ax.bot - ax.top) * v + (Math.random() - 0.5) * 0.09;
        sparks.push({ x: (P ? v : u) * W, y: (P ? u : v) * H, vx: (Math.random() - 0.5) * 20 * RES, vy: (-20 - Math.random() * 45) * RES, life: 0, max: 1.6 + Math.random() * 2.2, s: (2 + Math.random() * 4) * RES, warm: Math.random() < 0.8 });
      }
      const bu = burstRef.current;
      if (bu) {
        for (let i = 0; i < 120; i++) {
          const a = Math.random() * 6.28, sp = (80 + Math.random() * 520) * RES;
          sparks.push({ x: bu.x * RES, y: bu.y * RES, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120 * RES, life: 0, max: 0.6 + Math.random() * 1.2, s: (2 + Math.random() * 5) * RES, warm: Math.random() < 0.7 });
        }
        burstRef.current = null;
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dt;
        if (p.life > p.max) {
          sparks.splice(i, 1);
          continue;
        }
        p.vx += Math.sin(p.life * 5 + i) * 30 * RES * dt;
        p.vx *= 1 - dt * 1.5;
        p.vy = p.vy * (1 - dt * 1.5) - 12 * RES * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const f = 1 - p.life / p.max;
        lg.globalAlpha = f * f * 0.9;
        const s = p.s * (0.6 + f);
        lg.drawImage(p.warm ? warmSprite : paleSprite, p.x - s * 2, p.y - s * 2, s * 4, s * 4);
      }

      // Anamorpher Streifen dort, wo der Strahl ins Bild tritt
      const fy = H * 0.1, fx = cone.top * W, fr = 90 * RES;
      const fa = H > W ? 0 : 0.32 * cone.str * flick * intro;
      lg.globalAlpha = fa;
      const fl = lg.createLinearGradient(0, 0, W, 0);
      const ft = Math.max(0.26, Math.min(0.74, cone.top));
      fl.addColorStop(ft - 0.25, 'rgba(90,150,255,0)');
      fl.addColorStop(ft, 'rgba(170,210,255,0.9)');
      fl.addColorStop(ft + 0.25, 'rgba(90,150,255,0)');
      lg.fillStyle = fl;
      lg.fillRect(0, fy - 1.2 * RES, W, 2.4 * RES);
      lg.globalAlpha = fa * 0.9;
      lg.drawImage(paleSprite, fx - fr, fy - fr, fr * 2, fr * 2);
      lg.globalAlpha = 1;
      lg.globalCompositeOperation = 'source-over';
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Parallaxe: die vier Motive werden direkt verschoben (keine CSS-Variablen, die den ganzen Baum
  // neu berechnen lassen). Eine kleine Schleife gleitet zum Ziel und hält an, sobald es erreicht ist.
  const parRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rectRef = useRef<DOMRect | null>(null);
  const par = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0 });
  useEffect(() => {
    const upd = () => (rectRef.current = rootRef.current?.getBoundingClientRect() ?? null);
    upd();
    window.addEventListener('resize', upd);
    return () => {
      window.removeEventListener('resize', upd);
      cancelAnimationFrame(par.current.raf);
    };
  }, []);
  const parStep = () => {
    const q = par.current;
    q.x += (q.tx - q.x) * 0.2;
    q.y += (q.ty - q.y) * 0.2;
    const done = Math.abs(q.tx - q.x) < 0.002 && Math.abs(q.ty - q.y) < 0.002;
    if (done) {
      q.x = q.tx;
      q.y = q.ty;
    }
    parRefs.current.forEach((el, i) => {
      if (!el) return;
      const on = litRef.current === i;
      el.style.transform = `translate3d(${(q.x * (on ? 18 : 8)).toFixed(2)}px, ${(q.y * (on ? 12 : 5)).toFixed(2)}px, 0)`;
    });
    q.raf = done ? 0 : requestAnimationFrame(parStep);
  };
  const onMove = (e: React.PointerEvent) => {
    const r = rectRef.current ?? rootRef.current!.getBoundingClientRect();
    mouseRef.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    par.current.tx = (mouseRef.current.x / r.width - 0.5) * 2;
    par.current.ty = (mouseRef.current.y / r.height - 0.5) * 2;
    if (!par.current.raf) par.current.raf = requestAnimationFrame(parStep);
  };
  // Hover wechselt die Stärke der Parallaxe: einmal nachführen
  useEffect(() => {
    if (!par.current.raf) par.current.raf = requestAnimationFrame(parStep);
  }, [lit]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (i: number, e: React.MouseEvent) => {
    const r = rootRef.current!.getBoundingClientRect();
    burstRef.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (MODES[i].live) {
      if (opening !== null) return;
      setOpening(i);
      const t0 = performance.now();
      const ramp = () => {
        openRef.current = Math.min(1, (performance.now() - t0) / 500);
        if (openRef.current < 1) requestAnimationFrame(ramp);
      };
      requestAnimationFrame(ramp);
      setTimeout(() => navigate(`/${MODES[i].key}`, { state: { kino: true } }), 720);
    } else flashRef.current = 0.35;
  };

  return (
    <div ref={rootRef} onPointerMove={onMove} className="relative h-full w-full overflow-hidden select-none" style={{ background: '#050403' }}>
      <svg width="0" height="0" className="absolute">
        <filter id="cut">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </svg>
      <div className="absolute inset-0">
        {/* langsame Kamerafahrt nach vorn */}
        <div className={`absolute inset-[-2%] ${LITE ? 'start-lite' : 'animate-[push_24s_ease-in-out_infinite_alternate]'}`} style={{ willChange: 'transform' }}>
          {MODES.map((m, i) => {
            const c = PANEL[m.key];
            const l0 = i === 0 ? -10 : B[i];
            const r0 = i === LAST ? 110 : B[i + 1];
            const on = lit === i;
            const dim = lit !== null && !on;
            const open = opening === i;
            // Das letzte Feld ist rechts angeschnitten: Motiv etwas nach innen
            const mid = i === 0 ? FIRST_MID + 0.5 : (B[i] + B[i + 1]) / 2 - (i === LAST ? 1.5 : 0);
            return (
              <button
                key={m.key}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={(e) => pick(i, e)}
                className="absolute inset-0 outline-none"
                style={{
                  background: c.bg,
                  clipPath: portrait
                    ? open
                      ? 'polygon(0 -10%, 100% -10%, 100% 110%, 0 110%)'
                      : `polygon(0 ${l0 + S}%, 100% ${l0 - S}%, 100% ${r0 - S}%, 0 ${r0 + S}%)`
                    : open
                      ? 'polygon(-10% 0, 110% 0, 110% 100%, -10% 100%)'
                      : `polygon(${l0 + S}% 0, ${r0 + S}% 0, ${r0 - S}% 100%, ${l0 - S}% 100%)`,
                  animation: `cutIn 0.5s steps(4) ${0.5 + i * 0.18}s both`,
                  zIndex: open ? 5 : undefined,
                  transition: 'clip-path .6s cubic-bezier(.7,0,.2,1)',
                }}
              >
                <div
                  className={portrait ? 'absolute h-[17%] aspect-[2/3]' : 'absolute top-[12%] h-[56%] aspect-[2/3]'}
                  style={{
                    ...(portrait ? { left: '24%', top: `${mid + 2}%` } : { left: `${mid}%` }),
                    transform: portrait ? 'translate(-50%, -50%)' : 'translateX(-50%)',
                    opacity: open ? 0 : 1,
                    transition: 'opacity .35s',
                  }}
                >
                  <div ref={(el) => void (parRefs.current[i] = el)} className="h-full w-full" style={{ willChange: 'transform' }}>
                  <svg
                    viewBox="0 0 200 300"
                    className="h-full w-full"
                    style={{
                      overflow: 'visible',
                      animation: `bob ${5 + i * 0.6}s ease-in-out ${-i * 1.3}s infinite`,
                      // Schatten wechselt ohne Übergang: ein animierter Filter hieße, jedes Bild neu zu malen.
                      // Safari: gar kein Filter, der Schatten ist eine versetzte Silhouette (siehe unten).
                      filter: LITE ? undefined : `drop-shadow(${on ? 6 : 3}px ${on ? 22 : 9}px ${on ? 14 : 5}px rgba(0,0,0,${on ? 0.55 : 0.4}))`,
                      willChange: 'transform',
                    }}
                  >
                    {LITE && (
                      <g transform={on ? 'translate(5 14)' : 'translate(3 7)'} opacity={on ? 0.32 : 0.24}>
                        <Motif k={m.key} on={on} c={SILHOUETTE} />
                      </g>
                    )}
                    <Motif k={m.key} on={on} c={c} />
                  </svg>
                  </div>
                </div>
                <div
                  className={portrait ? 'absolute text-center' : 'absolute bottom-[9%] text-center'}
                  style={{
                    ...(portrait
                      ? { left: '66%', top: `${mid - 1}%`, transform: 'translate(-50%, -50%)' }
                      : { left: `${i === 0 ? FIRST_MID : mid - 3}%`, transform: 'translateX(-50%)' }),
                    color: c.fg,
                    opacity: open ? 0 : 1,
                    transition: 'opacity .35s',
                  }}
                >
                  <div
                    className="leading-[0.85] transition-transform duration-300"
                    style={{
                      fontFamily: '"Big Shoulders Display", sans-serif',
                      fontWeight: 800,
                      fontSize: portrait ? 'clamp(1.9rem,10vw,3.4rem)' : 'clamp(2rem,3.7vw,4.4rem)',
                      textTransform: 'uppercase',
                      transform: on ? 'scale(1.08) rotate(-2deg)' : 'none',
                      ...(LITE
                        ? { textShadow: `2px ${on ? 6 : 3}px 0 rgba(0,0,0,.3)` }
                        : { filter: `drop-shadow(2px ${on ? 10 : 4}px ${on ? 8 : 3}px rgba(0,0,0,.45))` }),
                      willChange: 'transform',
                    }}
                  >
                    {m.title}
                  </div>
                  <div className="tag mt-2 text-[10px] tracking-[0.3em] opacity-60">{m.players.toUpperCase()}</div>
                </div>
                {/* Gedämpft, wenn ein anderes Feld im Licht steht: graue Ebene im Sättigungs-Modus,
                    nur die Deckkraft wird animiert (statt eines Filters auf dem ganzen Feld) */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: LITE ? '#000' : '#808080',
                    mixBlendMode: LITE ? undefined : 'saturation',
                    opacity: dim && !open ? (LITE ? 0.14 : 0.3) : 0,
                    transition: 'opacity .8s',
                    willChange: 'opacity',
                  }}
                />
              </button>
            );
          })}
          {/* Papierstruktur */}
          <div
            className={`pointer-events-none absolute inset-0 ${LITE ? 'opacity-[0.07]' : 'opacity-25 mix-blend-multiply'}`}
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='p'><feTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.45  0 0 0 0 0.4  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23p)'/></svg>\")",
            }}
          />
        </div>
      </div>

      {/* Belichtung: Schatten multipliziert, Licht addiert */}
      <canvas ref={shadeRef} className={`pointer-events-none absolute inset-0 h-full w-full ${LITE ? '' : 'mix-blend-multiply'}`} style={{ willChange: 'transform' }} />
      <canvas ref={lightRef} className={`pointer-events-none absolute inset-0 h-full w-full ${LITE ? '' : 'mix-blend-screen'}`} style={{ willChange: 'transform' }} />
      {LITE ? <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.8)_100%)]" /> : <FilmGrain opacity={0.16} />}

      {/* Kinobalken */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[5.5vh] bg-black animate-[barTop_1.6s_cubic-bezier(.7,0,.2,1)_both] transition-[height] duration-500" style={opening !== null ? { animation: 'none', height: 0 } : portrait ? { animation: 'barOpen 1.6s cubic-bezier(.7,0,.2,1) both' } : undefined} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[5.5vh] bg-black animate-[barBot_1.6s_cubic-bezier(.7,0,.2,1)_both] transition-[height] duration-500" style={opening !== null ? { animation: 'none', height: 0 } : portrait ? { animation: 'barOpen 1.6s cubic-bezier(.7,0,.2,1) both' } : undefined} />
      {/* Laufband oben: blendet vor Zahlen, Einstellungen und Konto aus */}
      {stats && opening === null && (
        <div
          className="tag pointer-events-none absolute top-0 left-0 z-20 flex h-[5.5vh] min-h-9 items-center overflow-hidden text-[10px] tracking-[0.3em] text-white/55 [text-shadow:0_1px_6px_rgba(0,0,0,.9)]"
          style={{
            right: accountW,
            animation: 'fadeIn 0.8s ease-out 1.5s both',
            maskImage: 'linear-gradient(to right, transparent, #000 4%, #000 80%, transparent)',
            WebkitMaskImage: 'linear-gradient(to right, transparent, #000 4%, #000 80%, transparent)',
          }}
          aria-hidden
        >
          <span className="flex shrink-0 animate-[ticker_70s_linear_infinite_reverse] gap-12 whitespace-nowrap pr-12">
            {[0, 1].map((k) => (
              <span key={k} className="flex gap-12">
                {statsTicker(stats)
                  .slice()
                  .reverse()
                  .map((t) => (
                    <span key={t}>
                      <span className="mr-3 text-gold-400">♠</span>
                      {t.toUpperCase()}
                    </span>
                  ))}
              </span>
            ))}
          </span>
        </div>
      )}
      {/* Konto: ein Login für alle Spiele, oben rechts im Balken */}
      <div
        ref={accountRef}
        className="tag absolute top-0 right-0 z-30 flex h-[5.5vh] min-h-9 items-center gap-4 px-5 text-[11px] tracking-[0.3em] text-white/70 [text-shadow:0_1px_6px_rgba(0,0,0,.9)]"
        style={{ animation: 'fadeIn 0.8s ease-out 1.3s both' }}
      >
        <button className="transition-colors hover:text-white" onClick={() => setStatsOpen(true)}>
          ZAHLEN
        </button>
        <button className="transition-colors hover:text-white" onClick={() => setSettingsOpen(true)} aria-label="Einstellungen" title="Einstellungen">
          <Settings className="size-4" />
        </button>
        {session ? (
          <>
            <button onClick={openProfile} className="hidden transition-colors hover:text-white sm:inline" title="Profil und Vitrine">
              {profile?.display_name?.toUpperCase()}
            </button>
            <button className="transition-colors hover:text-white" onClick={() => supabase.auth.signOut()}>
              ABMELDEN
            </button>
          </>
        ) : (
          <Link to="/login" state={{ from: '/' }} className="transition-colors hover:text-white">
            ANMELDEN
          </Link>
        )}
      </div>
      {/* Laufband mit globalen Zahlen im unteren Kinobalken */}
      {stats && !portrait && opening === null && (
        <button
          onClick={() => setStatsOpen(true)}
          className="tag absolute inset-x-0 bottom-0 z-30 flex h-[5.5vh] min-h-8 items-center overflow-hidden text-[10px] tracking-[0.3em] text-white/45 transition-colors hover:text-white/80"
          style={{ animation: 'fadeIn 0.8s ease-out 1.6s both' }}
          aria-label="Globale Statistik öffnen"
        >
          <span className="flex shrink-0 animate-[ticker_60s_linear_infinite] gap-12 whitespace-nowrap pr-12">
            {[0, 1].map((k) => (
              <span key={k} className="flex gap-12" aria-hidden={k === 1}>
                {statsTicker(stats).map((t) => (
                  <span key={t}>{t.toUpperCase()}</span>
                ))}
              </span>
            ))}
          </span>
        </button>
      )}
      <GlobalStatsOverlay open={statsOpen} onClose={() => setStatsOpen(false)} data={stats} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} scope="all" />
      <style>{`
        @keyframes ticker { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        @keyframes cutIn { from { opacity: 0; transform: translateY(6%) } to { opacity: 1; transform: none } }
        @keyframes push { from { transform: scale(1) } to { transform: scale(1.035) translate(-0.4%, 0.3%) } }
        @keyframes barTop { from { height: 50vh } to { height: 5.5vh } }
        @keyframes barBot { from { height: 50vh } to { height: 5.5vh } }
        @keyframes barOpen { from { height: 50vh } to { height: 0 } }
        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
        .start-lite g[filter] { filter: none }
        @keyframes bob { 0%, 100% { transform: translateY(0) rotate(0deg) } 50% { transform: translateY(-2.3%) rotate(-1.2deg) } }
      `}</style>
    </div>
  );
}
