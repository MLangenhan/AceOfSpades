// Entwürfe für die neue Kartenspiel-Startseite: die Modi und ihre Kartenmotive (auf Canvas gemalt)

export interface Mode {
  key: 'doppelkopf' | 'blackjack' | 'poker' | 'quizpoker';
  title: string;
  tagline: string;
  players: string;
  live: boolean;
  /** Akzentfarbe des Modus */
  color: string;
  glyph: string;
}

export const MODES: Mode[] = [
  { key: 'doppelkopf', title: 'Doppelkopf', tagline: 'Re gegen Kontra. Mit Freunden, Kamera und Bots.', players: '4–5 Spieler', live: true, color: '#d9b45a', glyph: '♣' },
  { key: 'blackjack', title: 'Blackjack', tagline: 'Zieh bis 21 – aber keinen Punkt drüber.', players: '1–6 Spieler', live: false, color: '#e2534a', glyph: '21' },
  { key: 'poker', title: 'Poker', tagline: "Texas Hold'em. Bluff, Nerven, All-in.", players: '2–8 Spieler', live: false, color: '#7dd3fc', glyph: '♠' },
  { key: 'quizpoker', title: 'Quiz-Poker', tagline: 'Schätzfragen, Hinweise, Einsätze. Wissen ist Blatt.', players: '3–8 Spieler', live: false, color: '#c084fc', glyph: '?' },
];

export const BRAND = 'Kartenhaus';

/** Malt die große Modus-Karte (Vorderseite) */
export function paintModeCard(mode: Mode, w = 640, withTitle = true): HTMLCanvasElement {
  const h = Math.round(w * 1.5);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const r = w * 0.06;
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.clip();
  // Grund: tiefes Schwarz mit Farbschimmer
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#101317');
  bg.addColorStop(0.55, '#07090b');
  bg.addColorStop(1, shade(mode.color, -0.75));
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // Feines Rautenmuster
  g.strokeStyle = 'rgba(255,255,255,0.045)';
  g.lineWidth = 1;
  for (let i = -h; i < w + h; i += w / 14) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + h, h);
    g.stroke();
    g.beginPath();
    g.moveTo(i, h);
    g.lineTo(i + h, 0);
    g.stroke();
  }
  // Rahmen
  g.strokeStyle = mode.color;
  g.lineWidth = w * 0.012;
  g.beginPath();
  g.roundRect(w * 0.045, w * 0.045, w - w * 0.09, h - w * 0.09, r * 0.6);
  g.stroke();
  g.globalAlpha = 0.35;
  g.lineWidth = w * 0.004;
  g.beginPath();
  g.roundRect(w * 0.075, w * 0.075, w - w * 0.15, h - w * 0.15, r * 0.4);
  g.stroke();
  g.globalAlpha = 1;
  // Großes Zeichen mit Leuchten
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = mode.color;
  g.shadowBlur = w * 0.08;
  g.fillStyle = mode.color;
  const big = mode.glyph.length > 1 ? w * 0.5 : w * 0.62;
  g.font = `900 ${big}px "Big Shoulders Display", Georgia, serif`;
  g.fillText(mode.glyph, w / 2, h * 0.43);
  g.shadowBlur = 0;
  // Ecken
  g.font = `800 ${w * 0.1}px "Big Shoulders Display", Georgia, serif`;
  g.fillText(mode.glyph, w * 0.15, h * 0.08);
  g.save();
  g.translate(w * 0.85, h * 0.92);
  g.rotate(Math.PI);
  g.fillText(mode.glyph, 0, 0);
  g.restore();
  if (!withTitle) return c;
  // Titel
  g.fillStyle = '#ffffff';
  g.font = `800 ${w * 0.115}px "Big Shoulders Display", Georgia, serif`;
  g.fillText(mode.title.toUpperCase(), w / 2, h * 0.76);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.font = `500 ${w * 0.04}px "IBM Plex Mono", monospace`;
  g.fillText((mode.live ? 'JETZT SPIELEN' : 'BALD').split('').join(' '), w / 2, h * 0.84);
  return c;
}

/** Rückseite im Marken-Look */
export function paintBack(w = 256, color = '#d9b45a'): HTMLCanvasElement {
  const h = Math.round(w * 1.5);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.roundRect(0, 0, w, h, w * 0.07);
  g.clip();
  g.fillStyle = '#0b0d10';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = color;
  g.globalAlpha = 0.5;
  g.lineWidth = w * 0.015;
  g.strokeRect(w * 0.08, w * 0.08, w * 0.84, h - w * 0.16);
  g.globalAlpha = 0.18;
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.arc(w / 2, h / 2, (w * 0.05 * (i + 1)) % (w * 0.45), 0, Math.PI * 2);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${w * 0.32}px "Big Shoulders Display", Georgia, serif`;
  g.fillText('K', w / 2, h / 2);
  return c;
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (x: number) => Math.round(Math.max(0, Math.min(255, x + x * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Wartet auf die Display-Schrift, damit die gemalten Karten richtig aussehen */
export const fontsReady: Promise<unknown> =
  typeof document === 'undefined'
    ? Promise.resolve()
    : Promise.all([
        document.fonts.load('900 64px "Big Shoulders Display"'),
        document.fonts.load('800 64px "Big Shoulders Display"'),
        document.fonts.load('500 16px "IBM Plex Mono"'),
      ]).catch(() => undefined);
