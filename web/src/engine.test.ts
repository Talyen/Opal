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

  it('starts a run with 3 heroes, 3 enemies, 3 SP, and locked Turn 1 ultimates', () => {
    const engine = new CombatEngine();
    engine.startNewRun();

    expect(engine.screen).toBe('battle');
    expect(engine.heroes).toHaveLength(3);
    expect(engine.enemies).toHaveLength(3);
    expect(engine.skillPoints).toBe(3);
    expect(engine.isPlayerTurn).toBe(true);
    // Rowan is fastest (126 speed)
    expect(engine.activeHero?.id).toBe('hero_rowan');
    // Ultimates are never ready on Turn 1
    for (const h of engine.heroes) {
      expect(h.ultimateCooldown).toBeGreaterThanOrEqual(1);
    }
    engine.selectAbility('ultimate', false);
    expect(engine.selectedAbilityKind).toBe('basic');
  });

  it('enforces SP economy for basics (+1 SP, capped at 5) and skills (-1 SP, blocked at 0)', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    engine.skillPoints = 0;

    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('basic');

    // Basic generates +1 SP
    await castAndFinish(engine);
    expect(engine.skillPoints).toBe(1);

    // Skill spends 1 SP
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
    await castAndFinish(engine);
    expect(engine.skillPoints).toBe(0);

    // Cap at maxSkillPoints (5)
    engine.skillPoints = 5;
    engine.selectAbility('basic', false);
    await castAndFinish(engine);
    expect(engine.skillPoints).toBe(5);
  });

  it('keeps 2-turn Attack buffs active for 2 full actions and skips decrement on self-buff turn', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const rowan = engine.heroes.find((h) => h.id === 'hero_rowan')!;
    const vespera = engine.heroes.find((h) => h.id === 'hero_vespera')!;

    // Freeze enemies so only hero turns run cleanly
    engine.enemies.forEach((e) => {
      e.speed = 1;
      e.maxHP = 9999;
      e.currentHP = 9999;
    });

    // Rowan casts Elixir of Lucidity (+25% ATK for 2 turns) on Vespera
    engine.selectAbility('skill', false);
    engine.tapUnit(vespera.id);
    expect(vespera.atkBuffTurns).toBe(0);
    await castAndFinish(engine);

    expect(vespera.atkBuffTurns).toBe(2);
    expect(engine.activeHero?.id).toBe('hero_vespera');
    expect(getEffectiveAttack(vespera)).toBeCloseTo(vespera.attack * 1.25);

    // Vespera's 1st action with buff -> decrements 2 -> 1
    await castAndFinish(engine);
    expect(vespera.atkBuffTurns).toBe(1);

    // Advance until Vespera's next turn
    const activeId = () => engine.activeHero?.id;
    while (activeId() !== 'hero_vespera') {
      await castAndFinish(engine);
    }
    // Still buffed on her 2nd action!
    expect(vespera.atkBuffTurns).toBe(1);
    expect(getEffectiveAttack(vespera)).toBeCloseTo(vespera.attack * 1.25);
    await castAndFinish(engine);
    expect(vespera.atkBuffTurns).toBe(0);

    // Self-buff check: Rowan casts Starlight Apotheosis (allAllies atkBuff: 2)
    while (activeId() !== 'hero_rowan') {
      await castAndFinish(engine);
    }
    rowan.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    // Preview excludes caster from reduceCooldown
    const previews = engine.targetPreviews;
    expect(previews.get(rowan.id)?.reducesCooldown).toBe(false);
    expect(previews.get(vespera.id)?.reducesCooldown).toBe(true);

    await castAndFinish(engine);
    expect(rowan.atkBuffTurns).toBe(2);
  });

  it('populates and clears enemy foreground staging during enemy turns', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    // Make Stalker act immediately after Rowan
    const stalker = engine.enemies[0];
    stalker.speed = 120;
    engine.turnQueue = [stalker.id, 'hero_vespera'];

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
    // Rowan basic adds +8 torch, phase shift subtracts 20 -> net -12 (or -19 if round ticked)
    expect(engine.torchlight).toBeLessThan(torchBefore);
  });

  it('triggers Resolve checks when hero sanity hits 0', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    const acolyte = engine.enemies.find((e) => e.id === 'enemy_acolyte')!;
    acolyte.nextIntent = { type: 'aoeDread', damage: 5, sanityDrain: 20 };
    engine.turnQueue = [acolyte.id];

    const rowan = engine.heroes[0];
    rowan.sanity = 10;

    // Math.random() mocked to 0.5 >= 0.3 -> afflicted
    await castAndFinish(engine);
    expect(rowan.resolveState).toBe('afflicted');
    expect(getEffectiveSanityTier(rowan)).toBe('afflicted');
    expect(engine.stats.resolveChecks).toBe(1);
    expect(engine.stats.afflictions).toBe(1);
  });
});
