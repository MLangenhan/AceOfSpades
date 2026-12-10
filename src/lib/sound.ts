// Soundeffekte über Web Audio: kurze Aufnahmen (public/sounds/sfx, CC0) plus synthetisch erzeugte Töne.
// Solange eine Aufnahme noch lädt, springt der synthetische Ton ein.

import type { SfxKey } from './sfx';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
let volume = 0.6;
let voice = true;
let voiceName = '';
const off = new Set<string>();

/** Aufnahmen in public/sounds/sfx (Herkunft und Lizenz: LIZENZ.txt dort) */
const SAMPLE_NAMES = ['card', 'chips', 'click', 'hover', 'switch', 'turn', 'confirm', 'nope', 'win', 'jackpot'] as const;
type SampleName = (typeof SAMPLE_NAMES)[number];
const samples = new Map<SampleName, AudioBuffer>();
let loading = false;

function loadSamples(c: AudioContext) {
  if (loading) return;
  loading = true;
  for (const name of SAMPLE_NAMES) {
    fetch(`${import.meta.env.BASE_URL}sounds/sfx/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .then((buf) => samples.set(name, buf))
      .catch(() => {
        // Ohne Datei bleibt es beim synthetischen Ton
      });
  }
}

/** Spielt eine Aufnahme; false, wenn sie (noch) nicht geladen ist */
function sample(c: AudioContext, name: SampleName, opts: { at?: number; gain?: number; rate?: number } = {}): boolean {
  const buf = samples.get(name);
  if (!buf) return false;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opts.rate ?? 1;
  const g = c.createGain();
  g.gain.value = opts.gain ?? 1;
  src.connect(g).connect(master!);
  src.start(opts.at ?? c.currentTime);
  return true;
}

/** Audio-Kontext für einen Effekt; null, wenn Ton aus oder dieser Effekt abgewählt ist */
function audio(key?: SfxKey): AudioContext | null {
  if ((key && off.has(key)) || !enabled || typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    loadSamples(ctx);
  }
  // Browser erlauben Ton erst nach einer Nutzeraktion; danach läuft der Kontext weiter
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Beim ersten Klick/Tippen freischalten, damit spätere Sounds (z. B. Karten der anderen) hörbar sind
if (typeof window !== 'undefined') {
  const unlock = () => {
    audio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function configureSound(on: boolean, vol: number, speak = true, speakWith = '', effects: Partial<Record<SfxKey, boolean>> = {}) {
  enabled = on;
  off.clear();
  for (const [k, v] of Object.entries(effects)) if (v === false) off.add(k);
  volume = vol;
  voice = speak;
  voiceName = speakWith;
  if (master && ctx) master.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, 0.02);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function noiseBurst(
  c: AudioContext,
  at: number,
  opts: { filter: BiquadFilterType; freq: number; q: number; gain: number; attack: number; decay: number; sweepTo?: number },
) {
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rand(0.9, 1.1);
  const filter = c.createBiquadFilter();
  filter.type = opts.filter;
  filter.frequency.setValueAtTime(opts.freq, at);
  if (opts.sweepTo) filter.frequency.exponentialRampToValueAtTime(opts.sweepTo, at + opts.attack + opts.decay);
  filter.Q.value = opts.q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(opts.gain, at + opts.attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + opts.attack + opts.decay);
  src.connect(filter).connect(g).connect(master!);
  src.start(at, rand(0, 0.5));
  src.stop(at + opts.attack + opts.decay + 0.05);
}

function thump(c: AudioContext, at: number, gain: number, from = 150, to = 70) {
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + 0.07);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
  osc.connect(g).connect(master!);
  osc.start(at);
  osc.stop(at + 0.12);
}

function tone(c: AudioContext, at: number, freq: number, gain: number, dur: number, type: OscillatorType = 'triangle') {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(master!);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

/**
 * Deutsche Stimmen des Browsers, die natürlich klingenden zuerst: "Natural"/"Online" (Edge, Windows 11),
 * dann "Google" (Chrome), dann die eingebauten Systemstimmen.
 */
export function germanVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const rank = (v: SpeechSynthesisVoice) =>
    /natural|neural|online/i.test(v.name) ? 0 : /google/i.test(v.name) ? 1 : v.localService ? 3 : 2;
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('de'))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export const sound = {
  /** Karte wird auf den Tisch gelegt */
  card(delay = 0) {
    const c = audio('card');
    if (!c) return;
    const at = c.currentTime + delay;
    noiseBurst(c, at, { filter: 'bandpass', freq: rand(2200, 3200), q: 0.8, gain: 0.9, attack: 0.002, decay: 0.08 });
    noiseBurst(c, at + 0.004, { filter: 'highpass', freq: 5000, q: 0.5, gain: 0.25, attack: 0.001, decay: 0.03 });
    thump(c, at + 0.003, 0.35);
  },

  /** Maus über einer Karte der Hand: ganz leises Streifen */
  cardHover() {
    const c = audio('cardHover');
    if (!c) return;
    const at = c.currentTime;
    noiseBurst(c, at, { filter: 'bandpass', freq: rand(4200, 5200), q: 1.2, gain: 0.12, attack: 0.003, decay: 0.03 });
  },

  /** Karte in der Hand angehoben (ausgewählt) */
  cardSelect() {
    const c = audio('cardSelect');
    if (!c) return;
    const at = c.currentTime;
    noiseBurst(c, at, { filter: 'bandpass', freq: rand(2600, 3200), sweepTo: 4200, q: 0.9, gain: 0.32, attack: 0.004, decay: 0.06 });
    thump(c, at + 0.002, 0.08, 220, 140);
  },

  /** Großer Trumpf knallt auf den Tisch */
  slam() {
    const c = audio('slam');
    if (!c) return;
    const at = c.currentTime;
    noiseBurst(c, at, { filter: 'lowpass', freq: 2400, q: 0.6, gain: 1.2, attack: 0.002, decay: 0.16 });
    noiseBurst(c, at, { filter: 'bandpass', freq: 3200, q: 0.9, gain: 0.7, attack: 0.002, decay: 0.07 });
    thump(c, at, 0.9, 120, 42);
    thump(c, at + 0.01, 0.5, 70, 35);
  },

  /** Austeilen: schnelle Folge leiser Karten */
  deal(count: number) {
    const c = audio('deal');
    if (!c) return;
    for (let i = 0; i < count; i++) {
      const at = c.currentTime + 0.1 + i * 0.06;
      if (sample(c, 'card', { at, gain: 0.45, rate: rand(1.05, 1.25) })) continue;
      noiseBurst(c, at, { filter: 'bandpass', freq: rand(2800, 3800), q: 1, gain: 0.35, attack: 0.002, decay: 0.05 });
      thump(c, at, 0.1, 180, 90);
    }
  },

  /** Stich wird eingesammelt */
  collect() {
    const c = audio('collect');
    if (!c) return;
    const at = c.currentTime;
    noiseBurst(c, at, { filter: 'bandpass', freq: 900, sweepTo: 3200, q: 0.7, gain: 0.3, attack: 0.09, decay: 0.22 });
    thump(c, at + 0.24, 0.2, 120, 60);
  },

  /** Du bist dran */
  turn() {
    const c = audio('turn');
    if (!c) return;
    const at = c.currentTime;
    if (sample(c, 'turn', { gain: 0.9 })) return;
    tone(c, at, 659.25, 0.09, 0.25, 'sine');
    tone(c, at + 0.11, 987.77, 0.08, 0.35, 'sine');
  },

  /** Ansage (Re, Kontra, keine 90 …): kräftiger Fanfarenstoß, Re hell, Kontra tiefer */
  announce(party: 're' | 'kontra' | null = null) {
    const c = audio('announce');
    if (!c) return;
    const at = c.currentTime;
    const base = party === 'kontra' ? 392 : 523.25;
    // Zwei Schläge, dann ein gehaltener Dur-Akkord – deutlich hörbar, auch über Gespräch
    thump(c, at, 0.6, 140, 60);
    tone(c, at, base, 0.22, 0.18, 'sawtooth');
    tone(c, at + 0.14, base, 0.22, 0.16, 'sawtooth');
    for (const [f, g] of [[1, 0.2], [1.25, 0.16], [1.5, 0.16], [2, 0.1]] as const) {
      tone(c, at + 0.3, base * f, g, 0.75, f === 2 ? 'sine' : 'triangle');
    }
  },

  /** Ansage vorlesen (Sprachausgabe des Browsers), z. B. "Re!" */
  say(text: string) {
    if (!enabled || !voice || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.volume = Math.min(1, volume * 1.6);
    u.rate = 1.05;
    u.pitch = 1;
    const chosen = germanVoices().find((v) => v.name === voiceName) ?? germanVoices()[0];
    if (chosen) u.voice = chosen;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  },

  /** Erfolg freigeschaltet: Glockenspiel statt Fanfare, je seltener desto voller */
  achievement(rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic') {
    const c = audio('achievement');
    if (!c) return;
    const at = c.currentTime;
    // Steel-Drum-Jingle; bis er geladen ist, ein Glockenspiel
    if (!sample(c, 'jackpot', { gain: 0.8 })) {
      const notes = [1046.5, 1318.5, 1568, 2093];
      const count = { common: 3, rare: 4, epic: 4, legendary: 4, mythic: 4 }[rarity];
      notes.slice(0, count).forEach((f, i) => {
        tone(c, at + i * 0.09, f, 0.12, 0.9, 'sine');
        tone(c, at + i * 0.09, f * 2, 0.03, 0.5, 'sine');
      });
    }
    if (rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic') {
      // Nachklingender Akkord
      [523.25, 659.25, 783.99].forEach((f) => tone(c, at + 0.45, f, 0.07, 1.6, 'triangle'));
    }
    if (rarity === 'legendary' || rarity === 'mythic') {
      // "Chor": tiefe, langsam anschwellende Flächen
      [261.63, 329.63, 392, rarity === 'mythic' ? 466.16 : 523.25].forEach((f) => tone(c, at + 0.7, f, 0.09, 2.4, 'sawtooth'));
      thump(c, at + 0.7, 0.5, 90, 40);
    }
  },

  /** Kauf im Titel-Shop: Münzen klimpern, dann ein heller „Kling“-Akkord */
  purchase(rare = false) {
    const c = audio('purchase');
    if (!c) return;
    const at = c.currentTime;
    if (!sample(c, 'chips', { gain: 0.9 })) for (let i = 0; i < 5; i++) tone(c, at + i * 0.055, rand(2600, 3400), 0.05, 0.12, 'triangle');
    [1318.5, 1760, 2637].forEach((f, i) => tone(c, at + 0.32 + i * 0.05, f, 0.1, 1.1, 'sine'));
    if (rare) [659.25, 830.61, 987.77].forEach((f) => tone(c, at + 0.5, f, 0.06, 1.8, 'triangle'));
  },

  /** Reaktionen am Tisch */
  reaction(kind: string) {
    const c = audio('reaction');
    if (!c) return;
    const at = c.currentTime;
    if (kind === 'applaus') {
      // Viele kurze Klatscher, zufällig verteilt
      for (let i = 0; i < 22; i++) {
        noiseBurst(c, at + rand(0, 0.9), { filter: 'bandpass', freq: rand(1200, 2600), q: 1.2, gain: rand(0.15, 0.35), attack: 0.002, decay: 0.05 });
      }
    } else if (kind === 'autsch') {
      tone(c, at, 660, 0.14, 0.12, 'square');
      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, at + 0.1);
      osc.frequency.exponentialRampToValueAtTime(180, at + 0.5);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, at + 0.1);
      g.gain.exponentialRampToValueAtTime(0.16, at + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
      osc.connect(g).connect(master!);
      osc.start(at + 0.1);
      osc.stop(at + 0.6);
    } else if (kind === 'glueck' || kind === 'ehrenrunde' || kind === 'brille') {
      [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => tone(c, at + i * 0.06, f, 0.08, 0.35, 'sine'));
    } else if (kind === 'hoert' || kind === 'fuchs') {
      tone(c, at, 523.25, 0.12, 0.15, 'square');
      tone(c, at + 0.15, 659.25, 0.12, 0.3, 'square');
    } else {
      tone(c, at, 196, 0.12, 0.5, 'triangle');
      tone(c, at + 0.25, 174.61, 0.1, 0.5, 'triangle');
    }
  },

  /** Gewonnen: Saxofon-Jingle */
  win() {
    const c = audio('win');
    if (!c) return;
    if (sample(c, 'win', { gain: 0.8 })) return;
    const at = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, at + i * 0.09, f, 0.11, 0.4));
  },

  lose() {
    const c = audio('lose');
    if (!c) return;
    const at = c.currentTime;
    tone(c, at, 392, 0.1, 0.35);
    tone(c, at + 0.16, 311.13, 0.1, 0.55);
  },

  /** Großer Moment (Blackjack, Erfolg): Steel-Drum-Jingle */
  jackpot() {
    const c = audio('jackpot');
    if (!c) return;
    if (sample(c, 'jackpot', { gain: 0.8 })) return;
    const at = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, at + i * 0.09, f, 0.11, 0.4));
  },

  /** Chips setzen oder ausgezahlt bekommen */
  chips(delay = 0) {
    const c = audio('chips');
    if (!c) return;
    const at = c.currentTime + delay;
    if (sample(c, 'chips', { at, gain: 0.9, rate: rand(0.95, 1.06) })) return;
    for (let i = 0; i < 4; i++) tone(c, at + i * 0.04, rand(2600, 3400), 0.04, 0.1, 'triangle');
  },

  /** Bestätigung (z. B. gespeichert, ausgerüstet) */
  confirm() {
    const c = audio('confirm');
    if (!c) return;
    if (sample(c, 'confirm', { gain: 0.8 })) return;
    tone(c, c.currentTime, 880, 0.07, 0.3, 'sine');
  },

  /** Knopf gedrückt (Bedienoberfläche) */
  click() {
    const c = audio('click');
    if (c) sample(c, 'click', { gain: 0.6, rate: rand(0.97, 1.03) });
  },

  /** Maus über einem Knopf */
  hover() {
    const c = audio('hover');
    if (c) sample(c, 'hover', { gain: 0.35 });
  },

  /** Schalter umgelegt, Dialog geöffnet */
  toggle() {
    const c = audio('toggle');
    if (c) sample(c, 'switch', { gain: 0.6 });
  },

  /** Nicht erlaubt (z. B. nicht bedient) */
  nope() {
    const c = audio('nope');
    if (!c) return;
    if (sample(c, 'nope', { gain: 0.8 })) return;
    const at = c.currentTime;
    tone(c, at, 220, 0.08, 0.12, 'square');
    tone(c, at + 0.09, 196, 0.07, 0.16, 'square');
  },
};
