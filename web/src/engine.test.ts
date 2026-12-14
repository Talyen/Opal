import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CombatEngine, getEffectiveSanityTier, outgoingDamage, TORCH_MAX } from './engine';
import type { Combatant } from './types';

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

function setup(node?: 3): CombatEngine {
  const engine = new CombatEngine();
  engine.startNewRun();
  if (node) engine.startNode(node);
  return engine;
}

const unit = (engine: CombatEngine, id: string): Combatant => engine.unitById(id)!;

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

  it('adds 1 damage while Stalwart or Frenzied, and Forge only to Physical and Stun', () => {
    const duelist = setup().heroes[0];
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.sanity = 1;
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.resolveState = 'virtuous';
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(3);
    duelist.resolveState = 'afflicted';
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

  it('ends a round by dimming the lantern 1 Torchlight (never below 1) and rebuilding the queue', async () => {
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
    stalker.nextIntent = { type: 'strike', damage: 1 };
    await castThen(engine, 'hero_crimson', stalker.id, 'hero_bodyguard');
    expect(engine.activeHero?.id).toBe('hero_bodyguard');
  });

  it('moves from a cleared first encounter to the Shrine', async () => {
    const engine = setup();
    const [stalker, ...rest] = engine.enemies;
    for (const e of rest) e.currentHP = 0;
    stalker.currentHP = 1;

    await castAndFinish(engine);

    expect(engine.screen).toBe('shrine');
    expect(engine.currentNodeIndex).toBe(2);
    expect(engine.shrineChoiceMade).toBe(false);
  });

  it('declares Victory when the boss encounter is cleared', async () => {
    const engine = setup(3);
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
    stalker.nextIntent = { type: 'strike', damage: 20 };

    await castThen(engine, stalker.id);

    expect(duelist.currentHP).toBe(0);
    expect(engine.screen).toBe('defeat');
    expect(engine.activeHero).toBeNull();
  });

  it('cancels the previous run when restarted mid enemy turn', async () => {
    const engine = setup();
    const stalker = unit(engine, 'enemy_stalker');
    stalker.nextIntent = { type: 'strike', damage: 50 };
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

  it('cancels a pending Resolve banner when the run restarts', async () => {
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    acolyte.nextIntent = { type: 'aoeDread', damage: 1, sanityDrain: 2 };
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
        engine.activeRelic = { id: 'crown_gilded_thorns', name: 'Crown', description: '' };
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
    expect(totalHP(engine.heroes)).toBe(heroHP - 3);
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

    // Threshold: half the Stalker's 14 Health before the hit.
    stalker.status.stunBuildup = 5;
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
    expect(acolyte.skillCooldown).toBe(0);
    expect(acolyte.nextIntent.type).toBe('dread');

    await castThen(engine, acolyte.id, 'hero_duelist');
    // After casting its Skill, Acolyte's skill goes on 2-turn cooldown and rolls Basic next
    expect(acolyte.skillCooldown).toBe(2);
    expect(acolyte.nextIntent.type).toBe('strike');
  });

  it('casts an enemy Ultimate once it comes off cooldown, then restarts its cooldown', async () => {
    const engine = setup();
    for (const h of engine.heroes) Object.assign(h, { maxHP: 9999, currentHP: 9999, sanity: 9999 });
    for (const e of engine.enemies) Object.assign(e, { maxHP: 9999, currentHP: 9999 });
    const stalker = unit(engine, 'enemy_stalker');

    const casts: Array<{ round: number; kind: string | undefined; targets: number }> = [];
    let pending: (typeof casts)[number] | null = null;
    engine.subscribe(() => {
      // Wind-up (no targets yet) shows the intent about to be cast.
      if (engine.activeActionActorId === stalker.id && engine.activeActionTargetIds.length === 0 && !pending) {
        pending = { round: engine.roundNumber, kind: stalker.nextIntent.kind, targets: 0 };
      }
      const ev = engine.latestAnimationEvent;
      if (pending && ev?.actorId === stalker.id) {
        casts.push({ ...pending, targets: ev.targetIds.length });
        pending = null;
      }
    });
    while (engine.roundNumber < 5) await castAndFinish(engine);

    // Ultimate starts 2 turns out: Basic, Basic, Skill (readied in round 2), then Howl.
    expect(casts.map((c) => c.kind ?? 'basic')).toEqual(['basic', 'basic', 'skill', 'ultimate']);
    expect(casts[3].targets).toBe(3);
    expect(stalker.ultimateCooldown).toBe(4); // round 5 has begun, but the Stalker has not ticked yet
  });

  it('does not spend an Ultimate that readies after a different intent was rolled', async () => {
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    acolyte.ultimateCooldown = 0;
    acolyte.nextIntent = { type: 'strike', damage: 5, kind: 'basic' };

    await castThen(engine, acolyte.id, 'hero_duelist');
    expect(acolyte.ultimateCooldown).toBe(0);
    expect(acolyte.nextIntent).toMatchObject({ type: 'aoeDread', kind: 'ultimate' });
  });

  it('stages the acting enemy and its target in the foreground, then clears them', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];

    const staged: string[][] = [];
    engine.subscribe(() => {
      if (engine.activeActionActorId === stalker.id) staged.push([...engine.activeActionTargetIds]);
    });
    await castThen(engine, stalker.id, 'hero_crimson');

    // Wind-up shows the actor alone, then the strike brings its single target forward.
    expect(staged[0]).toEqual([]);
    expect(staged.at(-1)).toEqual(['hero_bodyguard']);
    expect(engine.activeActionActorId).toBeNull();
    expect(engine.activeActionTargetIds).toEqual([]);
  });

  it('absorbs enemy damage with shield before HP', async () => {
    const engine = setup();
    const stalker = engine.enemies[0];
    stalker.nextIntent = { type: 'strike', damage: 3 };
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
    stalker.nextIntent = { type: 'strike', damage: 3 };
    guard.status.armor = 2;

    await castThen(engine, stalker.id, 'hero_crimson');
    expect(guard.maxHP - guard.currentHP).toBe(1);
    expect(guard.status.armor).toBe(1);
  });

  it('hits 1 harder below 4 Torchlight and drains 1 more Sanity below 5', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    const acolyte = unit(engine, 'enemy_acolyte');
    acolyte.nextIntent = { type: 'dread', damage: 1, sanityDrain: 2 };

    engine.torchlight = 4;
    await castThen(engine, acolyte.id, 'hero_crimson');
    expect(crimson.maxHP - crimson.currentHP).toBe(1);
    expect(crimson.sanity).toBe(9 - 3);

    const stalker = unit(engine, 'enemy_stalker');
    stalker.nextIntent = { type: 'strike', damage: 2 };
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

    stalker.nextIntent = { type: 'strike', damage: 2 };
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

  it('triggers Boss Phase 2 at <= 52% Health, dims the lantern 2, and readies Judgment', async () => {
    const engine = setup(3);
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
    expect(boss.nextIntent.type).toBe('seraphJudgment');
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
    acolyte.nextIntent = { type: 'aoeDread', damage: 1, sanityDrain: 2 };
    const duelist = engine.heroes[0];
    duelist.sanity = 1;

    // 0.5 >= 0.3 -> afflicted
    await castThen(engine, acolyte.id);
    expect(duelist.resolveState).toBe('afflicted');
    expect(getEffectiveSanityTier(duelist)).toBe('afflicted');
    expect(engine.stats).toMatchObject({ resolveChecks: 1, afflictions: 1, virtues: 0 });
  });

  it('steadies a hero on a passed check: Stalwart, 5 Sanity, and 2 Torchlight', async () => {
    vi.mocked(Math.random).mockReturnValue(0.1);
    const engine = setup();
    const acolyte = unit(engine, 'enemy_acolyte');
    acolyte.nextIntent = { type: 'aoeDread', damage: 1, sanityDrain: 2 };
    const duelist = engine.heroes[0];
    duelist.sanity = 1;

    await castThen(engine, acolyte.id, 'hero_duelist');
    expect(duelist).toMatchObject({ resolveState: 'virtuous', sanity: 5 });
    expect(engine.torchlight).toBe(10);
    expect(engine.stats).toMatchObject({ resolveChecks: 1, virtues: 1 });
  });

  it('lets an afflicted hero unnerve allies each turn, chaining Resolve checks', async () => {
    const engine = setup();
    const [duelist, crimson, bodyguard] = engine.heroes;
    duelist.resolveState = 'afflicted';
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
    engine.startNode(2);
    return engine;
  }

  it('restores Torchlight and Sanity at the brazier, calming the afflicted', () => {
    const engine = atShrine();
    engine.torchlight = 4;
    engine.heroes[0].sanity = 2;
    engine.heroes[0].resolveState = 'afflicted';
    engine.heroes[1].sanity = 9;

    engine.chooseShrine('brazier');
    expect(engine.torchlight).toBe(8);
    expect(engine.heroes[0]).toMatchObject({ sanity: 5, resolveState: 'none' });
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
    expect(engine.activeRelic?.id).toBe('crown_gilded_thorns');
    expect(engine.heroes[2].sanity).toBe(1);

    engine.continueFromShrine();
    expect(engine.currentNodeIndex).toBe(3);
    expect(engine.screen).toBe('battle');
    expect(engine.heroes.map((h) => h.ultimateCooldown)).toEqual([1, 2, 2]);
    for (const h of engine.heroes) expect(h.status.forge).toBe(1);
  });

  it('accepts only one offering per visit', () => {
    const engine = atShrine();
    engine.torchlight = 4;
    engine.chooseShrine('brazier');
    engine.chooseShrine('reliquary');
    expect(engine.activeRelic).toBeNull();
    expect(engine.torchlight).toBe(8);
  });
});

describe('Riposte', () => {
  it('parries the next attack on any hero, returning its damage as Bleed', async () => {
    const e = setup();
    const [hero, next, bodyguard] = e.heroes;
    const [first, second] = e.enemies;
    first.nextIntent = second.nextIntent = { type: 'strike', damage: 3 };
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
    const e = setup(3);
    const boss = e.enemies.find(u => u.isBoss)!;
    boss.currentHP = Math.ceil(boss.maxHP * 0.52) + 1;
    boss.nextIntent = { type: 'aoeDread', damage: 3, sanityDrain: 2 };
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
