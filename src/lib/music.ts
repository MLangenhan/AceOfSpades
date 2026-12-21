// Hintergrundmusik im Hauptmenü (public/music, CC0). Ein einziges <audio>-Element, das weich ein- und ausblendet.
// Browser erlauben Ton erst nach einer Nutzeraktion: bis dahin wartet die Musik auf den ersten Klick oder Tastendruck.

const SRC = `${import.meta.env.BASE_URL}music/menu-jazz.mp3`;
const FADE_MS = 1200;

let el: HTMLAudioElement | null = null;
let on = true;
let volume = 0.35;
let wanted = false;
let fadeRaf = 0;
let waitingForGesture = false;

function audio(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.src = SRC;
    el.loop = true;
    el.preload = 'none';
    el.volume = 0;
  }
  return el;
}

function fadeTo(target: number, done?: () => void) {
  const a = audio();
  cancelAnimationFrame(fadeRaf);
  const from = a.volume;
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / FADE_MS);
    a.volume = Math.max(0, Math.min(1, from + (target - from) * t));
    if (t < 1) fadeRaf = requestAnimationFrame(step);
    else done?.();
  };
  fadeRaf = requestAnimationFrame(step);
}

function waitForGesture() {
  if (waitingForGesture) return;
  waitingForGesture = true;
  const go = () => {
    waitingForGesture = false;
    window.removeEventListener('pointerdown', go, true);
    window.removeEventListener('keydown', go, true);
    update();
  };
  window.addEventListener('pointerdown', go, true);
  window.addEventListener('keydown', go, true);
}

function update() {
  if (typeof window === 'undefined') return;
  const play = wanted && on && volume > 0 && document.visibilityState !== 'hidden';
  const a = el;
  if (!play) {
    if (a && !a.paused) fadeTo(0, () => a.pause());
    return;
  }
  const b = audio();
  if (b.paused) {
    b.volume = 0;
    b.play().then(
      () => fadeTo(volume),
      () => waitForGesture(),
    );
  } else fadeTo(volume);
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', update);

/** Einstellungen: Musik an/aus und Lautstärke */
export function configureMusic(enabled: boolean, vol: number) {
  on = enabled;
  volume = vol;
  update();
}

/** Seite möchte Musik (Hauptmenü) oder nicht (am Tisch) */
export function setMusicWanted(w: boolean) {
  if (wanted === w) return;
  wanted = w;
  update();
}

/** Menü-Seiten mit Musik; an Tischen, in Übungsrunden und im Labor bleibt es still */
export function isMusicRoute(path: string) {
  return !/^\/(t|bj|pk|qp|kc)\/|^\/(blackjack|poker)\/lokal|^\/uebung|^\/lab|^\/kingscup\/spiel/.test(path);
}
