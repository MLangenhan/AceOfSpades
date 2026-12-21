// Entwürfe für die neue Kartenspiel-Startseite: die Modi und ihre Kartenmotive (auf Canvas gemalt)

export interface Mode {
  key: 'doppelkopf' | 'blackjack' | 'poker' | 'quizpoker' | 'kingscup';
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
  { key: 'blackjack', title: 'Blackjack', tagline: 'Zieh bis 21 – aber keinen Punkt drüber.', players: '1–6 Spieler', live: true, color: '#e2534a', glyph: '21' },
  { key: 'poker', title: 'Poker', tagline: "Texas Hold'em. Bluff, Nerven, All-in.", players: '2–8 Spieler', live: true, color: '#7dd3fc', glyph: '♠' },
  { key: 'quizpoker', title: 'Quiz-Poker', tagline: 'Schätzfragen, Hinweise, Einsätze. Wissen ist Blatt.', players: '2–8 Spieler', live: true, color: '#c084fc', glyph: '?' },
  { key: 'kingscup', title: "King's Cup", tagline: 'Ring ums Glas. Zieh, trink, stell Regeln auf.', players: '2–16 Spieler', live: true, color: '#e2c275', glyph: 'K' },
];

export const BRAND = 'Ace of Spades';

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
        document.fonts.load('600 64px "Cormorant Garamond"'),
        document.fonts.load('italic 500 64px "Cormorant Garamond"'),
      ]).catch(() => undefined);

/** Edle Edelsteintöne je Modus (gedeckt statt knallig) */
export const JEWEL: Record<Mode['key'], string> = {
  doppelkopf: '#e3c27a', // Champagner
  blackjack: '#b8324a', // Rubin
  poker: '#4f7ec4', // Saphir
  quizpoker: '#9a6bc8', // Amethyst
  kingscup: '#c9a24a', // Altgold
};

function goldGradient(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, '#7a5a22');
  gr.addColorStop(0.25, '#f3dfa2');
  gr.addColorStop(0.5, '#b08a3e');
  gr.addColorStop(0.75, '#f7e7b6');
  gr.addColorStop(1, '#8a6a2c');
  return gr;
}

/** Karte im Salon-Stil: schwarzer Lack, Goldfolie, Edelstein-Zeichen */
export function paintLuxCard(mode: Mode, w = 768): HTMLCanvasElement {
  const h = Math.round(w * 1.5);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const r = w * 0.055;
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.clip();
  // Schwarzer Lack mit leichtem Glanzverlauf
  const bg = g.createRadialGradient(w * 0.3, h * 0.2, w * 0.1, w * 0.5, h * 0.5, h * 0.8);
  bg.addColorStop(0, '#1a1712');
  bg.addColorStop(1, '#050505');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // Guilloche-Muster in feinem Gold
  g.save();
  g.translate(w / 2, h * 0.42);
  g.strokeStyle = 'rgba(227,194,122,0.07)';
  g.lineWidth = 1;
  for (let i = 0; i < 60; i++) {
    g.beginPath();
    g.ellipse(0, 0, w * 0.42, w * 0.16, (i / 60) * Math.PI, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
  // Goldrahmen doppelt
  g.strokeStyle = goldGradient(g, 0, 0, w, h);
  g.lineWidth = w * 0.014;
  g.beginPath();
  g.roundRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1, r * 0.6);
  g.stroke();
  g.lineWidth = w * 0.004;
  g.beginPath();
  g.roundRect(w * 0.08, w * 0.08, w * 0.84, h - w * 0.16, r * 0.4);
  g.stroke();
  // Edelstein-Zeichen mit Goldkontur
  const jewel = JEWEL[mode.key];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const big = mode.glyph.length > 1 ? w * 0.48 : w * 0.6;
  g.font = `600 ${big}px "Cormorant Garamond", Georgia, serif`;
  g.shadowColor = jewel;
  g.shadowBlur = w * 0.06;
  const fill = g.createLinearGradient(0, h * 0.25, 0, h * 0.6);
  fill.addColorStop(0, jewel);
  fill.addColorStop(1, '#000000');
  g.fillStyle = fill;
  g.fillText(mode.glyph, w / 2, h * 0.43);
  g.shadowBlur = 0;
  g.lineWidth = w * 0.006;
  g.strokeStyle = goldGradient(g, w * 0.2, h * 0.2, w * 0.8, h * 0.6);
  g.strokeText(mode.glyph, w / 2, h * 0.43);
  // Ecken in Gold
  g.fillStyle = goldGradient(g, 0, 0, w, h);
  g.font = `600 ${w * 0.11}px "Cormorant Garamond", Georgia, serif`;
  g.fillText(mode.glyph, w * 0.16, h * 0.085);
  g.save();
  g.translate(w * 0.84, h * 0.915);
  g.rotate(Math.PI);
  g.fillText(mode.glyph, 0, 0);
  g.restore();
  // Name klein in Kapitälchen-Optik
  g.font = `500 ${w * 0.045}px "IBM Plex Mono", monospace`;
  g.fillText(mode.title.toUpperCase().split('').join(' '), w / 2, h * 0.8);
  return c;
}

/** Weicher runder Lichtpunkt (für Bokeh und Staub) */
export function paintSoftDot(size = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Weiche Rauchschwade (Rauschen aus vielen verwaschenen Kreisen) */
export function paintSmoke(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 60; i++) {
    const x = size / 2 + (Math.random() - 0.5) * size * 0.6;
    const y = size / 2 + (Math.random() - 0.5) * size * 0.35;
    const rr = size * (0.08 + Math.random() * 0.18);
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  }
  return c;
}
