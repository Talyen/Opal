// Usage: npm run sim -- [--runs 500] [--seed 1] [--policy greedy|basic] [--choice brazier|rations|reliquary]
import { parseArgs } from 'node:util';
import { type EventChoice, type PolicyName, simulateRun, summarize } from '../src/sim';

const { values } = parseArgs({
  options: {
    runs: { type: 'string', default: '500' },
    seed: { type: 'string', default: '1' },
    policy: { type: 'string', default: 'greedy' },
    choice: { type: 'string' }
  }
});

const runs = Number(values.runs);
const firstSeed = Number(values.seed);
const policy = values.policy as PolicyName;
const choices: EventChoice[] = values.choice ? [values.choice as EventChoice] : ['brazier', 'rations', 'reliquary'];

const rows = [];
for (const eventChoice of choices) {
  const results = [];
  for (let i = 0; i < runs; i++) results.push(await simulateRun(firstSeed + i, { eventChoice, policy }));
  const s = summarize(eventChoice, results);
  rows.push({
    event: s.eventChoice,
    runs: s.runs,
    'win %': (s.winRate * 100).toFixed(1),
    stalled: s.stalled,
    'battle 1 rounds': s.avgFirstBattleRounds.toFixed(1),
    'boss rounds': s.avgBossRounds.toFixed(1),
    'heroes alive (wins)': s.avgHeroesAlive.toFixed(2),
    'party HP (wins)': `${(s.avgPartyHp * 100).toFixed(0)}%`
  });
}
console.log(`policy=${policy} seeds ${firstSeed}..${firstSeed + runs - 1}`);
console.table(rows);
