export type AppScreen = 'title' | 'battle' | 'shrine' | 'victory' | 'defeat';

export type SanityTier = 'lucid' | 'frayed' | 'afflicted' | 'virtuous';

export type AbilityKind = 'basic' | 'skill' | 'ultimate';

export type TargetScope =
  | 'singleEnemy'
  | 'allEnemies'
  | 'singleAlly'
  | 'allAllies';

export type VFXStyle =
  | 'rapierLunge'
  | 'openingThrust'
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
      multiplier: number;
      extraCrit?: number;
      frayedBonus?: number;
      lifestealRatio?: number;
      lifestealMin?: number;
      /** Lifesteal heals every living ally from all damage dealt, not just the caster from the primary hit. */
      lifestealParty?: boolean;
      /** Damage is multiplied by executeMultiplier against foes below this fraction of max HP. */
      executeBelow?: number;
      executeMultiplier?: number;
      /** Optional sanity drain inflicted on damaged targets (used by enemy abilities). */
      sanityDrain?: number;
    }
  | { type: 'applyMark'; turns: number }
  | { type: 'heal'; amount: number }
  | { type: 'shield'; amount: number; target?: 'targets' | 'self' }
  /** Caster pays this fraction of max HP (never below 1 HP). */
  | { type: 'hpCost'; ratio: number }
  /** Single-target enemy attacks on the targeted allies strike the caster instead, until the caster's next turn. */
  | { type: 'guard' }
  | { type: 'sanity'; amount: number; target: 'targets' | 'self' }
  | { type: 'atkBuff'; turns: number }
  | { type: 'reduceCooldown'; turns: number }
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
  shield: number;
  attack: number;
  speed: number;

  sanity: number; // 0..100 (communicated diegetically, no bar)
  resolveState: 'none' | 'afflicted' | 'virtuous';
  skillCooldown: number; // 0 = ready; >0 = turns remaining
  ultimateCooldown: number; // 0 = ready; >0 = turns remaining
  atkBuffTurns: number;

  markedTurns: number;
  /** Id of the ally intercepting single-target attacks on this hero, if any. */
  guardedBy?: string | null;
  nextIntent: EnemyIntent;
  intentRevealed?: boolean;
  isBoss: boolean;
  bossPhaseTwo: boolean;

  abilities: Ability[];
}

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
  appliesMark: boolean;
  restoresSanity: boolean;
  boostsAttack: boolean;
  reducesCooldown: boolean;
  torchDelta: number;
  selfCost: number;
  guards: boolean;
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
  totalCrits: number;
  resolveChecks: number;
  virtues: number;
  afflictions: number;
}
