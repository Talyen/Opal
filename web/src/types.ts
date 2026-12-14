import type { DamageType, KeywordStacks } from './keywordRules';

export type AppScreen = 'title' | 'battle' | 'shrine' | 'victory' | 'defeat';

export type SanityTier = 'lucid' | 'frayed' | 'afflicted' | 'virtuous';

/** Damage-over-time statuses that tick and can be detonated. */
export type DotStatus = 'bleed' | 'burn' | 'poison';

export type AbilityKind = 'basic' | 'skill' | 'ultimate';

export type TargetScope =
  | 'self'
  | 'singleEnemy'
  | 'allEnemies'
  | 'singleAlly'
  | 'allAllies';

export type VFXStyle =
  | 'rapierLunge'
  | 'riposte'
  | 'coupDeGrace'
  | 'bloodLance'
  | 'sanguineTithe'
  | 'crimsonCommunion'
  | 'pommelRebuke'
  | 'swornWard'
  | 'prismaticMantle'
  | 'dreadMist'
  | 'shadowClaw'
  | 'seraphJudgement';

export type AbilityEffect =
  | {
      type: 'damage';
      /** Flat damage before Forge and Resolve bonuses. Bleed, Burn and Poison add stacks equal to Health damage; Stun and Freeze add buildup. */
      amount: number;
      damageType: DamageType;
      /** The caster Leeches half the Health damage dealt to the primary target. */
      leech?: boolean;
      /** Every living hero Leeches half the Health damage dealt to all targets. */
      partyLeech?: boolean;
      /** Sanity drained from each hero hit (enemy abilities). */
      sanityDrain?: number;
    }
  /** Consume the targets' stacks and deal all of their remaining ticks at once. */
  | { type: 'detonate'; status: DotStatus }
  | { type: 'riposte' }
  | { type: 'heal'; amount: number }
  | { type: 'shield'; amount: number; target?: 'targets' | 'self' }
  /** Caster pays this much Health (never below 1). */
  | { type: 'hpCost'; amount: number }
  | { type: 'sanity'; amount: number; target: 'targets' | 'self' }
  | { type: 'armor'; amount: number; target: 'targets' | 'self' }
  | { type: 'thorns'; amount: number; target: 'targets' | 'self' }
  | { type: 'torchlight'; delta: number };

export interface Ability {
  id: string;
  name: string;
  kind: AbilityKind;
  subtitle: string;
  description: string;
  cardArt: string;
  targetScope: TargetScope;
  cooldownTurns?: number;
  initialCooldown?: number;
  vfx: VFXStyle;
  accentHex: number;
  effects: AbilityEffect[];
}

export type EnemyIntent = (
  | { type: 'strike'; damage: number }
  | { type: 'dread'; damage: number; sanityDrain: number }
  | { type: 'aoeDread'; damage: number; sanityDrain: number }
  | { type: 'seraphJudgment'; damage: number; sanityDrain: number }
) & {
  /** Kit ability this intent casts, which goes on cooldown when it resolves. Absent means Basic. */
  kind?: AbilityKind;
};

export interface Combatant {
  id: string;
  name: string;
  title: string;
  isHero: boolean;
  spritePath: string;
  portraitPath: string;
  ultimateArtPath?: string;
  slotIndex: number;
  baseHeight: number;

  maxHP: number;
  currentHP: number;
  /** Block: absorbs damage before Health and halves at its owner's turn start. */
  shield: number;
  speed: number;
  /** Armor, Forge, Thorns, damage over time and crowd control. */
  status: CombatantStatus;

  sanity: number; // 0..SANITY_MAX (communicated diegetically, no bar)
  resolveState: 'none' | 'afflicted' | 'virtuous';
  skillCooldown: number; // 0 = ready; >0 = turns remaining
  ultimateCooldown: number; // 0 = ready; >0 = turns remaining
  riposte?: boolean;

  nextIntent: EnemyIntent;
  intentRevealed?: boolean;
  isBoss: boolean;
  bossPhaseTwo: boolean;

  abilities: Ability[];
}

/** Keyword stacks a combatant carries. Block lives on `shield`. */
export type CombatantStatus = Omit<KeywordStacks, 'block'>;

export interface Relic {
  id: string;
  name: string;
  description: string;
}

export interface TargetPreview {
  targetId: string;
  predictedDamage: number;
  predictedHeal: number;
  predictedShield: number;
  restoresSanity: boolean;
  torchDelta: number;
  selfCost: number;
}

export interface FloatingTextSpec {
  targetId: string;
  text: string;
  colorHex: number;
  isLarge: boolean;
}

export interface BattleAnimationEvent {
  id: number;
  actorId: string;
  targetIds: string[];
  vfx: VFXStyle;
  isUltimate: boolean;
  floatingTexts: FloatingTextSpec[];
  screenShake: number;
  bossPhaseShift: boolean;
  /** Damage over time or a passive reaction: show numbers and flinches without an actor performing. */
  tick?: boolean;
}

export interface UltimateBannerEvent {
  heroName: string;
  abilityName: string;
  artPath: string;
  accentHex: number;
}

export interface ResolveEvent {
  heroName: string;
  portraitPath: string;
  isVirtuous: boolean;
  title: string;
  subtitle: string;
}

export interface PhaseBannerEvent {
  bossName: string;
  title: string;
  subtitle: string;
}

export interface RunStats {
  totalRounds: number;
  totalDamageDealt: number;
  resolveChecks: number;
  virtues: number;
  afflictions: number;
}
