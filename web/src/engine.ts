import { sound } from './audio';
import { makeBossEncounter, makeNode1Enemies, makeStartingParty } from './content';

import {
  Ability,
  AbilityKind,
  AppScreen,
  BattleAnimationEvent,
  Combatant,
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

export function getEffectiveSanityTier(c: Combatant): SanityTier {
  if (c.resolveState === 'afflicted' || c.resolveState === 'virtuous') {
    return c.resolveState;
  }
  return c.sanity >= 60 ? 'lucid' : 'frayed';
}

export function getEffectiveAttack(c: Combatant): number {
  let mult = 1.0;
  if (c.atkBuffTurns > 0) mult += 0.25;
  const tier = getEffectiveSanityTier(c);
  if (tier === 'frayed') mult += 0.15;
  else if (tier === 'afflicted') mult += 0.25;
  else if (tier === 'virtuous') mult += 0.20;
  return c.attack * mult;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function emptyPreview(targetId: string): TargetPreview {
  return {
    targetId,
    predictedDamage: 0,
    predictedHeal: 0,
    predictedShield: 0,
    appliesMark: false,
    restoresSanity: false,
    boostsAttack: false,
    reducesCooldown: false,
    torchDelta: 0,
    selfCost: 0,
    guards: false
  };
}

/** Damage multiplier from an execute clause against a foe at its current HP. */
function executeMult(enemy: Combatant, eff: { executeBelow?: number; executeMultiplier?: number }): number {
  if (eff.executeBelow === undefined || eff.executeMultiplier === undefined) return 1.0;
  return enemy.currentHP / enemy.maxHP < eff.executeBelow ? eff.executeMultiplier : 1.0;
}

/** HP a caster pays for an hpCost effect; never drops them below 1 HP. */
function hpCostOf(hero: Combatant, ratio: number): number {
  return Math.min(Math.max(0, hero.currentHP - 1), Math.round(hero.maxHP * ratio));
}

export class CombatEngine {
  screen: AppScreen = 'title';
  currentNodeIndex = 1;
  torchlight = 84;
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
    totalCrits: 0,
    resolveChecks: 0,
    virtues: 0,
    afflictions: 0
  };

  private animCounter = 1;
  private runGeneration = 0;
  private listeners = new Set<() => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private async wait(ms: number, gen: number): Promise<boolean> {
    await sleep(ms);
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
      case 'singleEnemy': {
        const cur = this.enemies.find((e) => e.id === this.selectedTargetId && e.currentHP > 0);
        if (cur) return new Set([cur.id]);
        const first = this.enemies.find((e) => e.currentHP > 0);
        return first ? new Set([first.id]) : new Set();
      }
      case 'blastEnemy': {
        const alive = this.enemies.filter((e) => e.currentHP > 0);
        if (!alive.length) return new Set();
        const found = alive.findIndex((e) => e.id === this.selectedTargetId);
        const idx = found >= 0 ? found : middleIndex(alive.length);
        const set = new Set<string>([alive[idx].id]);
        if (idx - 1 >= 0) set.add(alive[idx - 1].id);
        if (idx + 1 < alive.length) set.add(alive[idx + 1].id);
        return set;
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
    if (ability.targetScope === 'singleAlly' || ability.targetScope === 'allAllies') return null;
    const cur = this.enemies.find((e) => e.id === this.selectedTargetId && e.currentHP > 0);
    if (cur) return cur.id;
    const alive = this.enemies.filter((e) => e.currentHP > 0);
    if (!alive.length) return null;
    const multi = ability.targetScope === 'blastEnemy' || ability.targetScope === 'allEnemies';
    return (multi ? alive[middleIndex(alive.length)] : alive[0]).id;
  }

  get targetPreviews(): Map<string, TargetPreview> {
    const map = new Map<string, TargetPreview>();
    if (!this.isPlayerTurn || !this.activeHero || !this.selectedAbility) return map;
    const hero = this.activeHero;
    const ability = this.selectedAbility;
    const targets = [...this.highlightedTargetIds];
    const primary = this.primaryTargetEnemyId;
    const relicBonus = this.activeRelic ? 1.2 : 1.0;

    const getOrCreate = (id: string) => {
      let p = map.get(id);
      if (!p) {
        p = emptyPreview(id);
        map.set(id, p);
      }
      return p;
    };

    // Marks applied by an earlier effect of this ability already count for its later damage.
    const markedBefore = new Set<string>();
    const estDmg = (enemy: Combatant, mult: number) =>
      Math.max(
        5,
        Math.round(
          getEffectiveAttack(hero) * mult * relicBonus * (enemy.markedTurns > 0 || markedBefore.has(enemy.id) ? 1.2 : 1.0)
        )
      );

    for (const eff of ability.effects) {
      switch (eff.type) {
        case 'damage': {
          const tier = getEffectiveSanityTier(hero);
          const frayedMult =
            eff.frayedBonus && (tier === 'frayed' || tier === 'afflicted') ? eff.frayedBonus : 1.0;
          let totalPrimaryDmg = 0;
          let totalDmg = 0;
          for (const tid of targets) {
            const e = this.enemies.find((x) => x.id === tid && x.currentHP > 0);
            if (!e) continue;
            const splash = eff.splashMultiplier !== undefined && tid !== primary ? eff.splashMultiplier : 1.0;
            const dmg = estDmg(e, eff.multiplier * frayedMult * splash * executeMult(e, eff));
            getOrCreate(tid).predictedDamage += dmg;
            totalDmg += dmg;
            if (tid === primary || targets.length === 1) totalPrimaryDmg += dmg;
          }
          if (eff.lifestealRatio) {
            const base = eff.lifestealParty ? totalDmg : totalPrimaryDmg;
            if (base > 0) {
              const heal = Math.max(eff.lifestealMin ?? 0, Math.floor(base * eff.lifestealRatio));
              const healed = eff.lifestealParty ? this.heroes.filter((h) => h.currentHP > 0) : [hero];
              for (const h of healed) getOrCreate(h.id).predictedHeal += heal;
            }
          }
          break;
        }
        case 'applyMark':
          for (const tid of targets) {
            getOrCreate(tid).appliesMark = true;
            markedBefore.add(tid);
          }
          break;
        case 'heal':
          for (const tid of targets) getOrCreate(tid).predictedHeal += eff.amount;
          break;
        case 'shield':
          if (eff.target === 'self') {
            getOrCreate(hero.id).predictedShield += eff.amount;
          } else {
            for (const tid of targets) getOrCreate(tid).predictedShield += eff.amount;
          }
          break;
        case 'hpCost':
          getOrCreate(hero.id).selfCost += hpCostOf(hero, eff.ratio);
          break;
        case 'guard':
          for (const tid of targets) {
            if (tid !== hero.id) getOrCreate(tid).guards = true;
          }
          break;
        case 'sanity':
          if (eff.target === 'self') {
            getOrCreate(hero.id).restoresSanity = true;
          } else {
            for (const tid of targets) getOrCreate(tid).restoresSanity = true;
          }
          break;
        case 'atkBuff':
          for (const tid of targets) getOrCreate(tid).boostsAttack = true;
          break;
        case 'reduceCooldown':
          for (const tid of targets) {
            if (tid !== hero.id) getOrCreate(tid).reducesCooldown = true;
          }
          break;
        case 'torchlight':
          getOrCreate(hero.id).torchDelta += eff.delta;
          break;
      }
    }

    return map;
  }

  private resetBattleCooldowns() {
    const relicReduction = this.activeRelic ? 1 : 0;
    for (const h of this.heroes) {
      const skill = h.abilities.find((a) => a.kind === 'skill');
      const ult = h.abilities.find((a) => a.kind === 'ultimate');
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
    this.torchlight = 84;
    this.activeRelic = null;
    this.shrineChoiceMade = false;
    this.shrineResultText = null;
    this.latestAnimationEvent = null;
    this.stats = {
      totalRounds: 1,
      totalDamageDealt: 0,
      totalCrits: 0,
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
    for (const h of this.heroes) h.guardedBy = null;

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
        if (h.currentHP > 0) h.shield = 15;
      }
      this.screen = 'battle';
      this.rebuildTurnQueue();
      void this.advanceToNextTurn(this.runGeneration);
    }
  }

  chooseShrine(choice: 'brazier' | 'rations' | 'reliquary') {
    if (this.shrineChoiceMade) return;
    if (choice === 'brazier') {
      this.torchlight = Math.min(100, this.torchlight + 38);
      for (const h of this.heroes) {
        if (h.currentHP > 0) {
          h.sanity = Math.min(100, h.sanity + 26);
          if (h.resolveState === 'afflicted' && h.sanity >= 50) {
            h.resolveState = 'none';
          }
        }
      }
      this.shrineResultText = 'The brazier flares warm against the dark. Torchlight and composure restored.';
      this.shrineChoiceMade = true;
    } else if (choice === 'rations') {
      let revived = false;
      for (const h of this.heroes) {
        if (h.currentHP <= 0) {
          h.currentHP = Math.round(h.maxHP * 0.45);
          h.sanity = Math.max(40, h.sanity);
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
          h.sanity = Math.max(15, h.sanity - 18);
        }
      }
      this.activeRelic = {
        id: 'crown_gilded_thorns',
        name: 'Crown of Gilded Thorns',
        description: '+20% party damage and -1 starting Ultimate cooldown.'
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
      scope === 'singleEnemy' || scope === 'blastEnemy'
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

    if ((scope === 'singleEnemy' || scope === 'blastEnemy') && !unit.isHero) {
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
    if (ability.targetScope === 'blastEnemy' || ability.targetScope === 'allEnemies') {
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
      const isVirtuous = Math.random() < 0.3;
      sound.playResolveBell(isVirtuous);
      if (isVirtuous) {
        this.stats.virtues += 1;
        rh.resolveState = 'virtuous';
        rh.sanity = 55;
        rh.atkBuffTurns = 3;
        this.torchlight = Math.min(100, this.torchlight + 18);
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
      this.torchlight = Math.max(10, this.torchlight - 7);
      this.rebuildTurnQueue();
    }

    const nextId = this.turnQueue.shift() ?? null;
    this.activeUnitId = nextId;
    if (!nextId) return;

    const hero = this.heroes.find((h) => h.id === nextId);
    if (hero) {
      // Guards last until their protector acts again.
      for (const ally of this.heroes) {
        if (ally.guardedBy === hero.id) ally.guardedBy = null;
      }
      // Tick down Skill & Ultimate cooldowns on every turn after round 1
      if (this.roundNumber > 1) {
        if (hero.skillCooldown > 0) hero.skillCooldown -= 1;
        if (hero.ultimateCooldown > 0) hero.ultimateCooldown -= 1;
      }
      const pendingResolves: Combatant[] = [];
      if (hero.resolveState === 'afflicted') {
        for (const ally of this.heroes) {
          if (ally.id !== hero.id && ally.currentHP > 0) {
            const prev = ally.sanity;
            ally.sanity = Math.max(0, ally.sanity - 8);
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
      const enemy = this.enemies.find((e) => e.id === nextId);
      if (enemy) {
        if (enemy.markedTurns > 0) enemy.markedTurns -= 1;
        if (this.roundNumber > 1) {
          if (enemy.skillCooldown > 0) enemy.skillCooldown -= 1;
          if (enemy.ultimateCooldown > 0) enemy.ultimateCooldown -= 1;
        }
        this.emit();
        await this.executeEnemyTurn(enemy, gen);
      }
    }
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

    const hadAtkBuff = hero.atkBuffTurns > 0;
    const buffsSelf =
      targetIds.includes(hero.id) && ability.effects.some((e) => e.type === 'atkBuff');
    const event = this.resolveHeroAbility(hero, ability, targetIds);
    // Decrement existing Attack buff after the hero acts (so a 2-turn buff lasts 2 full actions)
    if (hadAtkBuff && !buffsSelf && hero.atkBuffTurns > 0) {
      hero.atkBuffTurns -= 1;
    }
    this.latestAnimationEvent = event;
    this.emit();

    if (!(await this.wait(ability.kind === 'ultimate' ? 980 : 740, gen))) return;

    // Animation complete — release foreground lock before next turn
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
      if (!(await this.wait(1550, gen))) return;
      this.activePhaseBanner = null;
      this.emit();
    }

    this.isBusy = false;
    await this.advanceToNextTurn(gen);
  }

  private resolveHeroAbility(hero: Combatant, ability: Ability, targetIds: string[]): BattleAnimationEvent {
    const floats: FloatingTextSpec[] = [];
    let bossPhaseShift = false;
    const relicBonus = this.activeRelic ? 1.2 : 1.0;
    const lowTorchCrit = this.torchlight < 40 ? 0.25 : 0.12;
    const primary = this.primaryTargetEnemyId;

    const calcDmg = (enemy: Combatant, mult: number, extraCrit = 0): [number, boolean] => {
      let raw = getEffectiveAttack(hero) * mult * relicBonus;
      if (enemy.markedTurns > 0) raw *= 1.2;
      const isCrit = Math.random() < lowTorchCrit + extraCrit;
      if (isCrit) raw *= 1.45;
      const variance = 0.94 + Math.random() * 0.12;
      return [Math.max(5, Math.round(raw * variance)), isCrit];
    };

    const hitEnemy = (enemy: Combatant, dmg: number, isCrit: boolean) => {
      enemy.currentHP = Math.max(0, enemy.currentHP - dmg);
      this.stats.totalDamageDealt += dmg;
      if (isCrit) this.stats.totalCrits += 1;
      floats.push({
        targetId: enemy.id,
        text: isCrit ? `${dmg}!` : `${dmg}`,
        colorHex: isCrit ? 0xffe485 : 0xffffff,
        isLarge: isCrit
      });
      if (enemy.isBoss && !enemy.bossPhaseTwo && enemy.currentHP > 0 && enemy.currentHP / enemy.maxHP <= 0.52) {
        enemy.bossPhaseTwo = true;
        enemy.ultimateCooldown = 0;
        enemy.nextIntent = { type: 'seraphJudgment', damage: 24, sanityDrain: 24 };
        this.torchlight = Math.max(15, this.torchlight - 20);
        bossPhaseShift = true;
      }
    };

    for (const eff of ability.effects) {
      switch (eff.type) {
        case 'damage': {
          const tier = getEffectiveSanityTier(hero);
          const frayedMult =
            eff.frayedBonus && (tier === 'frayed' || tier === 'afflicted') ? eff.frayedBonus : 1.0;
          let primaryDealt = 0;
          let totalDealt = 0;
          for (const tid of targetIds) {
            const e = this.enemies.find((x) => x.id === tid && x.currentHP > 0);
            if (!e) continue;
            const splash = eff.splashMultiplier !== undefined && tid !== primary ? eff.splashMultiplier : 1.0;
            const [d, c] = calcDmg(e, eff.multiplier * frayedMult * splash * executeMult(e, eff), eff.extraCrit ?? 0);
            hitEnemy(e, d, c);
            totalDealt += d;
            if (tid === primary || targetIds.length === 1) primaryDealt += d;
          }
          if (eff.lifestealRatio) {
            const base = eff.lifestealParty ? totalDealt : primaryDealt;
            if (base > 0) {
              const heal = Math.max(eff.lifestealMin ?? 0, Math.floor(base * eff.lifestealRatio));
              const healed = eff.lifestealParty ? this.heroes.filter((h) => h.currentHP > 0) : [hero];
              for (const h of healed) {
                h.currentHP = Math.min(h.maxHP, h.currentHP + heal);
                floats.push({ targetId: h.id, text: `+${heal}`, colorHex: 0x8fd6b4, isLarge: false });
              }
            }
          }
          break;
        }
        case 'applyMark':
          for (const tid of targetIds) {
            const e = this.enemies.find((x) => x.id === tid && x.currentHP > 0);
            if (e) e.markedTurns = eff.turns;
          }
          break;
        case 'heal':
          for (const tid of targetIds) {
            const ally = this.heroes.find((x) => x.id === tid && x.currentHP > 0);
            if (ally) {
              ally.currentHP = Math.min(ally.maxHP, ally.currentHP + eff.amount);
              floats.push({ targetId: ally.id, text: `+${eff.amount}`, colorHex: 0x8fd6b4, isLarge: false });
            }
          }
          break;
        case 'shield':
          if (eff.target === 'self') {
            hero.shield += eff.amount;
          } else {
            for (const tid of targetIds) {
              const ally = this.heroes.find((x) => x.id === tid && x.currentHP > 0);
              if (ally) {
                ally.shield += eff.amount;
              }
            }
          }
          break;
        case 'hpCost': {
          const cost = hpCostOf(hero, eff.ratio);
          if (cost > 0) {
            hero.currentHP -= cost;
            floats.push({ targetId: hero.id, text: `-${cost}`, colorHex: 0xff5a67, isLarge: false });
          }
          break;
        }
        case 'guard':
          for (const tid of targetIds) {
            const ally = this.heroes.find((x) => x.id === tid && x.currentHP > 0 && x.id !== hero.id);
            if (ally) ally.guardedBy = hero.id;
          }
          break;
        case 'sanity':
          if (eff.target === 'self') {
            hero.sanity = Math.min(100, hero.sanity + eff.amount);
          } else {
            for (const tid of targetIds) {
              const ally = this.heroes.find((x) => x.id === tid && x.currentHP > 0);
              if (ally) ally.sanity = Math.min(100, ally.sanity + eff.amount);
            }
          }
          break;
        case 'atkBuff':
          for (const tid of targetIds) {
            const ally = this.heroes.find((x) => x.id === tid && x.currentHP > 0);
            if (ally) {
              ally.atkBuffTurns = Math.max(ally.atkBuffTurns, eff.turns);
            }
          }
          break;
        case 'reduceCooldown':
          for (const tid of targetIds) {
            const ally = this.heroes.find((x) => x.id === tid && x.currentHP > 0 && x.id !== hero.id);
            if (ally && ally.ultimateCooldown > 0) {
              ally.ultimateCooldown = Math.max(0, ally.ultimateCooldown - eff.turns);
            }
          }
          break;
        case 'torchlight':
          this.torchlight = Math.max(10, Math.min(100, this.torchlight + eff.delta));
          break;
      }
    }

    return {
      id: this.animCounter++,
      actorId: hero.id,
      targetIds,
      vfx: ability.vfx,
      isUltimate: ability.kind === 'ultimate',
      floatingTexts: floats,
      screenShake: ability.kind === 'ultimate' ? 14 : ability.kind === 'skill' ? 7 : 4,
      bossPhaseShift
    };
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

    const darkDmgMult = this.torchlight < 40 ? 1.2 : 1.0;
    const darkDreadMult = this.torchlight < 50 ? 1.25 : 1.0;

    let targetIds: string[] = [];
    const floats: FloatingTextSpec[] = [];
    let vfx: VFXStyle = 'shadowClaw';
    const pendingResolves: Combatant[] = [];

    const hitHero = (h: Combatant, dmg: number, san: number) => {
      let rem = dmg;
      if (h.shield > 0) {
        const abs = Math.min(h.shield, rem);
        h.shield -= abs;
        rem -= abs;
      }
      h.currentHP = Math.max(0, h.currentHP - rem);
      if (rem > 0) {
        floats.push({ targetId: h.id, text: `-${rem}`, colorHex: 0xff5a67, isLarge: false });
      }
      if (san > 0 && h.currentHP > 0) {
        const prev = h.sanity;
        h.sanity = Math.max(0, h.sanity - san);
        if (prev > 0 && h.sanity === 0 && h.resolveState === 'none') {
          pendingResolves.push(h);
        }
      }
    };

    // A guarded hero's living protector takes single-target attacks in their place.
    const intercept = (h: Combatant): Combatant => {
      const protector = h.guardedBy ? aliveHeroes.find((p) => p.id === h.guardedBy) : undefined;
      if (!protector || protector.id === h.id) return h;
      floats.push({ targetId: protector.id, text: 'Intercept', colorHex: 0xa7e8ff, isLarge: false });
      return protector;
    };

    const intent = enemy.nextIntent;
    if (intent.type === 'strike') {
      const guard = aliveHeroes.find((h) => h.id === 'hero_bodyguard');
      const target = intercept(
        guard && Math.random() < 0.55 ? guard : aliveHeroes[Math.floor(Math.random() * aliveHeroes.length)]
      );
      targetIds = [target.id];
      vfx = 'shadowClaw';
      hitHero(target, Math.round(intent.damage * darkDmgMult), 0);
    } else if (intent.type === 'dread') {
      const target = intercept(aliveHeroes[Math.floor(Math.random() * aliveHeroes.length)]);
      targetIds = [target.id];
      vfx = 'dreadMist';
      hitHero(target, Math.round(intent.damage * darkDmgMult), Math.round(intent.sanityDrain * darkDreadMult));
    } else if (intent.type === 'aoeDread') {
      targetIds = aliveHeroes.map((h) => h.id);
      vfx = 'dreadMist';
      for (const h of aliveHeroes) {
        hitHero(h, Math.round(intent.damage * darkDmgMult), Math.round(intent.sanityDrain * darkDreadMult));
      }
    } else {
      targetIds = aliveHeroes.map((h) => h.id);
      vfx = 'seraphJudgement';
      for (const h of aliveHeroes) {
        hitHero(h, Math.round(intent.damage * darkDmgMult), Math.round(intent.sanityDrain * darkDreadMult));
      }
    }

    // Put the enemy ability that produced this turn on cooldown, then queue next turn's ability
    const chosenKind: AbilityKind =
      intent.type === 'seraphJudgment' || enemy.ultimateCooldown === 0
        ? 'ultimate'
        : enemy.skillCooldown === 0 && (intent.type === 'dread' || intent.type === 'aoeDread')
          ? 'skill'
          : 'basic';
    const chosenAb = enemy.abilities.find((a) => a.kind === chosenKind);
    if (chosenKind === 'ultimate') {
      enemy.ultimateCooldown = chosenAb?.cooldownTurns ?? 4;
    } else if (chosenKind === 'skill') {
      enemy.skillCooldown = chosenAb?.cooldownTurns ?? 2;
    }

    this.rollNextIntent(enemy);

    this.activeActionActorId = enemy.id;
    this.activeActionTargetIds = [...targetIds];
    this.latestAnimationEvent = {
      id: this.animCounter++,
      actorId: enemy.id,
      targetIds,
      vfx,
      isUltimate: enemy.isBoss && enemy.bossPhaseTwo,
      floatingTexts: floats,
      screenShake: enemy.isBoss ? 12 : 6,
      bossPhaseShift: false
    };
    this.emit();

    if (!(await this.wait(800, gen))) return;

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

    if (!chosen) {
      enemy.nextIntent = { type: 'strike', damage: Math.round(enemy.attack) };
      return;
    }
    const dmgEff = chosen.effects.find((e) => e.type === 'damage');
    const damage = Math.max(5, Math.round(enemy.attack * (dmgEff?.multiplier ?? 1.0)));
    const sanityDrain = dmgEff?.sanityDrain ?? 0;

    if (chosen.vfx === 'seraphJudgement') {
      enemy.nextIntent = { type: 'seraphJudgment', damage, sanityDrain };
    } else if (chosen.targetScope === 'allEnemies') {
      enemy.nextIntent = { type: 'aoeDread', damage, sanityDrain };
    } else if (sanityDrain > 0) {
      enemy.nextIntent = { type: 'dread', damage, sanityDrain };
    } else {
      enemy.nextIntent = { type: 'strike', damage };
    }
  }
}
