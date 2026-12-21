// King's Cup: alle Texte und Regeln der Karten an einer Stelle (einzige Quelle).
// Offene Entscheidungen aus dem Plan sind hier als Konstanten änderbar.

export type Suit = 'C' | 'D' | 'H' | 'S';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export type AceMode = 'end' | 'next';

export const SUITS: Suit[] = ['C', 'D', 'H', 'S'];
export const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
/** Ohne Ass und König funktioniert das Spiel nicht: nie abschaltbar */
export const LOCKED_RANKS: Rank[] = ['A', 'K'];

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 16;
export const NAME_MAX = 20;
/** Das Spiel endet beim vierten Ass, der vierte König exed das Glas */
export const ACES_TO_END = 4;
export const KINGS_TO_EMPTY = 4;
export const DEFAULT_ACE_MODE: AceMode = 'end';
/** Extra-Karten liegen je einmal im Deck, standardmäßig alle aktiv */
export const EXTRA_COPIES = 1;
export const EXTRAS_DEFAULT_ON = true;

export const CUSTOM_TITLE_MAX = 28;
export const CUSTOM_TEXT_MAX = 160;
export const CUSTOM_COUNT_MAX = 4;

export const RANK_LABEL: Record<Rank, string> = {
  '2': 'Zwei',
  '3': 'Drei',
  '4': 'Vier',
  '5': 'Fünf',
  '6': 'Sechs',
  '7': 'Sieben',
  '8': 'Acht',
  '9': 'Neun',
  '10': 'Zehn',
  J: 'Bube',
  Q: 'Dame',
  K: 'König',
  A: 'Ass',
};

/** Kurzform für Schalter im Deck-Baukasten */
export const RANK_SHORT: Record<Rank, string> = { '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '10': '10', J: 'B', Q: 'D', K: 'K', A: 'A' };

/** Werkzeug, das in der gezogenen Karte erscheint */
export type Tool =
  | { kind: 'rule' }
  | { kind: 'end' }
  | { kind: 'pick'; count: number; required?: boolean }
  | { kind: 'trivia' }
  | { kind: 'prompt'; content: 'never' | 'rhymes' | 'categories' }
  | { kind: 'song' }
  | { kind: 'buddy' }
  | { kind: 'glass'; drunk: boolean }
  | { kind: 'duel' }
  | { kind: 'truth' }
  | { kind: 'left' };

export interface CardInfo {
  kicker: string;
  title: string;
  text: string;
  tool: Tool | null;
  /** Kennzeichnung auf Extra- und eigenen Karten */
  label?: 'Extra' | 'Eigene';
}

/** Standardtexte (ohne Zustand). Ass und König werden in cardInfo je nach Zähler angepasst. */
export const STD_TEXT: Record<Exclude<Rank, 'A' | 'K'>, { title: string; text: string; tool: Tool | null }> = {
  '2': { title: 'Zwei mit dir!', text: 'Wähle zwei Leute, die jetzt mit dir trinken.', tool: { kind: 'pick', count: 2 } },
  '3': { title: 'Zwei Schlucke!', text: 'Trink zwei Schlucke.', tool: null },
  '4': { title: 'Finger an die Nase!', text: 'Du bestimmst, wann es losgeht. Wer als Letztes den Finger an der Nase hat, trinkt.', tool: null },
  '5': { title: 'Trivia!', text: 'Das Handy geht im Uhrzeigersinn rum, alle beantworten eine Frage. Wer falsch liegt, trinkt.', tool: { kind: 'trivia' } },
  '6': { title: 'Ich hab noch nie …', text: 'Sag, was du noch nie gemacht hast. Wer es noch nicht gemacht hat, trinkt!', tool: { kind: 'prompt', content: 'never' } },
  '7': { title: 'Sing weiter!', text: 'Spiel den Refrain eines Lieds an. Wen du auswählst, muss weitersingen – sonst wird getrunken.', tool: { kind: 'song' } },
  '8': { title: 'Trinkbuddy!', text: 'Wähle jemanden, der bis zum Spielende immer mit dir trinkt.', tool: { kind: 'buddy' } },
  '9': { title: 'Reimkette!', text: 'Sag ein Wort – reihum wird darauf gereimt. Wer zuerst patzt, trinkt.', tool: { kind: 'prompt', content: 'rhymes' } },
  '10': { title: 'Kategorie!', text: 'Wähle eine Kategorie, z. B. Automarken. Reihum ein passender Begriff – wer patzt, trinkt.', tool: { kind: 'prompt', content: 'categories' } },
  J: { title: 'Jungs trinken!', text: 'Alle Jungs am Tisch: Prost!', tool: null },
  Q: { title: 'Mädels trinken!', text: 'Alle Mädels am Tisch: Prost!', tool: null },
};

export interface ExtraDef {
  id: string;
  title: string;
  text: string;
  tool: Tool | null;
}

export const EXTRAS: ExtraDef[] = [
  { id: 'kompliment', title: 'Kompliment-Runde', text: 'Alle müssen dir ein Kompliment geben! Weil wir dich so toll finden, trinken alle außer dir.', tool: null },
  { id: 'wasserfall', title: 'Wasserfall', text: 'Alle trinken nacheinander. Du beginnst!', tool: null },
  { id: 'tanzmove', title: 'Tanzmove', text: 'Denk dir einen Tanzmove aus. Alle, die ihn verhauen, müssen trinken!', tool: null },
  { id: 'arm-hoch', title: 'Arm hoch!', text: 'Heb deinen Arm Richtung Himmel. Der Letzte trinkt!', tool: null },
  { id: 'duell', title: 'Duell', text: 'Wähle jemanden. Ihr würfelt oder schätzt etwas – wer verliert, trinkt!', tool: { kind: 'duel' } },
  { id: 'fangfrage', title: 'Fangfrage', text: 'Stell eine Frage. Wer antwortet, trinkt!', tool: null },
  { id: 'fragenrunde', title: 'Nur Fragen!', text: 'Stell eine Frage. Wer mit etwas anderem als einer Frage antwortet, trinkt!', tool: null },
  {
    id: 'zahlenraten',
    title: 'Zahlenraten',
    text: 'Denk dir eine Zahl zwischen 1 und 10 aus. Die anderen dürfen dir drei Fragen stellen und müssen dann deine Zahl erraten. Wer falsch rät, trinkt.',
    tool: null,
  },
  { id: 'erzaehl', title: 'Erzähl mal!', text: 'Erzähl etwas Peinliches oder Lustiges über dich. Wenn du dich weigerst, musst du trinken!', tool: null },
  { id: 'truth-dare', title: 'Truth or Dare', text: 'Such dir jemanden aus. Wenn die Person sich weigert, muss sie trinken!', tool: { kind: 'truth' } },
  { id: 'mittrinken', title: 'Mittrinken', text: 'Fang gleichzeitig mit der Person links neben dir an zu trinken. Hör erst auf, wenn sie aufhört!', tool: { kind: 'left' } },
  { id: 'boden', title: 'Boden berühren', text: 'Der Letzte, der den Boden mit der Hand berührt, trinkt!', tool: null },
];

export const extraById = (id: string) => EXTRAS.find((x) => x.id === id);

export const aceRuleText = (mode: AceMode) =>
  `Alle müssen sie befolgen, sonst wird getrunken. Sie gilt ${mode === 'end' ? 'bis zum Spielende' : 'bis zum nächsten Ass'}.`;

export const ACE_MODE_LABEL: Record<AceMode, string> = { end: 'bis Spielende', next: 'bis zum nächsten Ass' };

/** Zusammenhang, den die Texte einer Standardkarte brauchen */
export interface CardContext {
  /** Nummer dieses Asses (1–4) bzw. Königs (1–4) in der Zugreihenfolge */
  aceNo: number;
  kingNo: number;
  aceMode: AceMode;
  /** Namen mit Markierung „trinkt bei Bube“ / „trinkt bei Dame“ */
  jackNames: string[];
  queenNames: string[];
}

/** Texte einer Standardkarte */
export function stdInfo(rank: Rank, ctx: CardContext): CardInfo {
  if (rank === 'A') {
    if (ctx.aceNo >= ACES_TO_END)
      return { kicker: 'Viertes Ass · Spielende', title: "Das war's – Prost!", text: 'Das vierte Ass ist gezogen. Das Spiel ist vorbei.', tool: { kind: 'end' } };
    return { kicker: `Ass · ${ctx.aceNo} von 4`, title: 'Stell eine Regel auf!', text: aceRuleText(ctx.aceMode), tool: { kind: 'rule' } };
  }
  if (rank === 'K') {
    if (ctx.kingNo >= KINGS_TO_EMPTY)
      return {
        kicker: 'Vierter König',
        title: 'Ex das Glas!',
        text: 'Du hast den vierten König gezogen: Trink das Glas in der Mitte aus!',
        tool: { kind: 'glass', drunk: true },
      };
    return {
      kicker: `König · ${ctx.kingNo} von 4`,
      title: 'Füll was ins Glas!',
      text: 'Kipp einen Schluck deines Getränks ins Glas in der Mitte. Wer den vierten König zieht, trinkt es aus.',
      tool: { kind: 'glass', drunk: false },
    };
  }
  const base = STD_TEXT[rank];
  const names = rank === 'J' ? ctx.jackNames : rank === 'Q' ? ctx.queenNames : [];
  const text = names.length ? `Prost: ${names.join(', ')}` : base.text;
  return { kicker: RANK_LABEL[rank], title: base.title, text, tool: base.tool };
}

/** Kurzreferenz aller Karten für das Regeln-Sheet */
export function referenceList(mode: AceMode, extras: string[] = EXTRAS.map((x) => x.id)) {
  const std = RANKS.map((r) => {
    if (r === 'A') return { key: r, label: 'Ass', title: 'Stell eine Regel auf!', text: `${aceRuleText(mode)} Das vierte Ass beendet das Spiel.` };
    if (r === 'K') return { key: r, label: 'König', title: 'Füll was ins Glas!', text: 'Ein Schluck ins Glas. Wer den vierten König zieht, trinkt es aus.' };
    return { key: r, label: RANK_LABEL[r], title: STD_TEXT[r].title, text: STD_TEXT[r].text };
  });
  const ext = EXTRAS.filter((x) => extras.includes(x.id)).map((x) => ({ key: x.id, label: 'Extra', title: x.title, text: x.text }));
  return [...std, ...ext];
}
