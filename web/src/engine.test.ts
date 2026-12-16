import { REWARDS } from './rewards';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOSS_NODE, CombatEngine, getEffectiveSanityTier, outgoingDamage, RUN_PATH, SHRINE_NODE, TORCH_MAX } from './engine';
import type { AbilityKind, Combatant, EnemyTargeting } from './types';

// Math.random is pinned to 0.5: the Bodyguard draws "strike" aggro, Resolve checks fail, and
// random single targets land on the middle living hero. Hero damage has no variance.

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function setup(node?: number): CombatEngine {
  const engine = new CombatEngine();
  engine.startNewRun();
  if (node) engine.startNode(node);
  return engine;
}

const unit = (engine: CombatEngine, id: string): Combatant => engine.unitById(id)!;

/**
 * Steer an enemy's next move through its cooldowns, as play would: a ready Ultimate always fires,
 * and with Math.random pinned to 0.5 a ready Skill beats the Basic.
 */
function forceKind(e: Combatant, kind: AbilityKind) {
  e.ultimateCooldown = kind === 'ultimate' ? 0 : 99;
  e.skillCooldown = kind === 'skill' ? 0 : 99;
}

/** Records which kind each of an enemy's actions used, read from the cooldown it just spent. */
function recordKinds(engine: CombatEngine, enemy: Combatant) {
  const kinds: AbilityKind[] = [];
  let lastEvent = -1;
  engine.subscribe(() => {
    const ev = engine.latestAnimationEvent;
    if (!ev || ev.id === lastEvent || ev.actorId !== enemy.id || ev.tick) return;
    lastEvent = ev.id;
    const cd = (k: AbilityKind) => enemy.abilities.find((a) => a.kind === k)?.cooldownTurns ?? 0;
    kinds.push(
      enemy.ultimateCooldown === cd('ultimate') - (enemy.isBoss && enemy.bossPhaseTwo ? 1 : 0) ? 'ultimate'
        : enemy.skillCooldown === cd('skill') ? 'skill' : 'basic'
    );
  });
  return kinds;
}

/** Point an enemy's next action at its Basic, reshaped to deal `damage` Physical damage. */
function forceBasic(
  e: Combatant,
  damage: number,
  { drain = 0, area = false, targeting = 'guarded' }: { drain?: number; area?: boolean; targeting?: EnemyTargeting } = {}
) {
  const basic = e.abilities.find((a) => a.kind === 'basic')!;
  basic.effects = [{ type: 'damage', amount: damage, damageType: 'physical', ...(drain ? { sanityDrain: drain } : {}) }];
  basic.targetScope = area ? 'allEnemies' : 'singleEnemy';
  e.targeting = targeting;
  forceKind(e, 'basic');
}

async function castAndFinish(engine: CombatEngine) {
  const p = engine.confirmSelectedAbility();
  await vi.runAllTimersAsync();
  await p;
}

/** Cast the selected ability, then hand the next turn to `nextIds` in order. */
async function castThen(engine: CombatEngine, ...nextIds: string[]) {
  engine.turnQueue = nextIds;
  await castAndFinish(engine);
}

/** Make enemies unkillable and slowest so only hero turns run between rounds. */
function freezeEnemies(engine: CombatEngine) {
  for (const e of engine.enemies) {
    e.speed = 1;
    e.maxHP = 9999;
    e.currentHP = 9999;
  }
}

const totalHP = (units: Combatant[]) => units.reduce((s, u) => s + u.currentHP, 0);

describe('stat helpers', () => {
  it('derives the sanity tier from Sanity and Resolve', () => {
    const [duelist] = setup().heroes;
    duelist.sanity = 6;
    expect(getEffectiveSanityTier(duelist)).toBe('lucid');
    duelist.sanity = 5;
    expect(getEffectiveSanityTier(duelist)).toBe('frayed');
    duelist.resolveState = 'virtuous';
    expect(getEffectiveSanityTier(duelist)).toBe('virtuous');
    duelist.sanity = 10;
    duelist.resolveState = 'afflicted';
    expect(getEffectiveSanityTier(duelist)).toBe('afflicted');
  });

  it('adds 1 damage while Stalwart or Wrathful, and Forge only to Physical and Stun', () => {
    const duelist = setup().heroes[0];
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.sanity = 1;
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.resolveState = 'virtuous';
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(3);
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'paranoid';
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.affliction = 'wrathful';
    duelist.status.forge = 2;
    expect(outgoingDamage(duelist, 2, 'stun')).toBe(5);
    expect(outgoingDamage(duelist, 2, 'bleed')).toBe(3);
  });
});

describe('run flow', () => {
  it('starts a run with 3 heroes, 3 enemies, ready skills, and locked Turn 1 ultimates', () => {
    const engine = setup();

    expect(engine.screen).toBe('battle');
    expect(engine.heroes).toHaveLength(3);
    expect(engine.enemies).toHaveLength(3);
    expect(engine.isPlayerTurn).toBe(true);
    // Duelist is fastest (126 speed)
    expect(engine.activeHero?.id).toBe('hero_duelist');
    for (const u of engine.allUnits) {
      expect(u.abilities.map((a) => a.kind)).toEqual(['basic', 'skill', 'ultimate']);
      expect(u.ultimateCooldown).toBeGreaterThanOrEqual(1);
    }
    for (const h of engine.heroes) expect(h.skillCooldown).toBe(0);
    engine.selectAbility('ultimate', false);
    expect(engine.selectedAbilityKind).toBe('basic');
  });

  it('enforces skill cooldowns for heroes and ticks cooldowns across turns', async () => {
    const engine = setup();
    const duelist = engine.activeHero!;
    freezeEnemies(engine);
    engine.heroes.forEach((h) => { if (h !== duelist) h.speed = 1; });

    // Skill starts ready and goes on 2-turn cooldown after cast
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
    await castThen(engine, duelist.id);
    expect(duelist.skillCooldown).toBe(2);

    // Round 2: cooldown ticks 2 -> 1, still blocked from both selection and confirmation
    await castThen(engine);
    expect(duelist.skillCooldown).toBe(1);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('basic');

    // Round 3: cooldown ticks 1 -> 0, ready again
    await castThen(engine);
    expect(duelist.skillCooldown).toBe(0);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
  });

  it('ignores a second confirmation while the first cast is still resolving', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];
    const hp = stalker.currentHP;
    engine.turnQueue = ['hero_crimson'];

    const first = engine.confirmSelectedAbility();
    expect(engine.isPlayerTurn).toBe(false);
    const second = engine.confirmSelectedAbility();
    await vi.runAllTimersAsync();
    await Promise.all([first, second]);

    expect(hp - stalker.currentHP).toBe(2);
    expect(engine.activeHero?.id).toBe('hero_crimson');
  });

  it('ends a round by dimming the lantern 1 Torch (never below 1) and rebuilding the queue', async () => {
    const engine = setup();
    freezeEnemies(engine);
    expect(engine.torchlight).toBe(8);

    await castThen(engine);

    expect(engine.roundNumber).toBe(2);
    expect(engine.stats.totalRounds).toBe(2);
    expect(engine.torchlight).toBe(7);
    engine.torchlight = 1;
    await castThen(engine);
    expect(engine.torchlight).toBe(1);
    expect(engine.activeHero?.id).toBe('hero_duelist');
    expect(engine.turnQueue.slice(0, 2)).toEqual(['hero_crimson', 'hero_bodyguard']);
    expect(engine.turnQueue).toHaveLength(5);
  });

  it('skips fallen units in the turn queue and the six-slot turn rail', async () => {
    const engine = setup();
    unit(engine, 'hero_crimson').currentHP = 0;

    const rail = engine.turnOrderPreview;
    expect(rail).toHaveLength(6);
    expect(rail[0]).toBe('hero_duelist');
    expect(rail).not.toContain('hero_crimson');

    const stalker = unit(engine, 'enemy_stalker');
    forceBasic(stalker, 1);
    await castThen(engine, 'hero_crimson', stalker.id, 'hero_bodyguard');
    expect(engine.activeHero?.id).toBe('hero_bodyguard');
  });

  it('moves from a cleared first encounter to spoils, then on to the next battle', async () => {
    const engine = setup();
    const [stalker, ...rest] = engine.enemies;
    for (const e of rest) e.currentHP = 0;
    stalker.currentHP = 1;

    await castAndFinish(engine);

    expect(engine.screen).toBe('reward');
    expect(engine.currentNodeIndex).toBe(2);
    expect(engine.stats.battlesWon).toBe(1);
    expect(engine.rewardOffers).toHaveLength(3);
    expect(new Set(engine.rewardOffers).size).toBe(3);
    engine.continueFromReward();
    expect(engine.screen).toBe('battle');
    expect(engine.enemies.map((e) => e.id)).toEqual(['enemy_stalker', 'enemy_acolyte', 'enemy_stalker_b']);
  });

  it('walks a seven-stop path: three battles, two spoils, the Shrine and the boss', () => {
    expect(RUN_PATH.map((s) => s.kind)).toEqual(['battle', 'reward', 'battle', 'shrine', 'battle', 'reward', 'boss']);
    expect(SHRINE_NODE).toBe(4);
    expect(BOSS_NODE).toBe(7);
  });

  it('declares Victory when the boss encounter is cleared', async () => {
    const engine = setup(BOSS_NODE);
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    engine.selectedTargetId = engine.enemies[0].id;

    await castAndFinish(engine);

    expect(engine.screen).toBe('victory');
    expect(engine.stats.totalDamageDealt).toBeGreaterThan(0);
  });

  it('declares Defeat when the last hero falls', async () => {
    const engine = setup();
    unit(engine, 'hero_crimson').currentHP = 0;
    unit(engine, 'hero_bodyguard').currentHP = 0;
    const duelist = engine.activeHero!;
    duelist.currentHP = 1;
    const stalker = unit(engine, 'enemy_stalker');
    stalker.currentHP = 9999;
    forceBasic(stalker, 20);

    await castThen(engine, stalker.id);

    expect(duelist.currentHP).toBe(0);
    expect(engine.screen).toBe('defeat');
    expect(engine.activeHero).toBeNull();
  });

  it('cancels the previous run when restarted mid enemy turn', async () => {
    const engine = setup();
    const stalker = unit(engine, 'enemy_stalker');
    forceBasic(stalker, 50);
    engine.turnQueue = [stalker.id];

    const p = engine.confirmSelectedAbility();
    // The hero cast resolves (740 ms) and the Stalker winds up (320 ms) but has not struck.
    await vi.advanceTimersByTimeAsync(800);
    expect(engine.activeActionActorId).toBe(stalker.id);

    engine.startNewRun();
    await vi.runAllTimersAsync();
    await p;

    expect(engine.screen).toBe('battle');
    expect(engine.roundNumber).toBe(1);
    expect(engine.activeHero?.id).toBe('hero_duelist');
    expect(engine.isPlayerTurn).toBe(true);
    expect(engine.activeActionActorId).toBeNull();
    for (const u of engine.allUnits) expect(u.currentHP).toBe(u.maxHP);
  });

  it('cancels the battle when returning to the title mid enemy turn', async () => {
    const engine = setup();
    const stalker = unit(engine, 'enemy_stalker');
    forceBasic(stalker, 50);
    for (const e of engine.enemies) if (e !== stalker) e.currentHP = 0;
    engine.turnQueue = [stalker.id];

    const p = engine.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(800);
    expect(engine.activeActionActorId).toBe(stalker.id);
    // Thorns would kill the Stalker after its blow and move the stale run on to the spoils.
    unit(engine, 'hero_bodyguard').status.thorns = 99;

    engine.returnToTitle();
    await vi.runAllTimersAsync();
    await p;

    expect(engine.screen).toBe('title');
    expect(engine.isPlayerTurn).toBe(false);
    expect(engine.currentNodeIndex).toBe(1);
    for (const h of engine.heroes) expect(h.currentHP).toBe(h.maxHP);
  });

  it('counts the first round of every battle in the run total', async () => {
    const engine = setup();
    expect(engine.stats.totalRounds).toBe(1);
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    engine.continueFromReward();
    expect(engine.stats.totalRounds).toBe(2);
  });

  it('gives no hero the turn outside battle, so nothing can be cast from the spoils', async () => {
    const engine = setup();
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    expect(engine.screen).toBe('reward');
    expect(engine.isPlayerTurn).toBe(false);

    await castAndFinish(engine);
    expect(engine.screen).toBe('reward');
    expect(engine.currentNodeIndex).toBe(2);
  });

  it('cancels a pending Resolve banner when the run restarts', async () => {
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    forceBasic(acolyte, 1, { drain: 2, area: true });
    engine.heroes[0].sanity = 1;
    engine.turnQueue = [acolyte.id];

    const p = engine.confirmSelectedAbility();
    // Hero cast 740 + enemy wind-up 320 + enemy animation 800: the Resolve banner is up.
    await vi.advanceTimersByTimeAsync(1900);
    expect(engine.activeResolveEvent).not.toBeNull();

    engine.startNewRun();
    await vi.runAllTimersAsync();
    await p;

    expect(engine.activeResolveEvent).toBeNull();
    expect(engine.isPlayerTurn).toBe(true);
    expect(engine.heroes[0].resolveState).toBe('none');
  });
});

describe('targeting', () => {
  it('cycles single targets with wraparound and skips fallen foes', () => {
    const engine = setup();
    const [stalker, wraith, acolyte] = engine.enemies;
    wraith.currentHP = 0;
    expect(engine.selectedTargetId).toBe(stalker.id);

    engine.cycleTarget(1);
    expect(engine.selectedTargetId).toBe(acolyte.id);
    engine.cycleTarget(1);
    expect(engine.selectedTargetId).toBe(stalker.id);
    engine.cycleTarget(-1);
    expect(engine.selectedTargetId).toBe(acolyte.id);
  });

  it('cycles from the target on show when the selection is stale', () => {
    const engine = setup();
    const [duelist, crimson, bodyguard] = engine.heroes;
    // The Duelist's Riposte targets herself; give her an ally ability instead.
    duelist.abilities.find((a) => a.kind === 'skill')!.targetScope = 'singleAlly';
    crimson.currentHP = 2;
    engine.selectAbility('skill', false);
    // A selection left over from an enemy ability falls back to the most wounded ally.
    engine.selectedTargetId = 'enemy_stalker';
    expect([...engine.highlightedTargetIds]).toEqual([crimson.id]);

    engine.cycleTarget(1);
    expect(engine.selectedTargetId).toBe(bodyguard.id);
  });

  it('keeps a chosen foe across ability switches and centres area abilities on the middle foe', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    engine.tapUnit(engine.enemies[2].id);
    engine.selectAbility('skill', false);
    expect(engine.highlightedTargetIds.size).toBe(3);
    expect(engine.primaryTargetEnemyId).toBe(engine.enemies[1].id);

    engine.enemies[1].currentHP = 0;
    expect(engine.primaryTargetEnemyId).toBe(engine.enemies[0].id);
  });

  it('defaults ally abilities to the most wounded ally by share of max health', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, bodyguard.id);

    bodyguard.currentHP = 9; // 56%
    crimson.currentHP = 5; // 45%
    engine.selectAbility('skill', false);
    expect([...engine.highlightedTargetIds]).toEqual([crimson.id]);
  });

  it('retargets on tapping a valid target and inspects on tapping anything else', () => {
    const engine = setup();
    const [stalker, wraith] = engine.enemies;

    engine.tapUnit(wraith.id);
    expect(engine.selectedTargetId).toBe(wraith.id);
    expect(engine.inspectedUnitId).toBeNull();

    // Tapping the current target, or an ally during a foe-targeted ability, toggles inspection.
    engine.tapUnit(wraith.id);
    expect(engine.inspectedUnitId).toBe(wraith.id);
    engine.tapUnit(wraith.id);
    expect(engine.inspectedUnitId).toBeNull();
    engine.tapUnit('hero_crimson');
    expect(engine.inspectedUnitId).toBe('hero_crimson');
    expect(engine.selectedTargetId).toBe(wraith.id);

    // Fallen units cannot be tapped.
    stalker.currentHP = 0;
    engine.tapUnit(stalker.id);
    expect(engine.selectedTargetId).toBe(wraith.id);
  });

  it('allows inspection but no targeting outside the player turn', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];
    engine.turnQueue = [stalker.id];
    const p = engine.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(100);

    engine.tapUnit(engine.enemies[2].id);
    expect(engine.inspectedUnitId).toBe(engine.enemies[2].id);
    expect(engine.selectedTargetId).toBe(stalker.id);
    expect(engine.targetPreviews.size).toBe(0);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('basic');

    await vi.runAllTimersAsync();
    await p;
  });
});

describe('hero abilities', () => {
  it('matches Lunge preview and result, and adds the Crown\'s Forge to both', async () => {
    for (const relic of [false, true]) {
      const engine = setup();
      if (relic) {
        engine.relics = [{ id: 'crown_gilded_thorns', name: 'Crown', description: '' }];
        engine.startNode(1);
      }
      const stalker = engine.enemies[0];
      const expected = relic ? 3 : 2;
      expect(engine.targetPreviews.get(stalker.id)?.predictedDamage).toBe(expected);

      await castThen(engine, 'hero_crimson');
      expect(stalker.maxHP - stalker.currentHP).toBe(expected);
      expect(engine.latestAnimationEvent?.floatingTexts[0]).toMatchObject({ text: `${expected}`, isLarge: false });
    }
  });

  it('previews the selected ability against another target without retargeting', () => {
    const engine = setup();
    const [stalker, acolyte] = engine.enemies;
    acolyte.shield = 1;
    expect(engine.selectedTargetId).toBe(stalker.id);
    expect(engine.previewAgainst(acolyte.id)).toMatchObject({ predictedDamage: 2, blockSpent: 1 });
    expect(engine.selectedTargetId).toBe(stalker.id);
    expect(acolyte.shield).toBe(1);
    // Already the target, a hero for an enemy ability, or an ability with no single target.
    expect(engine.previewAgainst(stalker.id)).toBeNull();
    expect(engine.previewAgainst('hero_crimson')).toBeNull();
    engine.selectAbility('skill', false);
    expect(engine.previewAgainst(acolyte.id)).toBeNull();
  });

  it('heals Crimson with Siphon Leech, half the damage rounded', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    crimson.currentHP = 5;
    const stalker = engine.enemies[0];
    const stalkerHP = stalker.currentHP;
    expect(engine.targetPreviews.get(crimson.id)?.predictedHeal).toBe(2);
    await castThen(engine, 'hero_bodyguard');
    expect(stalkerHP - stalker.currentHP).toBe(3);
    expect(crimson.currentHP).toBe(7);
  });

  it('charges Tithe in blood, never below 1 Health, and Bleeds every enemy', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    engine.selectAbility('skill', false);
    expect(engine.targetPreviews.get(crimson.id)?.selfCost).toBe(2);
    expect(engine.highlightedTargetIds.size).toBe(3);
    for (const e of engine.enemies) expect(engine.targetPreviews.get(e.id)?.predictedDamage).toBe(2);

    crimson.currentHP = 2;
    expect(engine.targetPreviews.get(crimson.id)?.selfCost).toBe(1);
    const before = engine.enemies.map((e) => e.currentHP);
    await castThen(engine, 'hero_bodyguard');
    expect(crimson.currentHP).toBe(1);
    engine.enemies.forEach((e, i) => {
      expect(before[i] - e.currentHP).toBe(2);
      expect(e.status.bleed).toBe(2);
    });
  });

  it('ticks Bleed once at the enemy\'s turn start, which can kill it before it acts', async () => {
    const engine = setup();
    const [stalker, acolyte] = engine.enemies;
    stalker.status.bleed = 3;
    acolyte.status.bleed = 2;
    acolyte.currentHP = 2;
    const heroHP = totalHP(engine.heroes);

    await castThen(engine, stalker.id, acolyte.id, 'hero_crimson');
    // Lunge 2, then the Stalker bleeds 3 and still acts.
    expect(stalker.maxHP - stalker.currentHP).toBe(5);
    expect(stalker.status.bleed).toBe(0);
    expect(acolyte.currentHP).toBe(0);
    // The Stalker's opening Rend still lands; the Acolyte never acts.
    expect(totalHP(engine.heroes)).toBe(heroHP - 2);
    expect(engine.activeHero?.id).toBe('hero_crimson');
  });

  it('detonates every enemy\'s Bleed with Sever, after its own Bleed damage lands', async () => {
    const engine = setup();
    const duelist = engine.activeHero!;
    const [stalker, acolyte] = engine.enemies;
    stalker.status.bleed = 3;
    duelist.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    expect(engine.highlightedTargetIds.size).toBe(3);
    expect(engine.targetPreviews.get(stalker.id)?.predictedDamage).toBe(7);
    expect(engine.targetPreviews.get(acolyte.id)?.predictedDamage).toBe(4);

    await castThen(engine, 'hero_crimson');
    expect(stalker.maxHP - stalker.currentHP).toBe(7);
    expect(acolyte.maxHP - acolyte.currentHP).toBe(4);
    for (const e of engine.enemies) expect(e.status.bleed).toBe(0);
  });

  it('shares Communion Leech with every living hero but not the fallen', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    for (const h of engine.heroes) h.currentHP = 3;
    unit(engine, 'hero_duelist').currentHP = 0;
    crimson.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    // 3 Bleed damage to each of 3 enemies: 9, half rounded is 5.
    expect(engine.targetPreviews.get(crimson.id)?.predictedHeal).toBe(5);
    await castThen(engine, 'hero_bodyguard');

    expect(crimson.currentHP).toBe(8);
    expect(unit(engine, 'hero_bodyguard').currentHP).toBe(8);
    expect(unit(engine, 'hero_duelist').currentHP).toBe(0);
    for (const e of engine.enemies) expect(e.status.bleed).toBe(3);
  });

  it('grants the party Armor and Sanity, and brightens the lantern with Aegis', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    await castThen(engine, bodyguard.id);

    bodyguard.ultimateCooldown = 0;
    engine.torchlight = 9;
    for (const h of engine.heroes) h.sanity = 5;
    engine.selectAbility('ultimate', false);
    expect(engine.targetPreviews.get(bodyguard.id)?.torchDelta).toBe(2);

    await castThen(engine, 'hero_duelist');
    expect(engine.torchlight).toBe(TORCH_MAX);
    for (const h of engine.heroes) {
      expect(h.status.armor).toBe(2);
      expect(h.sanity).toBe(6);
    }
  });

  it('Stuns with Rebuke once buildup reaches half the target\'s Health, skipping its turn', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    const stalker = engine.enemies[0];
    engine.tapUnit(engine.enemies[1].id);
    await castThen(engine, bodyguard.id);

    // Threshold: half the Stalker's 12 Health before the hit.
    stalker.status.stunBuildup = 4;
    engine.tapUnit(stalker.id);
    const heroHP = totalHP(engine.heroes);
    await castThen(engine, stalker.id, 'hero_duelist');

    expect(bodyguard.status.armor).toBe(1);
    expect(stalker.maxHP - stalker.currentHP).toBe(2);
    expect(stalker.status).toMatchObject({ stunBuildup: 0, skipTurns: 0, ccImmunityTurns: 3 });
    expect(totalHP(engine.heroes)).toBe(heroHP);
    expect(engine.activeHero?.id).toBe('hero_duelist');
  });

  it('halves Block at its owner\'s turn start', async () => {
    const engine = setup();
    const duelist = engine.activeHero!;
    freezeEnemies(engine);
    duelist.shield = 5;
    await castThen(engine, duelist.id);
    expect(duelist.shield).toBe(2);
  });
});

describe('enemy turns', () => {
  it('runs enemies on the same Basic / Skill / Ultimate cooldown rules', async () => {
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    const kinds = recordKinds(engine, acolyte);
    expect(acolyte.skillCooldown).toBe(0);

    // A ready Skill is chosen 7 times in 10; the pinned roll of 0.5 picks Chant.
    await castThen(engine, acolyte.id, 'hero_duelist');
    // Chant shields every enemy and goes on its 3-turn cooldown.
    for (const e of engine.enemies) expect(e.shield).toBe(2);
    expect(acolyte.skillCooldown).toBe(3);
    expect(kinds).toEqual(['skill']);
  });

  it('casts an enemy Ultimate once it comes off cooldown, then restarts its cooldown', async () => {
    const engine = setup();
    for (const h of engine.heroes) Object.assign(h, { maxHP: 9999, currentHP: 9999, sanity: 9999 });
    for (const e of engine.enemies) Object.assign(e, { maxHP: 9999, currentHP: 9999 });
    const stalker = unit(engine, 'enemy_stalker');

    const kinds = recordKinds(engine, stalker);
    const casts: Array<{ round: number; kind: string | undefined; targets: number }> = [];
    let pending: (typeof casts)[number] | null = null;
    engine.subscribe(() => {
      // Wind-up (no targets yet) precedes action resolution.
      if (engine.activeActionActorId === stalker.id && engine.activeActionTargetIds.length === 0 && !pending) {
        pending = { round: engine.roundNumber, kind: undefined, targets: 0 };
      }
      const ev = engine.latestAnimationEvent;
      if (pending && ev?.actorId === stalker.id) {
        casts.push({ ...pending, targets: ev.targetIds.length });
        pending = null;
      }
    });
    while (engine.roundNumber < 5) await castAndFinish(engine);

    // Like a hero's, each cooldown counts down from round 2 at the start of the Stalker's turn and
    // is usable the turn it reaches 0: Pounce opens at 2 and is ready in round 3, Howl at 3 in round 4.
    expect(casts.map((c) => c.round)).toEqual([1, 2, 3, 4]);
    expect(kinds).toEqual(['basic', 'basic', 'skill', 'ultimate']);
    expect(casts[3].targets).toBe(3);
    expect(stalker.ultimateCooldown).toBe(5); // round 5 has begun, but the Stalker has not ticked yet
  });

  it('chooses at the start of its turn, so a cooldown that ticks to 0 is used that turn', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const acolyte = unit(engine, 'enemy_acolyte');
    const kinds = recordKinds(engine, acolyte);
    acolyte.skillCooldown = 99;
    acolyte.ultimateCooldown = 1;
    engine.roundNumber = 2; // cooldowns tick from round 2

    await castThen(engine, acolyte.id, 'hero_duelist');
    expect(kinds).toEqual(['ultimate']);
    expect(acolyte.ultimateCooldown).toBe(5);
  });

  it('publishes the same state whichever action an enemy has rolled, through its wind-up', async () => {
    // Everything the HUD can read: public fields, derived getters and maps or sets as entries.
    const published = (e: CombatEngine) => JSON.stringify(
      { ...e, rail: e.turnOrderPreview, previews: e.targetPreviews, highlighted: e.highlightedTargetIds, primary: e.primaryTargetEnemyId },
      (_, v) => (v instanceof Map || v instanceof Set ? [...v] : v)
    );
    const snapshots = [];
    // A roll of 0.5 readies the Acolyte's Chant; 0.95 keeps it on Dirge.
    for (const roll of [0.5, 0.95]) {
      const engine = new CombatEngine({ rng: () => roll });
      engine.startNewRun();
      const acolyte = unit(engine, 'enemy_acolyte');
      const atStart = published(engine);
      engine.turnQueue = [acolyte.id];
      const cast = engine.confirmSelectedAbility();
      // The hero cast resolves (740 ms); the Acolyte is winding up (320 ms) but has not acted.
      await vi.advanceTimersByTimeAsync(800);
      expect(engine.activeActionActorId).toBe(acolyte.id);
      const windUp = published(engine);
      await vi.runAllTimersAsync();
      await cast;
      const chant = acolyte.abilities.find((a) => a.kind === 'skill')!;
      snapshots.push({ kind: acolyte.skillCooldown === chant.cooldownTurns ? 'skill' : 'basic', atStart, windUp });
    }
    const [skill, basic] = snapshots;
    expect([skill.kind, basic.kind]).toEqual(['skill', 'basic']);
    expect(skill.atStart).toBe(basic.atStart);
    expect(skill.windUp).toBe(basic.windUp);
  });

  it('stages the acting enemy and its target in the foreground, then clears them', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];

    const staged: string[][] = [];
    engine.subscribe(() => {
      if (engine.activeActionActorId === stalker.id) staged.push([...engine.activeActionTargetIds]);
    });
    await castThen(engine, stalker.id, 'hero_crimson');

    // Wind-up shows the actor alone, then the strike brings its single target forward:
    // the Stalker hunts the hero with the least Health.
    expect(staged[0]).toEqual([]);
    expect(staged.at(-1)).toEqual(['hero_crimson']);
    expect(engine.activeActionActorId).toBeNull();
    expect(engine.activeActionTargetIds).toEqual([]);
  });

  it('absorbs enemy damage with shield before HP', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];
    forceBasic(stalker, 3);
    for (const h of engine.heroes) h.shield = 2;
    const before = totalHP(engine.heroes);

    await castThen(engine, stalker.id, 'hero_crimson');

    expect(before - totalHP(engine.heroes)).toBe(1);
    expect(unit(engine, 'hero_bodyguard').shield).toBe(0);
  });

  it('reduces Physical hits with Armor, losing 1 Armor when Health is lost', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];
    const guard = unit(engine, 'hero_bodyguard');
    forceBasic(stalker, 3);
    guard.status.armor = 2;

    await castThen(engine, stalker.id, 'hero_crimson');
    expect(guard.maxHP - guard.currentHP).toBe(1);
    expect(guard.status.armor).toBe(1);
  });

  it('hits 1 harder below 4 Torch and drains 1 more Sanity below 5', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    const acolyte = unit(engine, 'enemy_acolyte');
    forceBasic(acolyte, 1, { drain: 2, targeting: 'frayed' });

    engine.torchlight = 4;
    await castThen(engine, acolyte.id, 'hero_crimson');
    expect(crimson.maxHP - crimson.currentHP).toBe(1);
    expect(crimson.sanity).toBe(9 - 3);

    const stalker = unit(engine, 'enemy_stalker');
    forceBasic(stalker, 2);
    engine.torchlight = 3;
    const guard = unit(engine, 'hero_bodyguard');
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(guard.maxHP - guard.currentHP).toBe(3);
  });

  it('gives Interpose Block, Thorns and Sanity; Thorns answer the next hit in full', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    const bodyguard = unit(engine, 'hero_bodyguard');
    const stalker = unit(engine, 'enemy_stalker');

    await castThen(engine, bodyguard.id);
    engine.selectAbility('skill', false);
    engine.tapUnit(crimson.id);
    expect(engine.targetPreviews.get(bodyguard.id)?.predictedShield).toBe(3);
    expect(engine.targetPreviews.get(crimson.id)?.restoresSanity).toBe(true);

    forceBasic(stalker, 2);
    const stalkerHP = stalker.currentHP;
    await castThen(engine, stalker.id, 'hero_duelist');

    expect(crimson.sanity).toBe(10);
    // Block absorbs the blow; Thorns still fire, spending every stack.
    expect(bodyguard.currentHP).toBe(bodyguard.maxHP);
    expect(bodyguard.shield).toBe(1);
    expect(bodyguard.status.thorns).toBe(0);
    expect(stalkerHP - stalker.currentHP).toBe(2);
    expect(engine.latestAnimationEvent).toMatchObject({ tick: true, targetIds: [stalker.id] });
  });

  it('triggers Boss Phase 2 at <= 52% Health, dims the lantern 2, hardens and readies Judgment', async () => {
    const engine = setup(BOSS_NODE);
    const boss = engine.enemies.find((e) => e.isBoss)!;
    boss.currentHP = Math.floor(boss.maxHP * 0.53);
    // Heroes enter the boss encounter with 2 Block, which halves as each hero's turn begins.
    expect(engine.heroes.map((h) => h.shield)).toEqual([1, 2, 2]);

    let sawPhaseBanner = false;
    engine.subscribe(() => {
      if (engine.activePhaseBanner) sawPhaseBanner = true;
    });

    engine.tapUnit(boss.id);
    await castThen(engine, 'hero_crimson');

    expect(boss.bossPhaseTwo).toBe(true);
    expect(boss.status.armor).toBe(3);
    // Unbinding readies Judgment for the Seraph's next turn.
    expect(boss.ultimateCooldown).toBe(0);
    expect(sawPhaseBanner).toBe(true);
    expect(engine.activePhaseBanner).toBeNull();
    expect(engine.torchlight).toBe(6);
    expect(engine.isPlayerTurn).toBe(true);
  });
});

describe('resolve', () => {
  it('afflicts a hero whose Sanity hits 0 on a failed check', async () => {
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    forceBasic(acolyte, 1, { drain: 2, area: true });
    const duelist = engine.heroes[0];
    duelist.sanity = 1;

    // 0.5 >= 0.3 -> afflicted; 0.5 picks the middle Affliction.
    await castThen(engine, acolyte.id);
    expect(duelist.resolveState).toBe('afflicted');
    expect(duelist.affliction).toBe('despairing');
    expect(getEffectiveSanityTier(duelist)).toBe('afflicted');
    expect(engine.stats).toMatchObject({ resolveChecks: 1, afflictions: 1, virtues: 0 });
  });

  it('steadies a hero on a passed check: Stalwart, 5 Sanity, and 2 Torch', async () => {
    vi.mocked(Math.random).mockReturnValue(0.1);
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    forceBasic(acolyte, 1, { drain: 2, area: true });
    const duelist = engine.heroes[0];
    duelist.sanity = 1;

    await castThen(engine, acolyte.id, 'hero_duelist');
    expect(duelist).toMatchObject({ resolveState: 'virtuous', sanity: 5 });
    expect(engine.torchlight).toBe(10);
    expect(engine.stats).toMatchObject({ resolveChecks: 1, virtues: 1 });
  });

  it('lets a Wrathful hero unnerve allies each turn, chaining Resolve checks', async () => {
    const engine = setup();
    const [duelist, crimson, bodyguard] = engine.heroes;
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'wrathful';
    crimson.sanity = 1;
    bodyguard.sanity = 5;

    await castThen(engine, duelist.id);

    expect(crimson.sanity).toBe(0);
    expect(crimson.resolveState).toBe('afflicted');
    expect(bodyguard.sanity).toBe(4);
    expect(engine.stats.resolveChecks).toBe(1);
    expect(engine.activeHero?.id).toBe(duelist.id);
    expect(engine.isPlayerTurn).toBe(true);
  });
});

describe('shrine', () => {
  function atShrine() {
    const engine = setup();
    engine.startNode(SHRINE_NODE);
    return engine;
  }

  it('restores Torch, Sanity and 3 Health at the brazier, calming the afflicted', () => {
    const engine = atShrine();
    engine.torchlight = 4;
    engine.heroes[0].sanity = 2;
    engine.heroes[0].currentHP = 4;
    engine.heroes[0].resolveState = 'afflicted';
    engine.heroes[0].affliction = 'terrified';
    engine.heroes[1].sanity = 9;

    engine.chooseShrine('brazier');
    expect(engine.torchlight).toBe(8);
    expect(engine.heroes[0]).toMatchObject({ sanity: 5, currentHP: 7, resolveState: 'none', affliction: undefined });
    expect(engine.heroes[1].sanity).toBe(10);
  });

  it('revives the fallen and heals the living with rations', () => {
    const engine = atShrine();
    const [fallen, hurt, full] = engine.heroes;
    fallen.currentHP = 0;
    fallen.sanity = 1;
    hurt.currentHP = 5;

    engine.chooseShrine('rations');
    expect(fallen.currentHP).toBe(5);
    expect(fallen.sanity).toBe(4);
    expect(hurt.currentHP).toBe(9);
    expect(full.currentHP).toBe(full.maxHP);
    expect(engine.shrineResultText).toMatch(/fallen/);
  });

  it('grants the Crown at the reliquary: 1 Forge and sooner boss ultimates, but never below 1', () => {
    const engine = atShrine();
    engine.heroes[2].sanity = 2;
    engine.chooseShrine('reliquary');
    expect(engine.relics.map((r) => r.id)).toEqual(['crown_gilded_thorns']);
    expect(engine.heroes[2].sanity).toBe(1);

    engine.continueFromShrine();
    expect(engine.currentNodeIndex).toBe(SHRINE_NODE + 1);
    expect(engine.screen).toBe('battle');
    expect(engine.heroes.map((h) => h.ultimateCooldown)).toEqual([1, 2, 2]);
    for (const h of engine.heroes) expect(h.status.forge).toBe(1);
  });

  it('never raises a hero\'s Sanity at the reliquary', () => {
    const engine = atShrine();
    const [duelist] = engine.heroes;
    duelist.sanity = 0;
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'wrathful';
    engine.chooseShrine('reliquary');
    expect(duelist.sanity).toBe(0);
  });

  it('takes an offering only at the Shrine', () => {
    const engine = setup();
    engine.chooseShrine('brazier');
    expect(engine.shrineChoiceMade).toBe(false);
    expect(engine.takenOffer).toBeNull();
  });

  it('accepts only one offering per visit', () => {
    const engine = atShrine();
    engine.torchlight = 4;
    engine.chooseShrine('brazier');
    engine.chooseShrine('reliquary');
    expect(engine.relics).toEqual([]);
    expect(engine.torchlight).toBe(8);
  });
});

describe('Riposte', () => {
  it('parries the next attack on any hero, returning its damage as Bleed', async () => {
    const e = setup();
    const [hero, next, bodyguard] = e.heroes;
    const [first, second] = e.enemies;
    forceBasic(first, 3);
    forceBasic(second, 3);
    e.selectAbility('skill', false);
    e.cycleTarget(1);
    expect(e.primaryTargetEnemyId).toBeNull();
    expect([...e.highlightedTargetIds]).toEqual([hero.id]);
    expect(e.targetPreviews.get(hero.id)?.predictedShield).toBe(2);
    await castThen(e, next.id);
    expect(hero).toMatchObject({ shield: 2, riposte: true, skillCooldown: 2 });

    e.turnQueue = [first.id, second.id, bodyguard.id];
    const cast = e.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(740 + 320);
    // The strike aimed at the Bodyguard is drawn to the Duelist and deals nothing.
    expect(e.latestAnimationEvent?.targetIds).toEqual([hero.id]);
    for (const h of e.heroes) expect(h.currentHP).toBe(h.maxHP);
    const before = first.currentHP;
    await vi.advanceTimersByTimeAsync(800);
    expect(e.activeActionActorId).toBe(hero.id);
    expect(e.latestAnimationEvent).toMatchObject({ vfx: 'rapierLunge', targetIds: [first.id] });
    expect(before - first.currentHP).toBe(3);
    expect(first.status.bleed).toBe(3);
    expect(hero.riposte).toBe(false);
    await vi.runAllTimersAsync();
    await cast;
    // The next attack lands normally.
    expect(bodyguard.maxHP - bodyguard.currentHP).toBe(3);
    expect(hero.shield).toBe(2);
  });

  it('parries a whole area attack once, including a boss phase transition', async () => {
    const e = setup(BOSS_NODE);
    const boss = e.enemies.find(u => u.isBoss)!;
    boss.currentHP = Math.ceil(boss.maxHP * 0.52) + 1;
    forceBasic(boss, 3, { drain: 2, area: true });
    const sanity = e.heroes.map((h) => h.sanity);
    e.selectAbility('skill', false);
    await castThen(e, boss.id, e.heroes[1].id);
    for (const h of e.heroes) expect(h.currentHP).toBe(h.maxHP);
    expect(e.heroes.map((h) => h.sanity)).toEqual(sanity);
    expect(e.stats.totalDamageDealt).toBe(3);
    expect(boss.bossPhaseTwo).toBe(true);
    expect(e.activePhaseBanner).toBeNull();
  });

  it('expires without a response when her next turn begins', async () => {
    const e = setup();
    const hero = e.heroes[0];
    e.selectAbility('skill', false);
    await castThen(e, hero.id);
    expect(hero.riposte).toBe(false);
    expect(e.stats.totalDamageDealt).toBe(0);
  });

  it('cannot advance a restarted run from a pending counter', async () => {
    const e = setup();
    e.selectAbility('skill', false);
    e.turnQueue = [e.enemies[0].id];
    const cast = e.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(740 + 320 + 800);
    expect(e.latestAnimationEvent?.vfx).toBe('rapierLunge');
    e.startNewRun();
    await vi.runAllTimersAsync();
    await cast;
    expect(e.activeUnitId).toBe(e.heroes[0].id);
    expect(e.latestAnimationEvent).toBeNull();
    expect(e.stats.totalDamageDealt).toBe(0);
  });
});

it('keeps the foreground locked through custom action and counter recovery', async () => {
  const e = new CombatEngine({ actionMs: { riposte: 880, rapierLunge: 1414 } });
  e.startNewRun();
  e.turnQueue = [e.enemies[0].id, e.heroes[1].id];
  e.selectAbility('skill', false);
  const cast = e.confirmSelectedAbility();
  await vi.advanceTimersByTimeAsync(879);
  expect(e.activeActionActorId).toBe(e.heroes[0].id);
  expect(e.inEnemySequence).toBe(false);
  await vi.advanceTimersByTimeAsync(1 + 320 + 800 + 1413);
  expect(e.activeActionActorId).toBe(e.heroes[0].id);
  expect(e.inEnemySequence).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  await cast;
  expect(e.activeHero).toBe(e.heroes[1]);
  expect(e.inEnemySequence).toBe(false);
});

describe('afflictions', () => {
  function afflict(h: Combatant, affliction: Combatant['affliction']) {
    h.resolveState = 'afflicted';
    h.affliction = affliction;
  }

  it('makes a Terrified hero cower through a turn when the roll comes up', async () => {
    vi.mocked(Math.random).mockReturnValue(0.1);
    const engine = setup();
    freezeEnemies(engine);
    const crimson = unit(engine, 'hero_crimson');
    afflict(crimson, 'terrified');

    await castThen(engine, crimson.id, 'hero_bodyguard');
    expect(engine.activeHero?.id).toBe('hero_bodyguard');
    expect(engine.latestAnimationEvent?.floatingTexts.map((f) => f.text)).toContain('Cowers');
  });

  it('stops a Despairing hero\'s Ultimate from charging', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const duelist = engine.activeHero!;
    afflict(duelist, 'despairing');
    duelist.ultimateCooldown = 2;
    await castThen(engine);
    await castThen(engine, duelist.id);
    expect(duelist.ultimateCooldown).toBe(2);
  });

  it('lets a Paranoid hero refuse help from other heroes but not their own', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, bodyguard.id);
    afflict(crimson, 'paranoid');
    crimson.sanity = 3;
    bodyguard.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    await castThen(engine, 'hero_duelist');
    expect(crimson.status.armor).toBe(0);
    expect(crimson.sanity).toBe(3);
    expect(bodyguard.status.armor).toBe(2);
  });

  it('sends a Reckless hero\'s attack at a random enemy and lets enemies hit them harder', async () => {
    vi.mocked(Math.random).mockReturnValue(0.9);
    const engine = setup();
    const duelist = engine.activeHero!;
    afflict(duelist, 'reckless');
    engine.tapUnit(engine.enemies[0].id);
    const last = engine.enemies[2];
    await castThen(engine, 'hero_crimson');
    expect(last.maxHP - last.currentHP).toBe(2);
    expect(engine.enemies[0].currentHP).toBe(engine.enemies[0].maxHP);

    const stalker = unit(engine, 'enemy_stalker');
    forceBasic(stalker, 2, { targeting: 'weakest' });
    duelist.currentHP = 5;
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(duelist.currentHP).toBe(2);
  });
});

describe('spoils and relics', () => {
  function atReward() {
    const engine = setup();
    engine.startNode(2);
    return engine;
  }

  it('applies each spoil once and offers no relic already held or one it cancels', () => {
    const engine = atReward();
    engine.rewardOffers = ['bulwark', 'oil', 'dressing'];
    engine.torchlight = 3;
    engine.chooseReward('bulwark');
    engine.chooseReward('oil');
    expect(engine.torchlight).toBe(3);
    expect(engine.relics.map((r) => r.id)).toEqual(['bulwark_charm']);

    for (let i = 0; i < 20; i++) {
      engine.startNode(6);
      expect(engine.rewardOffers).not.toContain('bulwark');
      expect(engine.rewardOffers).not.toContain('thornwreath');
    }
  });

  it('describes no spoil in terms of enemy intent', () => {
    expect(REWARDS.map((r) => r.detail).join(' ')).not.toMatch(/intent|next (move|action)/i);
  });

  it('raises the fallen and calms the afflicted', () => {
    const engine = atReward();
    const [fallen, shaken] = engine.heroes;
    fallen.currentHP = 0;
    shaken.resolveState = 'afflicted';
    shaken.affliction = 'wrathful';
    engine.rewardOffers = ['dressing', 'salts', 'oil'];
    engine.chooseReward('dressing');
    expect(fallen.currentHP).toBe(5);
    expect(shaken.resolveState).toBe('afflicted');

    const again = atReward();
    again.heroes[1].resolveState = 'afflicted';
    again.heroes[1].affliction = 'wrathful';
    again.rewardOffers = ['salts', 'oil', 'dressing'];
    again.chooseReward('salts');
    expect(again.heroes[1]).toMatchObject({ resolveState: 'none', affliction: undefined });
  });
});

describe('relics from spoils', () => {
  const grant = (engine: CombatEngine, ...ids: string[]) => {
    for (const id of ids) engine.relics.push(REWARDS.find((r) => r.id === id)!.relic!);
  };

  /** The Stalker strikes the Duelist, the most wounded hero, for `damage`. */
  function stalkerStrikesDuelist(engine: CombatEngine, damage: number, drain = 0) {
    const stalker = unit(engine, 'enemy_stalker');
    stalker.currentHP = 99;
    stalker.maxHP = 99;
    forceBasic(stalker, damage, { targeting: 'weakest', drain });
    engine.heroes[0].currentHP = 5;
    return stalker;
  }

  it('keeps hero Block from decaying with the Bulwark Charm', async () => {
    const engine = setup();
    grant(engine, 'bulwark');
    engine.heroes[0].shield = 4;
    await castThen(engine, 'hero_duelist');
    expect(engine.heroes[0].shield).toBe(4);
  });

  it('turns decaying Block into Thorns with the Thornwreath', async () => {
    const engine = setup();
    grant(engine, 'thornwreath');
    engine.heroes[0].shield = 4;
    await castThen(engine, 'hero_duelist');
    expect(engine.heroes[0].shield).toBe(2);
    expect(engine.heroes[0].status.thorns).toBe(2);
  });

  it('makes Thorns deal Poison with Nightshade', async () => {
    const engine = setup();
    grant(engine, 'nightshade');
    const stalker = stalkerStrikesDuelist(engine, 1);
    engine.heroes[0].status.thorns = 2;
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(stalker.status.poison).toBe(2);
  });

  it('keeps hero Armor when hit with the Graven Plate', async () => {
    const engine = setup();
    grant(engine, 'plate');
    const stalker = stalkerStrikesDuelist(engine, 3);
    engine.heroes[0].status.armor = 2;
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(engine.heroes[0].currentHP).toBe(4);
    expect(engine.heroes[0].status.armor).toBe(2);
  });

  it('lets Block absorb Sanity loss with the Iron Vigil', async () => {
    const engine = setup();
    grant(engine, 'vigil');
    const stalker = stalkerStrikesDuelist(engine, 1, 2);
    const duelist = engine.heroes[0];
    duelist.shield = 4;
    duelist.sanity = 8;
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(duelist.shield).toBe(1);
    expect(duelist.sanity).toBe(8);
  });

  it('brings an Ultimate a turn closer with each hit taken, never ready on the first turn, with the Martyr’s Bell', async () => {
    const engine = setup();
    grant(engine, 'bell');
    const stalker = stalkerStrikesDuelist(engine, 1);
    const duelist = engine.heroes[0];
    duelist.ultimateCooldown = 3;
    duelist.shield = 5;
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(duelist.ultimateCooldown).toBe(2);
    duelist.ultimateCooldown = 1;
    forceBasic(stalker, 1, { targeting: 'weakest' });
    await castThen(engine, stalker.id, 'hero_crimson');
    expect(duelist.ultimateCooldown).toBe(1);
  });

  it('gives Bleed a 1 in 5 chance to Leech with the Leech Jar, including Bleed on an enemy’s turn', async () => {
    for (const [roll, healed] of [[0.1, true], [0.5, false]] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      const engine = setup();
      grant(engine, 'jar');
      const crimson = unit(engine, 'hero_crimson');
      crimson.currentHP = 6;
      await castThen(engine, 'hero_crimson');
      engine.selectAbility('skill', false);
      // Tithe pays 2 Health, then each of three Bleed hits of 2 may Leech 1.
      const stalker = unit(engine, 'enemy_stalker');
      forceBasic(stalker, 0);
      await castThen(engine, stalker.id, 'hero_bodyguard');
      expect(stalker.bleedSource).toBe('hero_crimson');
      // The Stalker's own Bleed (2) may Leech 1 more at its turn start.
      expect(crimson.currentHP).toBe(healed ? 8 : 4);
    }
  });

  it('turns low-Torch penalties onto enemies with the Dark Lantern, and previews it', async () => {
    const engine = setup();
    grant(engine, 'lantern');
    engine.torchlight = 3;
    const target = unit(engine, engine.selectedTargetId!);
    target.shield = 0;
    target.status.armor = 0;
    engine.selectAbility('basic', false);
    expect(engine.targetPreviews.get(target.id)?.predictedDamage).toBe(3);
    expect(engine.heroDamage(engine.heroes[0], 2, 'physical')).toBe(3);
    const stalker = stalkerStrikesDuelist(engine, 2);
    await castThen(engine, stalker.id, 'hero_bodyguard');
    expect(engine.heroes[0].currentHP).toBe(3);
  });
});

describe('enemy habits', () => {
  it('lets the Acolyte prey on the most shaken hero who still has Sanity', async () => {
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    forceKind(acolyte, 'basic');
    unit(engine, 'hero_bodyguard').sanity = 3;
    const before = unit(engine, 'hero_bodyguard').currentHP;
    await castThen(engine, acolyte.id, 'hero_crimson');
    expect(before - unit(engine, 'hero_bodyguard').currentHP).toBe(2);
    expect(unit(engine, 'hero_bodyguard').sanity).toBe(2);
  });

  it('dims the lantern with the Wraith\'s Toll and burns every hero with Fumes', async () => {
    const engine = setup();
    const wraith = unit(engine, 'enemy_wraith');
    forceKind(wraith, 'ultimate');
    await castThen(engine, wraith.id, 'hero_crimson');
    expect(engine.torchlight).toBe(7);

    forceKind(wraith, 'skill');
    await castThen(engine, wraith.id, 'hero_crimson');
    // Crimson's turn has begun, so her Burn already ticked away.
    expect(unit(engine, 'hero_duelist').status.burn).toBe(1);
    expect(unit(engine, 'hero_bodyguard').status.burn).toBe(1);
    expect(unit(engine, 'hero_crimson').status.burn).toBe(0);
  });
});
