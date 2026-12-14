import { sound } from './audio';
import { emptyStatus, makeBossEncounter, makeNode1Enemies, makeStartingParty } from './content';
import {
  addCrowdControl, ccThreshold, decayBlock, type DamageType, forgeBonus, leechHeal, remainingDotDamage, resolveHit, tickDot
} from './keywordRules';
import type { Rng } from './rng';
import { pixi } from './palette';

import type {
  Ability,
  AbilityKind,
  AppScreen,
  BattleAnimationEvent,
  Combatant,
  DotStatus,
  FloatingTextSpec,
  PhaseBannerEvent,
  Relic,
  ResolveEvent,
  RunStats,
  SanityTier,
  TargetPreview,
  UltimateBannerEvent,
  VFXStyle
} from './types';

/** Encounters never field more than three enemies. */
export const MAX_ENEMIES = 3;
/** Index of the middle unit in a row (left-middle when even). */
const middleIndex = (n: number) => Math.floor((n - 1) / 2);

/** Sanity runs 0..SANITY_MAX; at SANITY_LUCID or above a hero is Lucid, below it Frayed, and 0 triggers Resolve. */
export const SANITY_MAX = 10;
export const SANITY_LUCID = 6;
/** At or below this a Frayed hero shows the stronger dread wisps. */
export const SANITY_DIRE = 3;
/** Torchlight runs TORCH_MIN..TORCH_MAX. Below TORCH_FAILING enemy hits deal +1; below TORCH_GUTTERING Sanity drain is +1. */
export const TORCH_MAX = 10;
export const TORCH_MIN = 1;
export const TORCH_START = 8;
export const TORCH_FAILING = 4;
export const TORCH_GUTTERING = 5;
/** Block each hero carries into the boss. */
const BOSS_OPENING_BLOCK = 2;

const DOT_ORDER: readonly DotStatus[] = ['burn', 'poison', 'bleed'];
const isDot = (t: DamageType): t is DotStatus => t === 'bleed' || t === 'burn' || t === 'poison';

export function getEffectiveSanityTier(c: Combatant): SanityTier {
  if (c.resolveState === 'afflicted' || c.resolveState === 'virtuous') {
    return c.resolveState;
  }
  return c.sanity >= SANITY_LUCID ? 'lucid' : 'frayed';
}

/** Flat damage a hero adds to every damaging effect: +1 while Stalwart or Frenzied. */
export function resolveBonus(c: Combatant): number {
  return c.isHero && c.resolveState !== 'none' ? 1 : 0;
}

/** Damage a combatant's effect deals before the target's Block and Armor. */
export function outgoingDamage(c: Combatant, amount: number, type: DamageType): number {
  return amount + resolveBonus(c) + forgeBonus(type, c.status.forge);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Mutable state an ability or reaction resolves against: the live battle, or a clone for previews. */
interface Resolution {
  heroes: Combatant[];
  enemies: Combatant[];
  torchlight: number;
  floats: FloatingTextSpec[];
  damageDealt: number;
  bossPhaseShift: boolean;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface EngineOptions {
  /** Random source for damage variance, resolve checks and enemy targeting. Defaults to Math.random. */
  rng?: Rng;
  /** Pacing between staged steps. Defaults to real timers; the balance sim passes an instant one. */
  delay?: (ms: number) => Promise<void>;
  /** Optional presentation pacing. Static art and headless play keep the default timings. */
  actionMs?: Partial<Record<VFXStyle, number>>;
}

function emptyPreview(targetId: string): TargetPreview {
  return {
    targetId,
    predictedDamage: 0,
    predictedHeal: 0,
    predictedShield: 0,
    restoresSanity: false,
    torchDelta: 0,
    selfCost: 0
  };
}

/** Health a caster pays for an hpCost effect; never drops them below 1 Health. */
function hpCostOf(hero: Combatant, amount: number): number {
  return Math.min(Math.max(0, hero.currentHP - 1), amount);
}

export class CombatEngine {
  screen: AppScreen = 'title';
  currentNodeIndex = 1;
  torchlight = TORCH_START;
  shrineChoiceMade = false;
  shrineResultText: string | null = null;
  activeRelic: Relic | null = null;

  heroes: Combatant[] = [];
  enemies: Combatant[] = [];
  roundNumber = 1;

  turnQueue: string[] = [];
  activeUnitId: string | null = null;
  selectedAbilityKind: AbilityKind = 'basic';
  selectedTargetId: string | null = null;
  inspectedUnitId: string | null = null;
  activeActionActorId: string | null = null;
  activeActionTargetIds: string[] = [];
  isBusy = false;

  activeUltimateBanner: UltimateBannerEvent | null = null;
  activeResolveEvent: ResolveEvent | null = null;
  activePhaseBanner: PhaseBannerEvent | null = null;
  latestAnimationEvent: BattleAnimationEvent | null = null;
  stats: RunStats = {
    totalRounds: 1,
    totalDamageDealt: 0,
    resolveChecks: 0,
    virtues: 0,
    afflictions: 0
  };

  private animCounter = 1;
  private runGeneration = 0;
  private listeners = new Set<() => void>();
  private readonly rng: Rng;
  private readonly actionMs: Partial<Record<VFXStyle, number>>;
  private readonly delay: (ms: number) => Promise<void>;

  constructor(options: EngineOptions = {}) {
    // Wrapped so tests that spy on Math.random after construction still take effect.
    this.rng = options.rng ?? (() => Math.random());
    this.delay = options.delay ?? sleep;
    this.actionMs = options.actionMs ?? {};
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private async wait(ms: number, gen: number): Promise<boolean> {
    await this.delay(ms);
    return gen === this.runGeneration;
  }

  get allUnits(): Combatant[] {
    return [...this.heroes, ...this.enemies];
  }

  unitById(id: string): Combatant | undefined {
    return this.heroes.find((h) => h.id === id) ?? this.enemies.find((e) => e.id === id);
  }

  get activeHero(): Combatant | null {
    if (!this.activeUnitId) return null;
    return this.heroes.find((h) => h.id === this.activeUnitId && h.currentHP > 0) ?? null;
  }

  get selectedAbility(): Ability | null {
    const hero = this.activeHero;
    if (!hero) return null;
    return hero.abilities.find((a) => a.kind === this.selectedAbilityKind) ?? null;
  }

  // A reaction changes the performer, but the enemy still owns the turn.
  get inEnemySequence(): boolean {
    return this.screen === 'battle' && this.activeActionActorId !== null &&
      this.enemies.some(enemy => enemy.id === this.activeUnitId);
  }

  get isPlayerTurn(): boolean {
    return (
      this.activeHero !== null &&
      !this.isBusy &&
      this.activeResolveEvent === null &&
      this.activeUltimateBanner === null &&
      this.activePhaseBanner === null
    );
  }

  get turnOrderPreview(): string[] {
    const aliveIds = new Set(this.allUnits.filter((u) => u.currentHP > 0).map((u) => u.id));
    const list: string[] = [];
    if (this.activeUnitId && aliveIds.has(this.activeUnitId)) {
      list.push(this.activeUnitId);
    }
    for (const id of this.turnQueue) {
      if (aliveIds.has(id)) list.push(id);
    }
    const nextRound = this.allUnits
      .filter((u) => u.currentHP > 0)
      .sort((a, b) => b.speed - a.speed)
      .map((u) => u.id);
    for (const id of nextRound) {
      if (list.length >= 6) break;
      list.push(id);
    }
    return list.slice(0, 6);
  }

  get highlightedTargetIds(): Set<string> {
    const ability = this.selectedAbility;
    if (!ability) return new Set();
    switch (ability.targetScope) {
      case 'self': return new Set(this.activeHero ? [this.activeHero.id] : []);
      case 'singleEnemy': {
        const cur = this.enemies.find((e) => e.id === this.selectedTargetId && e.currentHP > 0);
        if (cur) return new Set([cur.id]);
        const first = this.enemies.find((e) => e.currentHP > 0);
        return first ? new Set([first.id]) : new Set();
      }
      case 'allEnemies':
        return new Set(this.enemies.filter((e) => e.currentHP > 0).map((e) => e.id));
      case 'singleAlly': {
        const cur = this.heroes.find((h) => h.id === this.selectedTargetId && h.currentHP > 0);
        if (cur) return new Set([cur.id]);
        const lowest = [...this.heroes]
          .filter((h) => h.currentHP > 0)
          .sort((a, b) => a.currentHP / a.maxHP - b.currentHP / b.maxHP)[0];
        return lowest ? new Set([lowest.id]) : new Set();
      }
      case 'allAllies':
        return new Set(this.heroes.filter((h) => h.currentHP > 0).map((h) => h.id));
    }
  }

  get primaryTargetEnemyId(): string | null {
    const ability = this.selectedAbility;
    if (!ability) return null;
    if (ability.targetScope === 'self' || ability.targetScope === 'singleAlly' || ability.targetScope === 'allAllies') return null;
    const cur = this.enemies.find((e) => e.id === this.selectedTargetId && e.currentHP > 0);
    if (cur) return cur.id;
    const alive = this.enemies.filter((e) => e.currentHP > 0);
    if (!alive.length) return null;
    const multi = ability.targetScope === 'allEnemies';
    return (multi ? alive[middleIndex(alive.length)] : alive[0]).id;
  }

  /** Predicted outcomes, found by resolving the selected ability against a copy of the battle. */
  get targetPreviews(): Map<string, TargetPreview> {
    const map = new Map<string, TargetPreview>();
    if (!this.isPlayerTurn || !this.activeHero || !this.selectedAbility) return map;
    const ability = this.selectedAbility;
    const targets = [...this.highlightedTargetIds];
    const sandbox: Resolution = {
      heroes: structuredClone(this.heroes),
      enemies: structuredClone(this.enemies),
      torchlight: this.torchlight,
      floats: [],
      damageDealt: 0,
      bossPhaseShift: false
    };
    const caster = sandbox.heroes.find((h) => h.id === this.activeHero!.id)!;
    this.applyAbility(sandbox, caster, ability, targets, this.primaryTargetEnemyId);

    const before = new Map(this.allUnits.map((u) => [u.id, u]));
    for (const after of [...sandbox.heroes, ...sandbox.enemies]) {
      const u = before.get(after.id)!;
      if (u.currentHP <= 0) continue;
      const p = emptyPreview(u.id);
      const hpDelta = after.currentHP - u.currentHP;
      const blockDelta = after.shield - u.shield;
      if (!u.isHero) {
        p.predictedDamage = Math.max(0, -hpDelta) + Math.max(0, -blockDelta);
      } else {
        if (hpDelta > 0) p.predictedHeal = hpDelta;
        else if (hpDelta < 0) p.selfCost = -hpDelta;
        if (blockDelta > 0) p.predictedShield = blockDelta;
        p.restoresSanity = after.sanity > u.sanity;
      }
      if (u.id === caster.id) {
        p.torchDelta = ability.effects.reduce((s, e) => s + (e.type === 'torchlight' ? e.delta : 0), 0);
      }
      const touched =
        targets.includes(u.id) || u.id === caster.id || p.predictedDamage || p.predictedHeal || p.selfCost || p.predictedShield || p.restoresSanity;
      if (touched) map.set(u.id, p);
    }
    return map;
  }

  private resetBattleCooldowns() {
    const relicReduction = this.activeRelic ? 1 : 0;
    for (const h of this.heroes) {
      const skill = h.abilities.find((a) => a.kind === 'skill');
      const ult = h.abilities.find((a) => a.kind === 'ultimate');
      h.riposte = false;
      // Statuses never carry between battles. The Crown of Gilded Thorns grants 1 Forge.
      h.status = { ...emptyStatus(), forge: this.activeRelic ? 1 : 0 };
      h.skillCooldown = skill?.initialCooldown ?? 0;
      const initCd = ult?.initialCooldown ?? 2;
      // Never usable immediately on turn 1 (minimum initial cooldown of 1 even with relic)
      h.ultimateCooldown = Math.max(1, initCd - relicReduction);
    }
    for (const e of this.enemies) {
      const skill = e.abilities.find((a) => a.kind === 'skill');
      const ult = e.abilities.find((a) => a.kind === 'ultimate');
      e.skillCooldown = skill?.initialCooldown ?? 0;
      e.ultimateCooldown = Math.max(1, ult?.initialCooldown ?? 2);
      this.rollNextIntent(e);
    }
  }

  startNewRun() {
    this.runGeneration += 1;
    this.heroes = makeStartingParty();
    this.torchlight = TORCH_START;
    this.activeRelic = null;
    this.shrineChoiceMade = false;
    this.shrineResultText = null;
    this.latestAnimationEvent = null;
    this.stats = {
      totalRounds: 1,
      totalDamageDealt: 0,
        resolveChecks: 0,
      virtues: 0,
      afflictions: 0
    };
    this.startNode(1);
  }

  startNode(node: number) {
    this.runGeneration += 1;
    this.currentNodeIndex = node;
    this.activeUltimateBanner = null;
    this.activeResolveEvent = null;
    this.activePhaseBanner = null;
    this.inspectedUnitId = null;
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];
    this.isBusy = false;

    if (node === 1) {
      this.enemies = makeNode1Enemies().slice(0, MAX_ENEMIES);
      this.roundNumber = 1;
      this.resetBattleCooldowns();
      this.screen = 'battle';
      this.rebuildTurnQueue();
      void this.advanceToNextTurn(this.runGeneration);
    } else if (node === 2) {
      this.shrineChoiceMade = false;
      this.shrineResultText = null;
      this.screen = 'shrine';
      this.emit();
    } else if (node === 3) {
      this.enemies = makeBossEncounter().slice(0, MAX_ENEMIES);
      this.roundNumber = 1;
      this.resetBattleCooldowns();
      for (const h of this.heroes) {
        if (h.currentHP > 0) h.shield = BOSS_OPENING_BLOCK;
      }
      this.screen = 'battle';
      this.rebuildTurnQueue();
      void this.advanceToNextTurn(this.runGeneration);
    }
  }

  chooseShrine(choice: 'brazier' | 'rations' | 'reliquary') {
    if (this.shrineChoiceMade) return;
    if (choice === 'brazier') {
      this.torchlight = Math.min(TORCH_MAX, this.torchlight + 4);
      for (const h of this.heroes) {
        if (h.currentHP > 0) {
          h.sanity = Math.min(SANITY_MAX, h.sanity + 3);
          if (h.resolveState === 'afflicted' && h.sanity >= 5) {
            h.resolveState = 'none';
          }
        }
      }
      this.shrineResultText = 'The brazier flares warm against the dark. Torchlight and Sanity restored.';
      this.shrineChoiceMade = true;
    } else if (choice === 'rations') {
      let revived = false;
      for (const h of this.heroes) {
        if (h.currentHP <= 0) {
          h.currentHP = Math.round(h.maxHP * 0.45);
          h.sanity = Math.max(4, h.sanity);
          h.resolveState = 'none';
          revived = true;
        } else {
          h.currentHP = Math.min(h.maxHP, h.currentHP + Math.round(h.maxHP * 0.4));
        }
      }
      this.shrineResultText = revived
        ? 'Warm bread and spiced wine pull the fallen back from the brink.'
        : 'Warm bread and spiced wine mend battered steel.';
      this.shrineChoiceMade = true;
    } else if (choice === 'reliquary') {
      for (const h of this.heroes) {
        if (h.currentHP > 0) {
          h.sanity = Math.max(1, h.sanity - 2);
        }
      }
      this.activeRelic = {
        id: 'crown_gilded_thorns',
        name: 'Crown of Gilded Thorns',
        description: 'Every hero starts each battle with 1 Forge. Ultimates are ready a turn sooner.'
      };
      this.shrineResultText = 'Whispers claw at your minds, yet the Crown of Gilded Thorns answers your call.';
      this.shrineChoiceMade = true;
    }
    this.emit();
  }

  continueFromShrine() {
    this.startNode(3);
  }

  selectAbility(kind: AbilityKind, confirmIfAlreadySelected = true) {
    if (!this.isPlayerTurn || !this.activeHero) return;
    if (kind === 'skill' && this.activeHero.skillCooldown > 0) return;
    if (kind === 'ultimate' && this.activeHero.ultimateCooldown > 0) return;

    if (this.selectedAbilityKind === kind) {
      if (confirmIfAlreadySelected) {
        void this.confirmSelectedAbility();
      }
      return;
    }
    this.selectedAbilityKind = kind;
    this.inspectedUnitId = null;
    this.autoSelectDefaultTarget(this.activeHero, kind);
    this.emit();
  }

  inspectUnit(id: string | null) {
    if (this.inspectedUnitId === id) return;
    this.inspectedUnitId = id;
    this.emit();
  }

  cycleTarget(delta = 1) {
    if (!this.isPlayerTurn || !this.selectedAbility) return;
    const scope = this.selectedAbility.targetScope;
    const pool =
      scope === 'singleEnemy'
        ? this.enemies.filter((e) => e.currentHP > 0)
        : scope === 'singleAlly'
          ? this.heroes.filter((h) => h.currentHP > 0)
          : [];
    if (pool.length <= 1) return;
    const idx = Math.max(0, pool.findIndex((u) => u.id === this.selectedTargetId));
    const next = pool[(idx + delta + pool.length) % pool.length];
    this.selectedTargetId = next.id;
    this.inspectedUnitId = null;
    sound.playCardSelect();
    this.emit();
  }

  tapUnit(id: string) {
    const unit = this.unitById(id);
    if (!unit || unit.currentHP <= 0) return;

    if (!this.isPlayerTurn || !this.selectedAbility) {
      this.inspectUnit(this.inspectedUnitId === id ? null : id);
      return;
    }

    const scope = this.selectedAbility.targetScope;
    const highlighted = this.highlightedTargetIds;

    // Tapping an already-selected/targeted combatant opens the inspection pane!
    if (highlighted.has(id) && (scope === 'allEnemies' || scope === 'allAllies' || this.selectedTargetId === id)) {
      sound.playCardSelect();
      this.inspectUnit(this.inspectedUnitId === id ? null : id);
      return;
    }

    if (scope === 'singleEnemy' && !unit.isHero) {
      this.selectedTargetId = id;
      this.inspectedUnitId = null;
      sound.playCardSelect();
      this.emit();
      return;
    }

    if (scope === 'singleAlly' && unit.isHero) {
      this.selectedTargetId = id;
      this.inspectedUnitId = null;
      sound.playCardSelect();
      this.emit();
      return;
    }

    // Tapping any non-targetable combatant inspects them
    sound.playCardSelect();
    this.inspectUnit(this.inspectedUnitId === id ? null : id);
  }

  private autoSelectDefaultTarget(hero: Combatant, kind: AbilityKind) {
    const ability = hero.abilities.find((a) => a.kind === kind);
    if (!ability) return;
    if (ability.targetScope === 'allEnemies') {
      // Multi-target abilities always centre on the middle enemy, so the spread lands on as many foes as possible.
      const alive = this.enemies.filter((e) => e.currentHP > 0);
      this.selectedTargetId = alive.length ? alive[middleIndex(alive.length)].id : null;
    } else if (ability.targetScope === 'singleEnemy') {
      if (this.selectedTargetId && this.enemies.some((e) => e.id === this.selectedTargetId && e.currentHP > 0)) {
        return;
      }
      this.selectedTargetId = this.enemies.find((e) => e.currentHP > 0)?.id ?? null;
    } else if (ability.targetScope === 'singleAlly') {
      const lowest = [...this.heroes]
        .filter((h) => h.currentHP > 0)
        .sort((a, b) => a.currentHP / a.maxHP - b.currentHP / b.maxHP)[0];
      this.selectedTargetId = lowest?.id ?? hero.id;
    } else {
      this.selectedTargetId = hero.id;
    }
  }

  private rebuildTurnQueue() {
    const alive = this.allUnits
      .filter((u) => u.currentHP > 0)
      .sort((a, b) => b.speed - a.speed);
    this.turnQueue = alive.map((u) => u.id);
  }

  private async processResolveQueue(heroesToCheck: Combatant[], gen: number): Promise<boolean> {
    for (const rh of heroesToCheck) {
      if (rh.currentHP <= 0 || rh.resolveState !== 'none') continue;
      this.stats.resolveChecks += 1;
      const isVirtuous = this.rng() < 0.3;
      sound.playResolveBell(isVirtuous);
      if (isVirtuous) {
        this.stats.virtues += 1;
        rh.resolveState = 'virtuous';
        rh.sanity = 5;
        this.torchlight = Math.min(TORCH_MAX, this.torchlight + 2);
        this.activeResolveEvent = {
          heroName: rh.name,
          portraitPath: rh.portraitPath,
          isVirtuous: true,
          title: 'STALWART',
          subtitle: 'Resolve holds — nerves steadied and lantern light surges.'
        };
      } else {
        this.stats.afflictions += 1;
        rh.resolveState = 'afflicted';
        this.activeResolveEvent = {
          heroName: rh.name,
          portraitPath: rh.portraitPath,
          isVirtuous: false,
          title: 'FRENZIED',
          subtitle: 'Mind fractures — heightened fury, unnerving allies each turn.'
        };
      }
      this.emit();
      if (!(await this.wait(1950, gen))) return false;
      this.activeResolveEvent = null;
      this.emit();
    }
    return true;
  }

  private async advanceToNextTurn(gen: number) {
    if (gen !== this.runGeneration) return;

    if (this.enemies.every((e) => e.currentHP <= 0)) {
      this.isBusy = true;
      this.emit();
      if (!(await this.wait(1000, gen))) return;
      this.isBusy = false;
      if (this.currentNodeIndex === 1) {
        this.startNode(2);
      } else {
        this.screen = 'victory';
        this.emit();
      }
      return;
    }

    if (this.heroes.every((h) => h.currentHP <= 0)) {
      this.isBusy = true;
      this.emit();
      if (!(await this.wait(900, gen))) return;
      this.isBusy = false;
      this.screen = 'defeat';
      this.emit();
      return;
    }

    const aliveIds = new Set(this.allUnits.filter((u) => u.currentHP > 0).map((u) => u.id));
    this.turnQueue = this.turnQueue.filter((id) => aliveIds.has(id));

    if (this.turnQueue.length === 0) {
      this.roundNumber += 1;
      this.stats.totalRounds += 1;
      this.torchlight = Math.max(TORCH_MIN, this.torchlight - 1);
      this.rebuildTurnQueue();
    }

    const nextId = this.turnQueue.shift() ?? null;
    this.activeUnitId = nextId;
    if (!nextId) return;

    const unit = this.unitById(nextId);
    if (!unit) return;
    if (unit.isHero) {
      // Riposte holds until her next turn begins.
      unit.riposte = false;
    }
    // Skill & Ultimate cooldowns tick on every turn after round 1, including skipped ones.
    if (this.roundNumber > 1) {
      if (unit.skillCooldown > 0) unit.skillCooldown -= 1;
      if (unit.ultimateCooldown > 0) unit.ultimateCooldown -= 1;
    }
    const upkeep = this.turnStartUpkeep(unit);
    if (upkeep.ctx.floats.length > 0 && !(await this.playReaction(upkeep.ctx, unit.id, [unit.id], 'dreadMist', gen))) return;
    if (!upkeep.acts) {
      await this.advanceToNextTurn(gen);
      return;
    }

    if (unit.isHero) {
      const hero = unit;
      const pendingResolves: Combatant[] = [];
      if (hero.resolveState === 'afflicted') {
        for (const ally of this.heroes) {
          if (ally.id !== hero.id && ally.currentHP > 0) {
            const prev = ally.sanity;
            ally.sanity = Math.max(0, ally.sanity - 1);
            if (prev > 0 && ally.sanity === 0 && ally.resolveState === 'none') {
              pendingResolves.push(ally);
            }
          }
        }
      }
      if (pendingResolves.length > 0) {
        this.isBusy = true;
        this.emit();
        const ok = await this.processResolveQueue(pendingResolves, gen);
        if (!ok) return;
        this.isBusy = false;
      }
      this.selectedAbilityKind = 'basic';
      this.autoSelectDefaultTarget(hero, 'basic');
      this.emit();
    } else {
      // executeEnemyTurn publishes the actor and turn together.
      await this.executeEnemyTurn(unit, gen);
    }
  }

  /**
   * Turn-start upkeep: Block halves, then Burn, Poison and Bleed tick, then
   * Stun or Freeze may skip the turn. Synchronous so a quiet turn starts at once;
   * the caller shows any ticks before the unit acts.
   */
  private turnStartUpkeep(unit: Combatant): { ctx: Resolution; acts: boolean } {
    unit.shield = decayBlock(unit.shield);
    const ctx = this.liveResolution();
    for (const dot of DOT_ORDER) {
      const stacks = unit.status[dot];
      if (stacks <= 0 || unit.currentHP <= 0) continue;
      const tick = tickDot(dot, stacks);
      unit.status[dot] = tick.remaining;
      this.dealDirect(ctx, unit, tick.damage, dot);
    }
    let skipped = false;
    if (unit.currentHP > 0 && unit.status.skipTurns > 0) {
      unit.status.skipTurns -= 1;
      skipped = true;
      ctx.floats.push({ targetId: unit.id, text: 'Stunned', colorHex: pixi('floatHurt'), isLarge: false });
    } else if (unit.status.ccImmunityTurns > 0) {
      unit.status.ccImmunityTurns -= 1;
    }
    return { ctx, acts: unit.currentHP > 0 && !skipped };
  }

  private liveResolution(): Resolution {
    return { heroes: this.heroes, enemies: this.enemies, torchlight: this.torchlight, floats: [], damageDealt: 0, bossPhaseShift: false };
  }

  /** Commits a live resolution's shared results and shows it as a reaction nobody performs. */
  private async playReaction(ctx: Resolution, actorId: string, targetIds: string[], vfx: VFXStyle, gen: number): Promise<boolean> {
    const event = this.commit(ctx, {
      actorId,
      targetIds,
      vfx,
      isUltimate: false,
      screenShake: 3,
      tick: true
    });
    this.isBusy = true;
    this.latestAnimationEvent = event;
    this.emit();
    if (!(await this.wait(620, gen))) return false;
    if (!(await this.finishAction(event, gen)) || gen !== this.runGeneration) return false;
    this.isBusy = false;
    return true;
  }

  private commit(
    ctx: Resolution,
    ev: Omit<BattleAnimationEvent, 'id' | 'floatingTexts' | 'bossPhaseShift'>
  ): BattleAnimationEvent {
    this.torchlight = ctx.torchlight;
    this.stats.totalDamageDealt += ctx.damageDealt;
    return { id: this.animCounter++, ...ev, floatingTexts: ctx.floats, bossPhaseShift: ctx.bossPhaseShift };
  }

  async confirmSelectedAbility() {
    if (!this.isPlayerTurn || !this.activeHero || !this.selectedAbility) return;
    const hero = this.activeHero;
    const ability = this.selectedAbility;
    if (ability.kind === 'skill' && hero.skillCooldown > 0) return;
    if (ability.kind === 'ultimate' && hero.ultimateCooldown > 0) return;

    const targetIds = [...this.highlightedTargetIds];
    if (targetIds.length === 0) return;

    const gen = this.runGeneration;
    this.isBusy = true;
    this.inspectedUnitId = null;
    // Lock acting hero + all targets in foreground until the ability animation completes!
    this.activeActionActorId = hero.id;
    this.activeActionTargetIds = [...targetIds];
    if (ability.kind === 'skill') {
      hero.skillCooldown = ability.cooldownTurns ?? 2;
    } else if (ability.kind === 'ultimate') {
      hero.ultimateCooldown = ability.cooldownTurns ?? 4;
    }
    this.emit();

    if (ability.kind === 'ultimate' && hero.ultimateArtPath) {
      sound.playUltimateCutIn();
      this.activeUltimateBanner = {
        heroName: hero.name,
        abilityName: ability.name,
        artPath: hero.ultimateArtPath,
        accentHex: ability.accentHex
      };
      this.emit();
      if (!(await this.wait(1250, gen))) return;
      this.activeUltimateBanner = null;
      this.emit();
    }

    const ctx = this.liveResolution();
    this.applyAbility(ctx, hero, ability, targetIds, this.primaryTargetEnemyId);
    const event = this.commit(ctx, {
      actorId: hero.id,
      targetIds,
      vfx: ability.vfx,
      isUltimate: ability.kind === 'ultimate',
      screenShake: ability.kind === 'ultimate' ? 14 : ability.kind === 'skill' ? 7 : 4
    });
    this.latestAnimationEvent = event;
    this.emit();

    if (!(await this.wait(this.actionMs[event.vfx] ?? (ability.kind === 'ultimate' ? 980 : 740), gen))) return;

    if (!(await this.finishAction(event, gen)) || gen !== this.runGeneration) return;
    this.isBusy = false;
    await this.advanceToNextTurn(gen);
  }

  private async finishAction(event: BattleAnimationEvent, gen: number) {
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];

    if (event.bossPhaseShift) {
      sound.playResolveBell(false);
      this.activePhaseBanner = {
        bossName: 'THE WEEPING SERAPH',
        title: 'CHOIR UNBOUND',
        subtitle: 'The lantern falters as judgment gathers.'
      };
      this.emit();
      if (!(await this.wait(1550, gen))) return false;
      this.activePhaseBanner = null;
      this.emit();
    }
    return true;
  }

  /**
   * One damage packet: Block, then Armor for Physical and Stun. Health damage adds
   * Bleed, Burn or Poison stacks of the same amount, or Stun and Freeze buildup.
   * Returns the Health damage dealt.
   */
  private hit(ctx: Resolution, target: Combatant, raw: number, type: DamageType): number {
    if (target.currentHP <= 0 || raw <= 0) return 0;
    const res = resolveHit(raw, type, target.shield, target.status.armor);
    target.shield = res.blockLeft;
    target.status.armor = res.armorLeft;
    const hpBefore = target.currentHP;
    const dealt = this.dealDirect(ctx, target, res.healthDamage, type);
    if (dealt > 0 && target.currentHP > 0) {
      if (isDot(type)) {
        target.status[type] += dealt;
      } else if (type === 'stun' || type === 'freeze') {
        const cc = addCrowdControl(target.status, type, dealt, ccThreshold(target.isHero, target.maxHP, hpBefore));
        target.status = cc.stacks;
        if (cc.triggered) {
          ctx.floats.push({ targetId: target.id, text: type === 'stun' ? 'Stunned' : 'Frozen', colorHex: pixi('floatHurt'), isLarge: false });
        }
      }
    }
    return dealt;
  }

  /** Health damage that ignores Block and Armor: damage over time and detonations. */
  private dealDirect(ctx: Resolution, target: Combatant, amount: number, _type: DamageType): number {
    const dealt = Math.min(target.currentHP, Math.max(0, amount));
    if (dealt <= 0) return 0;
    target.currentHP -= dealt;
    if (target.currentHP <= 0) target.riposte = false;
    ctx.floats.push({
      targetId: target.id,
      text: target.isHero ? `-${dealt}` : `${dealt}`,
      colorHex: pixi(target.isHero ? 'floatHurt' : 'floatDamage'),
      isLarge: false
    });
    if (!target.isHero) {
      ctx.damageDealt += dealt;
      if (target.isBoss && !target.bossPhaseTwo && target.currentHP > 0 && target.currentHP / target.maxHP <= 0.52) {
        target.bossPhaseTwo = true;
        target.ultimateCooldown = 0;
        target.nextIntent = { type: 'seraphJudgment', damage: 2, sanityDrain: 2, kind: 'ultimate' };
        ctx.torchlight = Math.max(TORCH_MIN, ctx.torchlight - 2);
        ctx.bossPhaseShift = true;
      }
    }
    return dealt;
  }

  private heal(ctx: Resolution, h: Combatant, amount: number) {
    const healed = Math.min(h.maxHP - h.currentHP, amount);
    if (healed <= 0) return;
    h.currentHP += healed;
    ctx.floats.push({ targetId: h.id, text: `+${healed}`, colorHex: pixi('floatHeal'), isLarge: false });
  }

  /** Resolves a hero ability against `ctx`, the live battle or a preview copy. Uses no randomness. */
  private applyAbility(ctx: Resolution, hero: Combatant, ability: Ability, targetIds: string[], primary: string | null) {
    const enemyTargets = () => targetIds.map((id) => ctx.enemies.find((e) => e.id === id && e.currentHP > 0)).filter((e) => e !== undefined);
    const allyTargets = () => targetIds.map((id) => ctx.heroes.find((h) => h.id === id && h.currentHP > 0)).filter((h) => h !== undefined);
    const living = () => ctx.heroes.filter((h) => h.currentHP > 0);

    for (const eff of ability.effects) {
      switch (eff.type) {
        case 'damage': {
          let primaryDealt = 0;
          let totalDealt = 0;
          const raw = outgoingDamage(hero, eff.amount, eff.damageType);
          for (const e of enemyTargets()) {
            const d = this.hit(ctx, e, raw, eff.damageType);
            totalDealt += d;
            if (e.id === primary || targetIds.length === 1) primaryDealt += d;
          }
          if (eff.leech) this.heal(ctx, hero, leechHeal(primaryDealt));
          if (eff.partyLeech) for (const h of living()) this.heal(ctx, h, leechHeal(totalDealt));
          break;
        }
        case 'detonate':
          for (const e of enemyTargets()) {
            const stacks = e.status[eff.status];
            if (stacks <= 0) continue;
            e.status[eff.status] = 0;
            this.dealDirect(ctx, e, remainingDotDamage(eff.status, stacks), eff.status);
          }
          break;
        case 'heal':
          for (const ally of allyTargets()) this.heal(ctx, ally, eff.amount);
          break;
        case 'riposte':
          hero.riposte = true;
          break;
        case 'shield':
          for (const ally of eff.target === 'self' ? [hero] : allyTargets()) ally.shield += eff.amount;
          break;
        case 'armor':
          for (const ally of eff.target === 'self' ? [hero] : allyTargets()) ally.status.armor += eff.amount;
          break;
        case 'thorns':
          for (const ally of eff.target === 'self' ? [hero] : allyTargets()) ally.status.thorns += eff.amount;
          break;
        case 'hpCost': {
          const cost = hpCostOf(hero, eff.amount);
          if (cost > 0) {
            hero.currentHP -= cost;
            ctx.floats.push({ targetId: hero.id, text: `-${cost}`, colorHex: pixi('floatHurt'), isLarge: false });
          }
          break;
        }
        case 'sanity':
          for (const ally of eff.target === 'self' ? [hero] : allyTargets()) {
            ally.sanity = Math.min(SANITY_MAX, ally.sanity + eff.amount);
          }
          break;
        case 'torchlight':
          ctx.torchlight = clamp(ctx.torchlight + eff.delta, TORCH_MIN, TORCH_MAX);
          break;
      }
    }
  }

  private async executeEnemyTurn(enemy: Combatant, gen: number) {
    this.isBusy = true;
    const aliveHeroes = this.heroes.filter((h) => h.currentHP > 0);
    if (aliveHeroes.length === 0) {
      this.isBusy = false;
      await this.advanceToNextTurn(gen);
      return;
    }

    this.activeActionActorId = enemy.id;
    this.activeActionTargetIds = [];
    this.emit();

    if (!(await this.wait(320, gen))) return;

    const intent = enemy.nextIntent;
    const damage = intent.damage + (this.torchlight < TORCH_FAILING ? 1 : 0);
    const baseDrain = intent.type === 'strike' ? 0 : intent.sanityDrain;
    const drain = baseDrain > 0 && this.torchlight < TORCH_GUTTERING ? baseDrain + 1 : baseDrain;
    const area = intent.type === 'aoeDread' || intent.type === 'seraphJudgment';
    const vfx: VFXStyle = intent.type === 'strike' ? 'shadowClaw' : intent.type === 'seraphJudgment' ? 'seraphJudgement' : 'dreadMist';

    let targets: Combatant[];
    if (area) {
      targets = aliveHeroes;
    } else if (intent.type === 'strike') {
      const bodyguard = aliveHeroes.find((h) => h.id === 'hero_bodyguard');
      targets = [bodyguard && this.rng() < 0.55 ? bodyguard : aliveHeroes[Math.floor(this.rng() * aliveHeroes.length)]];
    } else {
      targets = [aliveHeroes[Math.floor(this.rng() * aliveHeroes.length)]];
    }

    // Riposte intercepts the whole attack, whoever it was aimed at: no damage, no drain.
    const parry = aliveHeroes.find((h) => h.riposte);
    const ctx = this.liveResolution();
    const pendingResolves: Combatant[] = [];
    const struck: Combatant[] = [];
    if (parry) {
      targets = [parry];
      ctx.floats.push({ targetId: parry.id, text: 'Parry', colorHex: pixi('floatHeal'), isLarge: false });
    } else {
      for (const h of targets) {
        this.hit(ctx, h, damage, 'physical');
        struck.push(h);
        if (drain > 0 && h.currentHP > 0) {
          const prev = h.sanity;
          h.sanity = Math.max(0, h.sanity - drain);
          if (prev > 0 && h.sanity === 0 && h.resolveState === 'none') pendingResolves.push(h);
        }
      }
    }
    const targetIds = targets.map((h) => h.id);

    // Put the ability this intent cast on cooldown, then queue next turn's ability. The kind
    // comes from the intent itself: inferring it from cooldowns that ticked since the roll
    // would burn a freshly readied Ultimate without ever casting it.
    const chosenKind: AbilityKind = intent.type === 'seraphJudgment' ? 'ultimate' : (intent.kind ?? 'basic');
    const chosenAb = enemy.abilities.find((a) => a.kind === chosenKind);
    if (chosenKind === 'ultimate') {
      enemy.ultimateCooldown = chosenAb?.cooldownTurns ?? 4;
    } else if (chosenKind === 'skill') {
      enemy.skillCooldown = chosenAb?.cooldownTurns ?? 2;
    }

    this.rollNextIntent(enemy);

    this.activeActionActorId = enemy.id;
    this.activeActionTargetIds = [...targetIds];
    this.latestAnimationEvent = this.commit(ctx, {
      actorId: enemy.id,
      targetIds,
      vfx,
      isUltimate: enemy.isBoss && enemy.bossPhaseTwo,
      screenShake: enemy.isBoss ? 12 : 6
    });
    this.emit();

    if (!(await this.wait(800, gen))) return;

    if (parry && enemy.currentHP > 0) {
      // The parried blow returns as Bleed damage of the same size.
      parry.riposte = false;
      const counter = this.liveResolution();
      this.hit(counter, enemy, damage, 'bleed');
      const basic = parry.abilities.find((a) => a.kind === 'basic');
      this.activeActionActorId = parry.id;
      this.activeActionTargetIds = [enemy.id];
      const response = this.commit(counter, {
        actorId: parry.id,
        targetIds: [enemy.id],
        vfx: basic?.vfx ?? 'rapierLunge',
        isUltimate: false,
        screenShake: 5
      });
      this.latestAnimationEvent = response;
      this.emit();
      if (!(await this.wait(this.actionMs[response.vfx] ?? 740, gen))) return;
      if (!(await this.finishAction(response, gen)) || gen !== this.runGeneration) return;
    }

    // Thorns: each struck hero spends every stack on the attacker, even if Block absorbed the hit.
    const thorns = struck.filter((h) => h.status.thorns > 0);
    if (thorns.length > 0 && enemy.currentHP > 0) {
      const reaction = this.liveResolution();
      for (const h of thorns) {
        const spent = h.status.thorns;
        h.status.thorns = 0;
        this.hit(reaction, enemy, spent, 'nature');
      }
      this.activeActionTargetIds = [enemy.id];
      if (!(await this.playReaction(reaction, enemy.id, [enemy.id], 'swornWard', gen))) return;
      this.isBusy = true;
    }

    this.activeActionActorId = null;
    this.activeActionTargetIds = [];

    if (pendingResolves.length > 0) {
      const ok = await this.processResolveQueue(pendingResolves, gen);
      if (!ok) return;
    }

    this.isBusy = false;
    await this.advanceToNextTurn(gen);
  }

  private rollNextIntent(enemy: Combatant) {
    // Enemies play by the same Basic / Skill / Ultimate cooldown rules as heroes.
    const ult = enemy.abilities.find((a) => a.kind === 'ultimate');
    const skill = enemy.abilities.find((a) => a.kind === 'skill');
    const basic = enemy.abilities.find((a) => a.kind === 'basic');
    const chosen =
      ult && enemy.ultimateCooldown === 0
        ? ult
        : skill && enemy.skillCooldown === 0
          ? skill
          : basic ?? skill ?? ult;

    const dmgEff = chosen?.effects.find((e) => e.type === 'damage');
    if (!chosen || !dmgEff) {
      enemy.nextIntent = { type: 'strike', damage: 1 };
      return;
    }
    const damage = dmgEff.amount;
    const sanityDrain = dmgEff.sanityDrain ?? 0;
    const kind = chosen.kind;

    if (chosen.vfx === 'seraphJudgement') {
      enemy.nextIntent = { type: 'seraphJudgment', damage, sanityDrain, kind };
    } else if (chosen.targetScope === 'allEnemies') {
      enemy.nextIntent = { type: 'aoeDread', damage, sanityDrain, kind };
    } else if (sanityDrain > 0) {
      enemy.nextIntent = { type: 'dread', damage, sanityDrain, kind };
    } else {
      enemy.nextIntent = { type: 'strike', damage, kind };
    }
  }
}
