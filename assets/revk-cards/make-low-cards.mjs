// Erzeugt die Zahlenkarten 2–8 im Stil der vorhandenen RevK-Karten (CC0, siehe public/cards/LICENSE.txt).
// Farbsymbole stammen aus den vorhandenen 9er-Karten, die Ziffern folgen demselben Strichbild.
// Aufruf: node assets/revk-cards/make-low-cards.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../public/cards/', import.meta.url));

const DIGITS = {
  2: 'M-225 -225C-245 -265 -200 -460 0 -460C 200 -460 225 -325 225 -225C225 -25 -225 160 -225 460L225 460L225 300',
  3: 'M-250 -320L-250 -460L200 -460L-110 -80C-100 -90 -50 -120 0 -120C200 -120 250 0 250 150C250 350 170 460 -30 460C-230 460 -260 300 -260 300',
  4: 'M50 460L250 460M150 460L150 -460L-300 175L-300 200L270 200',
  5: 'M170 -460L-175 -460L-210 -115C-210 -115 -200 -200 0 -200C100 -200 255 -80 255 120C255 320 180 460 -20 460C-220 460 -255 285 -255 285',
  6: 'M-250 100A250 250 0 0 1 250 100L250 210A250 250 0 0 1 -250 210L-250 -210A250 250 0 0 1 0 -460C150 -460 180 -400 200 -375',
  7: 'M-265 -320L-265 -460L265 -460C135 -200 -90 100 -90 460',
  8: 'M-1 -50A205 205 0 1 1 1 -50L-1 -50A255 255 0 1 0 1 -50Z',
};

// Lage der großen Symbole (x, y der linken oberen Ecke, wie in den Originalen).
// top: wird zusätzlich um 180° gedreht gespiegelt; mid: nur einmal.
const L = -87.501, R = 17.501, C = -35, TOP = -135.501, MID = -35, UPPER = -102;
const LAYOUT = {
  2: { top: [[C, TOP]], mid: [] },
  3: { top: [[C, TOP]], mid: [[C, MID]] },
  4: { top: [[L, TOP], [R, TOP]], mid: [] },
  5: { top: [[L, TOP], [R, TOP]], mid: [[C, MID]] },
  6: { top: [[L, TOP], [R, TOP]], mid: [[L, MID], [R, MID]] },
  7: { top: [[L, TOP], [R, TOP]], mid: [[L, MID], [R, MID], [C, UPPER]] },
  8: { top: [[L, TOP], [R, TOP], [C, UPPER]], mid: [[L, MID], [R, MID]] },
};

for (const suit of ['C', 'S', 'H', 'D']) {
  const nine = readFileSync(`${dir}9${suit}.svg`, 'utf8');
  const symbolPath = nine.match(/<symbol id="S[CSHD]9"[^>]*><path d="([^"]*)"/)[1];
  const red = suit === 'H' || suit === 'D';
  const color = red ? 'red' : 'black';
  for (const [rank, digit] of Object.entries(DIGITS)) {
    const id = `${suit}${rank}`;
    const pip = ([x, y]) => `<use xlink:href="#S${id}" height="70" width="70" x="${x}" y="${y}"></use>`;
    const corner = `<use xlink:href="#V${id}" height="32" width="32" x="-114.4" y="-156"></use><use xlink:href="#S${id}" height="26.769" width="26.769" x="-111.784" y="-119"></use>`;
    const { top, mid } = LAYOUT[rank];
    const svg =
      `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" class="card" face="${rank}${suit}" height="3.5in" preserveAspectRatio="none" viewBox="-120 -168 240 336" width="2.5in">` +
      `<defs><symbol id="S${id}" viewBox="-600 -600 1200 1200" preserveAspectRatio="xMinYMid"><path d="${symbolPath}" fill="${color}"></path></symbol>` +
      `<symbol id="V${id}" viewBox="-500 -500 1000 1000" preserveAspectRatio="xMinYMid"><path d="${digit}" stroke="${color}" stroke-width="80" stroke-linecap="square" stroke-miterlimit="1.5" fill="none"></path></symbol></defs>` +
      `<rect width="239" height="335" x="-119.5" y="-167.5" rx="12" ry="12" fill="white"></rect>` +
      corner + top.map(pip).join('') + mid.map(pip).join('') +
      `<g transform="rotate(180)">${corner}${top.map(pip).join('')}</g></svg>`;
    writeFileSync(`${dir}${rank}${suit}.svg`, svg);
  }
}
console.log('28 Karten geschrieben');
