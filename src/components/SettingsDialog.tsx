import { Club, Diamond, Keyboard, type LucideIcon, Settings2, SlidersHorizontal, Spade, Sparkles, Volume2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { type ReactNode, useEffect, useState } from 'react';
import { FX_LABELS, type FxKey, HAND_SORT_LABELS, type HandSort, setAllFx, setFx, usePrefs } from '../lib/prefs';
import { useAllCardOrders } from '../lib/cardOrder';
import { germanVoices, sound } from '../lib/sound';
import { HOTKEY_LABELS, SOUNDS } from '../lib/soundboard';
import { SFX, sfxAll, type SfxKey } from '../lib/sfx';

/** Spielt einen Effekt zur Probe */
function previewSfx(k: SfxKey) {
  if (k === 'announce') sound.announce('re');
  else if (k === 'deal') sound.deal(4);
  else if (k === 'achievement') sound.achievement('rare');
  else if (k === 'reaction') sound.reaction('applaus');
  else sound[k]();
}
import { assignKey, type BindAction, type BindGroup, BIND_ACTIONS, BINDINGS, keyLabel, RESERVED_CODES, resetKeys, useKeys } from '../lib/keybinds';

/** Feste Tasten, die sich nicht umbelegen lassen */
const FIXED: [string[], string][] = [
  [['Esc'], 'Dialoge schließen'],
  [['Tab'], 'Zu Knöpfen wie Ansage oder Vorbehalt springen'],
  [['1', '…', '0'], 'Soundboard-Sound, wenn die Ziffer unter „Ton“ belegt ist (geht vor)'],
];

const PAD: [string[], string][] = [
  [['←', '→'], 'Karte wählen (Steuerkreuz oder linker Stick)'],
  [['↑', '↓'], 'Zum vorigen / nächsten Knopf (Ansage, Vorbehalt, Dialoge)'],
  [['A'], 'Markierten Knopf drücken, sonst wie Leertaste: ausspielen, Stich nehmen, weiter'],
  [['B'], 'Zurück: Auswahl aufheben, Dialog schließen'],
  [['LB', 'RB'], 'Sortierung wechseln'],
  [['Start'], 'Punkte und Regeln'],
];


/** Welche Effekte welches Spiel betreffen */
const FX_GENERAL: FxKey[] = ['scene', 'atmosphere', 'cursor'];
const FX_DOKO: FxKey[] = ['tilt', 'impact', 'moments', 'reveal', 'confetti', 'cats'];

export type SettingsScope = 'all' | 'doppelkopf' | 'blackjack' | 'poker' | 'quizpoker';
type TabKey = 'allgemein' | 'spiel' | 'doppelkopf' | 'blackjack' | 'poker' | 'ton' | 'effekte' | 'steuerung';

const TAB_META: Record<TabKey, { label: string; icon: LucideIcon }> = {
  allgemein: { label: 'Allgemein', icon: SlidersHorizontal },
  spiel: { label: 'Spiel', icon: Spade },
  doppelkopf: { label: 'Doppelkopf', icon: Spade },
  blackjack: { label: 'Blackjack', icon: Club },
  poker: { label: 'Poker', icon: Diamond },
  ton: { label: 'Ton', icon: Volume2 },
  effekte: { label: 'Effekte', icon: Sparkles },
  steuerung: { label: 'Steuerung', icon: Keyboard },
};

const TABS: Record<SettingsScope, TabKey[]> = {
  all: ['allgemein', 'doppelkopf', 'blackjack', 'poker', 'ton', 'effekte', 'steuerung'],
  doppelkopf: ['spiel', 'ton', 'effekte', 'steuerung'],
  blackjack: ['spiel', 'ton', 'effekte', 'steuerung'],
  poker: ['spiel', 'ton', 'effekte', 'steuerung'],
  quizpoker: ['ton', 'effekte', 'steuerung'],
};

const SCOPE_LABEL: Record<SettingsScope, string> = { all: 'Alle Spiele', doppelkopf: 'Doppelkopf', blackjack: 'Blackjack', poker: 'Poker', quizpoker: 'Quiz-Poker' };

/**
 * Einstellungen in Tabs. scope 'all' zeigt alles nach Kategorien,
 * ein Spiel zeigt nur, was dieses Spiel betrifft (mit Sprung zu allen Einstellungen).
 */
export function SettingsDialog({ open, onClose, scope: initialScope = 'all' }: { open: boolean; onClose: () => void; scope?: SettingsScope }) {
  const [scope, setScope] = useState<SettingsScope>(initialScope);
  const [tab, setTab] = useState<TabKey>(TABS[initialScope][0]);
  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setTab(TABS[initialScope][0]);
  }, [open, initialScope]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const switchScope = (s: SettingsScope) => {
    setScope(s);
    setTab(TABS[s][0]);
  };
  const tabs = TABS[scope];
  const game = scope === 'all' ? null : scope;

  // Im Portal: Seiten mit eigener Ebene (z. B. der schräge Kopf auf der Doppelkopf-Seite) können den Dialog sonst überdecken
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
        >
          <motion.div
            className="panel flex h-[min(42rem,100%)] w-full max-w-3xl flex-col overflow-hidden p-0"
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Kopf */}
            <header className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-4">
              <span className="hidden size-9 place-items-center rounded-xl bg-gold-400/15 text-gold-300 sm:grid">
                <Settings2 className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="settings-title" className="display text-2xl leading-none uppercase">
                  Einstellungen
                </h2>
                <p className="tag mt-1 text-[10px] text-white/45">{SCOPE_LABEL[scope]}</p>
              </div>
              {initialScope !== 'all' && (
                <div className="flex rounded-lg bg-black/25 p-0.5" role="radiogroup" aria-label="Bereich">
                  {([initialScope, 'all'] as SettingsScope[]).map((s) => (
                    <button
                      key={s}
                      role="radio"
                      aria-checked={scope === s}
                      onClick={() => switchScope(s)}
                      className={`tag rounded-md px-2.5 py-1 text-[10px] ${scope === s ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
                    >
                      {s === 'all' ? 'Alle' : SCOPE_LABEL[s]}
                    </button>
                  ))}
                </div>
              )}
              <button className="btn-ghost p-1.5" onClick={onClose} aria-label="Schließen">
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
              {/* Reiter: oben auf dem Handy, links am Rechner */}
              <nav
                className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.08] px-3 py-2 sm:w-48 sm:flex-col sm:overflow-visible sm:border-r sm:border-b-0 sm:px-2 sm:py-3"
                role="tablist"
                aria-orientation="vertical"
              >
                {tabs.map((t) => {
                  const Icon = TAB_META[t].icon;
                  const on = tab === t;
                  return (
                    <button
                      key={t}
                      role="tab"
                      aria-selected={on}
                      onClick={() => setTab(t)}
                      className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition ${
                        on ? 'bg-white/10 text-white ring-1 ring-gold-400/40' : 'text-white/60 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon className={`size-4 ${on ? 'text-gold-300' : ''}`} />
                      {t === 'spiel' && game ? SCOPE_LABEL[game] : TAB_META[t].label}
                    </button>
                  );
                })}
                {initialScope !== 'all' && (
                  <button
                    onClick={() => switchScope(scope === 'all' ? initialScope : 'all')}
                    className="tag mt-auto hidden shrink-0 px-3 py-2 text-left text-[10px] text-gold-300 hover:text-gold-400 sm:block"
                  >
                    {scope === 'all' ? `← Nur ${SCOPE_LABEL[initialScope]}` : 'Alle Einstellungen →'}
                  </button>
                )}
              </nav>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5" role="tabpanel">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={`${scope}-${tab}`} initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                    {tab === 'allgemein' && <GeneralTab />}
                    {(tab === 'doppelkopf' || (tab === 'spiel' && game === 'doppelkopf')) && <DokoTab inGame={!!game} />}
                    {(tab === 'blackjack' || (tab === 'spiel' && game === 'blackjack')) && <BlackjackTab inGame={!!game} />}
                    {(tab === 'poker' || (tab === 'spiel' && game === 'poker')) && <PokerTab inGame={!!game} />}
                    {tab === 'ton' && <SoundTab game={game} />}
                    {tab === 'effekte' && <FxTab game={game} />}
                    {tab === 'steuerung' && <ControlsTab game={game} />}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Abschnitt mit Überschrift als Karte */
function Group({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-5 last:mb-0">
      <div className="mb-2 flex items-end justify-between gap-3 px-1">
        <div>
          <h3 className="tag text-[11px] text-gold-300">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-white/45">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="divide-y divide-white/[0.06] rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06]">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
      <span className="text-sm font-medium text-white">{label}</span>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">{children}</div>
    </div>
  );
}

function CameraGroup({ hint }: { hint?: string }) {
  const [prefs, setPref] = usePrefs();
  return (
    <Group title="Tisch" hint={hint}>
      <Toggle checked={prefs.camera} onChange={(v) => setPref('camera', v)} label="Kamera beim Betreten einschalten" hint="Du kannst sie am Tisch jederzeit an- und ausschalten." />
    </Group>
  );
}

function GeneralTab() {
  return (
    <>
      <CameraGroup hint="Gilt für Doppelkopf und Blackjack." />
      <FxGroup title="Darstellung" keys={FX_GENERAL} />
    </>
  );
}

function DokoTab({ inGame }: { inGame: boolean }) {
  const [prefs, setPref] = usePrefs();
  const cardOrders = useAllCardOrders();
  return (
    <>
      <Group title="Lernen">
        <Toggle checked={prefs.highlightPlayable} onChange={(v) => setPref('highlightPlayable', v)} label="Spielbare Karten hervorheben" hint="Aus: Alle Karten sehen gleich aus." />
        <Toggle checked={prefs.cardGuide} onChange={(v) => setPref('cardGuide', v)} label="Kartenübersicht anzeigen" hint="Trumpf-Reihenfolge und Augen, rechts zwischen den Kameras." />
        <Toggle checked={prefs.explain} onChange={(v) => setPref('explain', v)} label="Spiel erklären" hint="Bei jedem eigenen Zug und nach jedem Stich." />
        <Toggle
          checked={prefs.spectatorLearn === 'ask'}
          onChange={(v) => setPref('spectatorLearn', v ? 'ask' : 'off')}
          label="Beim Zuschauen fragen, ob ich lernen möchte"
          hint="Zu Rundenbeginn, wenn du zuschaust."
        />
      </Group>
      <Group
        title="Kartenhand"
        hint="Zieh Karten in der Hand an ihren Platz – daraus wird deine eigene Reihenfolge, je Spielart, gespeichert mit deinem Konto."
        action={
          cardOrders.any ? (
            <button type="button" className="btn-ghost tag px-2 py-1 text-[10px]" onClick={cardOrders.reset}>
              Zurücksetzen
            </button>
          ) : undefined
        }
      >
        <div className="grid grid-cols-2 gap-1.5 p-2" role="radiogroup" aria-label="Sortierung">
          {(Object.keys(HAND_SORT_LABELS) as HandSort[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={prefs.handSort === k}
              onClick={() => setPref('handSort', k)}
              className={`rounded-lg px-3 py-2 text-left text-sm transition ${
                prefs.handSort === k ? 'bg-white/15 text-white ring-1 ring-gold-400/60' : 'bg-white/5 text-white/65 hover:text-white'
              }`}
            >
              {HAND_SORT_LABELS[k]}
            </button>
          ))}
        </div>
      </Group>
      {inGame && <CameraGroup />}
    </>
  );
}

function BlackjackTab({ inGame }: { inGame: boolean }) {
  const [prefs, setPref] = usePrefs();
  return (
    <>
    <Group title="Hilfe am Tisch">
      <Toggle
        checked={prefs.bjTrainer}
        onChange={(v) => setPref('bjTrainer', v)}
        label="Strategie-Trainer"
        hint="Hebt den besten Zug laut Basisstrategie hervor und meldet Abweichungen. Zählt weiter für Statistik und Erfolge."
      />
      <Toggle
        checked={prefs.bjTrainer && prefs.bjExplain}
        onChange={(v) => {
          setPref('bjExplain', v);
          if (v) setPref('bjTrainer', true);
        }}
        label="Trainer erklärt mit Mathematik"
        hint="Begründet jeden empfohlenen Zug: Wie oft sich die Bank überkauft, wie oft du dich überkaufst und was jeder Zug im Schnitt bringt (Erwartungswert)."
      />
    </Group>
    {inGame && <CameraGroup />}
    </>
  );
}

function PokerTab({ inGame }: { inGame: boolean }) {
  const [prefs, setPref] = usePrefs();
  return (
    <>
      <Group title="Hilfe am Tisch">
        <Toggle
          checked={prefs.pkTrainer}
          onChange={(v) => setPref('pkTrainer', v)}
          label="Poker-Trainer"
          hint="Zeigt dein Blatt, die Gewinnchance (simuliert), Pot Odds, Outs und eine Empfehlung mit Begründung. Zählt weiter für Statistik und Erfolge."
        />
      </Group>
      {inGame && <CameraGroup />}
    </>
  );
}

function SoundTab({ game }: { game: Exclude<SettingsScope, 'all'> | null }) {
  const [prefs, setPref] = usePrefs();
  // Stimmen lädt der Browser erst nach und nach
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => germanVoices());
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const update = () => setVoices(germanVoices());
    window.speechSynthesis.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  const doko = !game || game === 'doppelkopf';
  return (
    <>
      <Group title="Sounds" hint={game ? undefined : 'Karten, „du bist dran“ und Ergebnisse – in allen Spielen.'}>
        <Toggle checked={prefs.sound} onChange={(v) => setPref('sound', v)} label="Sounds" />
        {prefs.sound && (
          <Row label="Lautstärke">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.volume}
              onChange={(e) => setPref('volume', Number(e.target.value))}
              onPointerUp={() => sound.card()}
              onKeyUp={() => sound.card()}
              className="max-w-56 flex-1 accent-gold-400"
              aria-label="Lautstärke"
            />
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => sound.card()}>
              Testen
            </button>
          </Row>
        )}
      </Group>
      {prefs.sound && (
        <Group
          title="Einzelne Sounds"
          hint="Jeden Effekt für sich an- oder abwählen. Beim Einschalten hörst du ihn einmal."
          action={
            <button
              type="button"
              className="tag text-[10px] text-white/55 hover:text-white"
              onClick={() => setPref('sfx', sfxAll(!SFX.every((x) => prefs.sfx[x.key])))}
            >
              {SFX.every((x) => prefs.sfx[x.key]) ? 'Alle aus' : 'Alle an'}
            </button>
          }
        >
          {SFX.map((x) => (
            <Toggle
              key={x.key}
              checked={prefs.sfx[x.key]}
              onChange={(v) => {
                setPref('sfx', { ...prefs.sfx, [x.key]: v });
                // kurz warten, bis die Einstellung beim Ton angekommen ist
                if (v) setTimeout(() => previewSfx(x.key), 60);
              }}
              label={x.label}
              hint={'hint' in x ? x.hint : undefined}
            />
          ))}
        </Group>
      )}
      <Group title="Musik" hint="Jazz im Hauptmenü. Am Tisch blendet sie aus.">
        <Toggle checked={prefs.music} onChange={(v) => setPref('music', v)} label="Hintergrundmusik" />
        {prefs.music && (
          <Row label="Lautstärke">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.musicVolume}
              onChange={(e) => setPref('musicVolume', Number(e.target.value))}
              className="max-w-56 flex-1 accent-gold-400"
              aria-label="Musiklautstärke"
            />
            <span className="tag w-12 text-right text-[10px] text-white/55">{prefs.musicVolume > 0 ? Math.round(prefs.musicVolume * 100) : 'stumm'}</span>
          </Row>
        )}
      </Group>
      {doko && prefs.sound && (
        <Group title="Ansagen" hint="Doppelkopf: Re, Kontra und Absagen über die Sprachausgabe des Browsers.">
          <Toggle
            checked={prefs.voice}
            onChange={(v) => {
              setPref('voice', v);
              // kurz warten, bis die Einstellung bei der Sprachausgabe angekommen ist
              if (v) setTimeout(() => sound.say('Re!'), 60);
            }}
            label="Ansagen vorlesen"
          />
          {prefs.voice && (
            <Row label="Stimme">
              <select
                className="input min-w-0 max-w-64 flex-1 py-1.5 text-sm"
                value={prefs.voiceName}
                onChange={(e) => {
                  setPref('voiceName', e.target.value);
                  setTimeout(() => sound.say('Re!'), 60);
                }}
                aria-label="Stimme"
              >
                <option value="">Automatisch{voices[0] ? ` (${voices[0].name})` : ''}</option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </select>
              <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => sound.say('Kontra!')}>
                Anhören
              </button>
            </Row>
          )}
        </Group>
      )}
        <Group title="Soundboard" hint="Am Tisch: belegte Tasten spielen den Sound ab – auf 1–4 statt der Reaktion.">
          <Row label="Lautstärke">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.soundboardVolume}
              onChange={(e) => setPref('soundboardVolume', Number(e.target.value))}
              className="max-w-56 flex-1 accent-gold-400"
              aria-label="Soundboard-Lautstärke"
            />
            <span className="tag w-12 text-right text-[10px] text-white/55">{prefs.soundboardVolume > 0 ? Math.round(prefs.soundboardVolume * 100) : 'stumm'}</span>
          </Row>
          <div className="grid grid-cols-1 gap-x-3 gap-y-1.5 p-3 sm:grid-cols-2">
            {HOTKEY_LABELS.map((key, i) => (
              <label key={key} className="flex items-center gap-2">
                <kbd className="tag w-6 rounded border border-white/20 py-0.5 text-center text-[10px] text-white/80">{key}</kbd>
                <select
                  className="input min-w-0 flex-1 py-1 text-xs"
                  value={prefs.soundHotkeys[i] ?? ''}
                  onChange={(e) => {
                    const next = [...prefs.soundHotkeys];
                    next[i] = e.target.value === '' ? null : Number(e.target.value);
                    setPref('soundHotkeys', next);
                  }}
                  aria-label={`Taste ${key}`}
                >
                  <option value="">{i < 4 ? `– (Reaktion)` : '–'}</option>
                  {SOUNDS.map((s, j) => (
                    <option key={s.file} value={j}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </Group>
    </>
  );
}

function FxGroup({ title, keys, hint }: { title: string; keys: FxKey[]; hint?: string }) {
  const [prefs] = usePrefs();
  return (
    <Group title={title} hint={hint}>
      {keys.map((k) => (
        <Toggle key={k} checked={prefs.fx[k]} onChange={(v) => setFx(k, v)} label={FX_LABELS[k].label} hint={FX_LABELS[k].hint || undefined} />
      ))}
    </Group>
  );
}

function FxTab({ game }: { game: Exclude<SettingsScope, 'all'> | null }) {
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs text-white/50">{reduced ? 'Dein System wünscht reduzierte Bewegung – Effekte bleiben deshalb aus.' : 'Schalte ab, was dich ablenkt.'}</p>
        <span className="flex gap-1">
          <button type="button" className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => setAllFx(true)}>
            Alle an
          </button>
          <button type="button" className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => setAllFx(false)}>
            Alle aus
          </button>
        </span>
      </div>
      <FxGroup title={game ? 'Darstellung' : 'Überall'} keys={FX_GENERAL} />
      {(!game || game === 'doppelkopf') && <FxGroup title="Doppelkopf" keys={FX_DOKO} />}
    </>
  );
}

function ControlsTab({ game }: { game: Exclude<SettingsScope, 'all'> | null }) {
  return (
    <>
      <p className="mb-4 px-1 text-xs text-white/50">
        Tippe auf eine Taste und drücke die neue. Entf löscht sie, Esc bricht ab. Ist die Taste schon vergeben, wird sie dort entfernt.
      </p>
      {(!game || game === 'doppelkopf') && <BindGroupBox title={game ? 'Tastatur' : 'Tastatur · Doppelkopf'} group="doppelkopf" />}
      {(!game || game === 'blackjack') && <BindGroupBox title={game ? 'Tastatur' : 'Tastatur · Blackjack'} group="blackjack" />}
      {(!game || game === 'poker' || game === 'quizpoker') && <BindGroupBox title={game ? 'Tastatur' : 'Tastatur · Poker und Quiz-Poker'} group="poker" />}
      <BindGroupBox title="Reaktionen" group="beide" hint={game ? undefined : 'In allen Spielen'} />
      <Group title="Feste Tasten">
        <KeyList items={FIXED} />
      </Group>
      {(!game || game === 'doppelkopf') && (
        <Group title="Controller" hint="Xbox-, PlayStation- oder Switch-Controller per USB oder Bluetooth. Der Browser erkennt ihn nach dem ersten Knopfdruck. Gilt immer mit der Standardbelegung.">
          <KeyList items={PAD} />
        </Group>
      )}
    </>
  );
}

function BindGroupBox({ title, group, hint }: { title: string; group: BindGroup; hint?: string }) {
  const keyOf = useKeys();
  const actions = BIND_ACTIONS.filter((a) => BINDINGS[a].group === group);
  const changed = actions.some((a) => keyOf(a).join() !== BINDINGS[a].def.join());
  return (
    <Group title={title} hint={hint}>
      {actions.map((a) => (
        <div key={a} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
          <span className="min-w-0 flex-1 text-sm text-white/75">{BINDINGS[a].label}</span>
          <span className="flex gap-1.5">
            <KeySlot action={a} slot={0} code={keyOf(a)[0]} />
            <KeySlot action={a} slot={1} code={keyOf(a)[1]} />
          </span>
        </div>
      ))}
      {changed && (
        <div className="flex justify-end px-3 py-2">
          <button type="button" className="btn-ghost tag px-2 py-1 text-[10px]" onClick={() => resetKeys(group)}>
            Standard wiederherstellen
          </button>
        </div>
      )}
    </Group>
  );
}

/** Ein Tastenplatz: Klick, dann die neue Taste drücken */
function KeySlot({ action, slot, code }: { action: BindAction; slot: number; code?: string }) {
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      // Vor allen anderen Tasten-Handlern (Dialog schließen, Spiel) abfangen
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || RESERVED_CODES.has(e.code)) return;
      if (e.code === 'Escape') setListening(false);
      else if (e.code === 'Delete' || e.code === 'Backspace') {
        if (code) assignKey(action, slot, null);
        setListening(false);
      } else {
        assignKey(action, slot, e.code);
        setListening(false);
      }
    };
    const stop = () => setListening(false);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', stop);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', stop);
    };
  }, [listening, action, slot, code]);
  const label = listening ? 'Taste …' : code ? keyLabel(code) : '+';
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => setListening((l) => !l)}
      aria-label={`${BINDINGS[action].label}: ${slot === 0 ? 'erste' : 'zweite'} Taste${code ? ` (${keyLabel(code)})` : ''} ändern`}
      className={`tag min-w-16 rounded-md border px-2 py-1 text-center text-[11px] transition-colors ${
        listening
          ? 'animate-pulse border-gold-400 bg-gold-400/15 text-gold-100'
          : code
            ? 'border-white/20 bg-black/25 text-white/85 hover:border-gold-400/60 hover:text-white'
            : 'border-dashed border-white/15 text-white/35 hover:border-white/40 hover:text-white/70'
      }`}
    >
      {label}
    </button>
  );
}

function KeyList({ items }: { items: [string[], string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-3 text-sm">
      {items.map(([keys, what]) => (
        <div key={what} className="contents">
          <dt className="flex gap-1">
            {keys.map((k) => (
              <kbd key={k} className="tag rounded border border-white/20 px-1.5 py-0.5 text-[10px] text-white/80">
                {k}
              </kbd>
            ))}
          </dt>
          <dd className="text-white/65">{what}</dd>
        </div>
      ))}
    </dl>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-white/[0.04]">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-white/20 transition peer-checked:bg-gold-400 peer-focus-visible:ring-2 peer-focus-visible:ring-gold-300
          after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-4"
      />
      <span className="text-sm">
        <span className="font-medium text-white">{label}</span>
        {hint && <span className="block text-white/55">{hint}</span>}
      </span>
    </label>
  );
}
