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

const POLICIES: readonly PolicyName[] = ['greedy', 'basic'];
const CHOICES: readonly EventChoice[] = ['brazier', 'rations', 'reliquary'];

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const runs = Number(values.runs);
const firstSeed = Number(values.seed);
if (!Number.isInteger(runs) || runs < 1) fail(`--runs must be a whole number of at least 1, not "${values.runs}".`);
if (!Number.isInteger(firstSeed) || firstSeed < 0) fail(`--seed must be a whole number, not "${values.seed}".`);
if (!POLICIES.includes(values.policy as PolicyName)) fail(`--policy must be ${POLICIES.join(' or ')}, not "${values.policy}".`);
if (values.choice !== undefined && !CHOICES.includes(values.choice as EventChoice)) {
  fail(`--choice must be ${CHOICES.join(', ')}, not "${values.choice}".`);
}
const policy = values.policy as PolicyName;
const choices: EventChoice[] = values.choice ? [values.choice as EventChoice] : [...CHOICES];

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
