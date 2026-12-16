// Headless run simulator for balance checks. Drives the real CombatEngine with a seeded
// RNG, instant pacing and a scripted player, so results are reproducible per seed.
import { BOSS_NODE, CombatEngine } from './engine';
import { seededRng } from './rng';
import type { AbilityKind, RewardId } from './types';

export type EventChoice = 'brazier' | 'rations' | 'reliquary';
export type PolicyName = 'greedy' | 'basic';

/** Spoils the scripted player prefers, best first. */
const REWARD_PRIORITY: RewardId[] = ['whetstone', 'bulwark', 'dressing', 'knucklebone', 'thornwreath', 'hook', 'wick', 'ember', 'veil', 'salts', 'oil'];

export interface RunResult {
  seed: number;
  outcome: 'victory' | 'defeat' | 'stalled';
  /** Stop reached when the run ended: 1 is the first battle, BOSS_NODE the boss. */
  node: number;
  firstBattleRounds: number;
  bossRounds: number;
  heroesAlive: number;
  partyHpRatio: number;
  torchlight: number;
}

export interface SimOptions {
  eventChoice: EventChoice;
  policy?: PolicyName;
  /** Safety cap on player decisions before a run counts as stalled. */
  maxDecisions?: number;
}

const instant = () => Promise.resolve();
// Prefer setImmediate (Node) so pending engine microtasks drain without the 1 ms timer clamp.
const nextTick =
  (globalThis as { setImmediate?: (cb: () => void) => void }).setImmediate ?? ((cb: () => void) => setTimeout(cb, 0));
const flush = () => new Promise<void>((r) => nextTick(r));

/** Picks the ability for the active hero. Greedy: Ultimate, then Skill, then Basic. */
function chooseKind(engine: CombatEngine, policy: PolicyName): AbilityKind {
  const hero = engine.activeHero;
  if (!hero || policy === 'basic') return 'basic';
  if (hero.ultimateCooldown === 0) return 'ultimate';
  if (hero.skillCooldown === 0) return 'skill';
  return 'basic';
}

/** Single-enemy abilities focus the living foe with the least health. */
function chooseTarget(engine: CombatEngine) {
  if (engine.selectedAbility?.targetScope !== 'singleEnemy') return;
  const weakest = engine.enemies
    .filter((e) => e.currentHP > 0)
    .sort((a, b) => a.currentHP - b.currentHP)[0];
  if (weakest && weakest.id !== engine.selectedTargetId) engine.tapUnit(weakest.id);
}

export async function simulateRun(seed: number, options: SimOptions): Promise<RunResult> {
  const policy = options.policy ?? 'greedy';
  const maxDecisions = options.maxDecisions ?? 2000;
  const engine = new CombatEngine({ rng: seededRng(seed), delay: instant });
  engine.startNewRun();

  let firstBattleRounds = 0;
  let decisions = 0;
  let outcome: RunResult['outcome'] = 'stalled';

  while (decisions < maxDecisions) {
    await flush();
    if (engine.screen === 'victory' || engine.screen === 'defeat') {
      outcome = engine.screen;
      break;
    }
    if (engine.screen === 'shrine') {
      engine.chooseShrine(options.eventChoice);
      engine.continueFromShrine();
      continue;
    }
    if (engine.screen === 'reward') {
      if (firstBattleRounds === 0) firstBattleRounds = engine.roundNumber;
      const pick = REWARD_PRIORITY.find((id) => engine.rewardOffers.includes(id)) ?? engine.rewardOffers[0];
      engine.chooseReward(pick);
      engine.continueFromReward();
      continue;
    }
    if (!engine.isPlayerTurn) continue;
    decisions += 1;
    engine.selectAbility(chooseKind(engine, policy), false);
    chooseTarget(engine);
    await engine.confirmSelectedAbility();
  }

  const heroes = engine.heroes;
  const onBoss = engine.currentNodeIndex === BOSS_NODE;
  return {
    seed,
    outcome,
    node: engine.currentNodeIndex,
    // Recorded at the first spoils; a run that fell in the first battle is still on it.
    firstBattleRounds: firstBattleRounds || engine.roundNumber,
    bossRounds: onBoss ? engine.roundNumber : 0,
    heroesAlive: heroes.filter((h) => h.currentHP > 0).length,
    partyHpRatio: heroes.reduce((s, h) => s + h.currentHP, 0) / heroes.reduce((s, h) => s + h.maxHP, 0),
    torchlight: engine.torchlight
  };
}

export interface SimSummary {
  eventChoice: EventChoice;
  runs: number;
  winRate: number;
  stalled: number;
  avgFirstBattleRounds: number;
  avgBossRounds: number;
  avgHeroesAlive: number;
  avgPartyHp: number;
}

export function summarize(eventChoice: EventChoice, results: RunResult[]): SimSummary {
  const avg = (f: (r: RunResult) => number, rs = results) => (rs.length ? rs.reduce((s, r) => s + f(r), 0) / rs.length : 0);
  const wins = results.filter((r) => r.outcome === 'victory');
  const reachedBoss = results.filter((r) => r.node === BOSS_NODE);
  return {
    eventChoice,
    runs: results.length,
    winRate: results.length ? wins.length / results.length : 0,
    stalled: results.filter((r) => r.outcome === 'stalled').length,
    avgFirstBattleRounds: avg((r) => r.firstBattleRounds),
    avgBossRounds: avg((r) => r.bossRounds, reachedBoss),
    avgHeroesAlive: avg((r) => r.heroesAlive, wins),
    avgPartyHp: avg((r) => r.partyHpRatio, wins)
  };
}
