// Liste der Soundeffekte, die sich in den Einstellungen einzeln abschalten lassen.

export const SFX = [
  { key: 'card', label: 'Karte ausspielen', hint: 'Karte landet auf dem Tisch.' },
  { key: 'slam', label: 'Trumpf-Knall', hint: 'Hohe Trümpfe knallen auf den Tisch.' },
  { key: 'deal', label: 'Austeilen' },
  { key: 'collect', label: 'Stich einsammeln' },
  { key: 'cardHover', label: 'Karte überfahren', hint: 'Leises Streifen über den Karten der Hand.' },
  { key: 'cardSelect', label: 'Karte anheben' },
  { key: 'turn', label: 'Du bist dran' },
  { key: 'announce', label: 'Ansage-Fanfare', hint: 'Re, Kontra und Absagen.' },
  { key: 'chips', label: 'Chips' },
  { key: 'win', label: 'Gewonnen' },
  { key: 'lose', label: 'Verloren' },
  { key: 'jackpot', label: 'Großer Moment', hint: 'Blackjack, großer Pot.' },
  { key: 'achievement', label: 'Erfolg freigeschaltet' },
  { key: 'purchase', label: 'Kauf im Titel-Shop' },
  { key: 'reaction', label: 'Reaktionen am Tisch' },
  { key: 'confirm', label: 'Bestätigung', hint: 'Gespeichert, ausgerüstet …' },
  { key: 'nope', label: 'Nicht erlaubt' },
  { key: 'click', label: 'Klick auf Knöpfe' },
  { key: 'hover', label: 'Maus über Knöpfen' },
  { key: 'toggle', label: 'Schalter und Dialoge' },
] as const;

export type SfxKey = (typeof SFX)[number]['key'];

export const sfxAll = (on: boolean) => Object.fromEntries(SFX.map((s) => [s.key, on])) as Record<SfxKey, boolean>;
