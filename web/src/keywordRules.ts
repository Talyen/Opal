/**
 * Pure rules for each keyword's effect, following Alchemy's rules and
 * Docs/Keywords.md. Nothing here touches the engine, Pixi or the DOM. The
 * engine calls these for Block, Armor, Forge, Thorns, Bleed, Burn, Poison,
 * Stun, Freeze and Leech; the rest are stubs until an ability needs them.
 */
import type { KeywordId } from './keywords';

/** Damage types an attack packet can carry. */
export type DamageType = Extract<KeywordId, 'physical' | 'holy' | 'nature' | 'burn' | 'poison' | 'bleed' | 'freeze' | 'stun'>;
export const DAMAGE_TYPES: readonly DamageType[] = ['physical', 'holy', 'nature', 'burn', 'poison', 'bleed', 'freeze', 'stun'];

/** Stackable keyword state. Combatants carry all of it except Block, which lives on `shield`. */
export interface KeywordStacks {
  block: number;
  armor: number;
  forge: number;
  thorns: number;
  burn: number;
  poison: number;
  bleed: number;
  freezeBuildup: number;
  stunBuildup: number;
  /** Turns left in which this combatant skips its action (Frozen or Stunned). */
  skipTurns: number;
  /** Turns left in which Freeze and Stun add no buildup. */
  ccImmunityTurns: number;
}

export const emptyStacks = (): KeywordStacks => ({
  block: 0, armor: 0, forge: 0, thorns: 0, burn: 0, poison: 0, bleed: 0,
  freezeBuildup: 0, stunBuildup: 0, skipTurns: 0, ccImmunityTurns: 0
});

// ---------- Damage over time (ticks at the afflicted combatant's turn start) ----------

export interface Tick { damage: number; remaining: number }

/** Burn: deal the stacks, then halve. */
export const tickBurn = (stacks: number): Tick => ({ damage: stacks, remaining: Math.floor(stacks / 2) });

/** Poison: deal the stacks, then lose 20% of them (at least 1). */
export const tickPoison = (stacks: number): Tick =>
  stacks <= 0 ? { damage: 0, remaining: 0 } : { damage: stacks, remaining: Math.max(0, stacks - Math.max(1, Math.floor(stacks * 0.2))) };

/** Bleed: deal the stacks once, then clear. */
export const tickBleed = (stacks: number): Tick => ({ damage: stacks, remaining: 0 });

export const tickDot = (status: 'burn' | 'poison' | 'bleed', stacks: number): Tick =>
  status === 'burn' ? tickBurn(stacks) : status === 'poison' ? tickPoison(stacks) : tickBleed(stacks);

/** Detonate: every tick the stacks have left, dealt at once with ordinary decay. */
export function remainingDotDamage(status: 'burn' | 'poison' | 'bleed', stacks: number): number {
  let total = 0;
  let left = stacks;
  while (left > 0) {
    const t = tickDot(status, left);
    total += t.damage;
    left = t.remaining;
  }
  return total;
}

// ---------- Defense ----------

/** Block decays (halves) at its owner's turn start. */
export const decayBlock = (block: number): number => Math.floor(block / 2);

export const BASE_DODGE_CHANCE = 0.05;
export const HERO_DODGE_CAP = 0.75;

/** Dodge chance for one attack damage packet. Stunned or Frozen targets cannot Dodge. */
export function dodgeChance(bonus: number, isHero: boolean, incapacitated: boolean): number {
  if (incapacitated) return 0;
  const chance = BASE_DODGE_CHANCE + bonus;
  return isHero ? Math.min(HERO_DODGE_CAP, chance) : chance;
}

/** Forge adds 1 damage per stack to Physical and Stun attacks. */
export const forgeBonus = (type: DamageType, forge: number): number =>
  type === 'physical' || type === 'stun' ? forge : 0;

export interface HitResult {
  /** Damage that reached Health. */
  healthDamage: number;
  blockLeft: number;
  armorLeft: number;
}

/**
 * Resolves one landed (not Dodged) attack packet against Block, then Armor.
 * Armor reduces Physical and Stun damage by 1 per stack and loses 1 when the
 * target takes Health damage.
 */
export function resolveHit(raw: number, type: DamageType, block: number, armor: number): HitResult {
  const absorbed = Math.min(block, raw);
  let rest = raw - absorbed;
  if (type === 'physical' || type === 'stun') rest = Math.max(0, rest - armor);
  return {
    healthDamage: rest,
    blockLeft: block - absorbed,
    armorLeft: rest > 0 ? Math.max(0, armor - 1) : armor
  };
}

/** Thorns: spend every stack on being hit, dealing that much Nature damage back. */
export const triggerThorns = (thorns: number): { natureDamage: number; remaining: number } => ({
  natureDamage: thorns,
  remaining: 0
});

// ---------- Crowd control (Freeze → Frozen, Stun → Stunned) ----------

export const CC_IMMUNITY_TURNS = 3;

/**
 * Buildup needed to trigger: half the hero's maximum Health, or half the
 * enemy's Health just before the hit.
 */
export const ccThreshold = (isHero: boolean, maxHP: number, hpBeforeHit: number): number =>
  Math.max(1, Math.floor((isHero ? maxHP : hpBeforeHit) / 2));

/**
 * Adds Freeze or Stun buildup. On reaching the threshold the target skips one
 * turn, the buildup clears and a shared immunity starts. Immune targets gain
 * no buildup.
 */
export type CrowdControlState = Pick<KeywordStacks, 'freezeBuildup' | 'stunBuildup' | 'skipTurns' | 'ccImmunityTurns'>;

export function addCrowdControl<S extends CrowdControlState>(
  stacks: S,
  kind: 'freeze' | 'stun',
  amount: number,
  threshold: number
): { stacks: S; triggered: boolean } {
  if (stacks.ccImmunityTurns > 0 || stacks.skipTurns > 0) return { stacks, triggered: false };
  const key = kind === 'freeze' ? 'freezeBuildup' : 'stunBuildup';
  const buildup = stacks[key] + amount;
  if (buildup < threshold) return { stacks: { ...stacks, [key]: buildup }, triggered: false };
  return { stacks: { ...stacks, [key]: 0, skipTurns: 1, ccImmunityTurns: CC_IMMUNITY_TURNS }, triggered: true };
}

// ---------- Healing ----------

/** Leech restores half the Health damage dealt, rounded to the nearest Health. */
export const leechHeal = (damageDealt: number): number => Math.round(damageDealt / 2);

// ---------- Not yet designed for Opalescent ----------

/** Gold: spend if affordable, otherwise null. */
export const spendGold = (gold: number, price: number): number | null => (gold >= price ? gold - price : null);

/** Wish: pick up to `count` distinct offers from a pool using the given RNG. */
export function wishOffer<T>(pool: readonly T[], rng: () => number, count = 3): T[] {
  const left = [...pool];
  const out: T[] = [];
  while (out.length < count && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]!);
  return out;
}

/** Consume: abilities spent for the rest of the battle. */
export const consumeAbility = (consumed: ReadonlySet<string>, abilityId: string): Set<string> =>
  new Set(consumed).add(abilityId);

/** Archery: each ranged attack rolls its damage type. */
export const archeryDamageType = (rng: () => number, types: readonly DamageType[] = ['physical', 'nature', 'burn', 'poison', 'bleed']): DamageType =>
  types[Math.floor(rng() * types.length)]!;

/** Companion: an allied creature summoned beside its owner. Shape only. */
export interface CompanionStub {
  id: string;
  ownerId: string;
  name: string;
  maxHP: number;
}
