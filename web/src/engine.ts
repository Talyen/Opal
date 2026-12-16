import { sound } from './audio';
import { emptyStatus, makeBossEncounter, makeEncounter, makeStartingParty } from './content';
import { AFFLICTIONS, COWER_CHANCE } from './afflictions';
import { EXCLUSIVE_RELICS, REWARDS, rewardById } from './rewards';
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
  RewardId,
  RunStop,
  RunStats,
  SanityTier,
  EffectTarget,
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
/** Torch runs TORCH_MIN..TORCH_MAX. Below TORCH_FAILING enemy hits deal +1; below TORCH_GUTTERING Sanity drain is +1. */
export const TORCH_MAX = 10;
export const TORCH_MIN = 1;
export const TORCH_START = 8;
export const TORCH_FAILING = 4;
export const TORCH_GUTTERING = 5;
/** Block each hero carries into the boss. */
const BOSS_OPENING_BLOCK = 2;
/** Health the Shrine's brazier restores to every living hero, alongside Torch and Sanity. */
const BRAZIER_HEAL = 3;

export const restoredLight = (light: number) => Math.min(TORCH_MAX, light + 4);
/** Torch after taking an offer: Lamp Oil and the Brazier restore light. */
export const lightAfterOffer = (light: number, offer: Offering) =>
  offer === 'oil' || offer === 'brazier' ? restoredLight(light) : light;

export type Offering = RewardId | 'brazier' | 'rations' | 'reliquary';

export function sanityAfterOffer(h: Combatant, offer: Offering) {
  if (h.currentHP <= 0) {
    return offer === 'dressing' || offer === 'rations' ? Math.max(4, h.sanity) : h.sanity;
  }
  if (offer === 'salts') return Math.min(SANITY_MAX, h.sanity + 4);
  if (offer === 'brazier') return Math.min(SANITY_MAX, h.sanity + 3);
  // Down to 1, but never up: an Afflicted hero already at 0 stays there.
  if (offer === 'reliquary') return Math.min(h.sanity, Math.max(1, h.sanity - 2));
  return h.sanity;
}

/** Shared by the party strip and the actual recovery, including revivals. */
export function healthAfterOffer(h: Combatant, offer: Offering) {
  if (offer === 'dressing') return Math.min(h.maxHP, Math.max(0, h.currentHP) + 5);
  if (offer === 'rations') {
    if (h.currentHP <= 0) return Math.round(h.maxHP * 0.45);
    return Math.min(h.maxHP, h.currentHP + Math.round(h.maxHP * 0.4));
  }
  if (offer === 'brazier' && h.currentHP > 0) return Math.min(h.maxHP, h.currentHP + BRAZIER_HEAL);
  return h.currentHP;
}

/** Chance each Bleed hit or Bleed damage Leeches with the Leech Jar. */
const LEECH_JAR_CHANCE = 0.2;
/** Armor the Seraph gains when the Choir is unbound. */
const BOSS_PHASE_ARMOR = 3;
/** Chance an enemy uses a ready Skill instead of its Basic. Ultimates always fire when ready. */
const ENEMY_SKILL_CHANCE = 0.7;

/** The run, in order: battles, spoils, the Shrine and the boss. Stops are numbered from 1. */
export const RUN_PATH: readonly RunStop[] = [
  { kind: 'battle', encounter: 'vigil' },
  { kind: 'reward' },
  { kind: 'battle', encounter: 'hunt' },
  { kind: 'shrine' },
  { kind: 'battle', encounter: 'procession' },
  { kind: 'reward' },
  { kind: 'boss' }
];
export const SHRINE_NODE = RUN_PATH.findIndex((s) => s.kind === 'shrine') + 1;
export const BOSS_NODE = RUN_PATH.length;

const DOT_ORDER: readonly DotStatus[] = ['burn', 'poison', 'bleed'];
const isDot = (t: DamageType): t is DotStatus => t === 'bleed' || t === 'burn' || t === 'poison';

export function getEffectiveSanityTier(c: Combatant): SanityTier {
  if (c.resolveState === 'afflicted' || c.resolveState === 'virtuous') {
    return c.resolveState;
  }
  return c.sanity >= SANITY_LUCID ? 'lucid' : 'frayed';
}

/** Is this hero suffering this Affliction? */
export const hasAffliction = (c: Combatant, id: Combatant['affliction']) => c.resolveState === 'afflicted' && c.affliction === id;

/** Flat damage a hero adds to every damaging effect: +1 while Stalwart or Wrathful. */
export function resolveBonus(c: Combatant): number {
  return c.isHero && (c.resolveState === 'virtuous' || hasAffliction(c, 'wrathful')) ? 1 : 0;
}

/** Extra damage a hero takes from each enemy hit: +1 while Reckless. */
export function afflictionHitPenalty(c: Combatant): number {
  return c.isHero && hasAffliction(c, 'reckless') ? 1 : 0;
}

/** Clears a hero's Affliction (or Virtue) so they can be tested again. */
export function calm(c: Combatant) {
  c.resolveState = 'none';
  c.affliction = undefined;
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
    blockSpent: 0,
    predictedHeal: 0,
    predictedShield: 0,
    restoresSanity: false,
    torchDelta: 0,
    selfCost: 0
  };
}

/** Health a caster pays for an hpCost effect; never drops them below 1 Health. */
export function hpCostOf(hero: Combatant, amount: number): number {
  return Math.min(Math.max(0, hero.currentHP - 1), amount);
}

export class CombatEngine {
  screen: AppScreen = 'title';
  currentNodeIndex = 1;
  torchlight = TORCH_START;
  takenOffer: Offering | null = null;
  shrineChoiceMade = false;
  shrineResultText: string | null = null;
  /** Relics held this run, in the order they were claimed. */
  relics: Relic[] = [];
  /** The three spoils on offer at a reward stop. */
  rewardOffers: RewardId[] = [];
  rewardResultText: string | null = null;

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
    battlesWon: 0,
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

  hasRelic(id: string): boolean {
    return this.relics.some((r) => r.id === id);
  }

  /** The stop the run is on. */
  get currentStop(): RunStop {
    return RUN_PATH[this.currentNodeIndex - 1];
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
      this.screen === 'battle' &&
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
    return this.previewFor([...this.highlightedTargetIds], this.primaryTargetEnemyId);
  }

  /**
   * What the selected single-target ability would do to another valid target, without
   * retargeting: lets the player compare targets by hovering them. Null when `id` is
   * already the target or the ability cannot single it out.
   */
  previewAgainst(id: string): TargetPreview | null {
    const ability = this.selectedAbility;
    const u = this.unitById(id);
    if (!ability || !u || u.currentHP <= 0 || this.highlightedTargetIds.has(id)) return null;
    const fits = ability.targetScope === 'singleEnemy' ? !u.isHero : ability.targetScope === 'singleAlly' && u.isHero;
    if (!fits) return null;
    return this.previewFor([id], u.isHero ? null : id).get(id) ?? null;
  }

  private previewFor(targets: string[], primary: string | null): Map<string, TargetPreview> {
    const map = new Map<string, TargetPreview>();
    if (!this.isPlayerTurn || !this.activeHero || !this.selectedAbility) return map;
    const ability = this.selectedAbility;
    const sandbox: Resolution = {
      heroes: structuredClone(this.heroes),
      enemies: structuredClone(this.enemies),
      torchlight: this.torchlight,
      floats: [],
      damageDealt: 0,
      bossPhaseShift: false
    };
    const caster = sandbox.heroes.find((h) => h.id === this.activeHero!.id)!;
    this.applyAbility(sandbox, caster, ability, targets, primary);

    const before = new Map(this.allUnits.map((u) => [u.id, u]));
    for (const after of [...sandbox.heroes, ...sandbox.enemies]) {
      const u = before.get(after.id)!;
      if (u.currentHP <= 0) continue;
      const p = emptyPreview(u.id);
      const hpDelta = after.currentHP - u.currentHP;
      const blockDelta = after.shield - u.shield;
      if (!u.isHero) {
        p.blockSpent = Math.max(0, -blockDelta);
        p.predictedDamage = Math.max(0, -hpDelta) + p.blockSpent;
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
    const crown = this.hasRelic('crown_gilded_thorns');
    const relicReduction = crown ? 1 : 0;
    for (const h of this.heroes) {
      const skill = h.abilities.find((a) => a.kind === 'skill');
      const ult = h.abilities.find((a) => a.kind === 'ultimate');
      h.riposte = false;
      // Statuses never carry between battles. The Crown of Gilded Thorns grants 1 Forge.
      h.status = { ...emptyStatus(), forge: crown ? 1 : 0 };
      h.shield = 0;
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
    }
  }

  startNewRun() {
    this.runGeneration += 1;
    this.heroes = makeStartingParty();
    this.torchlight = TORCH_START;
    this.relics = [];
    this.takenOffer = null;
    this.shrineChoiceMade = false;
    this.shrineResultText = null;
    this.rewardOffers = [];
    this.rewardResultText = null;
    this.latestAnimationEvent = null;
    this.stats = {
      // startNode counts each battle's first round.
      totalRounds: 0,
      battlesWon: 0,
      totalDamageDealt: 0,
      resolveChecks: 0,
      virtues: 0,
      afflictions: 0
    };
    this.startNode(1);
  }

  /** Leaves the run for the title. Cancels any turn still resolving, so it cannot move the run on. */
  returnToTitle() {
    this.runGeneration += 1;
    this.isBusy = false;
    this.activeUnitId = null;
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];
    this.activeUltimateBanner = null;
    this.activeResolveEvent = null;
    this.activePhaseBanner = null;
    this.inspectedUnitId = null;
    this.screen = 'title';
    this.emit();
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

    const stop = this.currentStop;
    if (stop.kind === 'battle' || stop.kind === 'boss') {
      this.enemies = (stop.kind === 'boss' ? makeBossEncounter() : makeEncounter(stop.encounter)).slice(0, MAX_ENEMIES);
      this.roundNumber = 1;
      this.stats.totalRounds += 1;
      this.resetBattleCooldowns();
      if (stop.kind === 'boss') {
        for (const h of this.heroes) {
          if (h.currentHP > 0) h.shield = Math.max(h.shield, BOSS_OPENING_BLOCK);
        }
      }
      this.screen = 'battle';
      this.rebuildTurnQueue();
      void this.advanceToNextTurn(this.runGeneration);
    } else if (stop.kind === 'shrine') {
      this.activeUnitId = null;
      this.takenOffer = null;
      this.shrineChoiceMade = false;
      this.shrineResultText = null;
      this.screen = 'shrine';
      this.emit();
    } else {
      this.activeUnitId = null;
      this.rewardOffers = this.drawRewardOffers();
      this.takenOffer = null;
      this.rewardResultText = null;
      this.screen = 'reward';
      this.emit();
    }
  }

  /** Three spoils, never a relic already held or one it cancels. Uses the combat stream so seeds replay. */
  private drawRewardOffers(): RewardId[] {
    const blocked = (id: string) =>
      this.hasRelic(id) || EXCLUSIVE_RELICS.some(([a, b]) => (id === a && this.hasRelic(b)) || (id === b && this.hasRelic(a)));
    const pool = REWARDS.filter((r) => !r.relic || !blocked(r.relic.id)).map((r) => r.id);
    const picks: RewardId[] = [];
    while (picks.length < 3 && pool.length > 0) {
      picks.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
    }
    return picks;
  }

  chooseReward(id: RewardId) {
    if (this.screen !== 'reward' || this.rewardResultText !== null || !this.rewardOffers.includes(id)) return;
    this.takenOffer = id;
    const def = rewardById(id);
    const living = this.heroes.filter((h) => h.currentHP > 0);
    switch (id) {
      case 'salts':
        for (const h of living) {
          h.sanity = sanityAfterOffer(h, id);
          if (h.resolveState === 'afflicted') calm(h);
        }
        break;
      case 'dressing':
        for (const h of this.heroes) {
          if (h.currentHP <= 0) {
            calm(h);
            h.sanity = sanityAfterOffer(h, id);
          }
          h.currentHP = healthAfterOffer(h, id);
        }
        break;
      case 'oil':
        this.torchlight = restoredLight(this.torchlight);
        break;
      default:
        break;
    }
    if (def.relic) this.relics.push(def.relic);
    this.rewardResultText = def.relic ? `${def.title} is yours for the rest of the run.` : `${def.title} taken.`;
    this.emit();
  }

  continueFromReward() {
    if (this.screen !== 'reward') return;
    this.startNode(this.currentNodeIndex + 1);
  }

  chooseShrine(choice: 'brazier' | 'rations' | 'reliquary') {
    if (this.screen !== 'shrine' || this.shrineChoiceMade) return;
    this.takenOffer = choice;
    if (choice === 'brazier') {
      this.torchlight = restoredLight(this.torchlight);
      for (const h of this.heroes) {
        if (h.currentHP > 0) {
          h.currentHP = healthAfterOffer(h, choice);
          h.sanity = sanityAfterOffer(h, choice);
          if (h.resolveState === 'afflicted' && h.sanity >= 5) calm(h);
        }
      }
      this.shrineResultText = 'The brazier flares warm against the dark. Torch, Sanity and Health restored.';
      this.shrineChoiceMade = true;
    } else if (choice === 'rations') {
      let revived = false;
      for (const h of this.heroes) {
        if (h.currentHP <= 0) {
          h.sanity = sanityAfterOffer(h, choice);
          calm(h);
          revived = true;
        }
        h.currentHP = healthAfterOffer(h, choice);
      }
      this.shrineResultText = revived
        ? 'Warm bread and spiced wine pull the fallen back from the brink.'
        : 'Warm bread and spiced wine mend battered steel.';
      this.shrineChoiceMade = true;
    } else if (choice === 'reliquary') {
      for (const h of this.heroes) {
        if (h.currentHP > 0) {
          h.sanity = sanityAfterOffer(h, choice);
        }
      }
      this.relics.push({
        id: 'crown_gilded_thorns',
        name: 'Crown of Gilded Thorns',
        description: 'Battle Start: Every hero gains 1 Forge.\nUltimates are ready a turn sooner.'
      });
      this.shrineResultText = 'Whispers claw at your minds, yet the Crown of Gilded Thorns answers your call.';
      this.shrineChoiceMade = true;
    }
    this.emit();
  }

  continueFromShrine() {
    if (this.screen !== 'shrine') return;
    this.startNode(this.currentNodeIndex + 1);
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
    // Step from the target on show, which can differ from a stale selection.
    const shown = [...this.highlightedTargetIds][0] ?? this.selectedTargetId;
    const idx = Math.max(0, pool.findIndex((u) => u.id === shown));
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
      if (rh.currentHP <= 0 || rh.resolveState !== 'none' || rh.sanity > 0) continue;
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
        const affliction = AFFLICTIONS[Math.floor(this.rng() * AFFLICTIONS.length)];
        rh.resolveState = 'afflicted';
        rh.affliction = affliction.id;
        this.activeResolveEvent = {
          heroName: rh.name,
          portraitPath: rh.portraitPath,
          isVirtuous: false,
          title: affliction.name.toUpperCase(),
          subtitle: affliction.subtitle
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
      this.stats.battlesWon += 1;
      if (this.currentNodeIndex < BOSS_NODE) {
        this.startNode(this.currentNodeIndex + 1);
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
      // A Despairing hero's Ultimate stops charging.
      if (unit.ultimateCooldown > 0 && !hasAffliction(unit, 'despairing')) unit.ultimateCooldown -= 1;
    }
    const upkeep = this.turnStartUpkeep(unit);
    // A Terrified hero cowers through some turns. Rolled only for a hero who could act.
    if (upkeep.acts && hasAffliction(unit, 'terrified') && this.rng() < COWER_CHANCE) {
      upkeep.acts = false;
      upkeep.ctx.floats.push({ targetId: unit.id, text: 'Cowers', colorHex: pixi('floatHurt'), isLarge: false });
    }
    if (upkeep.ctx.floats.length > 0 && !(await this.playReaction(upkeep.ctx, unit.id, [unit.id], 'dreadMist', gen))) return;
    if (!upkeep.acts) {
      await this.advanceToNextTurn(gen);
      return;
    }

    if (unit.isHero) {
      const hero = unit;
      const pendingResolves: Combatant[] = [];
      if (hasAffliction(hero, 'wrathful')) {
        for (const ally of this.heroes) {
          if (ally.id !== hero.id && ally.currentHP > 0) {
            const prev = ally.sanity;
            ally.sanity = Math.max(0, ally.sanity - this.absorbSanityLoss(ally, 1));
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
    const ctx = this.liveResolution();
    // Bulwark Charm: hero Block no longer decays. Thornwreath: the Block that decays becomes Thorns.
    if (!(unit.isHero && this.hasRelic('bulwark_charm'))) {
      const decayed = decayBlock(unit.shield);
      if (unit.isHero && this.hasRelic('thornwreath')) unit.status.thorns += unit.shield - decayed;
      unit.shield = decayed;
    }
    for (const dot of DOT_ORDER) {
      const stacks = unit.status[dot];
      if (stacks <= 0 || unit.currentHP <= 0) continue;
      const tick = tickDot(dot, stacks);
      unit.status[dot] = tick.remaining;
      const dealt = this.dealDirect(ctx, unit, tick.damage, dot);
      if (unit.isHero && dealt > 0) this.ringMartyrsBell(unit);
      if (dot === 'bleed' && !unit.isHero) this.rollLeechJar(ctx, unit.bleedSource, dealt);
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

    let targetIds = [...this.highlightedTargetIds];
    if (targetIds.length === 0) return;
    let primary = this.primaryTargetEnemyId;
    // A Reckless hero's single-target attack lands on a random enemy.
    if (ability.targetScope === 'singleEnemy' && hasAffliction(hero, 'reckless')) {
      const alive = this.enemies.filter((e) => e.currentHP > 0);
      primary = alive[Math.floor(this.rng() * alive.length)].id;
      targetIds = [primary];
    }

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
    this.applyAbility(ctx, hero, ability, targetIds, primary);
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
    // Dark Lantern: in low light, hits on enemies deal 1 more instead of hits on heroes. Previews agree.
    if (!target.isHero && ctx.torchlight < TORCH_FAILING && this.hasRelic('dark_lantern')) raw += 1;
    const res = resolveHit(raw, type, target.shield, target.status.armor);
    target.shield = res.blockLeft;
    // Graven Plate: heroes keep their Armor when hit.
    if (!(target.isHero && this.hasRelic('graven_plate'))) target.status.armor = res.armorLeft;
    if (target.isHero && ctx.heroes === this.heroes) this.ringMartyrsBell(target);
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
        // Unbound: the Seraph hardens and passes Judgment more often (see executeEnemyTurn).
        target.status.armor += BOSS_PHASE_ARMOR;
        ctx.torchlight = Math.max(TORCH_MIN, ctx.torchlight - 2);
        ctx.bossPhaseShift = true;
      }
    }
    return dealt;
  }

  /** Leech Jar: Bleed damage a hero dealt may Leech, healing that hero half of it. Live battles only. */
  private rollLeechJar(ctx: Resolution, healerId: string | undefined, dealt: number) {
    if (dealt <= 0 || ctx.heroes !== this.heroes || !this.hasRelic('leech_jar')) return;
    const healer = this.heroes.find((h) => h.id === healerId && h.currentHP > 0);
    if (!healer || this.rng() >= LEECH_JAR_CHANCE) return;
    this.heal(ctx, healer, leechHeal(dealt));
  }

  /**
   * Martyr's Bell: each time a hero takes a hit or damage, their Ultimate is a turn closer.
   * Never ready on their first turn, and a Despairing hero's Ultimate stays still.
   */
  private ringMartyrsBell(hero: Combatant) {
    if (!this.hasRelic('martyrs_bell') || hero.currentHP <= 0 || hasAffliction(hero, 'despairing')) return;
    hero.ultimateCooldown = Math.max(this.roundNumber === 1 ? 1 : 0, hero.ultimateCooldown - 1);
  }

  /** Iron Vigil: Block absorbs Sanity loss before Sanity does. Returns the Sanity still lost. */
  private absorbSanityLoss(hero: Combatant, loss: number): number {
    if (!this.hasRelic('iron_vigil')) return loss;
    const absorbed = Math.min(hero.shield, loss);
    hero.shield -= absorbed;
    return loss - absorbed;
  }

  /** Damage a hero's ability prints before defenses, including the Dark Lantern in low light. */
  heroDamage(hero: Combatant, amount: number, type: DamageType): number {
    return outgoingDamage(hero, amount, type) + (this.darkLanternActive ? 1 : 0);
  }

  /** The Dark Lantern turns low-Torch penalties onto enemies. */
  get darkLanternActive(): boolean {
    return this.torchlight < TORCH_FAILING && this.hasRelic('dark_lantern');
  }

  private heal(ctx: Resolution, h: Combatant, amount: number) {
    const healed = Math.min(h.maxHP - h.currentHP, amount);
    if (healed <= 0) return;
    h.currentHP += healed;
    ctx.floats.push({ targetId: h.id, text: `+${healed}`, colorHex: pixi('floatHeal'), isLarge: false });
  }

  /** Resolves a hero ability against `ctx`, the live battle or a preview copy. Rolls only on a live cast. */
  private applyAbility(ctx: Resolution, hero: Combatant, ability: Ability, targetIds: string[], primary: string | null) {
    const enemyTargets = () => targetIds.map((id) => ctx.enemies.find((e) => e.id === id && e.currentHP > 0)).filter((e) => e !== undefined);
    // A Paranoid hero accepts nothing from another hero.
    const accepts = (h: Combatant) => h.id === hero.id || !hasAffliction(h, 'paranoid');
    const allyTargets = () =>
      targetIds.map((id) => ctx.heroes.find((h) => h.id === id && h.currentHP > 0)).filter((h) => h !== undefined).filter(accepts);
    const living = () => ctx.heroes.filter((h) => h.currentHP > 0).filter(accepts);
    const recipients = (target: EffectTarget | undefined) =>
      target === 'self' ? [hero] : target === 'side' ? living() : allyTargets();

    for (const eff of ability.effects) {
      switch (eff.type) {
        case 'damage': {
          let primaryDealt = 0;
          let totalDealt = 0;
          const raw = outgoingDamage(hero, eff.amount, eff.damageType);
          for (const e of enemyTargets()) {
            const d = this.hit(ctx, e, raw, eff.damageType);
            if (eff.damageType === 'bleed' && ctx.enemies === this.enemies) {
              if (d > 0) e.bleedSource = hero.id;
              this.rollLeechJar(ctx, hero.id, d);
            }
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
            const dealt = this.dealDirect(ctx, e, remainingDotDamage(eff.status, stacks), eff.status);
            if (eff.status === 'bleed') this.rollLeechJar(ctx, hero.id, dealt);
          }
          break;
        case 'heal':
          for (const ally of allyTargets()) this.heal(ctx, ally, eff.amount);
          break;
        case 'riposte':
          hero.riposte = true;
          break;
        case 'shield':
          for (const ally of recipients(eff.target)) ally.shield += eff.amount;
          break;
        case 'armor':
          for (const ally of recipients(eff.target)) ally.status.armor += eff.amount;
          break;
        case 'thorns':
          for (const ally of recipients(eff.target)) ally.status.thorns += eff.amount;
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

    // Chosen now, after this turn's cooldowns ticked, as a hero chooses. Never stored or published.
    const ability = this.chooseEnemyAbility(enemy);
    const chosenKind = ability.kind;
    const dmgEff = ability.effects.find((e) => e.type === 'damage');
    const area = ability.targetScope === 'allEnemies';
    const vfx: VFXStyle = ability.vfx;
    // The Dark Lantern lifts both low-Torch penalties off the party.
    const lantern = this.hasRelic('dark_lantern');
    const torchHit = !lantern && this.torchlight < TORCH_FAILING ? 1 : 0;
    const torchDrain = !lantern && this.torchlight < TORCH_GUTTERING ? 1 : 0;
    let targets: Combatant[] = area ? aliveHeroes : [this.pickEnemyTarget(enemy, aliveHeroes)];

    // Riposte intercepts the whole attack, whoever it was aimed at: no damage, no drain.
    const parry = dmgEff ? aliveHeroes.find((h) => h.riposte) : undefined;
    const ctx = this.liveResolution();
    const pendingResolves: Combatant[] = [];
    const struck: Combatant[] = [];
    let counterDamage = 0;
    if (parry && dmgEff?.type === 'damage') {
      targets = [parry];
      counterDamage = dmgEff.amount + torchHit;
      ctx.floats.push({ targetId: parry.id, text: 'Parry', colorHex: pixi('floatHeal'), isLarge: false });
    } else if (dmgEff?.type === 'damage') {
      const drainBase = dmgEff.sanityDrain ?? 0;
      const drain = drainBase > 0 ? drainBase + torchDrain : 0;
      for (const h of targets) {
        this.hit(ctx, h, dmgEff.amount + torchHit + afflictionHitPenalty(h), dmgEff.damageType);
        struck.push(h);
        if (drain > 0 && h.currentHP > 0) {
          const prev = h.sanity;
          h.sanity = Math.max(0, h.sanity - this.absorbSanityLoss(h, drain));
          if (prev > 0 && h.sanity === 0 && h.resolveState === 'none') pendingResolves.push(h);
        }
      }
    }
    // Effects that land on the enemy's own side or on the lantern.
    const side = () => ctx.enemies.filter((e) => e.currentHP > 0);
    for (const eff of ability.effects) {
      const who = (t: EffectTarget | undefined) => (t === 'side' ? side() : [enemy]);
      if (eff.type === 'shield') for (const e of who(eff.target)) e.shield += eff.amount;
      else if (eff.type === 'armor') for (const e of who(eff.target)) e.status.armor += eff.amount;
      else if (eff.type === 'thorns') for (const e of who(eff.target)) e.status.thorns += eff.amount;
      else if (eff.type === 'torchlight') ctx.torchlight = clamp(ctx.torchlight + eff.delta, TORCH_MIN, TORCH_MAX);
    }
    const targetIds = targets.map((h) => h.id);

    if (chosenKind === 'ultimate') {
      // Unbound, the Seraph passes Judgment a turn sooner.
      enemy.ultimateCooldown = (ability.cooldownTurns ?? 4) - (enemy.isBoss && enemy.bossPhaseTwo ? 1 : 0);
    } else if (chosenKind === 'skill') {
      enemy.skillCooldown = ability.cooldownTurns ?? 2;
    }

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
      const countered = this.hit(counter, enemy, counterDamage, 'bleed');
      if (countered > 0) enemy.bleedSource = parry.id;
      this.rollLeechJar(counter, parry.id, countered);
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
        // Nightshade: Thorns deal Poison, which keeps working after the hit.
        this.hit(reaction, enemy, spent, this.hasRelic('nightshade') ? 'poison' : 'nature');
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

  /** One hero for a single-target enemy ability, by the enemy's targeting habit. */
  private pickEnemyTarget(enemy: Combatant, alive: Combatant[]): Combatant {
    const random = () => alive[Math.floor(this.rng() * alive.length)];
    switch (enemy.targeting ?? 'guarded') {
      case 'weakest':
        return alive.reduce((a, b) => (b.currentHP < a.currentHP ? b : a));
      case 'frayed': {
        const steady = alive.filter((h) => h.sanity > 0 && h.resolveState === 'none');
        return steady.length ? steady.reduce((a, b) => (b.sanity < a.sanity ? b : a)) : random();
      }
      default: {
        const bodyguard = alive.find((h) => h.id === 'hero_bodyguard');
        return bodyguard && this.rng() < 0.55 ? bodyguard : random();
      }
    }
  }

  /** Enemies play by the same Basic / Skill / Ultimate cooldown rules as heroes: a ready Ultimate always fires. */
  private chooseEnemyAbility(enemy: Combatant): Ability {
    const ult = enemy.abilities.find((a) => a.kind === 'ultimate');
    const skill = enemy.abilities.find((a) => a.kind === 'skill');
    const basic = enemy.abilities.find((a) => a.kind === 'basic');
    if (ult && enemy.ultimateCooldown === 0) return ult;
    if (skill && enemy.skillCooldown === 0 && (!basic || this.rng() < ENEMY_SKILL_CHANCE)) return skill;
    return basic ?? skill ?? ult ?? enemy.abilities[0];
  }
}
