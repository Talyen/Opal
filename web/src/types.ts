export type AppScreen = 'title' | 'battle' | 'shrine' | 'victory' | 'defeat';

export type SanityTier = 'lucid' | 'frayed' | 'afflicted' | 'virtuous';

export type AbilityKind = 'basic' | 'skill' | 'ultimate';

export type TargetScope =
  | 'singleEnemy'
  | 'blastEnemy'
  | 'allEnemies'
  | 'singleAlly'
  | 'allAllies';

export type VFXStyle =
  | 'goldenSlash'
  | 'goldenShield'
  | 'cathedralBeam'
  | 'crimsonNeedle'
  | 'bloodMoonArc'
  | 'crimsonEclipse'
  | 'emberFlask'
  | 'lucidityHeal'
  | 'starlightBurst'
  | 'dreadMist'
  | 'shadowClaw'
  | 'seraphJudgement';

export type AbilityEffect =
  | {
      type: 'damage';
      multiplier: number;
      splashMultiplier?: number;
      extraCrit?: number;
      frayedBonus?: number;
      lifestealRatio?: number;
      lifestealMin?: number;
    }
  | { type: 'applyMark'; turns: number }
  | { type: 'heal'; amount: number }
  | { type: 'shield'; amount: number }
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
  spDelta: number;
  cooldownTurns?: number;
  initialCooldown?: number;
  vfx: VFXStyle;
  accentHex: number;
  effects: AbilityEffect[];
}

export type EnemyIntent =
  | { type: 'strike'; damage: number }
  | { type: 'dread'; damage: number; sanityDrain: number }
  | { type: 'aoeDread'; damage: number; sanityDrain: number }
  | { type: 'seraphJudgment'; damage: number; sanityDrain: number };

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
  ultimateCooldown: number; // 0 = ready; >0 = turns remaining
  atkBuffTurns: number;

  markedTurns: number;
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
