import { allRules, buddyChains, type KcGame, nameOf } from '../engine';
import { referenceList } from '../rules';
import { Sheet } from './Sheet';
import { BuddyNet } from './TableBar';
import { CardView } from './ui';

export function BuddyChains({ game }: { game: KcGame }) {
  const chains = buddyChains(game);
  if (!chains.length) return <p className="text-[14px] text-kc-dim">Noch keine Trinkbuddies. Die Acht macht welche.</p>;
  return (
    <ul className="space-y-1.5">
      {chains.map((c, i) => (
        <li key={i} className="text-[15px] text-kc-cream">
          {c.map((id, j) => (
            <span key={id}>
              {j > 0 && <span className="px-1.5 text-kc-gold">→</span>}
              {nameOf(game, id)}
            </span>
          ))}
        </li>
      ))}
      <li className="pt-1 text-[12px] text-kc-dim">Trinkt jemand, trinken alle rechts davon mit.</li>
    </ul>
  );
}

/** Regeln & Buddies: aktive Regeln, Trinkbuddy-Ketten, Kurzreferenz aller Karten */
export function RulesSheet({ game, open, onClose }: { game: KcGame; open: boolean; onClose: () => void }) {
  const rules = allRules(game);
  const aceCards = game.drawn.filter((d) => d.card.kind === 'std' && d.card.rank === 'A').map((d) => d.card);
  const extras = [...new Set(game.ring.filter((c) => c.kind === 'extra').map((c) => (c.kind === 'extra' ? c.extraId : '')))];
  return (
    <Sheet open={open} onClose={onClose} title="Regeln & Buddies">
      <section className="mt-2">
        <h3 className="kc-label mb-2 text-kc-gold">Aktive Regeln</h3>
        {rules.length === 0 && <p className="text-[14px] text-kc-dim">Noch keine Regel. Das nächste Ass darf eine aufstellen.</p>}
        <ul className="space-y-2">
          {rules.map((r) => (
            <li key={r.ace} className={`flex items-center gap-3 rounded-xl border border-kc-gold/15 bg-white/[0.03] p-2.5 ${r.superseded ? 'opacity-50' : ''}`}>
              <CardView card={aceCards[r.ace - 1]} width={30} />
              <div className="min-w-0">
                <div className="kc-label text-[10px] text-kc-muted">
                  Ass {r.ace} · {nameOf(game, r.by)}
                  {r.superseded && ' · abgelöst'}
                </div>
                <div className={`text-[15px] text-kc-cream ${r.superseded ? 'line-through' : ''}`}>{r.text}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-6">
        <h3 className="kc-label mb-2 text-kc-gold">Trinkbuddies</h3>
        {game.buddies.length > 0 && (
          <div className="mb-3">
            <BuddyNet game={game} />
          </div>
        )}
        <BuddyChains game={game} />
      </section>
      <section className="mt-6">
        <h3 className="kc-label mb-2 text-kc-gold">Alle Karten</h3>
        <dl className="divide-y divide-white/[0.06]">
          {referenceList(game.aceMode, extras).map((r) => (
            <div key={r.key} className="py-2">
              <dt className="text-[14px] font-semibold text-kc-cream">
                <span className="kc-label mr-2 text-[10px] text-kc-gold">{r.label}</span>
                {r.title}
              </dt>
              <dd className="text-[13px] leading-snug text-kc-muted">{r.text}</dd>
            </div>
          ))}
          {game.customs.length > 0 &&
            game.customs.map((c) => (
              <div key={c.id} className="py-2">
                <dt className="text-[14px] font-semibold text-kc-cream">
                  <span className="kc-label mr-2 text-[10px] text-kc-gold">Eigene</span>
                  {c.title}
                </dt>
                <dd className="text-[13px] leading-snug text-kc-muted">{c.text}</dd>
              </div>
            ))}
        </dl>
      </section>
    </Sheet>
  );
}
