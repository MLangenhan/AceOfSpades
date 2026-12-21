import { motion, useReducedMotion } from 'motion/react';
import { RotateCw, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cardInfo, type FinishInput, type KcDraw, type KcGame, nameOf, nextPlayer } from '../engine';
import { DiceTool } from './DiceTool';
import { Glass } from './Glass';
import { PlayerPicker } from './PlayerPicker';
import { PromptTool, SongTool, type Suggest, TruthTool } from './PromptTool';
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

/** Overlay der gezogenen Karte: Karte, Aufgabe, Werkzeug, „Erledigt“ */
export function CardReveal({
  game,
  draw,
  onDone,
  onUndo,
  suggest,
}: {
  game: KcGame;
  draw: KcDraw;
  onDone: (input: FinishInput) => void;
  onUndo: () => void;
  suggest: Suggest;
}) {
  const info = cardInfo(game, draw);
  const tool = info.tool;
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [rule, setRule] = useState('');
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
          <div className="kc-label truncate text-kc-gold">{drawer} zieht</div>
          <button type="button" onClick={() => setFlipped((f) => !f)} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-medium text-kc-muted hover:text-kc-cream" aria-pressed={flipped}>
            <RotateCw size={15} aria-hidden /> Umdrehen
          </button>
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
                <SongTool suggest={suggest} />
              </>
            )}
            {tool?.kind === 'prompt' && <PromptTool content={tool.content} suggest={suggest} />}
            {tool?.kind === 'trivia' && <TriviaTool players={game.players} start={Math.max(0, drawerIdx)} suggest={suggest} />}
            {tool?.kind === 'duel' && (
              <>
                <PlayerPicker players={game.players} exclude={draw.by} max={1} value={picked} onChange={setPicked} label="Gegen wen?" />
                <DiceTool me={drawer} other={other} />
              </>
            )}
            {tool?.kind === 'truth' && (
              <>
                <PlayerPicker players={game.players} exclude={draw.by} max={1} value={picked} onChange={setPicked} label="Wen fragst du?" />
                <TruthTool suggest={suggest} />
              </>
            )}
            {tool?.kind === 'left' && (
              <div className="kc-panel px-4 py-3 text-[16px] text-kc-body">
                Links von dir: <span className="font-semibold text-kc-cream">{game.players[(drawerIdx + 1) % game.players.length]?.name}</span>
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
          <button type="button" onClick={() => onDone({ picked, ruleText: rule })} className="kc-btn-primary">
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
