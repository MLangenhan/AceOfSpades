// Simulation: Vorteil der Spieler mit perfekter Basisstrategie je Regelsatz.
// Aufruf: N=3000000 npx vite-node scripts/bj-sim.ts
import { act, createTable, legalActions, placeBet, recommend, type RuleSet } from '@blackjack';
import { seeded } from '../tests/helpers';
for (const rs of (process.env.RS ?? 'freundlich,casino').split(',') as RuleSet[]) {
  const rng = seeded(rs === 'casino' ? 7 : 3);
  let s = createTable(['a'], { mode: 'local', ruleset: rs, startChips: 1e12 }, rng);
  s = { ...s, rules: { ...s.rules, maxBet: 1e9 } };
  const N = Number(process.env.N ?? 300000);
  let staked = 0, net = 0, sq = 0;
  for (let i = 0; i < N; i++) {
    s = placeBet(s, 0, 100, rng);
    while (s.phase === 'playing') {
      const h = s.seats[0].hands[s.turn!.hand];
      s = act(s, 0, recommend(h.cards, s.dealer[0], s.rules, legalActions(s, 0)));
    }
    const r = s.history[s.history.length - 1].seats[0];
    staked += 100; net += r.delta; sq += r.delta * r.delta;
    s.history = [];
  }
  const ev = net / staked, sd = Math.sqrt(sq / N) / 100 / Math.sqrt(N);
  console.log(rs, 'Spielervorteil', (ev * 100).toFixed(3) + '%', '±', (sd * 100).toFixed(3) + '%', s.seats[0].decisions);
}
