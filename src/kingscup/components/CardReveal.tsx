import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, Link2, RotateCw, Undo2 } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cardInfo, counts, drinksWith, type KcDraw, type KcGame, nameOf, nextPlayer, patchCardUi } from '../engine';
import { CardUiProvider, useUiValue } from './cardUi';
import { DiceTool } from './DiceTool';
import { Glass } from './Glass';
import { PlayerPicker } from './PlayerPicker';
import { PromptTool, SongTool, TruthTool } from './PromptTool';
import { TriviaTool } from './TriviaTool';
import { CardView } from './ui';

function useViewportHeight() {
  const [h, setH] = useState(() => (typeof window === 'undefined' ? 844 : window.innerHeight));
  useEffect(() => {
    const on = () => setH(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return h;
}

export interface CardRevealProps {
  game: KcGame;
  draw: KcDraw;
  /** Karte abschließen; ruleText ist der Text aus dem Feld auf diesem Handy */
  onDone: (ruleText: string | undefined) => void;
  onUndo: () => void;
  /** Spielstand ändern (Werkzeuge) */
  update: (fn: (g: KcGame) => KcGame) => void;
  /** Dieses Handy hat gezogen (legt die ersten Vorschläge fest) */
  actor: boolean;
  /** Kamera der ziehenden Person (online) */
  drawerTile?: ReactNode;
  /** Regeln & Buddies öffnen */
  onRules?: () => void;
}

/** Overlay der gezogenen Karte: Karte, Aufgabe, Werkzeug, „Erledigt“ */
export function CardReveal(props: CardRevealProps) {
  return (
    <CardUiProvider value={{ ui: props.game.cardUi ?? {}, update: props.update, actor: props.actor }}>
      <Reveal {...props} />
    </CardUiProvider>
  );
}

function Reveal({ game, draw, onDone, onUndo, update, drawerTile, onRules }: CardRevealProps) {
  const info = cardInfo(game, draw);
  const tool = info.tool;
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const [picked, setPicked] = useUiValue<string[]>('picked', []);
  // Regeltext: lokal tippen, gebündelt teilen (sonst ginge jeder Tastendruck an den Server)
  const shared = (game.cardUi?.rule as string | undefined) ?? '';
  const [rule, setRuleLocal] = useState(shared);
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) setRuleLocal(shared);
  }, [shared]);
  useEffect(() => {
    if (!dirty.current) return;
    const t = window.setTimeout(() => {
      dirty.current = false;
      update((g) => patchCardUi(g, { rule }));
    }, 600);
    return () => window.clearTimeout(t);
  }, [rule]); // eslint-disable-line react-hooks/exhaustive-deps
  const setRule = (v: string) => {
    dirty.current = true;
    setRuleLocal(v);
  };
  const vh = useViewportHeight();
  const heavy = tool && (tool.kind === 'trivia' || tool.kind === 'truth' || tool.kind === 'duel' || tool.kind === 'song');
  // Karte auf kleinen Bildschirmen kleiner, damit Text und Werkzeug Platz haben
  const cardW = Math.round(Math.max(110, Math.min(216, ((vh * (heavy ? 0.24 : tool ? 0.3 : 0.38)) * 240) / 336)));
  const drawerIdx = game.players.findIndex((p) => p.id === draw.by);
  const drawer = nameOf(game, draw.by);
  const isEnd = tool?.kind === 'end';
  const kingNo = tool?.kind === 'glass' ? game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'K').length : 0;
  const [glass, setGlass] = useState<0 | 1 | 2 | 3 | 'drunk'>(() => (tool?.kind === 'glass' ? (Math.max(0, kingNo - 1) as 0 | 1 | 2 | 3) : 0));
  useEffect(() => {
    if (tool?.kind !== 'glass') return;
    const t = window.setTimeout(() => setGlass(tool.drunk ? 'drunk' : (Math.min(3, kingNo) as 1 | 2 | 3)), 500);
    return () => window.clearTimeout(t);
  }, [tool, kingNo]);

  const nextName = nextPlayer(game).name;
  const activeRules = counts(game).activeRules.length;
  // Wer trinkt hier mit? Ziehende Person und Ausgewählte, jeweils mit ihren Buddies
  const alongs = [draw.by, ...picked]
    .filter((id, i, all) => all.indexOf(id) === i)
    .map((id) => [id, drinksWith(game, id)] as const)
    .filter(([, with_]) => with_.length > 0);
  const newBuddy = tool?.kind === 'buddy' && picked[0] ? picked[0] : null;
  const other = picked[0] ? nameOf(game, picked[0]) : null;

  return (
    <motion.div
      className="kc-bg-card fixed inset-0 z-50 flex justify-center"
      initial={reduce ? { opacity: 0 } : { y: '100%' }}
      animate={reduce ? { opacity: 1 } : { y: 0 }}
      transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label={`${drawer} zieht: ${info.title}`}
    >
      <div className="kc-screen flex h-full w-full max-w-[480px] flex-col transition-transform duration-500" style={{ transform: flipped ? 'rotate(180deg)' : undefined }}>
        <div className="flex h-11 shrink-0 items-center justify-between">
          <div className="flex min-w-0 items-center gap-2.5">
            {drawerTile}
            <div className="kc-label truncate text-kc-gold">{drawer} zieht</div>
          </div>
          <div className="flex shrink-0 items-center">
            {onRules && (
              <button type="button" onClick={onRules} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-medium text-kc-muted hover:text-kc-cream" aria-label="Regeln & Buddies">
                <BookOpen size={15} aria-hidden /> Regeln
                {activeRules > 0 && <span className="rounded-full bg-kc-gold px-1.5 text-[11px] leading-[18px] font-bold text-kc-900">{activeRules}</span>}
              </button>
            )}
            <button type="button" onClick={() => setFlipped((f) => !f)} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-medium text-kc-muted hover:text-kc-cream" aria-pressed={flipped}>
              <RotateCw size={15} aria-hidden /> <span className="max-[380px]:sr-only">Umdrehen</span>
            </button>
          </div>
        </div>
        {/* Mittelteil darf scrollen, der Knopf bleibt unten */}
        <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          <div className="flex justify-center pt-7 pb-5" style={{ perspective: 1000 }}>
            <motion.div
              style={{ width: cardW, height: (cardW * 336) / 240, transformStyle: 'preserve-3d', rotate: -2.5 }}
              initial={reduce ? false : { rotateY: 180 }}
              animate={{ rotateY: 0 }}
              transition={{ duration: 0.5, delay: 0.1, ease: 'easeInOut' }}
              className="relative"
            >
              <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
                <CardView
                  card={draw.card}
                  info={info}
                  width={cardW}
                  style={{ boxShadow: '0 0 0 1px rgba(226,194,117,.5), 0 0 48px rgba(226,194,117,.2), 0 20px 34px rgba(0,0,0,.5)' }}
                />
              </div>
              {!reduce && (
                <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                  <CardView back width={cardW} />
                </div>
              )}
            </motion.div>
          </div>
          <div className="kc-label text-kc-gold">{info.kicker}</div>
          <h2 className="mt-1 font-display leading-[0.9] font-black text-kc-cream uppercase" style={{ fontSize: 'clamp(34px, 11.5vw, 50px)' }}>
            {info.title}
          </h2>
          <p className="mt-2 text-[17px] leading-snug text-kc-body">{info.text}</p>

          <div className="mt-4 space-y-3">
            {tool?.kind === 'rule' && (
              <label className="block">
                <span className="kc-label text-kc-muted">Deine Regel (optional)</span>
                <input
                  value={rule}
                  onChange={(e) => setRule(e.target.value)}
                  maxLength={140}
                  placeholder="z. B. Nur mit links trinken"
                  className="mt-1.5 h-12 w-full rounded-xl border border-kc-gold/25 bg-white/[0.04] px-3.5 text-[16px] text-kc-cream placeholder:text-kc-dim focus:border-kc-gold focus:outline-none"
                />
              </label>
            )}
            {tool?.kind === 'pick' && <PlayerPicker players={game.players} exclude={draw.by} max={tool.count} value={picked} onChange={setPicked} label="Wer trinkt mit?" />}
            {tool?.kind === 'buddy' && <PlayerPicker players={game.players} exclude={draw.by} max={1} value={picked} onChange={setPicked} label="Dein Trinkbuddy" />}
            {tool?.kind === 'song' && (
              <>
                <PlayerPicker players={game.players} exclude={draw.by} max={1} value={picked} onChange={setPicked} label="Wer singt weiter?" />
                <SongTool />
              </>
            )}
            {tool?.kind === 'prompt' && <PromptTool content={tool.content} />}
            {tool?.kind === 'trivia' && <TriviaTool players={game.players} start={Math.max(0, drawerIdx)} />}
            {tool?.kind === 'duel' && (
              <>
                <PlayerPicker players={game.players} exclude={draw.by} max={1} value={picked} onChange={setPicked} label="Gegen wen?" />
                <DiceTool me={drawer} other={other} />
              </>
            )}
            {tool?.kind === 'truth' && (
              <>
                <PlayerPicker players={game.players} exclude={draw.by} max={1} value={picked} onChange={setPicked} label="Wen fragst du?" />
                <TruthTool />
              </>
            )}
            {tool?.kind === 'left' && (
              <div className="kc-panel px-4 py-3 text-[16px] text-kc-body">
                Links von dir: <span className="font-semibold text-kc-cream">{game.players[(drawerIdx + 1) % game.players.length]?.name}</span>
              </div>
            )}
            {(alongs.length > 0 || newBuddy) && (
              <div className="rounded-2xl border border-kc-drink/30 bg-kc-drink/[0.07] px-3.5 py-2.5 text-[14px] leading-snug text-kc-body">
                <div className="kc-label mb-1 flex items-center gap-1.5 text-[10px] text-kc-drink">
                  <Link2 size={12} aria-hidden /> Trinkbuddies
                </div>
                {alongs.map(([id, with_]) => (
                  <div key={id}>
                    Trinkt <span className="font-semibold text-kc-cream">{nameOf(game, id)}</span>, trinken mit:{' '}
                    <span className="font-semibold text-kc-cream">{with_.map((w) => nameOf(game, w)).join(', ')}</span>
                  </div>
                ))}
                {newBuddy && (
                  <div>
                    Ab jetzt: trinkt <span className="font-semibold text-kc-cream">{drawer}</span>, trinkt{' '}
                    <span className="font-semibold text-kc-cream">{nameOf(game, newBuddy)}</span> mit.
                  </div>
                )}
              </div>
            )}
            {tool?.kind === 'glass' && (
              <div className="flex justify-center">
                <Glass level={glass} width={64} />
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0 pt-2">
          <button type="button" onClick={() => onDone(tool?.kind === 'rule' ? rule : undefined)} className="kc-btn-primary">
            <span className="truncate">{isEnd ? 'Zum Ergebnis' : `Erledigt · weiter an ${nextName}`}</span>
          </button>
          <button type="button" onClick={onUndo} className="mx-auto mt-1 flex h-11 items-center gap-1.5 px-3 text-[13px] text-kc-muted hover:text-kc-cream">
            <Undo2 size={14} aria-hidden /> Letzte Karte zurücklegen
          </button>
        </div>
      </div>
    </motion.div>
  );
}
