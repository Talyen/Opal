import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CombatEngine, getEffectiveAttack, getEffectiveSanityTier } from './engine';

describe('CombatEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function castAndFinish(engine: CombatEngine) {
    const p = engine.confirmSelectedAbility();
    await vi.runAllTimersAsync();
    await p;
  }

  it('starts a run with 3 heroes, 3 enemies, ready skills, and locked Turn 1 ultimates', () => {
    const engine = new CombatEngine();
    engine.startNewRun();

    expect(engine.screen).toBe('battle');
    expect(engine.heroes).toHaveLength(3);
    expect(engine.enemies).toHaveLength(3);
    expect(engine.isPlayerTurn).toBe(true);
    // Duelist is fastest (126 speed)
    expect(engine.activeHero?.id).toBe('hero_duelist');
    // Skills start ready, Ultimates are never ready on Turn 1
    for (const h of engine.heroes) {
      expect(h.skillCooldown).toBe(0);
      expect(h.ultimateCooldown).toBeGreaterThanOrEqual(1);
    }
    // Every enemy also carries a 3-ability Basic / Skill / Ultimate kit
    for (const e of engine.enemies) {
      expect(e.abilities).toHaveLength(3);
      expect(e.ultimateCooldown).toBeGreaterThanOrEqual(1);
    }
    engine.selectAbility('ultimate', false);
    expect(engine.selectedAbilityKind).toBe('basic');
  });

  it('enforces skill cooldowns for heroes and ticks cooldowns across turns', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const duelist = engine.activeHero!;

    // Freeze enemies so only Duelist acts
    engine.enemies.forEach((e) => {
      e.speed = 1;
      e.maxHP = 9999;
      e.currentHP = 9999;
    });

    // Skill starts ready and goes on 2-turn cooldown after cast
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
    engine.turnQueue = [duelist.id];
    await castAndFinish(engine);
    expect(duelist.skillCooldown).toBe(2);

    // Advance to round 2 -> skill cooldown ticks from 2 to 1 (still blocked)
    engine.turnQueue = [];
    engine.heroes.forEach((h) => { if (h.id !== duelist.id) h.speed = 1; });
    await castAndFinish(engine);
    expect(duelist.skillCooldown).toBe(1);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('basic');

    // Advance to round 3 -> skill cooldown ticks from 1 to 0 (ready again)
    engine.turnQueue = [];
    await castAndFinish(engine);
    expect(duelist.skillCooldown).toBe(0);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
  });

  it('runs enemies on the same Basic / Skill / Ultimate cooldown rules', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const acolyte = engine.enemies.find((e) => e.id === 'enemy_acolyte')!;
    expect(acolyte.skillCooldown).toBe(0);
    expect(acolyte.nextIntent.type).toBe('dread');

    engine.turnQueue = [acolyte.id, 'hero_duelist'];
    await castAndFinish(engine);
    // After casting its Skill, Acolyte's skill goes on 2-turn cooldown and rolls Basic next
    expect(acolyte.skillCooldown).toBe(2);
    expect(acolyte.nextIntent.type).toBe('strike');
  });

  it('keeps 2-turn Attack buffs active for 2 full actions and skips decrement on self-buff turn', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const duelist = engine.heroes.find((h) => h.id === 'hero_duelist')!;
    const crimson = engine.heroes.find((h) => h.id === 'hero_crimson')!;
    // No current hero buffs Attack, so give the Duelist test abilities that do.
    const skill = duelist.abilities.find((a) => a.kind === 'skill')!;
    skill.targetScope = 'singleAlly';
    skill.effects = [{ type: 'atkBuff', turns: 2 }];
    const ult = duelist.abilities.find((a) => a.kind === 'ultimate')!;
    ult.targetScope = 'allAllies';
    ult.effects = [{ type: 'atkBuff', turns: 2 }, { type: 'reduceCooldown', turns: 1 }];

    // Freeze enemies so only hero turns run cleanly
    engine.enemies.forEach((e) => {
      e.speed = 1;
      e.maxHP = 9999;
      e.currentHP = 9999;
    });

    engine.selectAbility('skill', false);
    engine.tapUnit(crimson.id);
    expect(crimson.atkBuffTurns).toBe(0);
    await castAndFinish(engine);

    expect(crimson.atkBuffTurns).toBe(2);
    expect(engine.activeHero?.id).toBe('hero_crimson');
    expect(getEffectiveAttack(crimson)).toBeCloseTo(crimson.attack * 1.25);

    // Crimson's 1st action with buff -> decrements 2 -> 1
    await castAndFinish(engine);
    expect(crimson.atkBuffTurns).toBe(1);

    // Advance until Crimson's next turn
    const activeId = () => engine.activeHero?.id;
    while (activeId() !== 'hero_crimson') {
      await castAndFinish(engine);
    }
    // Still buffed on the 2nd action (pin sanity so enemy dread cannot fray her)
    crimson.sanity = 100;
    expect(crimson.atkBuffTurns).toBe(1);
    expect(getEffectiveAttack(crimson)).toBeCloseTo(crimson.attack * 1.25);
    await castAndFinish(engine);
    expect(crimson.atkBuffTurns).toBe(0);

    // Self-buff check: an allAllies atkBuff also covers the caster
    while (activeId() !== 'hero_duelist') {
      await castAndFinish(engine);
    }
    duelist.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    // Preview excludes caster from reduceCooldown
    const previews = engine.targetPreviews;
    expect(previews.get(duelist.id)?.reducesCooldown).toBe(false);
    expect(previews.get(crimson.id)?.reducesCooldown).toBe(true);

    await castAndFinish(engine);
    expect(duelist.atkBuffTurns).toBe(2);
  });

  it('redirects single-target attacks on a guarded ally to the Bodyguard until the Bodyguard acts again', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const crimson = engine.heroes.find((h) => h.id === 'hero_crimson')!;
    const bodyguard = engine.heroes.find((h) => h.id === 'hero_bodyguard')!;
    const acolyte = engine.enemies.find((e) => e.id === 'enemy_acolyte')!;

    // Duelist acts, then hand the turn to the Bodyguard.
    engine.turnQueue = [bodyguard.id];
    await castAndFinish(engine);
    expect(engine.activeHero?.id).toBe(bodyguard.id);

    engine.selectAbility('skill', false);
    engine.tapUnit(crimson.id);
    expect(engine.targetPreviews.get(crimson.id)?.guards).toBe(true);
    expect(engine.targetPreviews.get(bodyguard.id)?.predictedShield).toBe(28);

    // Random 0.5 aims the Acolyte's dread at the middle hero, Crimson.
    acolyte.nextIntent = { type: 'dread', damage: 15, sanityDrain: 20 };
    const crimsonHP = crimson.currentHP;
    const crimsonSanity = crimson.sanity;
    const guardSanity = bodyguard.sanity;
    engine.turnQueue = [acolyte.id, 'hero_duelist'];
    let interceptedTargets: string[] = [];
    engine.subscribe(() => {
      if (engine.latestAnimationEvent?.actorId === acolyte.id) interceptedTargets = engine.latestAnimationEvent.targetIds;
    });
    await castAndFinish(engine);

    expect(interceptedTargets).toEqual([bodyguard.id]);
    expect(crimson.currentHP).toBe(crimsonHP);
    expect(crimson.sanity).toBe(Math.min(100, crimsonSanity + 10));
    expect(bodyguard.shield).toBe(28 - 15);
    expect(bodyguard.sanity).toBe(guardSanity - 20);
    expect(crimson.guardedBy).toBe(bodyguard.id);

    // The guard ends when the Bodyguard's next turn begins.
    engine.turnQueue = [bodyguard.id];
    await castAndFinish(engine);
    expect(engine.activeHero?.id).toBe(bodyguard.id);
    expect(crimson.guardedBy).toBeNull();
  });

  it('counts a Mark applied by the same ability in its damage preview and result', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const duelist = engine.activeHero!;
    const stalker = engine.enemies[0];
    engine.selectAbility('skill', false);
    engine.tapUnit(stalker.id);
    const expected = Math.round(getEffectiveAttack(duelist) * 1.3 * 1.2);
    expect(engine.targetPreviews.get(stalker.id)?.predictedDamage).toBe(expected);
    expect(engine.targetPreviews.get(stalker.id)?.appliesMark).toBe(true);

    const hp = stalker.currentHP;
    engine.turnQueue = ['hero_crimson'];
    await castAndFinish(engine);
    expect(hp - stalker.currentHP).toBe(expected);
    expect(stalker.markedTurns).toBe(2);
  });

  it('deals execute damage with Coup de Grace only below half vitality', () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const duelist = engine.activeHero!;
    const [healthy, wounded] = engine.enemies;
    healthy.currentHP = Math.ceil(healthy.maxHP * 0.6);
    wounded.currentHP = Math.floor(wounded.maxHP * 0.4);
    duelist.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);

    const atk = getEffectiveAttack(duelist);
    engine.tapUnit(healthy.id);
    expect(engine.targetPreviews.get(healthy.id)?.predictedDamage).toBe(Math.round(atk * 2.3));
    engine.tapUnit(wounded.id);
    expect(engine.targetPreviews.get(wounded.id)?.predictedDamage).toBe(Math.round(atk * (2.3 * 1.5)));
  });

  it('charges Sanguine Tithe in blood and never below 1 HP', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const crimson = engine.heroes.find((h) => h.id === 'hero_crimson')!;
    engine.turnQueue = [crimson.id];
    await castAndFinish(engine);
    expect(engine.activeHero?.id).toBe(crimson.id);

    engine.selectAbility('skill', false);
    const cost = Math.round(crimson.maxHP * 0.1);
    expect(engine.targetPreviews.get(crimson.id)?.selfCost).toBe(cost);
    // Blast centres on the middle foe and splashes both neighbours.
    expect(engine.highlightedTargetIds.size).toBe(3);

    crimson.currentHP = 5;
    expect(engine.targetPreviews.get(crimson.id)?.selfCost).toBe(4);
    engine.turnQueue = ['hero_bodyguard'];
    await castAndFinish(engine);
    expect(crimson.currentHP).toBe(1);
  });

  it('shares Crimson Communion lifesteal with every living ally', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const crimson = engine.heroes.find((h) => h.id === 'hero_crimson')!;
    engine.turnQueue = [crimson.id];
    await castAndFinish(engine);

    for (const h of engine.heroes) h.currentHP = 50;
    crimson.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    const enemyHP = engine.enemies.reduce((s, e) => s + e.currentHP, 0);
    engine.turnQueue = ['hero_bodyguard'];
    await castAndFinish(engine);

    const dealt = enemyHP - engine.enemies.reduce((s, e) => s + e.currentHP, 0);
    const heal = Math.floor(dealt * 0.25);
    expect(heal).toBeGreaterThan(0);
    for (const h of engine.heroes) expect(h.currentHP).toBe(50 + heal);
  });

  it('populates and clears enemy foreground staging during enemy turns', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    // Make Stalker act immediately after Rowan
    const stalker = engine.enemies[0];
    stalker.speed = 120;
    engine.turnQueue = [stalker.id, 'hero_crimson'];

    const observedActors: Array<string | null> = [];
    const observedTargets: Array<string[]> = [];
    engine.subscribe(() => {
      if (engine.activeActionActorId === stalker.id) {
        observedActors.push(engine.activeActionActorId);
        observedTargets.push([...engine.activeActionTargetIds]);
      }
    });

    await castAndFinish(engine);

    expect(observedActors).toContain(stalker.id);
    expect(observedTargets.some((t) => t.length === 1)).toBe(true);
    expect(engine.activeActionActorId).toBeNull();
    expect(engine.activeActionTargetIds).toEqual([]);
  });

  it('absorbs enemy damage with shield before HP', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const stalker = engine.enemies[0];
    stalker.nextIntent = { type: 'strike', damage: 20 };
    engine.turnQueue = [stalker.id];

    for (const h of engine.heroes) {
      h.shield = 15;
    }
    const beforeTotalHP = engine.heroes.reduce((s, h) => s + h.currentHP, 0);

    await castAndFinish(engine);

    const afterTotalHP = engine.heroes.reduce((s, h) => s + h.currentHP, 0);
    // 20 damage - 15 shield = 5 HP lost
    expect(beforeTotalHP - afterTotalHP).toBe(5);
  });

  it('applies Shrine choices correctly (brazier, rations revive, reliquary)', () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    engine.torchlight = 40;
    engine.heroes[0].sanity = 30;
    engine.heroes[0].resolveState = 'afflicted';
    engine.startNode(2);

    engine.chooseShrine('brazier');
    expect(engine.torchlight).toBe(78);
    expect(engine.heroes[0].sanity).toBe(56);
    expect(engine.heroes[0].resolveState).toBe('none');

    // Rations revives fallen heroes and heals living ones
    engine.startNode(2);
    engine.heroes[0].currentHP = 0;
    engine.heroes[1].currentHP = 50;
    engine.chooseShrine('rations');
    expect(engine.heroes[0].currentHP).toBe(Math.round(engine.heroes[0].maxHP * 0.45));
    expect(engine.heroes[1].currentHP).toBe(50 + Math.round(engine.heroes[1].maxHP * 0.4));

    // Reliquary grants Crown of Gilded Thorns and reduces starting ult CD (min 1)
    engine.startNode(2);
    engine.chooseShrine('reliquary');
    expect(engine.activeRelic?.id).toBe('crown_gilded_thorns');
    engine.continueFromShrine();
    expect(engine.currentNodeIndex).toBe(3);
    expect(engine.heroes[0].ultimateCooldown).toBe(1);
  });

  it('triggers Boss Phase 2 at <= 52% HP and drops torchlight', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    engine.startNode(3);

    const boss = engine.enemies.find((e) => e.isBoss)!;
    boss.currentHP = Math.floor(boss.maxHP * 0.53);
    const torchBefore = engine.torchlight;

    let sawPhaseBanner = false;
    engine.subscribe(() => {
      if (engine.activePhaseBanner) sawPhaseBanner = true;
    });

    engine.tapUnit(boss.id);
    await castAndFinish(engine);

    expect(boss.bossPhaseTwo).toBe(true);
    expect(boss.nextIntent.type).toBe('seraphJudgment');
    expect(sawPhaseBanner).toBe(true);
    // Phase shift subtracts 20 torchlight
    expect(engine.torchlight).toBeLessThan(torchBefore);
  });

  it('triggers Resolve checks when hero sanity hits 0', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const acolyte = engine.enemies.find((e) => e.id === 'enemy_acolyte')!;
    acolyte.nextIntent = { type: 'aoeDread', damage: 5, sanityDrain: 20 };
    engine.turnQueue = [acolyte.id];

    const duelist = engine.heroes[0];
    duelist.sanity = 10;

    // Math.random() mocked to 0.5 >= 0.3 -> afflicted
    await castAndFinish(engine);
    expect(duelist.resolveState).toBe('afflicted');
    expect(getEffectiveSanityTier(duelist)).toBe('afflicted');
    expect(engine.stats.resolveChecks).toBe(1);
    expect(engine.stats.afflictions).toBe(1);
  });
});
